# 02 · Arquitectura objetivo

## Diagrama

```
 SIASE (deimos.dgi.uanl.mx)          Extensión MV3                                     Fuera del navegador
 ─────────────────────────          ─────────────────────────────────────────────      ──────────────────────
 páginas del portal ──parsers──►  chrome.storage.local (snapshots tipados)
                                         │
                                         ▼
                                 src/agent/context.ts   buildAcademicContext()  (puro)
                                         │
                 ┌───────────────────────┼─────────────────────────────┐
                 ▼                       ▼                             ▼
        src/utils/insights/     src/agent/tools/ (registro)    src/agent/redact.ts
        reglas puras → Insight[]  herramientas puras de lectura   redacción de PII
                 │                       │
     ┌───────────┼──────────┐   ┌────────┼──────────────┬───────────────────┬──────────────────┐
     ▼           ▼          ▼   ▼        ▼              ▼                   ▼                  ▼
  "Para ti"  notificaciones  paleta   "Copiar      WebMCP adapter     Native bridge       IA opcional
  (Inicio)   + alarmas       Ctrl+K   contexto"    (frameset, flag)   (service worker) ── Prompt API / BYO
                                                         │                  │
                                                  agentes del          host nativo ◄─socket─► servidor MCP stdio
                                                  navegador            (siase-mcp)            (Claude Desktop, Gemini CLI…)
```

Regla de oro: **las herramientas y las reglas son funciones puras sobre `AcademicContext`**. Los adaptadores (UI, MCP, WebMCP, IA) solo traducen entradas/salidas. Nada en `src/agent/` ni en `src/utils/insights/` llama a `chrome.*`, `fetch` ni toca el DOM; eso vive en `src/content/` o `src/background/`, como pide `AGENTS.md`.

## Módulos nuevos

```
src/agent/
  context.ts          # AcademicContext + buildAcademicContext(raw, now) (puro) + loadAcademicContext() (chrome.storage, separado)
  clock.ts            # now() inyectable, zona America/Monterrey, helpers de semana/día
  redact.ts           # redactAcademicOutput(value, policy)
  tools/
    types.ts          # AgentTool, ToolResult, JSON Schema types
    registry.ts       # lista ordenada de herramientas; getTool(name); listTools()
    next-class.ts
    today-schedule.ts
    kardex-summary.ts
    pending-subjects.ts
    what-if-average.ts
    grade-changes.ts
    data-freshness.ts
    enrollment-date.ts   # cuando exista el parser
  router/
    keyword-router.ts # texto en español → { tool, args } determinista (paleta de comandos)
  adapters/
    webmcp.ts         # registra herramientas en document.modelContext (flag)
    native-bridge.ts  # (background) puerto connectNative ↔ registro
    llm/
      prompt-api.ts   # Gemini Nano: router con responseConstraint
      openai-compatible.ts # BYO endpoint con tool calling
src/utils/insights/
  types.ts            # Insight
  rules/*.ts          # una regla por archivo
  engine.ts           # runInsights(ctx, settings) → Insight[] ordenados y deduplicados
packages/siase-mcp/   # Node/TypeScript, fuera del bundle de la extensión
  src/native-host.ts  # modo --native-host (lanzado por el navegador)
  src/mcp-server.ts   # modo --mcp (lanzado por el cliente MCP)
  src/ipc.ts          # socket local + token
  install/            # manifiestos por SO/navegador
  manifest.json       # MCPB
```

## Contratos

### `AcademicContext`

```ts
export interface AcademicContext {
  now: string; // ISO, inyectado (pruebas deterministas)
  timezone: 'America/Monterrey';
  student?: { program?: string; faculty?: string; plan?: string }; // sin nombre ni matrícula
  schedule: { slots: ScheduleSlot[]; capturedAt?: string };
  grades: { grades: Grade[]; capturedAt?: string };
  kardex?: KardexSummary; // ya trae capturedAt
  gradeChanges: GradeChange[]; // últimos cambios detectados (nueva llave de storage)
  enrollment?: { date?: string; time?: string; rawText: string; capturedAt: string };
}
```

`buildAcademicContext` nunca incluye `siaseSessionParams`, `profilePhotoDataUrl`, `studentInfo.name`, `studentInfo.matricula` ni `rawProfileText`.

### `AgentTool`

```ts
export interface AgentTool<I, O> {
  name: string; // snake_case con prefijo: 'siase_get_next_class'
  title: string; // español, para UI
  description: string; // español + una línea en inglés, pensada para LLMs
  inputSchema: JSONSchema; // JSON Schema 2020-12, objeto
  outputSchema: JSONSchema;
  readOnly: true; // literal: no existen herramientas de escritura
  sensitivity: 'low' | 'academic'; // 'academic' = calificaciones/promedio
  run(input: I, ctx: AcademicContext): ToolResult<O>;
}
export type ToolResult<O> =
  | { ok: true; data: O; dataAsOf?: string; stale: boolean }
  | {
      ok: false;
      error: 'no_data' | 'stale_data' | 'invalid_input';
      message: string;
      hint?: string;
    };
```

- `run` es síncrono y puro. Validación de entrada con un validador JSON Schema ligero propio o `ajv` (verificar tamaño del bundle; preferir validación manual tipada si `ajv` pesa demasiado).
- `stale = true` si el dato fuente tiene más de 24 h (`calificaciones`) o es de otro periodo.
- Mensajes de error en español, con `hint` accionable ("Abre Horario en SIASE para actualizar").

### `Insight`

```ts
export interface Insight {
  id: string; // estable por (regla, entidad) para deduplicar y silenciar
  ruleId: string;
  severity: 'info' | 'suggestion' | 'warning' | 'urgent';
  title: string; // español, ≤ 60 caracteres
  body: string; // español, ≤ 160 caracteres
  because: string; // explicación: dato fuente + fecha
  action?:
    | { kind: 'open_siase'; menuLabel: string }
    | { kind: 'open_view'; view: string }
    | { kind: 'run_tool'; tool: string; args: object };
  notify: boolean; // candidato a notificación del sistema
  expiresAt?: string;
}
```

`open_siase` **nunca construye URLs**: identifica la opción del menú por su etiqueta y la UI hace clic en el enlace nativo (regla de `AGENTS.md` y `14-session-and-relogin.md`).

## Flujo del puente MCP (fase 2)

1. El estudiante instala `siase-mcp` (MCPB en Claude Desktop, o `npx`/binario + `siase-mcp install` que escribe los manifiestos nativos para Chrome/Brave/Edge).
2. En la extensión, _Ajustes → Asistentes (MCP)_ → "Conectar". El service worker llama `chrome.runtime.connectNative('mx.ohmysiase.bridge')`. El host genera un código de 6 dígitos; la extensión lo muestra y el CLI/cliente lo pide (emparejamiento). Se guarda un token aleatorio en un archivo del usuario con permisos 0600.
3. El cliente MCP lanza `siase-mcp --mcp`, que se conecta al socket local (`$XDG_RUNTIME_DIR/ohmysiase.sock`, `~/Library/Application Support/OhMySiase/bridge.sock`, `\\.\pipe\ohmysiase-<usuario>`) presentando el token.
4. `tools/list` se responde desde una lista estática que el host recibió de la extensión (filtrada por los interruptores por herramienta). `tools/call` se reenvía al service worker, que ejecuta `run()` sobre `loadAcademicContext()`, aplica `redact.ts` y responde.
5. Si el navegador está cerrado, la herramienta responde `isError` con "Abre tu navegador con Oh My SIASE para consultar tus datos". **El host no guarda copia de datos en disco.**
6. Cada llamada se anota en un registro local de auditoría (fecha, herramienta, cliente; sin datos de respuesta), visible y borrable en Ajustes.

## Flujo WebMCP (spike, fase 2)

- Solo en `default.htm` (frameset raíz) porque es el documento de nivel superior que ven los agentes del navegador. `frameset-injector.ts` importa `adapters/webmcp.ts` si `agentWebMcpEnabled` es `true`.
- Detección: `const mc = document.modelContext ?? navigator.modelContext`. Si no existe, no hace nada.
- Registra cada herramienta con `annotations: { readOnlyHint: true }`; las que devuelven texto de avisos agregan `untrustedContentHint: true`.
- `execute` envía un mensaje al service worker (`AGENT_TOOL_CALL`) y devuelve el resultado redactado.
- Verificar en el spike si un content script (mundo aislado) puede registrar herramientas o si hace falta inyectar en el mundo principal (`world: 'MAIN'`), y documentarlo.

## IA opcional (fase 3)

- **Prompt API:** sesión con `initialPrompts` que describen las herramientas; cada pregunta se responde en dos pasos: (1) `prompt()` con `responseConstraint` = `{ tool: enum(nombres), args: object }`; (2) ejecutar la herramienta; (3) redactar la respuesta con plantilla determinista o, si el usuario lo activa, un segundo `prompt()` que convierte el JSON a una oración. Nunca se le pasa HTML del portal.
- **BYO endpoint:** `POST {baseUrl}/chat/completions` con `tools` generados del registro (JSON Schema ya listo). Máximo 4 vueltas de herramientas por pregunta. Timeout de 30 s. Errores mostrados en español.
- Ambos detrás de `agentAiMode: 'off' | 'on-device' | 'byo'` (por defecto `'off'`).

## Llaves de storage nuevas (agregar a `StorageSchema`)

| Llave                 | Tipo                                                                                                                              | Default                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `gradeChanges`        | `{ changes: GradeChange[]; detectedAt: string }[]` (máx. 20)                                                                      | `[]`                                  |
| `enrollmentInfo`      | `{ date?: string; time?: string; rawText: string; capturedAt: string }`                                                           | —                                     |
| `insightSettings`     | `{ mutedRuleIds: string[]; dismissedInsightIds: string[]; quietHours?: { start: string; end: string } ; notifications: boolean }` | notificaciones activas, sin silencios |
| `agentWebMcpEnabled`  | `boolean`                                                                                                                         | `false`                               |
| `agentBridgeSettings` | `{ enabled: boolean; exposedTools: string[]; redactIdentifiers: true }`                                                           | apagado                               |
| `agentAuditLog`       | `{ at: string; tool: string; client: string; ok: boolean }[]` (máx. 200)                                                          | `[]`                                  |
| `agentAiMode`         | `'off' \| 'on-device' \| 'byo'`                                                                                                   | `'off'`                               |
| `agentByoEndpoint`    | `{ baseUrl: string; model: string; apiKey?: string }`                                                                             | —                                     |
