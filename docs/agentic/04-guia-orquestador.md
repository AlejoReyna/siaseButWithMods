# 04 · Guía para el orquestador

Este documento es para el agente que reparte las tareas de `03-roadmap-tareas.md` (Gemini u otro). Es independiente del modelo.

## Cómo asignar una tarea

Para cada tarea `AG-xx`, entrega al agente ejecutor este prompt (rellena los campos):

```
Trabajas en github.com/AlejoReyna/siaseButWithMods. Parte de la rama `ui-rework` (o de la rama que indique Alexis) y crea una rama `agentic/ag-xx-<slug>`.
Lee AGENTS.md, docs/agentic/02-arquitectura.md y la sección AG-xx de docs/agentic/03-roadmap-tareas.md.
Implementa SOLO AG-xx. Respeta las "Reglas comunes" del roadmap.
Antes de terminar corre: npm test, npm run lint, npm run build.
Abre un PR con: qué hiciste, cómo cumpliste cada criterio de aceptación (uno por uno) y qué quedó pendiente.
No agregues permisos, dominios ni dependencias nuevas que la tarea no mencione.
```

## Cómo validar un PR antes de aceptarlo

1. CI en verde (`.github/workflows/ci.yml`).
2. Cada criterio de aceptación tiene evidencia (prueba o paso manual descrito).
3. `git diff` no toca `manifest.json` salvo que la tarea lo indique.
4. `grep -rn "chrome\.\|fetch(\|document\." src/agent src/utils/insights` no devuelve nada (excepto `context-loader.ts` y `adapters/`).
5. No hay datos reales en fixtures (buscar patrones de matrícula: 7 dígitos seguidos, nombres reales, `HTMLtrim=`, `HTMLUsuario=`).
6. Textos visibles en español.

## Decisiones que solo Alexis puede tomar

No las tomes en su lugar; pregúntale y espera:

| Decisión                                                            | Tareas bloqueadas          | Recomendación                                 |
| ------------------------------------------------------------------- | -------------------------- | --------------------------------------------- |
| Aprobar el diseño de "Para ti" en Inicio                            | AG-05 (integración visual) | Implementar componente aislado mientras tanto |
| Agregar permiso `nativeMessaging` y el paquete `packages/siase-mcp` | AG-13 a AG-15              | Sí, tras cerrar fase 1                        |
| Exponer herramientas `academic` (calificaciones/promedio) por MCP   | AG-14                      | Sí, pero apagadas por defecto                 |
| `optional_host_permissions` para BYO endpoint                       | AG-17                      | Sí, solo en tiempo de ejecución               |
| Mostrar Prompt API en la UI                                         | AG-16                      | Sí, oculto si no está disponible              |
| Contactar a la UANL                                                 | AG-22                      | Recomendado antes de publicitar el MCP        |

## Señales de que hay que volver a investigar

- WebMCP cambia de nombre/forma otra vez o Gemini in Chrome anuncia soporte (actualizar AG-12).
- La Prompt API agrega `tools` nativos (simplifica AG-16).
- MCP publica una versión posterior a 2026-07-28 o los clientes dejan de aceptar 2025-11-25 (AG-13).
- Cambia la política de Chrome Web Store sobre datos o IA (revisar `01-investigacion.md` §5.2).
- SIASE cambia sus páginas (los parsers fallan): prioridad sobre todo lo demás.
