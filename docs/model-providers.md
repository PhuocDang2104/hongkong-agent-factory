# Model services for ATOMS Hong Kong

Pip and the Agentic Factory share the same reasoning service. Skill Recorder uses a separate, low-latency speech connection. [See routing and model IDs](model-routing.md).

| Runtime secret | Server setting | Purpose |
| --- | --- | --- |
| `scnetai` | `SCNETAI_API_KEY_FILE` | Kimi K3.1 Pro for questions, edits, project design, review and tool calls |
| `openrouter` | `OPENROUTER_API_KEY_FILE` | Qwen Omni Flash, ASR, TTS, vision, embeddings and lighter tasks |
| `deepseek` | `DEEPSEEK_API_KEY_FILE` | Optional separate connector. Pip and the Factory do not fail over to it. |

## Configure

1. Verify the processing region, model entitlement and data policy for each account. Use synthetic test data only.
2. Place the selected files under `deploy/sovereign/secrets/` on the verified host. Keep this directory private to its owner. The deployment helper mounts individual files read-only. Never put credentials in the browser, a build argument, the repository or a log.
3. Recreate the workers through the [deployment procedure](runbooks/gcp.md) after rotating a key. Verify **Settings → AI models**. The status indicates configuration, not a successful inference.
4. Ask Pip a synthetic question and request a small workflow. Test live audio, dictation and spoken replies separately. A missing key or a provider error must never cause automatic replay with a different provider.

The public sample skills can use fixtures independently of live inference. The private recognition gateway also requires explicit approval. Server adapters use [SCNet](https://www.scnet.ai/) and OpenRouter’s [realtime](https://openrouter.ai/docs/guides/overview/multimodal/realtime), [transcription](https://openrouter.ai/docs/guides/overview/multimodal/stt) and [speech](https://openrouter.ai/docs/guides/overview/multimodal/tts) APIs.
