# Funciones agénticas para Oh My SIASE

Investigación y plan de trabajo para dar valor "agéntico" a la extensión **sin depender de IA de paga**, con un servidor MCP opcional y con la privacidad del estudiante como restricción principal.

Esta carpeta está escrita para que **cualquier agente (Gemini, Claude, Codex, Cursor, etc.) o persona** la ejecute sin contexto adicional. Léela en este orden:

| Archivo                                            | Qué contiene                                                                                               |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [01-investigacion.md](./01-investigacion.md)       | Estado del arte (diciembre 2026), opciones evaluadas, riesgos y recomendaciones con fuentes                |
| [02-arquitectura.md](./02-arquitectura.md)         | Arquitectura objetivo: capa de herramientas, motor de insights, adaptadores (UI, MCP, WebMCP, IA opcional) |
| [03-roadmap-tareas.md](./03-roadmap-tareas.md)     | Roadmap por fases con tareas `AG-xx` (objetivo, archivos, criterios de aceptación, dependencias)           |
| [04-guia-orquestador.md](./04-guia-orquestador.md) | Cómo debe un orquestador repartir y validar las tareas; decisiones que requieren a Alexis                  |

## Resumen ejecutivo

1. **Lo agéntico por defecto no lleva LLM.** Un motor de reglas local (insights + recordatorios + planeación "¿y si…?") cubre el 80 % del valor: siguiente clase, cambios de calificación, materias en riesgo, avance de créditos, fecha de inscripción, datos desactualizados. Funciona en Chrome, Brave y Edge, en cualquier computadora y sin suscripciones.
2. **Todo se construye sobre una sola capa de herramientas tipadas** (`src/agent/tools/`): funciones puras, de solo lectura, con JSON Schema. La misma herramienta alimenta la UI, una paleta de comandos, el servidor MCP, WebMCP y cualquier IA opcional. Se escribe una vez.
3. **MCP en dos pasos.** Primero un adaptador **WebMCP** experimental (cero instalación, detrás de bandera). Después un **host de mensajería nativa + servidor MCP stdio** empaquetado como `.mcpb` para Claude Desktop y configurable en Gemini CLI, Claude Code y Cursor. ChatGPT solo acepta servidores remotos, así que no se soporta sin un túnel (no recomendado por privacidad).
4. **IA opcional y en capas.** (a) IA en el dispositivo con la Prompt API de Chrome (Gemini Nano; gratis, local, pero solo en equipos con 16 GB de RAM o GPU de más de 4 GB y no disponible por defecto en Brave). (b) "Trae tu propio modelo": un endpoint compatible con OpenAI, incluido Ollama local. Ambas apagadas por defecto y nunca requeridas.
5. **Privacidad.** Nada sale del equipo salvo que el estudiante conecte explícitamente un cliente MCP o un modelo. Las herramientas nunca exponen parámetros de sesión, contraseñas ni cookies, y nada del agente puede inscribir, pagar, subir documentos ni cambiar datos.
