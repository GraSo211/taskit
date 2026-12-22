import { AsyncLocalStorage } from "node:async_hooks";

export type RequestUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

// Lets a request that was authenticated without the browser session (the MCP
// endpoint and its OAuth token) reuse the same data layer and server actions.
// Never re-export this from a "use server" file: it would let a client choose
// who it runs as.
const requestUser = new AsyncLocalStorage<RequestUser>();

export function runAsUser<T>(user: RequestUser, work: () => Promise<T>): Promise<T> {
  return requestUser.run(user, work);
}

export function getRequestUser(): RequestUser | undefined {
  return requestUser.getStore();
}
