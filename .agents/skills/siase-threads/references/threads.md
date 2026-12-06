# Referencia medida: Threads móvil (`threads.com`) y adaptación UANL

Valores extraídos directamente del DOM y CSS publicado de `https://www.threads.com/` y `https://www.threads.com/@zuck` a `390×844` (DPR 2, emulación táctil, tiempo real vía Chrome headless CDP en modos `prefers-color-scheme: dark` y `light`).

Capturas de referencia (no incluidas en el repo; tómalas de nuevo si las necesitas):

- `threads-feed-dark.png` y `threads-feed-light.png`
- `threads-profile-dark.png` y `threads-profile-light.png`

---

## 1. Tokens medidos de Threads (`--barcelona-*` / sistema)

| Concepto                              | Variable original en Threads                   | Oscuro (medido)                  | Claro (medido)                   | Token shadcn / `threads-tokens.css`  |
| ------------------------------------- | ---------------------------------------------- | -------------------------------- | -------------------------------- | ------------------------------------ |
| Fondo principal                       | `--background-primary` / `body`                | `#101010` (`rgb(16, 16, 16)`)    | `#ffffff` (`rgb(255, 255, 255)`) | `--background`                       |
| Fondo secundario / canvas             | `--background-secondary`                       | `#0a0a0a` (`rgb(10, 10, 10)`)    | `#fafafa` (`rgb(250, 250, 250)`) | `--muted` (base sutil)               |
| Superficie elevada / tarjeta          | `--barcelona-elevated-background`              | `#181818` (`rgb(24, 24, 24)`)    | `#ffffff` (`rgb(255, 255, 255)`) | `--card`                             |
| Superficie terciaria / pill           | `--barcelona-elevated-tertiary-background`     | `#262626` (`rgb(38, 38, 38)`)    | `#f5f5f5`                        | `--secondary`                        |
| Cabecera / barra inferior translúcida | `--barcelona-header-background`                | `rgba(16, 16, 16, 0.85)`         | `rgba(255, 255, 255, 0.85)`      | `--surface-bar`                      |
| Texto principal                       | `--text-primary`                               | `#f3f5f7` (`rgb(243, 245, 247)`) | `#000000` (`rgb(0, 0, 0)`)       | `--foreground`                       |
| Texto secundario (hora, metadatos)    | `--text-secondary`                             | `#777777` (`rgb(119, 119, 119)`) | `#999999` (`rgb(153, 153, 153)`) | `--muted-foreground`                 |
| Contadores e iconos de acción         | `--barcelona-charcoal-text` / `-icon`          | `#cccccc` (`rgb(204, 204, 204)`) | `#424242` (`rgb(66, 66, 66)`)    | `--action-foreground`                |
| Separador de fila / cabecera          | `border-top` / `border-bottom` medido          | `rgba(243, 245, 247, 0.15)`      | `rgba(0, 0, 0, 0.15)`            | `--border`                           |
| Contorno de columna / tarjeta         | `--barcelona-primary-column-outline`           | `#2d2d2d` (`rgb(45, 45, 45)`)    | `#d5d5d5` (`rgb(213, 213, 213)`) | `--border-strong`                    |
| Contorno de media / imagen            | `--barcelona-media-outline`                    | `rgba(243, 245, 247, 0.20)`      | `rgba(0, 0, 0, 0.15)`            | `--media-border`                     |
| Línea de hilo                         | `--barcelona-threadline`                       | `#333638` (`rgb(51, 54, 56)`)    | `#e5e5e5` (`rgb(229, 229, 229)`) | `--threadline`                       |
| Icono barra inferior activo           | `--icon-primary`                               | `#f3f5f7`                        | `#000000`                        | `--nav-icon-active`                  |
| Icono barra inferior inactivo         | `--barcelona-navigation-icon`                  | `#4d4d4d` (`rgb(77, 77, 77)`)    | `#b8b8b8` (`rgb(184, 184, 184)`) | `--nav-icon-inactive`                |
| Píldora central de barra inferior     | `--barcelona-navigation-item-hover-background` | `rgba(255, 255, 255, 0.08)`      | `rgba(0, 0, 0, 0.04)`            | `--nav-pill-bg`                      |
| Hover / estado presionado             | `--barcelona-hovered-background`               | `rgba(255, 255, 255, 0.04)`      | `rgba(0, 0, 0, 0.04)`            | `--accent`                           |
| Botón primario (píldora CTA)          | `--barcelona-primary-button-background`        | `#ffffff` (texto `#000000`)      | `#000000` (texto `#ffffff`)      | `--primary` / `--primary-foreground` |
| Enlace (Threads)                      | `--barcelona-link-text`                        | `rgb(24, 163, 254)`              | `rgb(0, 149, 246)`               | Reemplazado por acento UANL          |
| Error / alerta                        | `--barcelona-error-text`                       | `#ff3040` (`rgb(255, 48, 64)`)   | `#ff3040` (`rgb(255, 48, 64)`)   | `--destructive`                      |
| Éxito                                 | `--barcelona-success-icon`                     | `#20c584`                        | `#20c584`                        | `--success`                          |
| Skeleton / carga                      | `--barcelona-secondary-text-loading`           | `rgba(119, 119, 119, 0.25)`      | `rgba(153, 153, 153, 0.25)`      | `--skeleton`                         |

> Nota sobre contraste en modo claro: Threads usa `#999999` para metadatos secundarios sobre blanco (~2.85:1). Para SIASE mantenemos la fidelidad visual en metadatos decorativos/tiempos (`#737373` en claro = 4.74:1 AA y `#8a8a8a` en oscuro = 5.4:1 AA) o `#777777` en oscuro (4.3:1 sobre `#101010`), garantizando legibilidad real en trámites académicos.

---

## 2. Capa de marca UANL (acentos sobre neutralidad de Threads)

El lienzo (`#101010` / `#ffffff`) y la tipografía (`#f3f5f7` / `#000000`) se mantienen 100 % neutros. El azul y dorado institucionales de la UANL entran **solo** como acentos funcionales (enlaces, etiquetas de dependencia, estados importantes/fechas límite, anillo de foco y distintivo activo):

| Token UANL           | Oscuro (`#101010`)           | Claro (`#ffffff`)           | Uso permitido                                                              |
| -------------------- | ---------------------------- | --------------------------- | -------------------------------------------------------------------------- |
| `--uanl-blue`        | `#5ba3ff` (contraste 7.5:1)  | `#004b8d` (contraste 8.8:1) | Enlaces, «ver más», etiquetas de dependencia (Escolar, DGPPE, AFI), foco   |
| `--uanl-blue-soft`   | `rgba(91, 163, 255, 0.14)`   | `rgba(0, 75, 141, 0.09)`    | Fondo de chips de dependencia / badges informativos                        |
| `--uanl-blue-border` | `rgba(91, 163, 255, 0.30)`   | `rgba(0, 75, 141, 0.22)`    | Contorno sutil de badges azules                                            |
| `--uanl-gold`        | `#f5c43d` (contraste 11.4:1) | `#8f6500` (contraste 5.2:1) | Etiqueta «Fecha límite», avisos de Tesorería/pagos, indicadores destacados |
| `--uanl-gold-soft`   | `rgba(245, 196, 61, 0.14)`   | `rgba(212, 160, 0, 0.13)`   | Fondo de badges dorados («Fecha límite», «Tesorería»)                      |
| `--uanl-gold-border` | `rgba(245, 196, 61, 0.32)`   | `rgba(143, 101, 0, 0.26)`   | Contorno sutil de badges dorados                                           |
| `--ring`             | `#5ba3ff`                    | `#004b8d`                   | Anillo `:focus-visible` (compatible con shadcn/ui)                         |

**Regla de no suplantación:** nunca usar el escudo de la UANL, la flama oficial ni textos como «App Oficial UANL». El monograma superior debe ser un símbolo neutro de la extensión (p. ej. un glifo geométrico abstracto de «S» o retícula universitaria de trazo 1.8 px) sin logotipo de Threads ni emblemas oficiales.

---

## 3. Tipografía medida

- **Familia (`--font-family-system`):** `system-ui, -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif` (cero descargas externas; en iOS Safari renderiza SF Pro nativo).
- **Monoespaciada (`--font-family-mono`):** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` (útil para matrícula y claves de materia con `font-variant-numeric: tabular-nums`).

| Rol                                   | Tamaño | Interlineado      | Peso                            | Color (oscuro / claro)                    |
| ------------------------------------- | ------ | ----------------- | ------------------------------- | ----------------------------------------- |
| Nombre en perfil (`h1`)               | `24px` | `30px`–`33.6px`   | `700`                           | `#f3f5f7` / `#000000`                     |
| Título de vista / sección             | `18px` | `24px`            | `700`                           | `#f3f5f7` / `#000000`                     |
| Autor de publicación / título de fila | `15px` | `21px`            | `600`                           | `#f3f5f7` / `#000000`                     |
| Cuerpo de publicación / bio           | `15px` | `21px`            | `400`                           | `#f3f5f7` / `#000000`                     |
| Hora / subtítulo / cifras perfil      | `15px` | `21px`            | `400`                           | `#777777` / `#737373` (`#999` en Threads) |
| Pestaña de perfil / botón CTA         | `15px` | `21px`            | `600`                           | `#f3f5f7` / `#000000`                     |
| Etiqueta / chip / contador de acción  | `13px` | `18px` (`18.2px`) | `600` (chip) / `400` (contador) | `#cccccc` / `#424242`                     |
| Microetiqueta de categoría            | `12px` | `16px`            | `600`                           | `#777777` / `#737373`                     |

---

## 4. Anatomía medida por componente (viewport 390×844)

### 4.1 Cabecera superior mínima

- **Altura (modo mínimo / sesión activa):** `--barcelona-mobile-header-height: 60px` (`height: calc(60px + env(safe-area-inset-top))`). _(Nota: en Threads sin sesión aparece una variante de 2 filas de `102px`–`103px` con botones «Log in» + «Open app»; para SIASE usamos siempre la barra mínima de `60px` estilo sesión activa / píldora a la derecha.)_
- **Fondo y desenfoque:** `rgba(16, 16, 16, 0.85)` / `rgba(255, 255, 255, 0.85)`, `backdrop-filter: blur(28.5px)`, `border-bottom: 1px solid var(--border)` (sutil o visible al desplazar).
- **Distribución (3 zonas):** izquierda (espaciador o botón «Volver» de `44×44 px`), centro (monograma neutro de `28–32 px`), derecha (acción principal en píldora: `height: 34px` con área táctil `44px`, `padding: 0 16px`, `border-radius: 9999px`, fondo `#ffffff` texto `#000000` en oscuro / fondo `#000000` texto `#ffffff` en claro, `14–15px` peso `600`).

### 4.2 Publicación del feed (Aviso de SIASE)

- **Contenedor:** ancho completo (`100%`, `max-width: 640px` centrado en pantallas amplias), `padding: 12px` (`--barcelona-post-horizontal-padding: 12px`), separador superior `border-top: 1px solid var(--border)` de ancho completo (sin margen lateral).
- **Retícula de 2 columnas:**
  - Columna izquierda (avatar): `36px` de ancho + `12px` de separación = `48px` (`--barcelona-threadline-column-width: 48px`). El contenido textual siempre arranca en `x = 60px` (`12px + 36px + 12px`).
  - Avatar: `36×36 px`, `border-radius: 9999px`, desplazamiento superior `+4px` respecto al texto del autor (`margin-top: 4px`), borde sutil `1px solid var(--media-border)`.
  - Columna derecha (`1fr`, `min-width: 0`): ancho útil `318px` a `390px`.
- **Fila de autor:** `display: flex; align-items: center; gap: 6px;` — nombre de dependencia (`15px/21px`, `600`), fecha relativa (`15px/21px`, `400`, `--muted-foreground`), badge opcional («Importante» / «Fecha límite») y botón `•••` alineado a la derecha (`margin-left: auto`, icono `20×20 px`, caja táctil `44×44 px` con margen negativo para no inflar la altura de línea).
- **Cuerpo:** `margin-top: 3px`, `15px/21px`, truncado a 3 líneas (`-webkit-line-clamp: 3`) con botón «Ver más» en `--uanl-blue`.
- **Tarjeta de adjunto / imagen:** `margin-top: 8px`, `border-radius: 8px`, `border: 1px solid var(--media-border)`, `overflow: hidden`.
- **Fila de acciones:** `margin-top: 4px`, desplazada `-10px` a la izquierda para alinear el borde visual del primer icono con `x = 60px` (igual que el `rect.x = 48` con icono en `x = 60` medido en Threads). Cada botón mide mínimo `44×44 px` táctiles (altura visual compacta, icono `20×20 px` con `stroke-width: 1.75`, `gap: 5px`, etiqueta/conteo `13px` color `--action-foreground`).

### 4.3 Perfil (estilo `@zuck` adaptado al alumno)

- **Padding horizontal:** `12px` (móvil), `padding-top: 16px`.
- **Encabezado (grid `1fr auto`, `gap: 12px`):**
  - Izquierda: `h1` nombre completo (`24px/30px`, peso `700`), debajo matrícula + carrera (`15px/21px`, peso `400`).
  - Derecha: foto circular `64×64 px` (`border-radius: 9999px`, `border: 1px solid var(--media-border)`).
- **Bloque secundario (`margin-top: 12px`):** plan de estudios y facultad (`15px/21px`).
- **Chips / etiquetas (`margin-top: 12px`, `gap: 8px`):** altura `32px`, `border-radius: 9999px`, `border: 1px solid var(--border)`, `padding: 0 12px`, `13px` peso `600`.
- **Fila de cifras (`margin-top: 14px`):** `15px/21px` en `--muted-foreground` con valores destacados (`Semestre · Promedio · Créditos`) en `tabular-nums`, sin inventar datos ausentes.
- **Acciones duales (`margin-top: 16px`, grid `1fr 1fr`, `gap: 10px`):** botones de `height: 36px` (área táctil `44px`), `border-radius: 10px`, `15px` peso `600` (primario relleno + secundario con borde `1px solid var(--border)`).
- **Pestañas de perfil (`margin-top: 12px`):** altura `44px`, columnas iguales, `15px` peso `600`, activa con texto `--foreground` e indicador inferior `1.5px` sólido `--foreground`; inactivas en `--muted-foreground` sobre separador `1px solid var(--border)`.

### 4.4 Barra inferior de 5 pestañas

- **Posición:** `position: fixed; bottom: 0; left: 0; right: 0; z-index: 40;`.
- **Altura:** `50px` de zona de iconos + `padding-bottom: env(safe-area-inset-bottom, 0px)` (`min-height: 50px`, ~`68px`–`84px` en iPhone con home indicator).
- **Fondo:** `var(--surface-bar)` (`rgba(16,16,16,0.85)` / `rgba(255,255,255,0.85)`), `backdrop-filter: blur(28.5px)`, `border-top: 1px solid var(--border)` sutil.
- **5 columnas iguales (`grid-template-columns: repeat(5, 1fr)`):** a `390px` cada columna mide `78×50 px` (cumple holgadamente el mínimo táctil de `44×44 px`).
- **Iconos:** `24×24 px`, `stroke-width: 1.85` (inactivo `#4d4d4d` / `#b8b8b8`; activo `#f3f5f7` / `#000000`).
- **Acción central (pestaña 3: Horario):** envuelta en una píldora gris de `60×38 px` (`border-radius: 10px`, fondo `var(--nav-pill-bg)` = `rgba(255,255,255,0.08)` en oscuro / `rgba(0,0,0,0.045)` en claro), replicando exactamente el botón central en píldora de Threads.
