"""Only the dedicated worker receives the program. Do not fall back to local execution."""
import json
import socket


class SandboxError(ValueError):
    pass


class UnixSandbox:
    def __init__(self, path):
        self.path = path

    def evaluate(self, code, rows):
        raw = json.dumps({"code": code, "rows": rows}, ensure_ascii=False, allow_nan=False).encode() + b"\n"
        if len(raw) > 192_000:
            raise SandboxError("request exceeds worker limit")
        try:
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as sock:
                sock.settimeout(6)
                sock.connect(self.path)
                sock.sendall(raw)
                sock.shutdown(socket.SHUT_WR)
                with sock.makefile("rb") as stream:
                    data = json.loads(stream.read(128_001))
        except (OSError, ValueError) as exc:
            raise ValueError("SKILL_SANDBOX_UNAVAILABLE") from exc
        if "error" in data:
            raise SandboxError(str(data["error"])[:160])
        if not isinstance(data.get("values"), list):
            raise ValueError("INVALID_SANDBOX_RESPONSE")
        return data["values"]
