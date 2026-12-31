# Pip and Factory model routes

| Task | Model ID | Transport |
| --- | --- | --- |
| Pip chat and Canvas edits, Factory planning, critique, code, review and GraphRAG answers | `Kimi-K3.1-Pro` | SCNet AI international chat completions |
| Skill Recorder live conversation | `qwen/qwen3.8-omni-flash-realtime` | OpenRouter realtime WebSocket, audio in and out |
| Query speech input and recorded dictation | `qwen/qwen-audio-3.1-asr-flash` | OpenRouter audio transcriptions |
| Read a Pip answer aloud | `qwen/qwen-audio-3.1-tts-flash` | OpenRouter speech synthesis |
| Screen frames, image OCR, documents, intent and model-backed runtime tasks | `qwen/qwen3.7-plus` | OpenRouter chat completions |
| Optional semantic ranking of supplied policy records | `qwen/qwen3-embedding-8b` | OpenRouter embeddings |

Voice Query submits a single completed utterance to Pip. Skill Recorder exchanges audio directly with Omni Flash through a server relay. Its optional screen observer inspects selected frames separately. The audio connection does not carry those pixels.

The server chooses the route before sending a request. Only the vision route accepts image and document parts. The Factory validates structured output and tool names and keeps approvals separate from generation. The local retrieval index retains its original vector space.

See [service configuration](model-providers.md), [provider adapter](../backend/src/factory/adapters/models/model_api.py) and [role mapping](../backend/src/factory/sovereign/model_config.py).
