---
name: siase-threads
description: Reestiliza SIASE (portal de alumnos de la UANL en deimos.dgi.uanl.mx) en móvil desde una extensión de navegador/Safari con el lenguaje visual de Threads móvil adaptado a la UANL: lienzo neutro (#101010 oscuro / #ffffff claro), separadores finos de ancho completo, feed de avisos con acciones reales, perfil tipo Threads, menú de trámites agrupado con buscador, barra inferior de 5 pestañas con píldora central y montaje aislado en Shadow DOM sin peticiones externas. Úsala al rediseñar vistas móviles de SIASE, adaptar la extensión a iOS Safari o acoplar bloques de shadcn/ui sobre el dashboard.
---

# SIASE Móvil — Lenguaje Threads adaptado a la UANL (`siase-threads`)

Aplica esta skill para construir o adaptar la interfaz estilo Threads de SIASE dentro de esta extensión (o de su build como Safari Web Extension).

Antes de cambiar colores, medidas o selectores, consulta las fuentes de verdad:

- Tokens medidos en `threads.com` (oscuro/claro) y acentos UANL: [references/threads.md](references/threads.md)
- Mapa verificado de marcos (`top`, `left`, `center`), selectores y reglas de sesión de SIASE: [references/siase-dom.md](references/siase-dom.md)
- Implementación real en el repo (úsala como base, no la dupliques):
  - Tokens y estilos del Shadow Root: `src/content/styles/threads-tokens.css` y `src/content/styles/threads-app.css`
  - Montaje en el frame `center` (`#siase-threads-root`): `src/content/center-ui.ts`
  - Vistas React: `src/components/threads/` (`SiaseThreadsApp.tsx`, `NoticeFeed.tsx`, `ProceduresView.tsx`, `ProfileView.tsx`, `ScheduleView.tsx`, `SiaseNavDrawer.tsx`)
  - Primitivas (skeleton, error, separador): `src/components/ui/primitives.tsx`; bloques del dashboard: `src/components/dashboard/`
  - Adaptador DOM de SIASE → datos de la UI: `src/utils/threads-adapter.ts` (pruebas en `src/tests/threads-*.test.ts`)
  - Iconos: `lucide-react` empaquetado en el build (sin CDN)

---

## Cuándo usar esta skill

- Al reestilizar SIASE para pantallas móviles (`360–430 px`, especialmente Safari en iOS).
- Al portar o extender content scripts de la extensión sobre `https://deimos.dgi.uanl.mx/*` usando Shadow DOM.
- Al diseñar nuevas vistas (avisos, trámites, horario, perfil, estados) que deban compartir tokens compatibles con `shadcn/ui` para integrar bloques de `ui.shadcn.com/blocks` en el dashboard principal.

---

## Anatomía obligatoria (7 componentes + hueco de dashboard)

Conserva exactamente estas proporciones, ritmo y orden; son lo que le da la calma editorial de Threads móvil:

1. **Cabecera superior mínima (`60 px + safe-area-inset-top`)**: fija arriba con fondo translúcido (`rgba(16,16,16,0.85)` oscuro / `rgba(255,255,255,0.85)` claro) y `backdrop-filter: blur(28.5px)`. Izquierda: botón «Volver» en subvistas; centro: monograma geométrico neutro de `30 px` (o título de sección); derecha: acción principal en píldora de `34 px` de alto (blanco sobre oscuro, negro sobre claro, objetivo táctil expandido a `44 px`). La línea inferior aparece al desplazarse.
2. **Perfil del alumno (estilo perfil de Threads)**: padding horizontal `12 px`; arriba a la izquierda `h1` nombre completo (`24/30 px`, peso `700`) y matrícula (`15/21 px`, `tabular-nums`); arriba a la derecha foto circular `64×64 px` con borde fino (`--media-border`) o iniciales si SIASE no devuelve foto. Debajo: carrera, chips de plan/facultad/estatus (`32 px` de alto, radio píldora), fila de cifras académicas (**semestre · promedio · créditos**) **solo cuando SIASE las exponga** (nunca inventes datos), dos botones de acción (`height ≥ 44 px`, radio `10 px`) y barra de pestañas con indicador inferior de `1.5 px`.
3. **Aviso como publicación**: retícula de 2 columnas (`36 px` avatar + `12 px` separación = `48 px` de canal izquierdo; texto inicia en `x = 60 px`), separador superior `1 px` de ancho completo (`--border`). El «autor» es la dependencia (**Departamento Escolar**, **Tesorería**, **DGPPE**, **AFI**, **English UANL**) en `15/21 px` peso `600`, seguido de la fecha a `6 px` en secundario y botón `•••` a la derecha (`44×44 px`). Etiquetas inline opcionales: **Importante** (azul UANL) y **Fecha límite** (dorado UANL). Cuerpo en `15/21 px` truncado a 3 líneas con «Ver más». Imágenes o adjuntos en tarjeta con radio `8 px` y borde `1 px solid var(--media-border)`. **Fila de acciones únicamente con acciones reales: Abrir, Guardar, Compartir** (nunca likes, reposts ni contadores falsos).
4. **Feed de avisos**: sustituye la presentación del carrusel central de `maincenter.htm` (`#container`, `#slider`) manteniendo los enlaces y `iframe#aviso` nativos en el DOM original.
5. **Menú de trámites**: sustituye la lista azul de `mainleftdin01.htm` (`ul.menu.collapsible li a[href]`) con un **buscador fijo arriba** y las ~15+ opciones agrupadas en 5 secciones fijas: **Académico**, **Inscripción**, **Becas**, **Pagos**, **Perfil**. Cada fila mide `≥ 54 px` de alto con icono de `36×36 px`, título (`15 px`, peso `600`), subtítulo opcional y chevrón. Preserva `target="center"`, `target="_new"` (Becas) y `target="_top"` (Prácticas/Voluntariado).
6. **Barra inferior de 5 pestañas (`50 px + env(safe-area-inset-bottom)`)**: fija abajo, translúcida con `blur(28.5px)`, 5 columnas iguales: **Inicio**, **Buscar/Trámites**, acción central **Horario** dentro de píldora gris (`60×38 px`, radio `10 px`, `--nav-pill-bg`), **Avisos** y **Perfil**. Iconos `24×24 px`; activo en `--nav-icon-active` (`#f3f5f7` / `#000`), inactivos en `--nav-icon-inactive` (`#4d4d4d` / `#b8b8b8`).
7. **Estados vacío, de carga (skeletons) y de error**: skeletons que respetan la retícula de avatar `36 px` + líneas + tarjeta `8 px`; estado vacío sereno con acción de salida; estado de error con acento `--destructive` y botón «Reintentar» (útil cuando expira la sesión de SIASE).
8. **Hueco documentado del dashboard principal (`[data-slot="dashboard-blocks"]`)**: espacio reservado en la parte superior de Inicio (o pestaña Dashboard en Perfil) para montar posteriormente bloques de `ui.shadcn.com/blocks`. Todos los tokens de `threads-tokens.css` usan nombres compatibles con shadcn (`--background`, `--foreground`, `--card`, `--card-foreground`, `--muted`, `--muted-foreground`, `--primary`, `--primary-foreground`, `--secondary`, `--accent`, `--border`, `--input`, `--ring`, `--destructive`, `--radius`).

---

## Reglas de adaptación a la UANL (no clonar Threads)

- **Qué copiar de Threads:** estructura de columna, ritmo de separadores `1 px` de ancho completo, proporciones (`12 px` padding, avatar `36 px`, cuerpo `15/21 px`, media radio `8 px`), barra inferior de 5 iconos con píldora central y neutralidad estricta del lienzo (`#101010` oscuro / `#ffffff` claro).
- **Qué NO copiar nunca:** el logotipo de Threads, el nombre «Threads», iconos propietarios ni interacciones sociales artificiales (corazones, comentarios, reposts o conteos falsos).
- **Iconos locales:** usa `lucide-react` (trazo uniforme, `viewBox="0 0 24 24"`), empaquetado localmente sin CDN.
- **Capa de marca UANL:** azul (`--uanl-blue`: `#5ba3ff` oscuro / `#004b8d` claro) y dorado (`--uanl-gold`: `#f5c43d` oscuro / `#8f6500` claro) **solo** en enlaces, «Ver más», badges de dependencia/prioridad, foco y estados activos. **Nunca** tiñas el fondo completo de azul o dorado.
- **No suplantación:** nunca uses el escudo oficial de la UANL, la flama institucional ni textos que hagan parecer la extensión un producto oficial de la universidad.
- **Tema automático:** sigue `prefers-color-scheme: dark | light` por defecto (`[data-theme]` solo como override opcional de pruebas).

---

## Restricciones de la extensión y privacidad

1. **Multiframe obligatorio:** SIASE corre en `<frameset>` (`default.htm` → `top`, `left`, `center`). Todo content script que lea o mejore marcos interiores debe declarar `"all_frames": true` en `manifest.json`.
2. **Aislamiento en Shadow DOM:** monta la interfaz en un único host (`#siase-threads-root`) con `attachShadow({ mode: 'open' })` e inyecta `tokens.css` + `components.css` dentro del Shadow Root. Nunca confíes en estilos globales sobre el DOM heredado.
3. **Delegación nativa:** nunca reconstruyas URLs WebSpeed a mano ni elimines nodos nativos necesarios (`a[href]`, `form[name="mi_forma"]`, `iframe#aviso`, `.ui-dialog`). Lee los datos en memoria y delega clics/targets mediante `src/utils/threads-adapter.ts`.
4. **Privacidad y cero red externa:** los datos del alumno nunca salen del navegador. No leas ni persistas `HTMLpassword`, `custNum`, `HTMLTrund` ni `HTMLResill`. Cero Google Fonts, cero CDN de iconos, cero analítica.
5. **Táctil y accesibilidad móvil:** objetivos interactivos `≥ 44×44 px`, `viewport-fit=cover` + `env(safe-area-inset-bottom)`, cero desbordamiento horizontal entre `360 px` y `430 px`, y respeto total a `@media (prefers-reduced-motion: reduce)`.

---

## Lista de verificación antes de entregar

Corre `npm test` y `npm run build`, carga `dist/` como extensión descomprimida y abre SIASE a `390×844` (prueba también `360 px` y `430 px`) en modo oscuro y claro:

- [ ] Fondo `#101010` / `#ffffff`, texto `#f3f5f7` / `#000000`, separadores `1 px` de ancho completo y tipografía `15/21 px` coinciden con [references/threads.md](references/threads.md).
- [ ] Avatar de feed mide `36×36 px` (texto en `x = 60 px`), avatar de perfil `64×64 px`, tarjetas de media tienen radio `8 px` y borde `1 px`.
- [ ] Barra inferior de 5 pestañas mantiene el botón central (Horario) en píldora gris y añade `env(safe-area-inset-bottom)`.
- [ ] Todos los avisos muestran acciones reales (Abrir, Guardar, Compartir) sin likes falsos; el menú de trámites agrupa las 5 categorías y filtra al escribir.
- [ ] El hueco `[data-slot="dashboard-blocks"]` está presente y los tokens CSS coinciden con los nombres de `shadcn/ui`.
- [ ] Todos los controles interactivos cumplen `≥ 44 px`, `scrollWidth <= innerWidth` en `360–430 px`, cero peticiones externas en Network y cero datos personales reales en fixtures o capturas.
- [ ] La inyección sobre un fixture anonimizado de SIASE (`src/tests/fixtures/`) monta el Shadow Root, extrae alumno/trámites/avisos sin romper los enlaces nativos y no lee campos ocultos de contraseña.
