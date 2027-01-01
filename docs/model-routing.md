# Pip and Factory model routes

| Task | Model ID | Transport |
| --- | --- | --- |
| Pip chat, interactive Canvas edits, Factory critique, code, review and GraphRAG answers | `Kimi-K3.1-Pro` | SCNet AI international chat completions |
| Factory planning and refinement, Proactive choice | `google/gemini-helium` Minimal by default | OpenRouter pinned to Google Vertex. The QA override is described below. |
| Independent criteria and examples | `google/gemini-helium` Low | OpenRouter pinned to Google Vertex in every profile |
| Skill Recorder live conversation | `qwen/qwen3.8-omni-flash-realtime` | OpenRouter realtime WebSocket, audio in and out |
| Query speech input and recorded dictation | `qwen/qwen-audio-3.1-asr-flash` | OpenRouter audio transcriptions |
| Read a Pip answer aloud | `qwen/qwen-audio-3.1-tts-flash` | OpenRouter speech synthesis |
| Screen frames, image OCR, documents, intent and model-backed runtime tasks | `qwen/qwen3.7-plus` | OpenRouter chat completions |
| Optional semantic ranking of supplied policy records | `qwen/qwen3-embedding-8b` | OpenRouter embeddings |

Voice Query submits a single completed utterance to Pip. Skill Recorder exchanges audio directly with Omni Flash through a server relay. Its optional screen observer inspects selected frames separately. The audio connection does not carry those pixels.

The server chooses the route before sending a request. Only the vision route accepts image and document parts. The Factory validates structured output and tool names and keeps approvals separate from generation. The local retrieval index retains its original vector space.

### QA profiles

Set `ATOMS_QA_MODEL_PROFILE` on both the test API and Recorder with the same 64-character lowercase hex `ATOMS_QA_RELEASE`. Without the release marker or the opt-in, the planner uses its default route and the default Proactive policy applies. An unknown profile on a marked release raises a configuration error. The client never selects the model.

| Profile | Plan, refine and Proactive | Provider policy |
| --- | --- | --- |
| unset | Helium Minimal | Pin Vertex. The outage policy can retry planning with Kimi Pro and Proactive with DeepSeek Flash High. |
| `economy` | `deepseek/deepseek-v4.1-flash-1214` High | Prefer price and permit capacity failover for this model only. Limit input and output rates to USD 0.15 and 0.60 per million tokens respectively. |
| `fast` | `moonshotai/kimi-k3.2-flash` Low | Single provider per request. |

QA overrides keep independent verification on its original model. Images and files stay on the document route. Mismatched model IDs, missing provider identity and policy refusals do not authorize a model change. Proactive still sees a bounded menu of validated edits. It can return a choice or skip. Some graphs skip without any model request. Consult the [QA measurements](benchmarks/qa-model-cost.md) before changing a profile.

See [service configuration](model-providers.md), [provider adapter](../backend/src/factory/adapters/models/model_api.py) and [role mapping](../backend/src/factory/sovereign/model_config.py).
