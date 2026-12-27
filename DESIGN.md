# Taskit: sistema visual

## Idea

**Un paso cada día.** Taskit se parece a las cosas de papel que uno tiene a mano: un calendario en la pared, un corcho con notas, una agenda de espiral, un temporizador de cocina, carpetas, una tarjeta de sellos, un recibo. Cada pantalla toma un objeto y lo usa de verdad. Hoy tiene un paisaje que cambia con la hora y crece con lo que se completa.

Los objetos van donde aportan. Las listas, los formularios y los ajustes siguen siendo tarjetas sencillas.

### Voz

- Cercana, clara y sin prisa. Frases cortas, de tú.
- Anima a retomar, no a compensar. La racha se muestra cuando existe y nunca se reprocha perderla; el nivel no baja.
- Un botón dice lo que hace: «Clavar nota», «Empezar», «Pasar a tarea».

## Color

Los valores viven en `src/app/theme.css`. Dos atributos de `<html>` deciden todo:

- `data-mode`: `light` o `dark`. En «Según la hora» es claro de 7 a 19.
- `data-palette`: `carmesi` (por defecto), `brasa`, `sakura`, `real`, `oceano`, `neon` o `mono`.

La elección se guarda en el dispositivo (`taskit-look`, ver `src/lib/appearance.ts`) y un script del layout la aplica antes de pintar. La tecla **T** pasa a la paleta siguiente.

| Token | Uso |
| --- | --- |
| `--canvas`, `--canvas-raised` | Fondo de la página y de la navegación, con un toque del acento |
| `--surface`, `--surface-raised` | Tarjetas y controles |
| `--text-primary`, `--text-secondary`, `--text-muted` | Texto |
| `--accent` con `--accent-ink` | Relleno de la acción principal y el texto que va encima |
| `--accent-soft` | Acento como texto o icono, y foco |
| `--warm`, `--danger`, `--success`, `--teal` | Estados, siempre con un texto o una forma al lado |
| `--paper*`, `--cork*`, `--note-*` | Los objetos: hojas, corcho y papelitos |

Una paleta nueva define `--accent`, `--accent-soft`, `--accent-deep` y `--accent-ink` para los dos modos, y se añade a `PALETTES`. Todo texto llega a 4,5:1 sobre las cuatro superficies. No escribas colores literales en los componentes: rompen los temas. La excepción son los paisajes, que tienen su propia luz.

## Tipografía

- `--font-display` (Gabarito): títulos, números grandes y nombres de rutinas.
- `--font-sans` (Figtree): el resto.
- `--font-hand` (Caveat): solo lo que estaría escrito a mano, es decir, notas, calendario y agenda. A 17 px o más.

Sin etiquetas en mayúsculas espaciadas encima de los títulos.

## Forma y espacio

Escala de 4 px. Radios: `--radius-sm` para controles, `--radius-md` para tarjetas interiores, `--radius-lg` para tarjetas y paisajes, y píldora para botones. El papel tiene esquinas casi rectas. Una tarjeta se separa del fondo con `--shadow-card`, sin borde.

## Movimiento

- Solo `transform` y `opacity`, y siempre como respuesta a algo: completar, arrancar la hoja, girar la perilla. El confeti cae una vez, al terminar el día.
- Un contenedor de diálogos no conserva `transform` al terminar su animación: encerraría a los que usan `position: fixed`.
- Lo único continuo es el vaivén lento del paisaje.
- Con `prefers-reduced-motion: reduce` se muestra el estado final.
- El contenido se ve aunque una animación no llegue a empezar.

## Accesibilidad

- Un `<main>` y un `<h1>` por vista; `aria-current="page"` en la navegación.
- Los paisajes y los adornos son `aria-hidden`, y lo que cuentan está escrito al lado.
- Una cuadrícula de días es una sola parada de tabulación y se recorre con las flechas (`src/components/day-grid.ts`).
- Lo que se arrastra también se puede hacer con un control: «Mover» en el calendario y en la semana, las flechas en la perilla.
- Áreas táctiles de 44 px en las acciones y 24 px como mínimo en lo secundario. Sin desborde desde 320 px.

## Dónde está cada cosa

| Pieza | Archivos |
| --- | --- |
| Temas y panel de apariencia | `src/app/theme.css`, `src/components/appearance/` |
| Paisajes | `src/components/scene/` |
| Hoy | `src/components/today/`, `hoy.css` |
| Calendario, notas, enfoque | `src/app/calendar/`, `src/app/notas/`, `src/app/enfoque/` |
| Semana | `src/components/week/` |
| Rutinas (racha y doce semanas) | `src/components/routines/`, `src/components/CompletionCharts.tsx` |
| Proyectos (carpetas) y su árbol de tareas | `src/app/projects/`, `src/components/TaskTree*.tsx` |
| Eventos (tarjeta de sellos) | `src/components/EventCard.tsx`, `EventGrid.tsx`, `events.css` |
| Pagos (recibo) | `src/app/pagos/` |
| Buscador | `src/components/search/`, `src/lib/search-logic.ts` |
| Menú «···» de una fila | `src/components/MoreMenu.tsx` |
| Portada | `src/app/inicio/` |

`globals.css` guarda la estructura común y las clases compartidas; `views.css`, los diálogos y formularios de Proyectos, Eventos y Pagos.
