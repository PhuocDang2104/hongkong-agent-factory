"""Networkless worker. Interpret a small, pure Python function without eval or exec.

The broker accepts a bounded JSON request over a private Unix socket. Each request
gets a new isolated interpreter with an empty environment and hard resource limits.
Only the Python standard library is available to this trusted interpreter.
"""
import ast
import json
import math
import operator
import os
import resource
import socketserver
import subprocess
import sys

SOCKET = "/var/lib/pa-agents/worker.sock"
MAX_INPUT = 192_000
MAX_OUTPUT = 128_000
BINARY = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
          ast.Div: operator.truediv, ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod}
COMPARE = {ast.Eq: operator.eq, ast.NotEq: operator.ne, ast.Lt: operator.lt,
           ast.LtE: operator.le, ast.Gt: operator.gt, ast.GtE: operator.ge,
           ast.In: lambda a, b: a in b, ast.NotIn: lambda a, b: a not in b}
FUNCTIONS = {"len": len, "abs": abs, "round": round, "min": min, "max": max,
             "str": str, "int": int, "float": float, "sum": sum}
TEXT = {"upper": str.upper, "lower": str.lower, "strip": str.strip, "replace": str.replace,
        "split": str.split, "join": str.join, "startswith": str.startswith, "endswith": str.endswith,
        "title": str.title, "isdigit": str.isdigit, "count": str.count, "find": str.find,
        "removeprefix": str.removeprefix, "removesuffix": str.removesuffix}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def bounded(value):
    if type(value) in (int, float):
        require(abs(value) <= 9e15 and math.isfinite(value), "number out of bounds")
    elif type(value) is str:
        require(len(value) <= 512, "text too long")
    elif type(value) is list:
        require(len(value) <= 64 and all(type(x) in (str, int, float) for x in value), "invalid list")
    else:
        require(type(value) is bool or value is None, "invalid value")
    return value


def validate(code):
    require(isinstance(code, str) and 0 < len(code) <= 4000, "invalid source size")
    module = ast.parse(code)
    require(len(module.body) == 1 and isinstance(module.body[0], ast.FunctionDef), "expected one function")
    fn = module.body[0]
    args = fn.args
    require(fn.name == "transform" and [a.arg for a in args.args] == ["row"] and not
            (args.kwonlyargs or args.posonlyargs or args.vararg or args.kwarg or args.defaults
             or fn.decorator_list or fn.returns or args.args[0].annotation or getattr(fn, "type_params", None)),
            "expected def transform(row)")
    nodes = list(ast.walk(fn))
    require(len(nodes) <= 300, "too many operations")
    allowed = (ast.FunctionDef, ast.arguments, ast.arg, ast.Return, ast.If, ast.Assign, ast.Load,
               ast.Store, ast.Name, ast.UnaryOp, ast.Not, ast.USub, ast.UAdd, ast.BinOp, ast.Subscript,
               ast.Slice, ast.Attribute, ast.Call, ast.IfExp, ast.Compare, ast.BoolOp, ast.And, ast.Or,
               ast.List, ast.Constant, *BINARY, *COMPARE)
    for n in nodes:
        require(type(n) in allowed and (not isinstance(n, ast.FunctionDef) or n is fn),
                "unsupported syntax " + type(n).__name__)
        if isinstance(n, ast.Name):
            require(not n.id.startswith("_"), "invalid name")
        if isinstance(n, ast.Assign):
            require(len(n.targets) == 1 and type(n.targets[0]) is ast.Name
                    and n.targets[0].id not in {*FUNCTIONS, "row"}, "only assign a local name")
        if isinstance(n, ast.Attribute):
            require(n.attr in TEXT, "unsupported string method")
        if isinstance(n, ast.Call):
            require(not n.keywords and len(n.args) <= 8 and
                    ((type(n.func) is ast.Name and n.func.id in FUNCTIONS) or type(n.func) is ast.Attribute),
                    "unsupported function call")
        if isinstance(n, ast.Subscript) and type(n.value) is ast.Name and n.value.id == "row":
            require(type(n.slice) is ast.Constant and type(n.slice.value) is str, "use row['field']")
    return fn.body


def evaluate(n, names):
    def val(expr):
        return bounded(evaluate(expr, names))

    if isinstance(n, ast.Constant):
        return n.value
    if isinstance(n, ast.Name):
        return names[n.id]
    if isinstance(n, ast.List):
        return [val(x) for x in n.elts]
    if isinstance(n, ast.Subscript):
        if type(n.value) is ast.Name and n.value.id == "row":
            return names["row"][n.slice.value]
        target = val(n.value)
        if type(n.slice) is ast.Slice:
            return target[slice(*(val(x) if x else None for x in (n.slice.lower, n.slice.upper, n.slice.step)))]
        return target[val(n.slice)]
    if isinstance(n, ast.IfExp):
        return val(n.body if val(n.test) else n.orelse)
    if isinstance(n, ast.UnaryOp):
        return {ast.Not: operator.not_, ast.USub: operator.neg, ast.UAdd: operator.pos}[type(n.op)](val(n.operand))
    if isinstance(n, ast.Compare):
        a = val(n.left)
        for op, expr in zip(n.ops, n.comparators):
            b = val(expr)
            if not COMPARE[type(op)](a, b):
                return False
            a = b
        return True
    if isinstance(n, ast.BoolOp):
        for item in n.values:
            result = val(item)
            if bool(result) == isinstance(n.op, ast.Or):
                return result
        return result
    if isinstance(n, ast.BinOp):
        a, b = val(n.left), val(n.right)
        if type(n.op) is ast.Add and type(a) is str and type(b) is str:
            return a + b
        require(type(a) in (int, float) and type(b) in (int, float), "numeric operands required")
        return BINARY[type(n.op)](a, b)
    if isinstance(n, ast.Call):
        args = [val(x) for x in n.args]
        if type(n.func) is ast.Name:
            return FUNCTIONS[n.func.id](*args)
        target = val(n.func.value)
        require(type(target) is str, "expected text")
        return TEXT[n.func.attr](target, *args)
    raise ValueError("unsupported expression")


def block(body, names):
    for statement in body:
        if type(statement) is ast.Return:
            return bounded(evaluate(statement.value, names))
        if type(statement) is ast.If:
            branch = statement.body if bounded(evaluate(statement.test, names)) else statement.orelse
            result = block(branch, names)
            if result is not None:
                return result
        elif type(statement) is ast.Assign:
            names[statement.targets[0].id] = bounded(evaluate(statement.value, names))
        else:
            raise ValueError("expected if, assignment or return")


def transform(payload):
    body = validate(payload["code"])
    rows = payload["rows"]
    require(isinstance(rows, list) and len(rows) <= 128, "too many rows")
    values = []
    for row in rows:
        require(isinstance(row, dict) and len(row) <= 14, "invalid row")
        result = block(body, {"row": {k: bounded(v) for k, v in row.items()}})
        require(type(result) in (int, float, str), "return one number or string per row")
        values.append(result)
    return {"values": values}


def run_child():
    resource.setrlimit(resource.RLIMIT_CPU, (1, 1))
    resource.setrlimit(resource.RLIMIT_AS, (80 << 20, 80 << 20))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    resource.setrlimit(resource.RLIMIT_NOFILE, (8, 8))
    try:
        result = transform(json.loads(sys.stdin.buffer.read(MAX_INPUT)))
    except Exception as exc:
        result = {"error": type(exc).__name__ + " " + str(exc)[:110]}
    print(json.dumps(result, ensure_ascii=False, allow_nan=False))


class Handler(socketserver.StreamRequestHandler):
    timeout = 4

    def handle(self):
        raw = self.rfile.readline(MAX_INPUT + 1)
        error = b'{"error":"sandbox budget exceeded"}'
        response = error
        if raw.endswith(b"\n") and len(raw) <= MAX_INPUT:
            try:
                proc = subprocess.run([sys.executable, "-I", "-S", "-B", __file__, "--child"],
                                      input=raw, capture_output=True, env={}, cwd="/", timeout=2)
                if proc.returncode == 0 and 0 < len(proc.stdout) <= MAX_OUTPUT:
                    response = proc.stdout
            except subprocess.TimeoutExpired:
                pass
        self.wfile.write(response)


if __name__ == "__main__":
    if sys.argv[1:] == ["--child"]:
        run_child()
    else:
        os.umask(0o077)
        if os.path.exists(SOCKET):
            os.unlink(SOCKET)
        with socketserver.UnixStreamServer(SOCKET, Handler) as server:
            server.serve_forever()
