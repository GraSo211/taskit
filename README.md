# Taskit

**Un paso cada día.** Espacio personal para cuidar tareas, rutinas, eventos, pagos mensuales y proyectos con tablero, sin convertir la productividad en presión.

## Stack

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Prisma 6 + PostgreSQL · Better Auth (solo Google OAuth) · GSAP / Motion / Lenis · Vitest. El sistema visual está en `DESIGN.md`.

## Qué incluye

- Pantalla **Hoy**: apunta, completa y edita desde una sola lista (tareas rápidas, rutinas del día, eventos manuales y metas de la semana). El tablero sigue en `/?vista=tablero`.
- Captura en lenguaje natural: «dentista martes 16:00» crea la tarea en su día y «gimnasio lunes y jueves 7:00», una rutina. «Anotar varias cosas» (o pegar una lista) guarda una por línea, con vista previa.
- **Sin fecha**: tareas que esperan sin ocupar el día. **Las 3 de hoy**: hasta tres tareas destacadas; la elección caduca al cambiar de día.
- **Calendario** (`/calendar`): el mes en una hoja de pared, con tareas, eventos y pagos en su día. Arrastra una tarea para cambiarla de fecha.
- **Notas** (`/notas`): un corcho para ideas y listas; una nota puede pasar a tarea.
- **Enfoque** (`/enfoque`): temporizador de perilla que suma los minutos a tu día, con descansos y sonido de fondo.
- **Buscador** (tecla `/` o `Ctrl+K`): encuentra tareas, proyectos, notas, eventos y pagos, va a cualquier pantalla y apunta sin salir de donde estás.
- Registro de ánimo, energía y una línea de diario en Hoy, y temas de color en «Apariencia» (tecla `T` para cambiar).
- **Semana** (`/weekly`): una agenda de siete días con rutinas, tareas y eventos; las tareas rápidas se cambian de día arrastrándolas o con «Mover a…». Debajo, el balance: cada día con su ánimo, el mejor, las rutinas sin fallar, la que más costó y la diferencia con la semana anterior.
- **Año** (`/year`): un cuadro por día según lo completado, con resumen por mes y el ánimo y la línea de diario de cada día.
- Vistas diaria, historial y panel con gráficas de cumplimiento.
- Tareas con subtareas, tareas rápidas, rutinas y repeticiones de un paso en el tablero.
- **Proyectos** (`/projects/…`): cada uno es un camino cuesta arriba, con una parada por paso y una bandera al final.
- Lo que quedó sin hacer se ofrece una vez al día siguiente, y la app abierta de noche pasa sola al día nuevo.
- Proyectos y eventos con borrado lógico e historial consultable.
- Pagos mensuales con cuotas editables.
- Avisos por push web y Telegram: tareas, pagos por vencer y resumen de los domingos (ver más abajo).
- Captura desde Telegram: escribe «comprar pan mañana 18:00» al bot, o `/hoy` para ver y marcar la lista.
- Instalable en el móvil (`src/app/manifest.ts`).

## Metadatos y vista previa al compartir

`src/app/layout.tsx` define título, descripción, Open Graph y Twitter Card (`summary_large_image`). La imagen que se muestra al copiar el enlace se genera en `src/app/opengraph-image.tsx` (1200×630). La URL base sale de `BETTER_AUTH_URL` (o `VERCEL_PROJECT_PRODUCTION_URL` en Vercel), así que debe ser la URL pública en producción.

## Puesta en marcha

1. Copia `.env.example` a `.env` y sustituye `BETTER_AUTH_SECRET` por un secreto aleatorio largo.
2. Levanta PostgreSQL local:

   ```bash
   docker compose up -d postgres
   ```

3. Instala dependencias, genera Prisma y aplica la migración (esto es obligatorio antes de registrarse o iniciar sesión):

   ```bash
   npm install
   npm run prisma:generate
   npm run prisma:migrate -- --name init
   ```

4. Arranca Next.js en `http://localhost:3001`:

   ```bash
   npm run dev
   ```

La autenticación usa Better Auth y el cliente siempre llama a `/api/auth` del mismo origen abierto en el navegador. Taskit usa exclusivamente Google OAuth: los endpoints de email/contraseña están desactivados, no se crean cuentas nuevas y el linking de cuentas está desactivado. Google debe reportar un email verificado y el servidor solo permite `santigs211@gmail.com` (comparación case-insensitive). El usuario de Google ya enlazado puede iniciar sesión normalmente.

Para producción, configura `BETTER_AUTH_URL` con la URL pública exacta de Taskit y define `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` como variables server-only. En Google Cloud Console, registra `https://<tu-dominio>/api/auth/callback/google` como URI de redirección autorizada. Los builds y tests locales pueden ejecutarse sin esas credenciales; el servidor de producción no arranca sin ambas.

Las tareas y sus cumplimientos pertenecen al usuario autenticado; el acceso de aplicación está limitado de forma case-insensitive a `santigs211@gmail.com`. Las fechas de esta primera versión se calculan en UTC.

## Limpieza manual posterior al despliegue

Esta limpieza no se ejecuta automáticamente ni forma parte del despliegue. Después de confirmar el login de Google y verificar que la cuenta permitida tiene un account `google` enlazado, realiza un backup y revisa primero todas las filas candidatas. Si procede, elimina únicamente los accounts de transición `providerId = 'credential'` de la cuenta confirmada; no elimines la fila `User`, sus tareas, ni accounts `google`. Ejecuta cualquier cambio destructivo solo con aprobación explícita y un procedimiento reversible probado contra una copia de la base de datos.

Si el formulario muestra un error `DATABASE_URL`, `P1001`, `P2021` o `P2022`, PostgreSQL no está disponible o la migración no se ha aplicado. Comprueba que `DATABASE_URL` apunte a la base correcta, ejecuta `docker compose up -d postgres` y vuelve a ejecutar `npm run prisma:migrate -- --name init`. No se incluye ningún secreto en el repositorio.

## Conector MCP

`POST /api/mcp` expone Taskit a Claude y otros clientes MCP (OAuth 2.1 con el mismo login de Google y la misma allowlist). Los agentes pueden hacer lo mismo que la web: rutinas, tareas rápidas, proyectos y subtareas, eventos, historial, pagos y avisos. La única excepción es activar el push, que exige el permiso del navegador.

Las herramientas se definen en `src/lib/mcp-tools.ts` y llaman a las server actions de `src/app/actions` mediante `runAsUser` (`src/lib/request-user.ts`), así que comparten validación y permisos. Al agregar una acción a la web, agrega también su herramienta. Los clientes ya conectados pueden necesitar actualizar el conector para ver herramientas nuevas.

## Notificaciones push y Telegram

Canales y variables necesarias (ver `.env.example`):

```bash
npx web-push generate-vapid-keys   # NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
openssl rand -hex 24               # CRON_SECRET y TELEGRAM_WEBHOOK_SECRET
```

- **Push**: el usuario activa el permiso desde *Ajustes → Notificaciones*. El service worker está en `public/sw.js`. También guarda `/sin-conexion`, la página que se ve al abrir la app sin internet; si la cambias, sube el número de `OFFLINE_CACHE`. En iPhone y iPad hay que añadir antes la web a la pantalla de inicio (iOS 16.4 o posterior).
- **Telegram**: crea el bot con BotFather, define `TELEGRAM_BOT_TOKEN` y `TELEGRAM_BOT_USERNAME`, y registra el webhook:

  ```bash
  curl -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
    -H "content-type: application/json" \
    -d '{"url":"https://<tu-dominio>/api/telegram/webhook","secret_token":"'$TELEGRAM_WEBHOOK_SECRET'"}'
  ```

- **Scheduler**: llama cada 5–10 minutos a `GET /api/cron/notify` con `Authorization: Bearer $CRON_SECRET` (el workflow `.github/workflows/notify-tick.yml` lo hace cada 10 minutos si defines los secrets `APP_URL` y `CRON_SECRET` en el repo; también sirve un cron externo). Cada llamada evalúa todos los usuarios con ajustes guardados; la tabla `NotificationLog` evita avisos duplicados y guarda el historial.

- **Pagos**: un aviso a las 10:00 (hora de Buenos Aires) el día antes, el mismo día y al vencer. Solo para pagos con día de vencimiento.
- **Resumen semanal**: los domingos a las 19:00 en tu zona horaria. Ni los pagos ni el resumen cuentan para el máximo diario.
- **Mensajes al bot**: `src/lib/telegram-bot.ts` responde y `src/lib/quick-capture.ts` interpreta el día y la hora, que solo se buscan al principio o al final del texto.

Las reglas son puras y están en `src/lib/notification-logic.ts` y `src/lib/notification-digests.ts`; el envío y la deduplicación viven en `src/lib/notification-worker.ts`.
