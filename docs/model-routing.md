# Model routing

Pip and the Agentic Factory share a server-side model gateway. The graph owns access to evidence, skill versions, validation and action approvals. The operator chooses providers through mounted credentials. A model response cannot change these permissions.

| Task | Preferred route | Selection when the preferred key is absent |
| --- | --- | --- |
| Pip reasoning, planning, coding and review | Kimi K3.1 Pro (`kimi-k3.1-pro`) | The Factory prefers DeepSeek V4 Pro, then Qwen Plus. Pip prefers Qwen Plus, then DeepSeek Flash. |
| Intent classification and runtime text | Qwen Plus (`qwen-plus`) | DeepSeek Flash, then Kimi for a Kimi-only installation. |
| Live demonstrations | Qwen Omni Flash (`qwen3.5-omni-flash-realtime`) | Existing recorder connection where enabled. |
| Voice Query | Qwen realtime ASR → Pip → Qwen TTS Flash (`qwen3-tts-flash-realtime`) | Browser speech on supported public clients. |
| Recorded speech | Qwen ASR (`qwen3-asr-flash`) | Existing recorder transcription where enabled. |
| Selected screen frames and scans | `qwen3-vl-plus` and `qwen3.5-ocr` | Use only configured vision services. The private recognition gateway requires explicit approval. |
| Embedding profile | `text-embedding-v4` | Existing embedding profile. Never mix vector spaces in one index. |

Only the initial configuration selects providers. Empty Kimi, Qwen and DeepSeek slots preserve the compatibility routes. A failed call never replays a user’s input with another provider. Settings reports the selected models and the presence of credentials without exposing key values.

## Live and Query

A demonstration streams mono PCM at 24 kHz to the server relay. The employee must opt in to screen sharing separately. Live can ask for clarification and suggest a valid operator for the current revision. The user reviews the change. Voice Query accepts just the final transcript from Omni. Pip handles that request once, and speech synthesis reads the answer when enabled. The private workspace keeps browser voice disabled.

## Model boundaries

The [task profiles](../backend/src/factory/sovereign/model_config.py) and [gateway](../backend/src/factory/adapters/models/model_api.py) keep model selection on the server. Kimi tool turns retain the provider message only for the next model request. Studio receives the answer or a validated proposal. Preview, release and individual action approvals remain separate.

See [provider setup](model-providers.md), [voice transport](../backend/src/factory/adapters/models/qwen_live.py) and [contract tests](../backend/tests/contract/test_hong_kong_models.py). Previous benchmarks describe the models used for those runs.
