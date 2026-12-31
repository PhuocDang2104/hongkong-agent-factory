import asyncio
import os
import time
from typing import Literal
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from factory.settings import secret
from factory.adapters.models.providers import Provider
from factory.application.services.router import ModelRouter

profile = os.environ["MODEL_BACKEND"]
allowed = os.getenv("AI_APPROVED") == "true" and (os.environ["APP_MODE"], profile) in {
    ("test", "qwen"),
    ("test", "deepseek"),
    ("proposal", "deepseek"),
}
router = ModelRouter(os.environ["AI_REGION"], profile, allowed)
router.select("ask", "synthetic", 1)
provider = Provider(profile, secret(profile.upper() + "_API_KEY"))
budget = int(os.environ["MAX_REQUESTS"])
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    purpose: Literal["ask", "build"]
    text: str = Field(min_length=1, max_length=1600)


@app.post("/interpret")
async def interpret(req: Request):
    global budget
    if budget <= 0:
        raise HTTPException(429, "BUDGET_EXHAUSTED")
    model = router.select(req.purpose, "synthetic", budget)
    budget -= 1
    begin = time.monotonic()
    try:
        async with asyncio.timeout(16):
            intent, tokens = await provider.interpret(model, req.text)
        print("model", model, "tokens", tokens, "ms", round(1000 * (time.monotonic() - begin)))
        return intent
    except Exception:
        raise HTTPException(502, "MODEL_UNAVAILABLE") from None
