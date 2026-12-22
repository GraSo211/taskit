# Taskit — sistema visual

## Idea de marca

**Un paso cada día.** Taskit es un espacio personal para ordenar lo que importa sin convertir la productividad en otra fuente de presión. La interfaz debe sentirse serena, humana y útil: primero el siguiente paso; después, una perspectiva clara del camino.

La identidad combina un fondo de tinta verdosa con superficies de grafito, una luz cálida de arcilla y una nota fría de salvia. No usamos negro absoluto como lienzo ni el violeta heredado como acento. Los bordes se descubren al acercarse, las sombras son amplias y suaves, y el espacio en blanco hace parte del ritmo de la interfaz.

### Voz

- Cercana, clara y sin prisa. Usa español de España.
- Anima a retomar, no a compensar: “Puedes volver a empezar”, no “No pierdas tu racha”.
- Prefiere acciones concretas y pequeñas a promesas de productividad.

## Colores

Los valores fuente viven en `src/app/globals.css` como propiedades custom de `:root`. Conserva estos nombres al ampliar el sistema.

| Token | Valor | Uso |
| --- | --- | --- |
| `--canvas` | `#111613` | Fondo principal de la aplicación |
| `--canvas-raised` | `#161D19` | Navegación, capas sobre el fondo |
| `--surface` | `#1B241F` | Tarjetas y controles |
| `--surface-raised` | `#222D27` | Superficie elevada y estados activos |
| `--line` | `#303C35` | Bordes discretos y separadores |
| `--line-strong` | `#45534B` | Bordes de controles y gráficos |
| `--text-primary` | `#F2EFE6` | Texto principal, marfil cálido |
| `--text-secondary` | `#C3CBC3` | Texto de apoyo |
| `--text-muted` | `#9BA79E` | Etiquetas, fechas y texto secundario |
| `--accent` | `#D9A36C` | Arcilla cálida para acciones primarias |
| `--accent-soft` | `#EDC59D` | Acento, foco y detalles sobre superficies |
| `--accent-deep` | `#A96F46` | Acento oscuro para variaciones puntuales |
| `--secondary` | `#8FBAB1` | Salvia fría para estado y equilibrio |
| `--warm` | `#E8BD82` | Avisos suaves y estado pendiente |
| `--danger` | `#ED8D7E` | Errores y acciones destructivas |

El botón cálido lleva texto oscuro para conservar contraste. No pongas texto pequeño sobre gradientes o sobre el brillo de Aurora. Usa los colores de estado junto con etiquetas, iconos o formas: el color nunca es la única señal.

## Tipografía

- **Titulares:** Instrument Serif (`next/font/google`, variable `--font-instrument-serif`). Su forma editorial aporta humanidad y pausa sin competir con la interfaz.
- **Interfaz y lectura:** Geist (`--font-geist-sans`), de trazos sobrios y alta legibilidad en controles y tamaños pequeños.
- **Fallbacks:** `Georgia, serif` para titulares y `ui-sans-serif, system-ui, sans-serif` para interfaz. `next/font` sirve las fuentes localmente y `display: swap` evita dejar el contenido en blanco mientras cargan.

Escala orientativa:

| Uso | Tamaño |
| --- | --- |
| Hero | `clamp(4rem, 8vw, 8rem)` |
| Título de página | `clamp(2.8rem, 8vw, 5rem)` |
| Título de sección | `clamp(2.8rem, 6vw, 5rem)` |
| Título de tarjeta | `1.6rem–1.9rem` |
| Cuerpo | `0.9rem–1.125rem`, interlineado `1.65–1.8` |
| Etiqueta | `0.68rem–0.75rem`, mayúsculas espaciadas con moderación |

Usa `text-wrap: balance` en titulares, `overflow-wrap: anywhere` en títulos generados por usuarios y números tabulares cuando se comparen métricas.

## Espacio y forma

Mantén una escala de espaciado de 4 px (`0.25rem`) y prioriza múltiplos de 8 para bloques principales. El contenido editorial usa un ancho máximo aproximado de 76–80 rem; las vistas de aplicación pueden llegar a 78 rem. En móvil, deja un margen lateral de al menos 1 rem y evita el scroll horizontal de página.

| Token | Valor | Uso |
| --- | --- | --- |
| `--radius-sm` | `0.75rem` | Botones, inputs y elementos compactos |
| `--radius-md` | `1.25rem` | Tarjetas |
| `--radius-lg` | `1.75rem` | Paneles y marcos |
| `--radius-pill` | `999px` | Botones y chips |

Los controles interactivos deben tener al menos 44 px de área de interacción. Deja que los diseños fluyan en móvil; no escondas contenido tras cabeceras fijas ni fuerces una columna de tarjetas diminutas.

## Superficies y elevación

1. **Lienzo:** `--canvas`, con variación sutil, nunca negro puro.
2. **Superficie:** `--surface` o `--canvas-raised`, un borde de `--line` y sin sombra por defecto.
3. **Elevada:** `--surface-raised` y `--shadow-card` cuando la jerarquía lo requiera.
4. **Capa flotante:** sombra suave amplia y borde visible; reserva la transparencia para un matiz, no para fondos detrás de texto.

Usa grano o resplandor solo como atmósfera decorativa. Si el efecto falla, el contenido debe seguir completo y legible.

## Movimiento

- Usa el scroll nativo. No añadas scroll suavizado (Lenis u otro): se desincroniza cuando el contenido cambia tras `router.refresh()` y rompe el final de la página.
- GSAP y ScrollTrigger son para entradas breves y discretas, no para controlar el desplazamiento ni retrasar la lectura.
- No fijes secciones, no hagas scroll-jacking y no animes continuamente contenido informativo.
- Ante `prefers-reduced-motion: reduce`, usa desplazamiento nativo y muestra directamente los estados finales. Mantén cambios de color no espaciales.
- Anima preferentemente `opacity` y `transform`. El contenido tiene que ser visible si una animación o el JavaScript no cargan.
- ReactBits puede aportar un gesto puntual: SplitText en el titular, ShinyText en una etiqueta, CountUp en una métrica, SpotlightCard en beneficios, Magnet solo en la acción principal, Aurora como fondo decorativo y AnimatedContent en entradas de sección.

## Componentes

- **Marca:** símbolo geométrico cálido y wordmark Taskit, siempre como enlace con destino claro.
- **Acción primaria:** fondo `--accent`, texto oscuro, forma de píldora, estado de foco visible y una etiqueta de acción explícita.
- **Acción secundaria:** enlace o botón sin relleno, en `--text-secondary`, con un área de interacción cómoda.
- **Tarjetas:** borde de un píxel de bajo contraste, relleno amplio y elevación contenida. El efecto de foco Spotlight no reemplaza el foco de teclado.
- **Navegación de app:** lateral persistente en escritorio; en móvil, barra inferior con las cuatro secciones diarias y “Más”, que abre el resto. Indica la sección actual con `aria-current="page"`.
- **Autenticación:** una sola tarea principal, contexto breve, proveedor explícito y errores anunciados con `role="alert"`.
- **Datos y estados:** combina tono, texto y forma. Mantén los controles y las etiquetas comprensibles sin depender de hover.

## Estructura y accesibilidad

- Un solo `<main>` por vista; usa `<nav>` con nombres distintos si hay más de una región de navegación.
- Conserva una jerarquía de encabezados clara y un único `<h1>` por página.
- Usa enlaces para navegar y botones para acciones. Conserva indicadores `:focus-visible` con `outline`.
- Los fondos generativos y los elementos puramente decorativos deben ser `aria-hidden`; no escondas contenido esencial en canvas.
- Respeta las etiquetas visibles de formularios, relaciona ayuda y errores con sus controles, y anuncia cambios relevantes.
- Asegura reflujo sin desbordamiento desde 320 px, controles tocables y contraste suficiente en estados normal, hover, foco, deshabilitado y error.

## Haz / evita

**Haz**
- Deja aire alrededor de los titulares y agrupa los detalles relacionados.
- Usa la arcilla para una acción importante y la salvia para un segundo acento.
- Conserva visible el resultado final del contenido cuando el movimiento está reducido.
- Diseña primero la lectura y la tarea; añade el efecto solo si refuerza esa jerarquía.

**Evita**
- Reintroducir el violeta heredado como color principal, negro puro como único fondo o neón sobre negro.
- Tarjetas translúcidas apiladas, resplandores fuertes, sombras negras duras y animaciones permanentes.
- Titulares enormes que fuerzan overflow, texto secundario de bajo contraste o acciones identificadas solo por el color.
- Añadir controles, opciones o contadores de prueba que sugieran datos reales sin tenerlos.

## CSS rápido

El bloque Tailwind v4 coincide con los tokens de `globals.css`. Añade valores de producto en `:root`; registra solo los alias que deban convertirse en utilidades de Tailwind.

```css
@import "tailwindcss";

:root {
  --canvas: #111613;
  --canvas-raised: #161d19;
  --surface: #1b241f;
  --surface-raised: #222d27;
  --line: #303c35;
  --text-primary: #f2efe6;
  --text-secondary: #c3cbc3;
  --text-muted: #9ba79e;
  --accent: #d9a36c;
  --accent-soft: #edc59d;
  --secondary: #8fbab1;
  --warm: #e8bd82;
  --danger: #ed8d7e;
}

@theme inline {
  --color-background: var(--canvas);
  --color-foreground: var(--text-primary);
  --color-canvas: var(--canvas);
  --color-surface: var(--surface);
  --color-line: var(--line);
  --color-accent: var(--accent);
  --color-secondary: var(--secondary);
  --color-warm: var(--warm);
  --font-sans: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
  --font-display: var(--font-instrument-serif), Georgia, serif;
  --radius-control: 0.75rem;
  --radius-card: 1.25rem;
  --radius-panel: 1.75rem;
}
```

### Compatibilidad temporal con vistas anteriores

Fase A no migra el contenido de dashboard, daily, weekly, events ni history. Se conservan sus selectores `.task-card`, `.event-*`, `.daily-*`, `.chart-*`, `.task-tree-*`, `.subtask-*`, `.iris-button`, `.display-type` y `.paper-grain`; sus colores compartidos se han enlazado a los tokens cuando era seguro. Los colores literales en utilidades Tailwind de componentes de contenido que no se podían tocar siguen pendientes de Fase B. Los selectores de distribución, gráficos, eventos, diálogos y árbol siguen siendo el puente deliberado para las vistas antiguas. No crees un segundo sistema nuevo con esos nombres: cuando Fase B migre una vista, elimina sus reglas heredadas que ya no use.
