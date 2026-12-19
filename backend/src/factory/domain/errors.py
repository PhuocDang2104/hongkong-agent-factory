class Rejected(Exception):
    def __init__(self, code: str, status: int = 409, node: str | None = None):
        self.code, self.status, self.node = code, status, node
        super().__init__(code)


def require(valid, code="FORBIDDEN", status=403, node=None):
    if not valid:
        raise Rejected(code, status, node)
