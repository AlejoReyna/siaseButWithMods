# 01 · Investigación: implementaciones agénticas para Oh My SIASE

Fecha de corte: **6 de diciembre de 2026**. Las APIs de navegador y el protocolo MCP cambian rápido. Antes de implementar algo de esta lista, vuelve a revisar la fuente citada; cada sección indica qué verificar.

## 0. Punto de partida (estado real del repo, rama `ui-rework`)

- La extensión ya **lee y guarda localmente** datos académicos con llaves tipadas (`src/types/storage.ts`): `studentInfo`, `studentStatus`, `gradeSnapshot`, `scheduleSlots`, `kardexSnapshot`, `menuItems`, `savedNoticeIds`, etc.
- Los parsers (`src/utils/parser/`) son puros y tienen pruebas con fixtures ficticios (`src/tests/fixtures/`).
- `src/content/dashboard-data.ts` refresca calificaciones, horario y kardex con `fetch(..., { credentials: 'include' })` usando los parámetros de sesión WebSpeed guardados en `siaseSessionParams`. Esto **solo funciona mientras la sesión de SIASE está viva**. No existe API REST, así que ningún agente externo puede "consultar SIASE" por su cuenta: siempre trabaja sobre la última foto (snapshot) que la extensión capturó.
- `src/background/grade-monitor.ts` ya hace un primer comportamiento "agéntico": compara calificaciones nuevas contra el snapshot y notifica cambios; una alarma de 30 min avisa si el snapshot tiene más de 24 h.
- `docs/siase-ui-rebuild/16-rebuild-boundaries.md` fija límites que siguen vigentes: no sintetizar sesión, no guardar contraseñas, y **toda acción destructiva, financiera, de inscripción, carga de archivos, encuestas, reservaciones o cambios de cuenta queda iniciada por el usuario**.
- Zona horaria: Monterrey usa `America/Monterrey` (UTC−6 todo el año; México eliminó el horario de verano en 2022). Las horas de los módulos M1…N6 están en `src/utils/time-slots.ts`.

**Implicación clave:** el "agente" no navega SIASE solo. Razona sobre datos locales ya capturados y, cuando necesita datos frescos, **le pide al estudiante** que abra SIASE (o refresca en segundo plano solo si hay una sesión viva iniciada por él).

## 1. Qué significa "agéntico" aquí sin IA de paga

Un sistema es útil "como agente" cuando **observa, decide y actúa (o propone) sin que el usuario lo pida cada vez**. Nada de eso requiere un LLM:

| Capacidad                 | Implementación determinista                                                   | ¿Necesita LLM? |
| ------------------------- | ----------------------------------------------------------------------------- | -------------- |
| Observar                  | Snapshots + diffs (ya existe para calificaciones)                             | No             |
| Decidir                   | Reglas con umbrales y explicación ("te lo muestro porque…")                   | No             |
| Proponer                  | Tarjetas "Para ti", notificaciones, recordatorios                             | No             |
| Planear                   | Calculadoras "¿y si…?" (promedio objetivo, créditos faltantes, oportunidades) | No             |
| Entender lenguaje natural | Paleta de comandos con palabras clave / sinónimos en español                  | Opcional       |
| Conversar / redactar      | Respuestas en prosa libre                                                     | Sí (opcional)  |

Patrones de UX recomendados (consolidados de productos con asistentes proactivos):

1. **Proactivo pero explicable.** Cada sugerencia muestra su razón y su dato fuente ("Tu promedio es 84.3 según tu kardex del 2 de dic").
2. **Frescura visible.** Mostrar siempre la antigüedad del dato y un botón "Actualizar" que lleva al portal real.
3. **Humano en el circuito.** El sistema propone; nunca ejecuta trámites. Los atajos solo navegan usando el enlace nativo de SIASE (regla de `AGENTS.md`).
4. **Descartable y configurable.** Cada tipo de insight se puede silenciar; horas de silencio para notificaciones.
5. **Pocas interrupciones.** Notificar solo eventos de alto valor (calificación publicada, fecha de inscripción mañana, dato vencido); el resto vive en "Para ti".
6. **Reversibilidad.** El interruptor global `enhancementsEnabled()` apaga todo.

## 2. IA en el dispositivo (gratis, local)

### 2.1 Chrome built-in AI / Prompt API (Gemini Nano)

- **Estado:** la Prompt API está disponible para **extensiones desde Chrome 138** y para la web desde **Chrome 148** (anunciada estable en Google I/O 2026). El origin trial antiguo de extensiones (`aiLanguageModelOriginTrial`) expiró y ese permiso debe quitarse. ([Chrome Docs: Prompt API para extensiones](https://developer.chrome.com/docs/extensions/ai/prompt-api), [Chrome at I/O 2026](https://developer.chrome.com/blog/chrome-at-io26))
- **API:** `LanguageModel.availability(opts)`, `LanguageModel.create({ initialPrompts, expectedInputs, expectedOutputs, monitor, temperature, topK })`, `session.prompt()` / `promptStreaming()`, `responseConstraint` (JSON Schema) para salida estructurada, `session.contextUsage` / `session.contextWindow`, evento `contextoverflow`.
- **No hay "tool calling" nativo documentado.** Se emula pidiendo con `responseConstraint` un JSON `{ tool, args }` validado contra el registro de herramientas.
- **Idiomas:** incluye español (`"es"`), junto con en, ja, de, fr.
- **Requisitos de hardware:** Windows 10/11, macOS 13+, Linux o Chromebook Plus; **22 GB libres** en el disco del perfil; GPU con **más de 4 GB de VRAM** o CPU con **16 GB de RAM y 4+ núcleos**; descarga inicial en red no medida. No funciona en Android ni iOS. Si el espacio libre baja de 10 GB, Chrome borra el modelo.
- **Conclusión:** útil como mejora opcional para equipos potentes. Muchos estudiantes usan laptops de 8 GB o el celular, así que **nunca puede ser la ruta principal**. Hay que detectarla (`availability()`), no forzar la descarga (pide un clic explícito, el modelo pesa varios GB) y ocultar la función si no está.

### 2.2 Brave y Edge

- **Brave** desactiva por defecto las APIs de IA integradas que dependen de componentes de Google. Translator y LanguageDetector están desactivadas sin bandera; la Prompt API aparece tras banderas (`#prompt-api`) apagadas por defecto. El equipo de Brave citó licencia, descargas sin consentimiento y privacidad. ([brave-browser#61816](https://github.com/brave/brave-browser/issues/61816), [brave-browser#40599](https://github.com/brave/brave-browser/issues/40599)). **Supón que en Brave no hay IA integrada.**
- Brave tiene **Leo BYOM**: el usuario conecta Ollama u otro endpoint compatible con OpenAI desde la configuración de Leo ([Brave: BYOM](https://brave.com/blog/byom-nightly/)). Eso no es una API para extensiones, pero confirma que el patrón "endpoint local compatible con OpenAI" es el más portátil.
- **Edge** implementa su propia variante de APIs integradas con otro modelo; trátalo como "puede existir, detecta por característica".

### 2.3 WebLLM y transformers.js dentro de la extensión

- Ambos corren modelos en WebGPU/WASM dentro de una extensión MV3. WebLLM tiene ejemplo oficial con service worker ([mlc-ai/web-llm, ejemplo](https://github.com/mlc-ai/web-llm/blob/HEAD/examples/chrome-extension-webgpu-service-worker/)). Hugging Face documenta el patrón con service worker como host único del modelo y caché en el origen de la extensión ([HF blog](https://huggingface.co/blog/transformersjs-chrome-extension)). Otros desarrolladores movieron la inferencia a un **offscreen document** porque el service worker se suspende y WebGPU no siempre está disponible ahí ([dev.to](https://dev.to/sathiyasenpai/why-i-moved-my-transformersjs-pipeline-out-of-the-chrome-mv3-service-worker-and-into-an-offscreen-1kk4)). Hay reportes de errores de memoria WASM con modelos de ~500 MB ([chromium-extensions](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/-4CNcu5bUGA)).
- **Costo para el estudiante:** cientos de MB a varios GB de descarga, mucha RAM y batería. Un LLM pequeño en español razona mal sobre reglas académicas.
- **Conclusión:** **no recomendado** para el producto base. Lo único razonable sería un modelo de _embeddings_ pequeño para búsqueda semántica del menú y avisos, y aun eso lo resuelve mejor una búsqueda difusa determinista con sinónimos. Se deja como investigación futura (fase 4).

## 3. "Trae tu propio modelo" (BYO key / endpoint)

- Patrón: el estudiante pega una URL compatible con OpenAI (`/v1/chat/completions`) y opcionalmente una API key. Cubre Ollama/LM Studio local (gratis), OpenRouter, Groq, Gemini (endpoint compatible con OpenAI), etc.
- **Permisos:** pedir el host en tiempo de ejecución con `optional_host_permissions` + `chrome.permissions.request()`, nunca como `host_permissions` fijos. `AGENTS.md` prohíbe agregar dominios fuera de la UANL sin aprobación explícita de Alexis, así que esto **requiere su decisión**.
- **Llave:** guardarla en `chrome.storage.local` (no `sync`), nunca en logs; botón para borrarla. Dejar claro que cualquier extensión con acceso al perfil comprometido podría leerla.
- **Envío de datos:** minimizar. El modelo recibe resultados de herramientas, no el HTML de SIASE. Nombre y matrícula se redactan por defecto.
- **Conclusión:** valiosa para usuarios avanzados, **apagada por defecto**, fase 3.

## 4. MCP: cómo exponer SIASE a asistentes

### 4.1 Estado del protocolo

- La versión vigente es **MCP 2026-07-28** (final). Cambios grandes respecto a 2025-11-25: protocolo **sin estado** (se elimina `initialize`; cada request lleva versión y capacidades en `_meta`), nuevo `server/discover`, `subscriptions/listen`, resultados con `resultType`, patrón **MRTR** que reemplaza elicitation/sampling iniciados por el servidor, _tasks_ como extensión, **MCP Apps** como extensión estándar, y Sampling/Roots/Logging **deprecados**. ([Changelog 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md), [Anthropic: Bringing MCP 2026-07-28 to Claude](https://claude.com/blog/bringing-mcp-2026-07-28-to-claude))
- Para este proyecto: **solo herramientas de lectura** (`tools/list`, `tools/call`) más quizá `resources` para el horario. No usar Sampling (deprecado). Usar el SDK oficial de TypeScript (`@modelcontextprotocol/sdk`) y verificar qué versión de protocolo negocian los clientes reales, porque el despliegue de 2026-07-28 en clientes es gradual.

### 4.2 Por qué la extensión no puede ser servidor MCP sola

Una extensión MV3 no puede abrir sockets de escucha ni ser lanzada por un cliente MCP. Los clientes de escritorio esperan **stdio** (lanzan un proceso) o **Streamable HTTP** (una URL). Hace falta un proceso puente.

### 4.3 Opciones evaluadas

| Opción                                                            | Cómo funciona                                                                                                                                                                      | Pros                                                                                                                                                                                                   | Contras                                                                                                                                                                                                                                                                                                                      | Veredicto                                           |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **A. Host de mensajería nativa + servidor MCP stdio**             | Chrome lanza el host vía `chrome.runtime.connectNative`; el cliente MCP lanza el mismo binario en modo `--mcp`; ambos se encuentran por un socket local (Unix socket / named pipe) | Patrón probado (lo usa Claude in Chrome y proyectos como [browser-bridge](https://github.com/whg517/browser-bridge)); nada sale a la red; funciona con Claude Desktop, Claude Code, Gemini CLI, Cursor | Requiere instalar algo; manifiestos distintos por SO y navegador; nuevo permiso `nativeMessaging`                                                                                                                                                                                                                            | **Recomendado (fase 2)**                            |
| **B. WebMCP en la página de SIASE**                               | Un content script registra herramientas con `document.modelContext.registerTool()` en el frameset de SIASE; los agentes del navegador las consumen                                 | Cero instalación; encaja con el futuro "agente en el navegador"; Gemini in Chrome "pronto" soportará WebMCP                                                                                            | Experimental: Draft Community Group Report; origin trial desde Chrome 149; el API se movió de `navigator` a `document` en julio 2026 (Chrome 150 deprecó `navigator.modelContext`); una extensión no puede inscribir el origen `deimos.dgi.uanl.mx` en un origin trial, así que en Chrome normal requiere bandera o polyfill | **Spike detrás de bandera (fase 2)**                |
| **C. Relay WebSocket local** (p. ej. `@mcp-b/webmcp-local-relay`) | Un relay en `127.0.0.1:9333` recibe herramientas WebMCP por WebSocket y las expone por stdio                                                                                       | Reutiliza B para clientes de escritorio                                                                                                                                                                | Su propia doc dice que la lista de orígenes "no es autenticación de procesos locales"; Chrome 147+ puede pedir permiso de Local Network Access                                                                                                                                                                               | No recomendado como ruta principal; A es más seguro |
| **D. Servidor MCP remoto (HTTPS)**                                | Subir datos a un servidor para que ChatGPT u otros lo consuman                                                                                                                     | Único modo que ChatGPT acepta sin túnel                                                                                                                                                                | Datos académicos salen del equipo; obligaciones legales (LFPDPPP); costo de hosting; riesgo reputacional                                                                                                                                                                                                                     | **Descartado**                                      |
| **E. Exportar JSON / "copiar contexto"**                          | Botón que copia un resumen redactado para pegarlo en cualquier chat                                                                                                                | Trivial; sirve con cualquier IA, incluso la gratuita                                                                                                                                                   | No es MCP ni interactivo                                                                                                                                                                                                                                                                                                     | **Recomendado como fase 1 barata**                  |

Detalles verificados de la mensajería nativa ([Chrome Docs](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)):

- Manifiesto del host: `name` (minúsculas, dígitos, `_` y `.`), `description`, `path` absoluto (Linux/macOS), `type: "stdio"`, `allowed_origins` explícitos (`chrome-extension://<id>/`, sin comodines).
- Ubicación: Windows en el registro `HKCU\SOFTWARE\Google\Chrome\NativeMessagingHosts\<name>`; macOS en `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/`; Linux en `~/.config/google-chrome/NativeMessagingHosts/`. **Brave, Edge y Chromium usan rutas propias** (p. ej. `~/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts/`, `HKCU\SOFTWARE\Microsoft\Edge\NativeMessagingHosts`); el instalador debe escribir en todas las detectadas. ([Edge Docs](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/developer-guide/native-messaging))
- Mensajes JSON con prefijo de longitud de 32 bits: máximo 1 MB del host a Chrome y 64 MiB de Chrome al host.
- `connectNative` mantiene vivo el proceso mientras el puerto exista; desde Chrome 105 un puerto nativo abierto también mantiene vivo el service worker.
- Las APIs nativas no existen en content scripts: el service worker reenvía y **debe validar `sender`**.
- El ID de la extensión debe ser estable: fijar `key` en el manifest para builds de desarrollo y usar el ID de Chrome Web Store en producción.

### 4.4 Qué clientes podrían consumir un MCP de SIASE

| Cliente                                  | Transporte local stdio                                                                                                                                                                                                       | Notas                                                                                                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Desktop                           | Sí; instalación en un clic con **MCPB** (`.mcpb`, antes DXT)                                                                                                                                                                 | Formato abierto adoptado por MCP ([modelcontextprotocol/mcpb](https://github.com/modelcontextprotocol/mcpb), [Anthropic: Desktop Extensions](https://www.anthropic.com/engineering/desktop-extensions)) |
| Claude Code, Cursor, VS Code             | Sí (config JSON con `command`/`args`)                                                                                                                                                                                        | Ideal para devs del proyecto                                                                                                                                                                            |
| Gemini CLI                               | Sí, `mcpServers` en `~/.gemini/settings.json` ([docs](https://www.geminicli.com/docs/tools/mcp-server))                                                                                                                      | Gratis con cuenta Google: buena opción para estudiantes sin suscripción                                                                                                                                 |
| ChatGPT (web)                            | **No**: solo servidores por URL (SSE/Streamable HTTP) o "Secure MCP Tunnel"; pide confirmación para herramientas sin `readOnlyHint` ([OpenAI: Developer mode](https://developers.openai.com/api/docs/guides/developer-mode)) | Fuera de alcance salvo túnel; no recomendado                                                                                                                                                            |
| Gemini in Chrome / agentes del navegador | Vía **WebMCP** cuando lo soporten                                                                                                                                                                                            | Seguir el anuncio de I/O 2026                                                                                                                                                                           |

**Recomendación de diseño de herramientas MCP:** pocas herramientas con nombres claros (`siase_get_next_class`, `siase_get_kardex_summary`…), descripciones en español e inglés, `annotations.readOnlyHint: true` en todas, `outputSchema` + `structuredContent`, y un campo `dataAsOf` en cada respuesta para que el modelo sepa qué tan viejo es el dato.

## 5. Seguridad y privacidad

### 5.1 Amenazas específicas

1. **"Trifecta letal"** ([Simon Willison](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)): datos privados + contenido no confiable + canal de salida = exfiltración por _prompt injection_. Un estudiante que conecta el MCP de SIASE a un cliente que también tiene web o correo junta las tres. **Mitigación:** herramientas de solo lectura, salida mínima, redactar identificadores por defecto, marcar como no confiable el texto libre de avisos (`untrustedContentHint` en WebMCP; prefijo explícito en MCP), y advertir en la pantalla de conexión.
2. **Envenenamiento de herramientas:** el servidor es nuestro; las descripciones se fijan en código, nunca se generan desde contenido del portal.
3. **Proceso local malicioso** hablando con el host: el socket debe ser accesible solo para el usuario (permisos 0600 / ACL del pipe) y requerir un token aleatorio generado en el emparejamiento que el estudiante aprueba en la extensión.
4. **Fugas de sesión:** `siaseSessionParams` contiene el bundle WebSpeed. **Ninguna herramienta, log ni mensaje nativo puede incluirlo.** Lo mismo para `HTMLpassword`, cookies y tokens de Nexus.
5. **Acciones de escritura:** prohibidas para el agente (inscripción, pagos, encuestas, carga de documentos, cambios de datos). El límite está en `16-rebuild-boundaries.md`.

### 5.2 Políticas y leyes

- **Chrome Web Store, actualización del 1 de julio de 2026 (aplicada desde el 1 de agosto de 2026):** la recolección debe ser estrictamente necesaria para el propósito único declarado, y debe divulgarse de forma prominente; los cambios de manejo de datos tras la instalación deben avisarse proactivamente. Se prohíben extensiones que evadan las salvaguardas de servicios de IA. ([CWS policy updates 2026](https://developer.chrome.com/blog/cws-policy-updates-2026), [Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use/)). **Acción:** declarar en la ficha y en un aviso dentro de la extensión qué se guarda localmente, qué se envía al conectar MCP/BYO, y mostrar un aviso al activar cada función nueva.
- **México, nueva LFPDPPP (DOF 20 de marzo de 2025):** aplica a quien trata datos personales como responsable. Mientras los datos **no salgan del dispositivo** y el proyecto no opere servidores con datos de estudiantes, el riesgo es bajo. Operar un servidor (opción D) cambiaría eso. ([Cámara de Diputados, texto vigente](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf)). No es asesoría legal.
- **UANL:** no se encontró un documento público de términos de uso específicos de SIASE. Riesgos prácticos: (a) **carga al servidor** por refrescos automáticos (limitar frecuencia, nunca reintentos agresivos, refrescar solo con sesión iniciada por el estudiante); (b) **confusión con un producto oficial** (no usar escudos ni la marca UANL como si fuera oficial; ya hay app oficial "e-UANL Campus Digital"); (c) **automatización de login**: no hacerla nunca. Recomendación: un aviso "Proyecto estudiantil no oficial" visible y, a futuro, contactar a la DGI para pedir visto bueno.

## 6. Proyectos comparables

- **UT Registration Plus** (Longhorn Developers, Universidad de Texas): extensión de código abierto que enriquece el registro de cursos con calificaciones históricas, horario visual y exportación a calendario; en 2026 el departamento de CS de UT reconoció a su grupo como institución del campus. Demuestra que una extensión estudiantil abierta puede ganarse el respaldo de la universidad. ([GitHub](https://github.com/Longhorn-Developers/UT-Registration-Plus), [UT CS news](https://www.cs.utexas.edu/news/2026/longhorn-developers-discord-server-campus-institution))
- **BetterCanvas**: extensión abierta que agrega a Canvas tarjetas de pendientes, temas y cálculo de calificaciones; su valor viene de recordatorios y cálculos deterministas, sin IA.
- **e-UANL Campus Digital**: app oficial móvil de la UANL. Conviene no duplicarla y diferenciarse en planeación y proactividad.
- **Ecosistema MCP-B / WebMCP** ([WebMCP-org](https://github.com/WebMCP-org/npm-packages), extensión MCP-B en Chrome Web Store): referencia de cómo exponer herramientas de una página a agentes.

## 7. Recomendaciones (orden de prioridad)

1. **Construir la capa de herramientas tipadas y el motor de insights deterministas** (fase 1). Es la base de todo y entrega valor a todos los estudiantes.
2. **Paleta de comandos y "Para ti"** con razones explicadas, más recordatorios configurables.
3. **"Copiar mi contexto académico"** (resumen redactado en Markdown) para usar con cualquier IA gratuita, sin integración.
4. **Spike de WebMCP** detrás de bandera para aprender el API en evolución.
5. **Host nativo + MCP stdio + `.mcpb`** con emparejamiento y solo lectura.
6. **IA opcional**: Prompt API en equipos compatibles; BYO endpoint (Ollama primero). Apagadas por defecto.
7. **No hacer:** servidor remoto con datos, IA obligatoria, acciones de escritura por agente, modelos WebLLM pesados en el producto base.
