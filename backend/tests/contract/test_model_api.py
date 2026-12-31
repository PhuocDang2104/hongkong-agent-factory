"""Provider isolation and Pip tool round trips. Every transport is synthetic."""

import httpx
import pytest

from factory.adapters.models import model_api as api


@pytest.fixture
def mounted(tmp_path, monkeypatch):
    for name in ("QWEN_API_KEY", "QWEN_WORKSPACE", "DEEPSEEK_API_KEY", "ATOMS_COMPAT_KEY"):
        monkeypatch.delenv(name + "_FILE", raising=False)

    def mount(name, value):
        path = tmp_path / name
        path.write_text(value)
        monkeypatch.setenv(name + "_FILE", str(path))

    return mount


def test_profile_selection_and_invalid_workspace(mounted):
    mounted("QWEN_API_KEY", "")
    mounted("DEEPSEEK_API_KEY", "")
    assert api.profiles()[0] == "gpt-6.2-sol"
    mounted("DEEPSEEK_API_KEY", "synthetic-d")
    assert api.profiles()[:2] == ("deepseek-v4-pro", "deepseek-flash")
    mounted("QWEN_API_KEY", "synthetic-q")
    assert api.profiles()[:2] == ("deepseek-v4-pro", "qwen-plus")
    mounted("DEEPSEEK_API_KEY", "")
    assert api.profiles()[0] == "qwen-plus"
    mounted("QWEN_WORKSPACE", "demo.cn-hongkong")
    assert api.qwen_base().startswith("https://demo.cn-hongkong.maas.aliyuncs.com/")
    mounted("QWEN_WORKSPACE", "test.invalid/a")
    with pytest.raises(ValueError):
        api.qwen_base()


@pytest.mark.parametrize("model", ["deepseek-v4-pro", "qwen-plus"])
def test_pip_tool_roundtrip_and_usage(mounted, monkeypatch, model):
    mounted("QWEN_API_KEY", "synthetic-q")
    mounted("DEEPSEEK_API_KEY", "synthetic-d")
    calls = []

    def post(url, *, json, headers, **kwargs):
        if model == "qwen-plus":
            assert url == api.QWEN + "/chat/completions" and not json["enable_thinking"]
            assert headers == {"Authorization": "Bearer synthetic-q"}
        else:
            assert url == api.DEEPSEEK and json["thinking"]["type"] == "disabled"
            assert headers == {"Authorization": "Bearer synthetic-d"}
        assert json["model"] == model
        calls.append(url)
        if len(calls) == 1:
            assert json["tools"][0]["function"]["name"] == "lookup"
            msg = {"tool_calls": [{"id": "c1", "function": {"name": "lookup", "arguments": "{}"}}]}
        else:
            assert "tools" not in json
            assistant, tool = json["messages"][-2:]
            assert assistant["tool_calls"][0]["id"] == tool["tool_call_id"] == "c1"
            assert tool["role"] == "tool" and tool["content"] == "42"
            msg = {"content": "Found 42."}
        return httpx.Response(200, request=httpx.Request("POST", url),
                              json={"choices": [{"message": msg, "finish_reason": "stop"}],
                                    "usage": {"prompt_tokens": 8, "completion_tokens": 5, "total_tokens": 13}})

    monkeypatch.setattr(httpx, "post", post)
    payload = {"model": model, "input": [{"role": "user", "content": "Look up the value."}],
               "tools": [{"name": "lookup", "parameters": {"type": "object"}}]}
    result, _, used = api.send(payload, 5)
    assert used == model and result["usage"]["input_tokens"] == 8
    payload["input"].extend(result["output"])
    payload["input"].append({"type": "function_call_output", "call_id": "c1", "output": "42"})
    payload["tool_choice"] = "none"
    result, _, _ = api.send(payload, 5)
    assert len(calls) == 2 and result["output"][0]["content"][0]["text"] == "Found 42."


def test_reject_incomplete_wrong_tool_and_malformed_json():
    for reason, message in [
        ("length", {"content": "truncated"}),
        ("tool_calls", {"tool_calls": [{"function": {"name": "approve"}}]}),
        ("stop", {"content": "no json"}),
    ]:
        with pytest.raises(ValueError):
            api.normalize({"choices": [{"finish_reason": reason, "message": message}]},
                          {"model": "qwen-plus", "text": {"format": {"schema": {"type": "object"}}}})


def test_image_goes_only_to_vision_and_failure_never_fans_out(mounted, monkeypatch):
    mounted("QWEN_API_KEY", "synthetic-q")
    mounted("DEEPSEEK_API_KEY", "synthetic-d")
    calls = []

    def unavailable(url, *, json, headers, **kwargs):
        calls.append(url)
        assert json["model"] == api.VISION and headers["Authorization"] == "Bearer synthetic-q"
        assert json["messages"][-1]["content"][0]["type"] == "image_url"
        return httpx.Response(429, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", unavailable)
    part = {"type": "input_image", "image_url": "data:image/png;base64,WA=="}
    with pytest.raises(httpx.HTTPStatusError):
        api.send({"model": "deepseek-v4-pro", "input": [{"role": "user", "content": [part]}]}, 5)
    assert calls == [api.QWEN + "/chat/completions"]
