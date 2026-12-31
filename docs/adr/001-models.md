# ADR 001 · Model selection by task

ATOMS assigns text planning, multimodal interpretation and speech recognition to different routes. A task always uses one selected provider. Model access and action approval are separate decisions.

The [routing table](../model-routing.md) describes supported combinations. The [setup guide](../model-providers.md) covers region selection and operator checks. Existing measurements refer to the original runs. Accuracy, latency and cost must be checked again for each new deployment.
