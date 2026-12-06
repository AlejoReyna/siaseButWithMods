# Mapa del DOM de SIASE y restricciones de la extensión

Documentación basada en la inspección directa de este repositorio (_Oh My SIASE_, extensión MV3) y su auditoría en vivo de `https://deimos.dgi.uanl.mx/` (`docs/siase-ui-rebuild/`).

> **Nota:** el `manifest.json` de esta extensión es Manifest V3 estándar compatible con Chrome/Brave/Firefox y convertible a Safari Web Extension mediante `xcrun safari-web-extension-converter` manteniendo `"all_frames": true`.

---

## 1. Arquitectura de la extensión actual (`manifest.json` MV3)

- **Manifest:** `manifest_version: 3`
- **Host principal:** `https://deimos.dgi.uanl.mx/*` (también declara Nexus y `www.uanl.mx`, aunque la skill `siase-threads` opera **100 % local** sobre `deimos.dgi.uanl.mx` sin peticiones externas ni telemetría).
- **Inyección multiframe (`"all_frames": true`):** obligatoria en todos los scripts que tocan los frames interiores porque SIASE renderiza todo dentro de un `<frameset>` legado en `default.htm`.

| Script / patrón en `manifest.json`                                                                                                        | Frame SIASE             | `all_frames` | `run_at`         | Rol                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | :----------: | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `*default.htm*` (`frameset-injector.ts`)                                                                                                  | Raíz (`top === window`) |   `false`    | `document_start` | Observa el frameset raíz y la sesión                                                                               |
| `*maintop.htm*` (`top-frame.ts`)                                                                                                          | `frame[name="top"]`     |    `true`    | `document_idle`  | Identidad del alumno, módulos (Escolar, Tesorería, DGPPE, AFI, English UANL) y enlaces de cuenta/salida            |
| `*mainleftdin01.htm*` (`left-frame.ts`)                                                                                                   | `frame[name="left"]`    |    `true`    | `document_idle`  | Menú azul lateral (`ul.menu.collapsible`) y campo oculto `HTMLUsuario`                                             |
| `*maincenter.htm*` (`center-frame.ts`)                                                                                                    | `frame[name="center"]`  |    `true`    | `document_idle`  | Carrusel de «Avisos de Interés», `iframe#aviso` y avisos en diálogo                                                |
| `ecSitEst01.htm*`, `econkdx01.htm*`, `echalm01.htm*`, `econcfs01.htm*`, `edatal01.htm*`, `ecohoinsint01.htm*`, `control.p*` (`router.ts`) | `frame[name="center"]`  |    `true`    | `document_idle`  | Páginas de consulta académica (situación, kardex, horario, calificaciones, datos personales, fecha de inscripción) |
| `eselcarrera.htm*`, `ecCargaDocto01.htm*`, `esCreditoMaterias01.htm*` (`service-page.ts`)                                                 | `frame[name="center"]`  |    `true`    | `document_idle`  | Selector de carrera, carga de documentos y créditos académicos                                                     |
| `ecavpag01.htm*`, `ecBolRec-v02.htm*`, `ecBolRec-v03.htm*`, `EgenbolveranoV2.htm*` (`receipt-page.ts`)                                    | `frame[name="center"]`  |    `true`    | `document_idle`  | Recibos y boletas de pago                                                                                          |

### Patrón de aislamiento con Shadow DOM

La extensión ya incluye `src/shadow-dom/create-shadow-root.ts` (`host.attachShadow({ mode: 'open' })`). Para la interfaz móvil `siase-threads`:

1. **No destruyas los nodos nativos:** conserva los `<a href>`, `<form>`, `<input type="hidden">` y `iframe#aviso` originales de SIASE en el DOM ocultos visualmente (o accesibles bajo el toggle de «Ver SIASE original»), y delega acciones haciendo clic o navegando los `href` originales en memoria.
2. **Monta toda la UI nueva dentro de un único Shadow Root** (`#siase-threads-root` con `attachShadow({ mode: 'open' })`) inyectando `tokens.css` + `components.css` locales (vía `adoptedStyleSheets` o `<style>` inline empaquetado en el bundle). Así el CSS tabular de los años 2000 de SIASE no contamina la UI y viceversa.
3. **Viewport en móvil (Safari iOS):** SIASE no trae `<meta name="viewport">`. En el documento raíz (`default.htm`) o en el frame activo en vista única móvil, asegura `width=device-width, initial-scale=1, viewport-fit=cover` para que `env(safe-area-inset-bottom)` funcione en Safari iOS.

---

## 2. Jerarquía de marcos de SIASE

```html
<!-- /cgi-bin/wspd_cgi.sh/default.htm -->
<frameset rows="110,*">
  <frame name="top" src=".../maintop.htm" scrolling="no" noresize>
  <frameset cols="184,*">
    <frame name="left" src=".../mainleftdin01.htm" scrolling="yes" noresize>
    <frame name="center" src=".../maincenter.htm" scrolling="yes">
  </frameset>
</frameset>
```

**Reglas de oro de navegación SIASE:**

- Cada enlace en `top` y `left` lleva un paquete de parámetros WebSpeed privados en la query string. **Nunca reconstruyas URLs a mano** a partir del nombre del `.htm`; lee y delega el `anchor.href` y `anchor.target` originales (`center`, `left`, `_new`, `_top`).
- **Nunca leas ni guardes** `input[name="HTMLpassword"]`, `input[name="custNum"]`, `HTMLTrund`, `HTMLResill` ni cookies en `storage` ni consola.
- Los datos del alumno viven únicamente en memoria/sesión local del navegador. Cero analítica y cero peticiones a dominios externos.

---

## 3. Mapa de extracción: dato → marco → selector confirmado

### 3.1 Perfil del alumno

| Dato                          | Marco / Página                                                       | Selector / extracción confirmada                                                                                                                                           | Notas y fragilidad                                                                                             |
| ----------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Nombre completo               | `frame[name="top"]` (`maintop.htm`)                                  | `table.MenuLink tr:first-child span.style1` + regex `/(?:nombre\|alumno)\s*:?\s*(...)/i` sobre `document.body.innerText`                                                   | `span.style1` es presentacional; usar fallback en `tr, td, div, p` que contengan `Nombre` + `Carrera` + `Plan` |
| Carrera / Programa            | `frame[name="top"]` (`maintop.htm`)                                  | Etiqueta `Carrera:` / `Programa educativo:` en el bloque de perfil de `maintop.htm`                                                                                        | Limpiar espacios múltiples                                                                                     |
| Plan de estudios              | `frame[name="top"]` (`maintop.htm`)                                  | Etiqueta `Plan:` / `Plan de estudios:` en `maintop.htm`                                                                                                                    | Ej. `401` o `420`                                                                                              |
| Matrícula                     | `frame[name="left"]` (`mainleftdin01.htm`)                           | `input[name="HTMLUsuario"]` (`.value`) o texto visible `Matrícula:\s*([0-9]+)` en `top`/`left`                                                                             | Mantener solo en memoria/UI; nunca exfiltrar                                                                   |
| Fotografía del alumno         | `frame[name="center"]` (`ecSitEst01.htm` o `maintop.htm`)            | `#idCredencial img` (en Situación Estudiante) o `img` de alumno en `maintop.htm` si está presente                                                                          | Si no existe o falla carga, mostrar iniciales sobre círculo neutro con borde `--media-border`                  |
| Semestre y estatus            | `frame[name="center"]` (`ecSitEst01.htm`)                            | `body > center` (excluyendo `#idCredencial`), regex `Semestre:\s*(...)`, `Situación del estudiante:\s*(...)`, `Tipo de inscripción:\s*(...)`                               | Mostrar cifra solo si ya se visitó/leyó; nunca inventar                                                        |
| Promedio y créditos aprobados | `frame[name="center"]` (`econkdx01.htm` y `esCreditoMaterias01.htm`) | En Kardex: `#kdx` tabla con cabecera `Sem.` / `Materia` y resumen de promedio/créditos. En Créditos: `#ResCred`, `#Contenedor`, `#accordion` (nunca depender de `ui-id-*`) | Si aún no hay datos cargados, ocultar la cifra o mostrar «—» con enlace para consultarlo                       |

### 3.2 Avisos (Feed central)

| Dato                          | Marco / Página                            | Selector confirmado                                                                                                                                                                                      | Cómo se mapea a publicación estilo Threads                                           |
| ----------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Contenedor de avisos          | `frame[name="center"]` (`maincenter.htm`) | `#container`, `#header > h1` («Avisos de Interés»), `#slider > ul > li`                                                                                                                                  | Cada `<li>` / imagen / enlace del carrusel se transforma en una publicación del feed |
| Imagen / adjunto              | `maincenter.htm`                          | `#slider li img[src]`, `a[href]` envolvente                                                                                                                                                              | Tarjeta con `border-radius: 8px` y borde `1px solid var(--media-border)`             |
| Texto y título                | `maincenter.htm`                          | `img[alt]`, `a[title]`, `li.textContent`, o contenido del diálogo `#idMensajeEncDti` / `.ui-dialog #Instrucciones`                                                                                       | Título + cuerpo truncado a 3 líneas con «Ver más»                                    |
| Dependencia («autor»)         | Inferido del módulo / URL / texto         | Módulos reales de `maintop.htm` (`table.MenuLink a[target="left"]`): **Escolar** (Departamento Escolar), **Tesorería**, **DGPPE**, **AFI**, **English UANL**, o **DTI / Rectoría**                       | Avatar con monograma de dependencia + nombre en negrita (`600`)                      |
| Etiquetas de prioridad        | Inferido del título/diálogo               | `#idMensajeEncDti[title="Aviso Importante"]` → «Importante»; fechas límite detectadas en el texto → «Fecha límite» (acento dorado UANL)                                                                  | Badge inline junto a la fecha                                                        |
| Acciones reales               | Delegadas al `a[href]` original           | **Abrir** (dispara enlace/PDF/iframe original), **Guardar** (bookmark local en memoria/`storage.local`), **Compartir enlace** (`navigator.share` o copiar URL segura sin parámetros de sesión sensibles) | Nunca incluir likes ni contadores falsos                                             |
| Controles nativos a preservar | `maincenter.htm`                          | `#prevBtn`, `#nextBtn`, `iframe#aviso[name="aviso"]`, botón de cierre de `.ui-dialog`                                                                                                                    | Conservar en el DOM original para no romper scripts heredados                        |

### 3.3 Menú de trámites (Menú azul de `left` + módulos de `top`)

| Origen                     | Selector confirmado                                    | Reglas de extracción                                                                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opciones del menú azul     | `frame[name="left"]`: `ul.menu.collapsible li a[href]` | Filtrar `href !== '#'` y `!href.startsWith('javascript:')`. **No** restringir solo a `[target="center"]`: conservar también `_new` (Becas) y `_top` (Prácticas Profesionales, Voluntariado). Ignorar ids frágiles con espacios (`#li_Situacion estudiante UANL`). |
| Módulos superiores         | `frame[name="top"]`: `table.MenuLink a[target="left"]` | Escolar, Tesorería, DGPPE, AFI, English UANL                                                                                                                                                                                                                      |
| Enlaces de cuenta y salida | `frame[name="top"]`: `table.MenuLink a[href]`          | EXCI (`ceregexci02.htm`), Contraseña (`pass01.htm`), Clave de Seguridad (`cveseg01.htm`), Aviso de Privacidad (`avisopriv.htm`), Salir (`cerrar.htm` con `target="left"`)                                                                                         |

#### Agrupación obligatoria del menú de trámites (5 categorías)

| Categoría       | Opciones reales de SIASE (endpoints confirmados)                                                                                                                                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Académico**   | Horario (`echalm01.htm`), Calificaciones (`econcfs01.htm`), Kardex (`econkdx01.htm`), Consulta de Créditos (`esCreditoMaterias01.htm`), Consulta de Evaluación (`econeva01.htm`), Encuestas (`eenc01.htm`, `eenve01.htm`, `cemaenc01.htm`), EXCI (`ceregexci02.htm`)                                                                                                                        |
| **Inscripción** | Fecha de Inscripción (`ecohoinsint01.htm`), Inscripción (`eins01.htm`), Pre-Inscripción (`epreins01.htm`), Selector de Carrera (`eselcarrera.htm`), Formato Inscripción Rectoría (`ecinstreg01.htm`), Carga Documentos Pendientes (`ecCargaDocto01.htm`), Trámites DEyA (`eccontram03.htm`), Prácticas Profesionales (`vr_dsp_inicio_01.htm`, `_top`), Servicio Social (`essc_rgal_00.htm`) |
| **Becas**       | Solicitud de Beca (`bcreq01V2.htm`, `_new`), Carga / Seguimiento de Beca (`bcerCargaDocto05.htm`, `_new`), Resultado de Beca (`bccosobe01.htm`)                                                                                                                                                                                                                                             |
| **Pagos**       | Recibo de Servicios Académicos (`ecBolRec-v02.htm`), Recibo Interno (`ecavpag01.htm`), Intersemestral Recibo (`ecBolRec-v03.htm` / `EgenbolveranoV2.htm`), Cursos de Asesorías (`Egenbolsabatino.htm`), Boleta EXENS (`ceregexens01.htm`), Tesorería / Facturación (`gensolfac01.htm`)                                                                                                      |
| **Perfil**      | Situación Estudiante UANL (`ecSitEst01.htm`), Datos Personales (`edatal01.htm`), Subir Foto (`iaFoto01.htm`), Consulta Toma de Foto (`ecotofo01.htm`), Registro IMSS (`ecSoImssV3_01.htm`), Contraseña (`pass01.htm`), Clave de Seguridad (`cveseg01.htm`), Salir (`cerrar.htm`)                                                                                                            |

### 3.4 Horario (acción central de la barra inferior)

- **Ruta:** `/cgi-bin/wspd_cgi.sh/echalm01.htm` → `form[name="mi_forma"][method="POST"]` hacia `control.p` con `select[name="HTMLPeriodo"]` y `HTMLTrund="echalm02"`.
- **Tablas:** localizar la cuadrícula por encabezados de días (`Lunes`..`Sabado`), nunca por índice fijo de tabla. Preservar `<br>` internos (`fase / tipo`, `abreviación`, `grupo / aula`).
