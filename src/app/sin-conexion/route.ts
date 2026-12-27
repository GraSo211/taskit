import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { LOOK_SCRIPT } from "@/lib/appearance";

// Built once with the app. The service worker keeps a copy, so everything the
// page needs has to travel inside it and nothing in it can be personal.
export const dynamic = "force-static";

const STYLES = `
*{box-sizing:border-box}
body{display:grid;min-height:100vh;min-height:100svh;margin:0;place-items:center;padding:1.25rem;background:var(--canvas);color:var(--text-primary);font-family:Figtree,system-ui,sans-serif}
main{width:min(100%,34rem);overflow:hidden;border-radius:var(--radius-lg,1.5rem);background:var(--surface);box-shadow:var(--shadow-card)}
svg{display:block;width:100%;height:clamp(8rem,26vh,13rem)}
div{padding:clamp(1.4rem,5vw,2.2rem)}
h1{margin:0;font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
p{margin:.7rem 0 1.5rem;color:var(--text-secondary);font-size:16px;line-height:1.55}
button{min-height:44px;padding:0 1.25rem;border:0;border-radius:999px;background:var(--accent);color:var(--accent-ink);font:600 16px Figtree,system-ui,sans-serif;cursor:pointer}
button:focus-visible{outline:2px solid var(--text-primary);outline-offset:3px}
`;

const SCENE = `<svg viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<rect width="400" height="160" fill="var(--surface-raised)"/><circle cx="312" cy="46" r="18" fill="var(--accent)" opacity=".85"/>
<path d="M0 118c60-34 120-34 190-8s140 22 210-10v60H0z" fill="var(--accent)" opacity=".28"/><path d="M0 138c80-22 150-16 220-4s120 8 180-8v34H0z" fill="var(--accent)" opacity=".5"/>
</svg>`;

export async function GET() {
  const theme = await readFile(join(process.cwd(), "src/app/theme.css"), "utf8");
  const page = `<!doctype html>
<html lang="es-ES">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Sin conexión · Taskit</title>
<style>${theme}${STYLES}</style>
<script>${LOOK_SCRIPT}</script>
</head>
<body>
<main>
${SCENE}
<div>
<h1>Estás sin conexión</h1>
<p>Taskit necesita internet para mostrar tus tareas. Lo que ya habías guardado sigue ahí, y esta página se vuelve a abrir sola cuando regrese la señal.</p>
<button type="button" id="retry">Reintentar</button>
</div>
</main>
<script>document.getElementById("retry").addEventListener("click",function(){location.reload()});addEventListener("online",function(){location.reload()})</script>
</body>
</html>`;
  return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
