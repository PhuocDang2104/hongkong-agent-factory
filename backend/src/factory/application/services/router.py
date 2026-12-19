from factory.domain.errors import require

MODELS = {
    "openai": {"fast": "gpt-6.1-terra", "complex": "gpt-6.2-sol"},
    "deepseek": {"fast": "deepseek-flash", "complex": "deepseek-v4-pro"},
}


class ModelRouter:
    def __init__(self, region, profile, allowed):
        self.region = region
        self.profile = profile
        self.allowed = allowed

    def select(self, kind, classification, remaining):
        require(self.region == "vnpt-vn" and self.profile in MODELS and self.allowed, "MODEL_DISABLED")
        require(classification == "synthetic" and kind in {"ask", "build"}, "OUT_OF_SCOPE")
        require(remaining >= 1, "BUDGET_EXHAUSTED", 429)
        return MODELS[self.profile]["complex" if kind == "build" else "fast"]
