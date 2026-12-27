## 2026-12-27 - agent-commands: agent:create --kind audio

**Feature:** agent-commands · **Type:** feat

- `agent:create` / `agent:update` take `--kind chat|audio` and `--language <code>`: an audio agent turns the sound files sent to it into text (graphql-server feature audio-agents). It needs no `--instructions`; `--model` defaults to `audio/openai/whisper-large-v3`; `--language none` = found by the model. `agent:list` shows the kind.
- **Test:** `npx jest test/agent-commands` in `packages/gcli`.
- **Debug:** `Cannot query field "kind"` = a platform older than 2026-12-27.
- **Verification:** 53 agent command tests and the type check pass.
