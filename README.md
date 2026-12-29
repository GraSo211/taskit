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
- **Enfoque** (`/enfoque`): temporizador de perilla que suma los minutos a tu día, con sonido de fondo y descansos a tu medida: cuánto duran, cada cuántos enfoques toca uno largo y si empiezan solos.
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

Necesitas Node.js 20.9 o posterior (el CI usa la 22), Docker y un cliente OAuth de Google.

1. Copia el archivo de variables:

   ```bash
   cp .env.example .env
   ```

   Sustituye `BETTER_AUTH_SECRET` por el resultado de `openssl rand -base64 32`. En Google Cloud Console crea un cliente OAuth de tipo «Aplicación web» con `http://localhost:3001/api/auth/callback/google` como URI de redirección autorizada, y copia sus datos en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
2. Levanta PostgreSQL local:

   ```bash
   docker compose up -d postgres
   ```

3. Instala dependencias, genera Prisma y aplica las migraciones (esto es obligatorio antes de registrarse o iniciar sesión):

   ```bash
   npm install
   npm run prisma:generate
   npm run prisma:migrate
   ```

4. Crea tu usuario. Taskit no registra cuentas nuevas, así que en una base vacía hay que darlo de alta una vez. Sustituye `TU_GOOGLE_SUB` por el identificador numérico de tu cuenta de Google: es el campo `sub` que devuelve `https://openidconnect.googleapis.com/v1/userinfo`, y puedes consultarlo desde [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/) con los scopes `openid email`.

   ```bash
   docker compose exec -T postgres psql -U taskit -d taskit <<'SQL'
   BEGIN;
   INSERT INTO "User" ("id", "name", "email", "emailVerified", "updatedAt")
   VALUES ('local-user', 'Santiago', 'santigs211@gmail.com', true, now());
   INSERT INTO "Account" ("id", "accountId", "providerId", "userId", "updatedAt")
   VALUES ('local-google', 'TU_GOOGLE_SUB', 'google', 'local-user', now());
   COMMIT;
   SQL
   ```

   El correo tiene que ser el permitido en `src/lib/allowlist.ts`. Para usar otra cuenta, cambia también ese archivo.

5. Arranca Next.js en `http://localhost:3001`, el mismo puerto que `BETTER_AUTH_URL`:

   ```bash
   npm run dev -- --port 3001
   ```

## Pruebas y lint

```bash
npm test -- --run
npm run lint
```

El workflow `.github/workflows/ci.yml` ejecuta ambos en cada push.

## Acceso y fechas

La autenticación usa Better Auth y el cliente siempre llama a `/api/auth` del mismo origen abierto en el navegador. Taskit usa exclusivamente Google OAuth: los endpoints de email/contraseña están desactivados, no se crean cuentas nuevas y el linking de cuentas está desactivado. Google debe reportar un email verificado y el servidor solo permite `santigs211@gmail.com` (comparación case-insensitive). El usuario de Google ya enlazado puede iniciar sesión normalmente.

Para producción, configura `BETTER_AUTH_URL` con la URL pública exacta de Taskit y define `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` como variables server-only. En Google Cloud Console, registra `https://<tu-dominio>/api/auth/callback/google` como URI de redirección autorizada. Los builds y tests locales pueden ejecutarse sin esas credenciales; el servidor de producción no arranca sin ambas.

Las tareas y sus cumplimientos pertenecen al usuario autenticado; el acceso de aplicación está limitado de forma case-insensitive a `santigs211@gmail.com`.

Cada tarea, rutina, evento y proyecto guarda su zona horaria, y con ella se decide qué día es «hoy» y cuándo toca un recordatorio. La web usa la zona del navegador al crearlos; desde el conector MCP o Telegram se usa la de los ajustes de avisos o, si no hay, la de la última tarea. UTC queda solo como último recurso cuando no se conoce ninguna zona. Los pagos usan siempre la hora de Buenos Aires. En la base, los días se guardan como fechas sin hora (`DATE`).

## Limpieza manual posterior al despliegue

Esta limpieza no se ejecuta automáticamente ni forma parte del despliegue. Después de confirmar el login de Google y verificar que la cuenta permitida tiene un account `google` enlazado, realiza un backup y revisa primero todas las filas candidatas. Si procede, elimina únicamente los accounts de transición `providerId = 'credential'` de la cuenta confirmada; no elimines la fila `User`, sus tareas, ni accounts `google`. Ejecuta cualquier cambio destructivo solo con aprobación explícita y un procedimiento reversible probado contra una copia de la base de datos.

Si el formulario muestra un error `DATABASE_URL`, `P1001`, `P2021` o `P2022`, PostgreSQL no está disponible o la migración no se ha aplicado. Comprueba que `DATABASE_URL` apunte a la base correcta, ejecuta `docker compose up -d postgres` y vuelve a ejecutar `npm run prisma:migrate`. No se incluye ningún secreto en el repositorio.

## Conector MCP

`POST /api/mcp` expone Taskit a Claude y otros clientes MCP (OAuth 2.1 con el mismo login de Google y la misma allowlist). Los agentes pueden hacer lo mismo que la web: rutinas, tareas rápidas, proyectos y subtareas, eventos, historial, pagos y avisos. La única excepción es activar el push, que exige el permiso del navegador.

Las herramientas se definen en `src/lib/mcp-tools.ts` y llaman a las server actions de `src/app/actions` mediante `runAsUser` (`src/lib/request-user.ts`), así que comparten validación y permisos. Al agregar una acción a la web, agrega también su herramienta. Los clientes ya conectados pueden necesitar actualizar el conector para ver herramientas nuevas.

## GraCe

GraCe es la asistente de voz con pantalla (ESP32-S3) del proyecto GraCo. Antes se llamaba Troko, y ese nombre sigue en el código, la base y las rutas. Lee la lista del día, anota tareas, rutinas y eventos, los marca como hechos y hace sonar los avisos.

- **Vincularla**: GraCe crea un secreto propio y muestra un código de 8 caracteres derivado de él. Al escribirlo en *Ajustes → Notificaciones*, el siguiente pedido de GraCe queda vinculada. El código vence a los 10 minutos, y en la base solo se guarda el hash del secreto. Hay una sola por cuenta.
- **`POST /api/troko`**: las órdenes de voz (`agenda`, `add`, `mark`, `move`, `mood`, `list` y `habits`) y las sesiones de su pomodoro (`focus`), en `src/lib/troko-commands.ts`. El texto que devuelve pasa por el servicio externo que maneja la conversación de GraCe: no incluyas pagos, notas ni descripciones.
- **Google Calendar**: se lee con la dirección secreta en formato iCal del calendario, que se pega en *Ajustes → Notificaciones* y se guarda en `TrokoDevice.calendarUrl`. No usa OAuth ni variables de entorno. Quien tenga esa dirección puede leer el calendario: no la registres ni la mandes al navegador (`src/lib/google-calendar.ts`).
- **`GET /api/troko/avisos`**: los avisos en espera. GraCe pregunta cada 2 minutos y confirma los que ya mostró con `?seen=`. Con `?today=1` recibe además la próxima tarea y cuántas quedan, para su pantalla de reposo, y los eventos de Google Calendar de las próximas tres horas, de los que avisa por su cuenta. Es un canal más del worker, con los mismos horarios y límites, pero sin los avisos de pagos ni el resumen semanal. Si pasa 10 minutos sin preguntar se la considera apagada.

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

- **Scheduler**: el único programador es una tarea de [cron-job.org](https://cron-job.org) que llama cada 10 minutos a `GET /api/cron/notify` con `Authorization: Bearer $CRON_SECRET`. GitHub Actions no sirve para esto: ejecutaba cada unas 6 horas un horario de 10 minutos. El workflow `.github/workflows/notify-tick.yml` queda solo para lanzar una llamada a mano (requiere los secrets `APP_URL` y `CRON_SECRET` en el repo) y envía los avisos que estén pendientes. Cada llamada evalúa todos los usuarios con ajustes guardados; la tabla `NotificationLog` evita avisos duplicados y guarda el historial.
- **Por qué no llegó un aviso**: la respuesta de cada llamada desglosa los omitidos en `skippedBy`, y el registro del servidor guarda una línea `notification skipped` por aviso y una `notification tick` con el programador que llamó (`caller`).

  | Motivo | Significado |
  | --- | --- |
  | `alreadySent` | Ya se envió antes; es lo normal en casi todas las llamadas. |
  | `snoozed` | Pospuesto y todavía no toca. |
  | `dailyCap` | Se alcanzó el máximo diario de *Ajustes → Notificaciones*. |
  | `quietHours` | Cae en el horario silencioso. |
  | `concurrentTick` | Otra llamada simultánea lo tomó primero. |
  | `noChannel` | Es de pagos o el resumen semanal, y el único canal vinculado es GraCe. |

  `usersWithoutChannel` cuenta usuarios sin Telegram ni push vinculados y sin GraCe encendida. `errors` cuenta envíos o escrituras fallidos.

- **Pagos**: un aviso a las 10:00 (hora de Buenos Aires) el día antes, el mismo día y al vencer. Solo para pagos con día de vencimiento.
- **Resumen semanal**: los domingos a las 19:00 en tu zona horaria. Ni los pagos ni el resumen cuentan para el máximo diario.
- **Mensajes al bot**: `src/lib/telegram-bot.ts` responde y `src/lib/quick-capture.ts` interpreta el día y la hora, que solo se buscan al principio o al final del texto.

Las reglas son puras y están en `src/lib/notification-logic.ts` y `src/lib/notification-digests.ts`; el envío y la deduplicación viven en `src/lib/notification-worker.ts`.
