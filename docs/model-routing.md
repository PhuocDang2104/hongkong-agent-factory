# Pip and Factory model routes

| Task | Model ID | Transport |
| --- | --- | --- |
| Pip chat, evidence repair and offer checks | `moonshotai/kimi-k3.2-flash` Low on public Studio, `gpt-6.2-sol` Low on 8104 | OpenRouter in production. Direct OpenAI Responses on QA. |
| Interactive Canvas edits, Factory critique, code, review and GraphRAG answers | `Kimi-K3.1-Pro` | SCNet AI international chat completions |
| Factory planning and refinement, Proactive choice | `google/gemini-helium` Minimal by default | OpenRouter pinned to Google Vertex. The QA override is described below. |
| Independent criteria and examples | `google/gemini-helium` Low by default, `gpt-6.2-sol` Low on 8104 | Vertex through OpenRouter by default. QA uses OpenAI Responses directly. |
| Skill Recorder live conversation | `qwen/qwen3.8-omni-flash-realtime` | OpenRouter realtime WebSocket, audio in and out |
| Query speech input and recorded dictation | `qwen/qwen-audio-3.1-asr-flash` | OpenRouter audio transcriptions |
| Read a Pip answer aloud | `qwen/qwen-audio-3.1-tts-flash` | OpenRouter speech synthesis |
| Explicit vision OCR for a synthetic attachment | `qwen/qwen3.8-flash` with thinking off on public Studio and 8104 | OpenRouter only after file confirmation. SCNet and embedded text readers remain separate. |
| Screen frames, default vision OCR, structured extraction, intent and other model-backed runtime tasks | `qwen/qwen3.7-plus` | OpenRouter chat completions |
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

Independent verification selects its route separately. For 8104, set `ATOMS_QA_VERIFIER=sol` only on Recorder, with `ATOMS_LANGFUSE_ENVIRONMENT=test-8104` and the matching release digest. Mount the approved OpenAI secret read-only and point `OPENAI_API_KEY_FILE` at the container path. Keep `ATOMS_QA_MODEL_PROFILE=economy` on both QA services. The independent checks force `identify_result` and `check_examples` at the OpenAI Responses endpoint with storage disabled. Pip can also use this credential under its own opt-in. Verification errors stay on that route, with no OpenRouter fallback. Removing the verifier opt-in returns the default route. Verify the two models through the `served_model` field on each new deployment. See the [live checks and OCR comparison](benchmarks/scnet-ocr-sol.md).

Set `ATOMS_PIP_ROUTE=sol-low` on the QA Recorder and API with the marked release and `ATOMS_LANGFUSE_ENVIRONMENT=test-8104`. Only Recorder needs the OpenAI credential. The API reports the route in the Studio profile. Pip sends the bounded chat context, text evidence and supported tools to Responses with storage off. The independent checks keep their own settings. Use `ATOMS_QA_OCR=flash` on the QA Recorder for vision OCR. Local image OCR and embedded text inputs remain available.

The [production overlay](../infra/deploy/gcp/workflow.yaml) pins `ATOMS_PIP_ROUTE=kimi-flash-low` and `ATOMS_LANGFUSE_ENVIRONMENT=production` for the release. The public Recorder checks the route, OpenRouter configuration, active requirement checks and the release-specific OCR proof at startup. Roll back the full release to change this binding. Planning and independent verification retain their Vertex routes. QA overrides stay outside production. See the [comparison and regression checks](benchmarks/pip-routing-ocr.md).

Images and files stay on the document route. Mismatched model IDs, missing provider identity and policy refusals do not authorize a model change. Proactive still sees a bounded menu of validated edits. It can return a choice or skip. Some graphs skip without any model request. Consult the [QA measurements](benchmarks/qa-model-cost.md) before changing a profile.

See [service configuration](model-providers.md), [provider adapter](../backend/src/factory/adapters/models/model_api.py) and [role mapping](../backend/src/factory/sovereign/model_config.py).
