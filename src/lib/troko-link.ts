import { createHash } from "node:crypto";

import { isAllowedApplicationEmail } from "@/lib/allowlist";
import { prisma } from "@/lib/prisma";
import type { RequestUser } from "@/lib/request-user";

// Linking: GraCo makes a random secret and shows a short code derived from it.
// The user types that code while signed in, and the next request that carries
// the matching secret claims it. Nothing is stored for unknown devices.

const CODE_LIFETIME_MS = 10 * 60 * 1000;
/** GraCo asks for its notices every 2 minutes; after this long without asking it is off. */
const ONLINE_WINDOW_MS = 10 * 60 * 1000;

/** Money stays out of GraCo; the weekly summary lists payments too. */
export const TROKO_SKIPPED_TYPES: ReadonlySet<string> = new Set(["PAYMENT_DUE", "WEEKLY_SUMMARY"]);

export type TrokoStatus = "none" | "waiting" | "linked";

// Without I, L, O and U, so that no two characters look alike. The firmware has the same list.
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 8;

const sha256 = (text: string) => createHash("sha256").update(text).digest();
const hashToken = (token: string) => sha256(token).toString("hex");

export function codeForToken(token: string): string {
  return Array.from(sha256(`troko-code:${token}`).subarray(0, CODE_LENGTH), (byte) => CODE_ALPHABET[byte & 31]).join("");
}

export function normalizeCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return code.length === CODE_LENGTH && [...code].every((char) => CODE_ALPHABET.includes(char)) ? code : null;
}

export async function saveTrokoCode(userId: string, input: string, now = new Date()): Promise<{ ok: boolean }> {
  const code = normalizeCode(input);
  if (!code) return { ok: false };
  const pending = { code, codeExpiresAt: new Date(now.getTime() + CODE_LIFETIME_MS) };
  // A GraCo that is already linked keeps working until the new one claims the code.
  await prisma.trokoDevice.upsert({ where: { userId }, create: { userId, ...pending }, update: pending });
  return { ok: true };
}

export async function getTrokoStatus(userId: string, now = new Date()): Promise<TrokoStatus> {
  const device = await prisma.trokoDevice.findUnique({ where: { userId } });
  if (device?.codeExpiresAt && device.codeExpiresAt > now) return "waiting";
  return device?.tokenHash ? "linked" : "none";
}

export async function isTrokoOnline(userId: string, now = new Date()): Promise<boolean> {
  const device = await prisma.trokoDevice.findUnique({ where: { userId }, select: { tokenHash: true, lastSeenAt: true } });
  return Boolean(device?.tokenHash && device.lastSeenAt && now.getTime() - device.lastSeenAt.getTime() < ONLINE_WINDOW_MS);
}

/** The user behind a request from GraCo, or null when it is not linked. */
export async function userForTroko(request: Request, now = new Date()): Promise<RequestUser | null> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;

  const tokenHash = hashToken(token);
  const select = { user: { select: { id: true, name: true, email: true, image: true } } };
  let device = await prisma.trokoDevice.findUnique({ where: { tokenHash }, select });
  if (!device) {
    const { count } = await prisma.trokoDevice.updateMany({
      where: { code: codeForToken(token), codeExpiresAt: { gt: now } },
      data: { tokenHash, code: null, codeExpiresAt: null, lastSeenAt: now },
    });
    if (count) device = await prisma.trokoDevice.findUnique({ where: { tokenHash }, select });
  }
  return device && isAllowedApplicationEmail(device.user.email) ? device.user : null;
}
