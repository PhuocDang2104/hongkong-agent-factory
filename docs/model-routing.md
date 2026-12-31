# Model routing

The graph owns decisions, evidence access, skill versions and action approvals. Model adapters translate requests and normalize replies. They can propose structured steps. Only valid tool arguments reach the workflow compiler.

| Task | Both keys | Qwen only | DeepSeek only | Existing configuration |
| --- | --- | --- | --- | --- |
| Pip, conversation and runtime text | Qwen Plus | Qwen Plus | DeepSeek Flash | Compatibility models |
| Factory, code, design and critique | DeepSeek V4 Pro | Qwen Plus | DeepSeek V4 Pro | Compatibility models |
| Screen frames | Qwen VL | Qwen VL | Existing vision route | Existing vision route |
| Recorded audio and scans | Qwen ASR and OCR | Qwen ASR and OCR | No new recognition service | No new recognition service |
| Embedding profile | Qwen v4 | Qwen v4 | Existing embedding profile | Existing embedding profile |

The server selects `qwen-plus`, `deepseek-flash` and `deepseek-v4-pro` for text, `qwen3-vl-plus` for images, `qwen3-asr-flash` for audio and `qwen3.5-ocr` for recognition. The Qwen embedding profile is `text-embedding-v4`. Local retrieval and precomputed indexes keep their existing vector space. Never mix embeddings from different models in one index.

The [profile table](../backend/src/factory/sovereign/model_config.py) separates Pip from Factory roles. The [gateway](../backend/src/factory/adapters/models/model_api.py) maps tool calls, structured output and token counts. Before enabling a provider, follow the [operator guide](model-providers.md). Previous benchmarks describe the models used for those runs.
