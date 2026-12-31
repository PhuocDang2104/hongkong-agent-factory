# AI services for ATOMS Studio

Pip and the Agentic Factory share one validated model interface. An editor connects tasks on Canvas while the server selects a model for each task. The browser never receives credentials. Changing a model does not authorize a tool, grant access to data or approve a delivery.

## Activate a model on the existing installation

The operator manages files under `deploy/sovereign/secrets/` on the verified host. Each file holds a single value. Use the existing secret manager or an approved SSH transfer. Keep the directory private to the deployment owner. Do not put keys in Git, images, shell arguments, the frontend or chat.

| File | Container setting | Effect |
| --- | --- | --- |
| `kimi` | `KIMI_API_KEY_FILE` | Selects Kimi K3.1 Pro for Pip reasoning and the Factory build, including review. |
| `qwen` | `QWEN_API_KEY_FILE` | Enables Omni Flash for Live, ASR, TTS, vision and OCR. Qwen Plus handles lighter text tasks. |
| `deepseek` | `DEEPSEEK_API_KEY_FILE` | Selects DeepSeek for Factory planning when Kimi is absent. DeepSeek Flash handles lighter tasks when Qwen is absent. |
| `qwen_workspace` | `QWEN_WORKSPACE_FILE` | Optional regional workspace, in the form `<workspace-id>.cn-hongkong` or `<workspace-id>.ap-southeast-1`. Empty selects the international DashScope endpoint. |

1. Verify the account, model entitlement, region and processing boundary for each workload. A workspace in Hong Kong does not change the region of another provider or of the deployment.
2. Install the selected files atomically with the deployment account as owner. Use the existing read-only file mode inside the owner-only directory. Leave unused slots empty. The deployment helper initializes missing files without replacing populated values.
3. Recreate the model-backed services through the [existing deployment procedure](runbooks/gcp.md). Mounted files and task routes are read at startup. Replacing a file on disk alone does not reload the worker.
4. Open **Settings → AI models** and confirm the text routes. This checks configuration only. Verify access with a synthetic question, a two-branch build and, for an enabled recognition service, a short sample clip or scan. Check the recorded model ID and expected output. Do not submit customer material.

When all three key files are empty, the existing compatibility service remains available. When Qwen is configured, the recorder uses a server WebSocket for duplex audio. In voice Query, only the final transcript goes to Pip. TTS reads the validated answer on an opted-in turn. A rejected call never retries with a second provider. The private recognition gateway also requires an approved test environment. Public sample skills remain usable without sending their fixtures to an external model.

## Reference

- [Routing and model IDs](model-routing.md)
- [Kimi K3.1 Pro, tool turns and reasoning](https://platform.kimi.ai/docs/guide/kimi-k3-1-pro-quickstart)
- [Qwen Omni live events](https://www.alibabacloud.com/help/en/model-studio/client-events) and [Qwen speech synthesis](https://www.alibabacloud.com/help/en/model-studio/qwen-tts-realtime-client-events)
- [Qwen text API](https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope), [speech recognition](https://www.alibabacloud.com/help/en/model-studio/qwen-asr-api-reference) and [document recognition](https://www.alibabacloud.com/help/en/model-studio/qwen-vl-ocr)
- [DeepSeek chat and tool calls](https://api-docs.deepseek.com/api/create-chat-completion/)
- [Adapter code](../backend/src/factory/adapters/models/model_api.py) and [synthetic transport tests](../backend/tests/contract/test_hong_kong_models.py)
