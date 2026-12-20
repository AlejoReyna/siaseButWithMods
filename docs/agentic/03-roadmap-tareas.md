# 03 · Roadmap y tareas ejecutables

Cada tarea es independiente dentro de lo que indican sus dependencias y cabe en **un PR**. Formato: objetivo, archivos, especificación, criterios de aceptación (CA), dependencias y tamaño (S ≤ 0.5 día, M ≤ 2 días, L > 2 días).

**Reglas comunes a todas las tareas** (no repetidas abajo):

- Leer `AGENTS.md`, `docs/agentic/02-arquitectura.md` y la skill que corresponda en `.agents/skills/`.
- Textos visibles en español; nombres de código en inglés.
- Fixtures y pruebas solo con datos ficticios. Nunca matrículas, nombres ni query strings reales.
- Nada en `src/agent/` ni `src/utils/insights/` importa `chrome`, usa `fetch` o toca el DOM (verificable con `grep`).
- Todo respeta `enhancementsEnabled()`.
- Terminar con `npm test`, `npm run lint` y `npm run build` en verde.
- No agregar `permissions`, `host_permissions` ni dominios nuevos salvo que la tarea diga "requiere aprobación de Alexis" **y** esa aprobación exista.

---

## Fase 1 · Base determinista (sin IA, valor para todos)

### AG-01 · `AcademicContext` y reloj inyectable · S

- **Objetivo:** una sola vista pura de los datos locales para herramientas e insights.
- **Archivos:** `src/agent/context.ts`, `src/agent/clock.ts`, `src/tests/agent-context.test.ts`.
- **Especificación:** `buildAcademicContext(raw: Partial<StorageSchema>, now: Date): AcademicContext` según el contrato de `02-arquitectura.md`. `loadAcademicContext()` lee storage con `getStorageValue` y llama a la función pura (este wrapper puede vivir en `src/agent/context-loader.ts` para mantener puro `context.ts`). `clock.ts` expone `toMonterreyParts(date)` → `{ weekday: Weekday | 'sunday', minutes: number, isoDate: string }` usando `Intl.DateTimeFormat` con `timeZone: 'America/Monterrey'`.
- **CA:**
  - El contexto nunca contiene `name`, `matricula`, `rawProfileText`, `siaseSessionParams` ni `profilePhotoDataUrl` (prueba que serializa y busca esas llaves).
  - `toMonterreyParts` convierte bien `2026-12-07T13:30:00Z` → lunes 07:30.
  - Funciona con storage vacío (todo opcional/arrays vacíos).
- **Depende de:** nada.

### AG-02 · Registro de herramientas + primeras 4 herramientas · M

- **Objetivo:** la capa de herramientas que reutilizarán UI, MCP e IA.
- **Archivos:** `src/agent/tools/{types,registry,next-class,today-schedule,kardex-summary,data-freshness}.ts`, `src/tests/agent-tools.test.ts`.
- **Especificación:**
  - `siase_get_next_class` — input `{}` → `{ subject, startTime, endTime?, classroom?, teacher?, weekday, minutesUntil }` o `null` si no hay más clases esta semana. Usa `ScheduleSlot.startTime`; si falta, `resolveTimeSlot(slotCode)`. Domingo busca el lunes.
  - `siase_get_schedule` — input `{ day?: 'today' | 'tomorrow' | Weekday }` → lista ordenada por hora.
  - `siase_get_kardex_summary` — input `{}` → `{ average?, approvedCredits?, totalCredits?, progressPercent?, approvedSubjects?, totalSubjects?, planName? }`.
  - `siase_get_data_freshness` — input `{}` → por fuente (`schedule`, `grades`, `kardex`): `capturedAt` y `ageHours`.
  - Cada herramienta valida su input y devuelve `ToolResult` con `dataAsOf` y `stale`.
  - `registry.ts` exporta `AGENT_TOOLS` en orden determinista (alfabético) y `runTool(name, input, ctx)`.
- **CA:**
  - Pruebas por herramienta con contexto ficticio, incluyendo: sin datos → `{ ok: false, error: 'no_data' }`; entrada inválida → `invalid_input`.
  - `inputSchema`/`outputSchema` son JSON Schema válidos (prueba con un validador o comprobación estructural).
  - Todas tienen `readOnly: true` (lo garantiza el tipo).
- **Depende de:** AG-01.

### AG-03 · Herramientas académicas de planeación · M

- **Objetivo:** cálculos "¿y si…?" deterministas.
- **Archivos:** `src/agent/tools/{pending-subjects,what-if-average,grade-changes}.ts`, pruebas.
- **Especificación:**
  - `siase_get_pending_subjects` — materias del kardex con `passed === false`, agrupadas por `semesterInPlan`, con oportunidades usadas si existe `KardexRecord` (ver `src/types/kardex.ts`).
  - `siase_what_if_average` — input `{ hypotheticalScores: { subject: string; score: number }[] }` (score 0–100) **o** `{ targetAverage: number; remainingSubjects?: number }`. Modo 1: nuevo promedio simple. Modo 2: calificación mínima promedio necesaria en las materias restantes; si es > 100, `reachable: false`. Documentar que es promedio simple y que el promedio oficial puede ponderar distinto.
  - `siase_get_recent_grade_changes` — lee `gradeChanges` (nueva llave). Modificar `src/background/grade-monitor.ts` para guardar cada lote detectado (máximo 20 lotes, FIFO).
- **CA:** pruebas de bordes (sin materias aprobadas, objetivo inalcanzable, score fuera de rango); `grade-monitor` sigue notificando igual y su prueba existente pasa.
- **Depende de:** AG-02.

### AG-04 · Motor de insights · M

- **Objetivo:** reglas proactivas explicables.
- **Archivos:** `src/utils/insights/{types,engine}.ts`, `src/utils/insights/rules/*.ts`, `src/tests/insights.test.ts`.
- **Reglas iniciales** (cada una pura, `(ctx) => Insight[]`):
  1. `next-class-soon`: clase en ≤ 60 min (severity `info`; `notify` a los 15 min si las notificaciones están activas).
  2. `stale-data`: alguna fuente con más de 24 h o sin capturar (`suggestion`, acción `open_siase`).
  3. `grade-published`: cambio en las últimas 72 h (`warning` si reprobada, `info` si aprobada; `notify: true`).
  4. `credits-milestone`: cruzó 25/50/75/90 % de créditos (`info`).
  5. `pending-subjects-risk`: materias reprobadas con oportunidades usadas ≥ 3 (`urgent`; texto sugiere acudir a la coordinación, sin juicios).
  6. `enrollment-upcoming`: fecha de inscripción en ≤ 3 días (`urgent`, `notify: true`). Se activa cuando exista AG-07.
- `engine.ts`: ejecuta reglas, quita las silenciadas/descartadas (`insightSettings`), deduplica por `id`, ordena por severidad y fecha, limita a 5.
- **CA:** cada regla con pruebas positivas y negativas con reloj fijo; `because` siempre menciona la fuente y la fecha del dato; textos ≤ límites del contrato (prueba).
- **Depende de:** AG-02, AG-03.

### AG-05 · "Para ti" en Inicio · M

- **Objetivo:** mostrar insights en la app Threads.
- **Archivos:** `src/components/threads/ForYouList.tsx` (nuevo), `src/components/threads/SiaseThreadsApp.tsx` o `src/components/dashboard/DashboardBlocks.tsx`, `src/content/styles/threads-app.css`, prueba en `src/tests/threads-dashboard.test.ts`.
- **Especificación:** lista compacta (máx. 3 visibles + "Ver más"), cada item con título, cuerpo, enlace "¿Por qué?" que despliega `because`, botón descartar y menú "No mostrar este tipo" (escribe `insightSettings`). Acción `open_siase` hace clic en el enlace nativo del menú por etiqueta (reusar `useModuleMenu`).
- **Restricción de diseño:** seguir la skill `siase-threads` y la dirección visual vigente de Inicio (móvil primero, todo lo importante sobre el pliegue). Si el diseño de Inicio no está aprobado, implementar el componente aislado y dejar la integración como un cambio mínimo.
- **CA:** se ve bien a 375 px; accesible (roles `list`/`listitem`, botones con `aria-label`); vacío → no se renderiza la sección.
- **Depende de:** AG-04.

### AG-06 · Notificaciones y recordatorios proactivos · M

- **Objetivo:** que el agente avise sin que el estudiante abra SIASE.
- **Archivos:** `src/background/alarms.ts`, `src/background/insight-notifier.ts` (nuevo), `src/background/notifications.ts`, pruebas.
- **Especificación:** alarma `siase-plus-insights` cada 15 min (`chrome.alarms`). Corre el motor; para insights con `notify: true` no notificados antes (guardar ids notificados, máx. 200) y fuera de `quietHours`, crea notificación. La clase próxima se programa con una alarma puntual `when` = inicio − 15 min. Clic en la notificación abre SIASE (`https://deimos.dgi.uanl.mx/`), nunca una URL con parámetros de sesión. No hace `fetch` a SIASE desde el background.
- **CA:** prueba con `chrome` simulado: no duplica notificaciones; respeta horas de silencio y el interruptor global; la alarma existente de calificaciones sigue funcionando.
- **Depende de:** AG-04.

### AG-07 · Parser de fecha de inscripción · S

- **Objetivo:** dato para la regla `enrollment-upcoming`.
- **Archivos:** `src/utils/parser/enrollment.ts`, `src/content/pages/enrollment-dates-page.ts`, fixture `src/tests/fixtures/enrollment-date.html` (ficticio), prueba.
- **Especificación:** ver `docs/siase-ui-rebuild/10-enrollment-date.md`: etiquetas `Dia de Inscripcion` y `Hora de Inscripcion`; parsear por etiqueta, no por posición; meses en español abreviados; conservar `rawText`. Guardar en `enrollmentInfo`. Usar la skill `siase-parser-test`.
- **CA:** maneja estado "no disponible"; fecha inválida → `date` ausente pero `rawText` presente.
- **Depende de:** nada.

### AG-08 · Paleta de comandos (Ctrl+K) con router determinista · M

- **Objetivo:** "preguntarle" a SIASE en español sin IA.
- **Archivos:** `src/agent/router/keyword-router.ts`, `src/components/threads/CommandPalette.tsx`, pruebas `src/tests/keyword-router.test.ts`.
- **Especificación:** normalizar (minúsculas, sin acentos), sinónimos por herramienta (p. ej. `siguiente clase|próxima clase|qué me toca` → `siase_get_next_class`; `mañana` → `day: 'tomorrow'`; `promedio|kardex|créditos` → `siase_get_kardex_summary`; `si saco 90 en cálculo` → `what_if` con extracción de número y materia por coincidencia difusa contra el kardex). Si no hay coincidencia, buscar en el menú de SIASE (`menuItems`) y ofrecer abrir la opción. Respuesta renderizada con plantillas por herramienta.
- **CA:** set dorado de ≥ 40 frases en español → herramienta y args esperados (≥ 90 % de aciertos en la prueba); abre con Ctrl/Cmd+K y desde un botón visible en móvil.
- **Depende de:** AG-02, AG-03.

### AG-09 · "Copiar mi contexto académico" · S

- **Objetivo:** usar cualquier IA gratuita sin integración.
- **Archivos:** `src/agent/export-context.ts` (puro), botón en Perfil o en la paleta, prueba.
- **Especificación:** genera Markdown con horario, resumen de kardex, materias pendientes y frescura; **sin nombre ni matrícula**; encabezado "Datos exportados de Oh My SIASE el <fecha>. Revisa antes de compartir." Copia al portapapeles con confirmación visible.
- **CA:** prueba de que el texto no contiene llaves sensibles; tamaño < 8 KB con un kardex de 60 materias.
- **Depende de:** AG-02, AG-03.

### AG-10 · Ajustes del asistente y panel de privacidad · M

- **Objetivo:** control y transparencia.
- **Archivos:** vista de Ajustes en la app Threads o en `src/popup/PopupApp.tsx`; `src/types/storage.ts`.
- **Especificación:** interruptores por regla, notificaciones, horas de silencio; sección "Qué datos guarda Oh My SIASE" (lista de llaves en lenguaje claro) con botón "Borrar todos mis datos locales" (confirma, luego `chrome.storage.local.clear()` salvo preferencias de tema). Placeholders deshabilitados para MCP e IA ("Próximamente").
- **CA:** borrar datos deja la extensión funcional; textos revisados en español.
- **Depende de:** AG-04.

### AG-11 · Pruebas de regresión de privacidad · S

- **Archivos:** `src/tests/agent-privacy.test.ts`.
- **Especificación:** ejecuta todas las herramientas, insights y `export-context` con un contexto que incluye valores centinela (`MATRICULA_SENTINEL`, `SESSION_SENTINEL`, `NAME_SENTINEL`) y falla si alguno aparece en cualquier salida serializada. Verifica con `grep` (en la prueba, leyendo archivos) que `src/agent/**` y `src/utils/insights/**` no contienen `chrome.`, `fetch(` ni `document.`.
- **CA:** la prueba falla si se rompe la regla (demostrarlo en el PR con un commit temporal o descripción).
- **Depende de:** AG-02, AG-04, AG-09.

---

## Fase 2 · MCP

### AG-12 · Spike WebMCP detrás de bandera · M

- **Objetivo:** aprender el API y dejar un adaptador opcional.
- **Archivos:** `src/agent/adapters/webmcp.ts`, `src/content/frameset-injector.ts`, `src/background/service-worker.ts` (mensaje `AGENT_TOOL_CALL`), `src/types/chrome-messages.ts`, `docs/agentic/spikes/webmcp.md`.
- **Especificación:** ver "Flujo WebMCP" en `02-arquitectura.md`. Solo si `agentWebMcpEnabled`. Validar `sender.id === chrome.runtime.id` y que el remitente sea un frame de `deimos.dgi.uanl.mx`. Probar en Chrome con la bandera de WebMCP y con el polyfill/extension MCP-B; documentar qué funcionó, versión de Chrome, si el mundo aislado basta y cómo lo ve un agente.
- **CA:** con la bandera apagada no hay cambios de comportamiento; el documento del spike incluye pasos reproducibles y una recomendación (continuar / esperar).
- **Depende de:** AG-02. **Verificar primero** el estado del API (WebMCP es un borrador que ya cambió de `navigator` a `document`).

### AG-13 · Paquete `siase-mcp`: host nativo + servidor MCP stdio · L

- **Requiere aprobación de Alexis:** agrega el permiso `nativeMessaging` al manifest y un paquete nuevo al repo.
- **Objetivo:** exponer las herramientas a Claude Desktop, Claude Code, Gemini CLI y Cursor sin sacar datos del equipo.
- **Archivos:** `packages/siase-mcp/**` (workspace npm propio con su `package.json`, `tsconfig`, pruebas), `src/agent/adapters/native-bridge.ts`, `src/background/service-worker.ts`, `manifest.json` (`nativeMessaging`, `key` para ID estable en desarrollo), `.github/workflows/ci.yml` (probar el paquete).
- **Especificación:**
  - Binario Node ≥ 20 con dos modos: `--native-host` (protocolo nativo: 4 bytes de longitud + JSON) y `--mcp` (servidor stdio con `@modelcontextprotocol/sdk`, la versión estable más reciente; verificar compatibilidad con 2026-07-28 y clientes que aún hablan 2025-11-25).
  - IPC por socket de dominio Unix / named pipe por usuario, con token de emparejamiento (ver `02-arquitectura.md`). El socket solo acepta al usuario dueño.
  - `tools/list`: herramientas habilitadas en `agentBridgeSettings.exposedTools`, con `annotations.readOnlyHint: true`, `outputSchema`, nombres en orden determinista.
  - `tools/call`: reenvía a la extensión; timeout 10 s; si no hay extensión conectada → resultado con `isError: true` y mensaje en español.
  - Sin escritura a disco de datos académicos; logs a `stderr` sin contenido de respuestas.
  - Comando `siase-mcp install [--browser chrome|brave|edge|chromium|all]` que escribe el manifiesto del host en las rutas correctas por SO (incluir rutas de Brave y Edge) y `uninstall`.
- **CA:**
  - Pruebas unitarias del framing nativo y del IPC (token incorrecto rechazado).
  - Prueba de integración: proceso `--mcp` + host simulado responden `tools/list` y `tools/call`.
  - Probado manualmente en al menos un SO con Claude Desktop o Gemini CLI (documentar en el PR).
- **Depende de:** AG-02, AG-03, AG-11.

### AG-14 · Emparejamiento, permisos por herramienta y auditoría · M

- **Archivos:** UI de Ajustes (sección "Asistentes"), `src/agent/adapters/native-bridge.ts`, `agentAuditLog`.
- **Especificación:** flujo de emparejamiento con código de 6 dígitos; lista de herramientas con interruptor (por defecto solo `sensitivity: 'low'`; las `academic` requieren activarlas); aviso de riesgos ("si tu asistente también navega la web o lee tu correo, podría filtrar tus datos por instrucciones maliciosas"); registro de auditoría visible y borrable; botón "Desconectar todo" que revoca el token.
- **CA:** sin emparejar, el host rechaza llamadas; revocar invalida el token en ≤ 1 s.
- **Depende de:** AG-13.

### AG-15 · Distribución: MCPB y guías por cliente · S

- **Archivos:** `packages/siase-mcp/manifest.json` (MCPB), workflow de release que adjunta `.mcpb`, `docs/agentic/mcp-clientes.md`.
- **Especificación:** guía en español para Claude Desktop (`.mcpb`), Claude Code (`claude mcp add`), Gemini CLI (`~/.gemini/settings.json` → `mcpServers`), Cursor/VS Code. Explicar por qué ChatGPT no está soportado (solo servidores remotos).
- **CA:** un estudiante sin experiencia sigue la guía de Gemini CLI y obtiene su siguiente clase (prueba manual documentada).
- **Depende de:** AG-13, AG-14.

---

## Fase 3 · IA opcional (apagada por defecto)

### AG-16 · Router con Prompt API (Gemini Nano) · M

- **Archivos:** `src/agent/adapters/llm/prompt-api.ts`, integración en la paleta (AG-08), Ajustes.
- **Especificación:** detectar con `LanguageModel.availability({ expectedInputs: [{ type: 'text', languages: ['es'] }], expectedOutputs: [{ type: 'text', languages: ['es'] }] })`. Si `downloadable`, mostrar "Descargar modelo (varios GB, una vez)" y solo descargar con clic, con progreso vía `monitor`. Usar `responseConstraint` con `{ tool: { enum: [...] }, args: {...} }`; validar args con el `inputSchema`; si falla, caer al router determinista. La respuesta final usa plantillas; un segundo `prompt()` para redactar es opcional.
- **CA:** en navegadores sin la API (Brave por defecto, Android) la opción no aparece; set dorado de AG-08 evaluado y resultado documentado en el PR.
- **Depende de:** AG-08.

### AG-17 · BYO endpoint compatible con OpenAI (incluye Ollama) · M

- **Requiere aprobación de Alexis:** `optional_host_permissions` (`<all_urls>` o por endpoint) solicitados en tiempo de ejecución.
- **Archivos:** `src/agent/adapters/llm/openai-compatible.ts`, Ajustes, manifest.
- **Especificación:** configurar `baseUrl`, `model`, `apiKey?`; botón "Probar conexión"; `chrome.permissions.request({ origins: [origin + '/*'] })`; tool calling con el registro; máximo 4 vueltas; redacción obligatoria; nunca enviar HTML. Preset "Ollama local" (`http://localhost:11434/v1`). Aviso: "Tus datos académicos se enviarán a <dominio>".
- **CA:** sin permiso concedido no hay peticiones; la llave no aparece en logs (prueba); errores de red en español.
- **Depende de:** AG-08, AG-11.

### AG-18 · Evaluaciones del asistente · S

- **Archivos:** `src/tests/fixtures/agent-golden.json`, `scripts/eval-agent.ts`, `docs/agentic/evals.md`.
- **Especificación:** ≥ 60 preguntas en español de México con herramienta y args esperados; el script corre el router determinista en CI y, manualmente, Prompt API / BYO, y reporta precisión.
- **Depende de:** AG-08.

---

## Fase 4 · Exploración (no comprometida)

- **AG-19** Planeador de semestre: sugerir combinación de materias pendientes por semestre del plan y créditos (requiere datos de seriación que SIASE quizá no expone; investigar `esCreditoMaterias01.htm`, ver `06-academic-credits.md`).
- **AG-20** Recursos MCP (`resources`) para el horario en formato iCal reutilizando `src/utils/ical.ts`; MCP Apps para renderizar el horario dentro del cliente.
- **AG-21** Búsqueda semántica local del menú/avisos con un modelo de embeddings pequeño (transformers.js en offscreen document), solo si la búsqueda difusa de AG-08 se queda corta.
- **AG-22** Contacto con la DGI de la UANL para presentar el proyecto (no técnico; decisión de Alexis).

## Orden sugerido y paralelismo

```
AG-01 ─► AG-02 ─► AG-03 ─► AG-04 ─► AG-05
  │        │        │        ├─► AG-06
  │        │        │        └─► AG-10
  │        │        └─► AG-08 ─► AG-16, AG-17, AG-18
  │        │        └─► AG-09 ─► AG-11 ─► AG-13 ─► AG-14 ─► AG-15
  │        └─► AG-12
AG-07 (en paralelo desde el inicio; habilita la regla enrollment-upcoming)
```
