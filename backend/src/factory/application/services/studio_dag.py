"""Compile untrusted plans into the finite Studio instruction set. No model code is executed."""
from collections import defaultdict
from graphlib import TopologicalSorter
import re

from ..ports.documents import REPORT_SOURCES
from ..ports.studio import Graph, Recipe
from .factory_context import protect
from .skill_registry import DEPENDENCIES, MODES


SOURCES = {"operation", "input", "x", "facebook", "rss", "apify", "linkedin", "stt", "ocr", "vnSocial",
           "smartbotIn", *REPORT_SOURCES, "recordings", "model"}
FILES = set(REPORT_SOURCES)
RANKS = {"rankSuppliers", "rankCalls"}


def require(value, reason):
    if not value:
        raise ValueError(reason)


def validate_recipe(name, steps):
    name = protect(name).strip()
    require(0 < len(name) <= 48 and 1 <= len(steps) <= 8, "Give the new skill a short name and 1–8 rules")
    rules = []
    for item in steps:
        op, arg = item["op"], item.get("value") or ""
        if op in ("keep", "exclude"):
            require(0 < len(arg.strip()) <= 80 and protect(arg) == arg, "Use a short, safe match phrase")
        elif op == "limit":
            require(re.fullmatch(r"(?:[1-9]\d?|100)", arg), "Limit must be 1 to 100")
        else:
            require(not arg, "Unexpected rule argument")
        rules.append({"op": op, **({"value": arg} if arg else {})})
    return Recipe(name=name, steps=rules).model_dump(exclude_none=True)


def library_index(recipes):
    result = {}
    for recipe in recipes:
        if recipe.base is not None:
            continue
        skill = validate_recipe(recipe.name, recipe.model_dump()["steps"])
        key = skill["name"].casefold()
        require(key not in result, "Ambiguous skill name")
        result[key] = skill
    return result


def properties(step, library, created):
    kind = step["skill"]
    arg = step["parameter"].strip()
    native, mode, _ = MODES.get(kind, (kind, None, None))
    label = protect(step["label"]).strip()
    require(len(label) <= 48, "Use a shorter label")
    data = {"skill": native}
    if label:
        data["label"] = label
    rules = step["rules"]
    if kind in ("recipe", "saved"):
        if kind == "saved":
            require(not rules and arg.casefold() in library, "Unknown saved skill")
            recipe = library[arg.casefold()]
        else:
            recipe = validate_recipe(arg, rules)
            match = next((v for v in library.values() if v["steps"] == recipe["steps"]), None)
            if match:
                recipe = match
            else:
                key = recipe["name"].casefold()
                require(key not in library, "Existing skill has different rules. Use a distinct name")
                require(len(created) < 4, "At most four new skills per draft")
                library[key] = recipe
                created.append(recipe)
        return {"skill": "recipe", "label": recipe["name"], "recipe": recipe}
    require(not rules, "Only new recipes may declare rules")
    if kind == "apify":
        require(arg in {"board", "x", "facebook", "linkedin", "social"}, "Specify an allowed Apify platform")
        mode = arg
    elif kind == "filter":
        require(arg.strip(" ,") and len(arg) <= 240 and protect(arg) == arg, "Missing or unsafe filter keywords")
        mode = arg
    elif kind == "limit":
        require(re.fullmatch(r"(?:[1-9]\d?|100)", arg), "Limit must be 1 to 100")
        mode = arg
    elif kind == "model":
        require(arg in ("", "Brief", "Topics"), "Invalid novelty format")
        mode = arg or "Brief"
    else:
        require(not arg, "Unexpected parameter on " + kind)
    if mode:
        data["text"] = mode
    if native in {"smartbotIn", "smartbotReply", "smartbotNotify"}:
        data["channel"] = "Zalo"
    return data


def compile_plan(steps, context):
    require(2 <= len(steps) <= 32, "Use 2–32 nodes")
    index = {s["id"]: s for s in steps}
    require(len(index) == len(steps) and all(re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,47}", k)
                                           for k in index), "Use unique short node IDs")
    kinds = {k: s["skill"] for k, s in index.items()}
    require(set(kinds.values()) <= context["available_skills"].keys(), "Unsupported skill")
    require(list(kinds.values()).count("output") == 1, "Keep exactly one output")
    terminal = next(k for k in index if kinds[k] == "output")
    parents = {k: s["parents"] for k, s in index.items()}
    require(sum(map(len, parents.values())) <= 64, "Too many edges")
    for key, inputs in parents.items():
        require(len(inputs) == len(set(inputs)) and set(inputs) <= index.keys(), "Broken or duplicate input")
        require(bool(inputs) != (kinds[key] in SOURCES), "Invalid source or missing input on " + kinds[key])
        require(len(inputs) <= 1 or kinds[key] in RANKS | {"merge", "analyze", "tableReport", "output"},
                "Use merge before " + kinds[key])
    order = list(TopologicalSorter(parents).static_order())
    ancestors, depths, columns = {}, {}, defaultdict(list)
    for key in order:
        direct = parents[key]
        ancestors[key] = set(direct).union(*(ancestors[p] for p in direct))
        depths[key] = 1 + max((depths[p] for p in direct), default=-1)
        columns[depths[key]].append(key)
    require(ancestors[terminal] == index.keys() - {terminal}, "Every node must feed the output")
    library, created, skills = dict(context["library"]), [], []
    nodes, edges, identifiers = [], [], {}
    types = {}
    has_files = bool(set(kinds.values()) & (FILES | {"tableReport"}))
    for key in order:
        kind, direct = kinds[key], parents[key]
        prior = [kinds[p] for p in direct]
        if "model" in prior:
            require(kind == "analyze" and prior.count("model") == 1 and len(prior) > 1,
                    "A model needs a novelty step with row input")
        if has_files:
            require(list(kinds.values()).count(kind) == 1 and (
                kind in FILES or kind == "tableReport" and set(prior) <= FILES or
                kind == "hitl" and prior == ["tableReport"] or
                kind == "output" and prior in (["tableReport"], ["hitl"])), "Invalid upload and review path")
        inputs = {types[p] for p in direct}
        stream = next(iter(inputs)) if len(inputs) == 1 else "rows"
        if kind == "apify" and index[key]["parameter"] != "board":
            stream = "posts"
        elif kind == "recordings":
            stream = "ids"
        elif kind == "transcribe":
            require(inputs == {"ids"}, "Transcribe recording IDs only")
            stream = "calls"
        elif kind in MODES and kind not in RANKS:
            need = "posts" if kind in ("postTone", "postBrief", "verifyPosts") else "calls"
            require(inputs == {need}, "Mismatched source for " + kind)
            stream = kind
        elif kind in RANKS:
            require(sorted(prior) == sorted(DEPENDENCIES[kind]) and len({parents[p][0] for p in direct}) == 1,
                    "Ranking must join exactly the required branches from the same dataset")
            stream = "rank"
        elif kind not in {"merge", "hitl", "limit", "filter", "unique"}:
            stream = "rows"
        if "rank" in inputs:
            require(inputs == {"rank"} and kind in {"output", "hitl", "limit"}, "Keep rank records intact")
        types[key] = stream
        data = properties(index[key], library, created)
        if kind == "unique" and stream in ("posts", "calls"):
            data["text"] = "@" + stream
        choice = data.get("recipe", data["skill"])
        if choice not in ("operation", "output") and choice not in skills:
            skills.append(choice)
        # Allocate IDs here. The browser reserves these prefixes for attached approval badges.
        node_id = data["skill"]
        if kind == "hitl":
            node_id = "hitl-" + str(len(nodes))
        elif kind in RANKS:
            node_id = "ranking"
        elif kind in ("verifyPosts", "verifyCalls"):
            node_id = kind
        elif kind == "apify":
            node_id = {"facebook": "feed-b", "linkedin": "feed-c"}.get(data["text"], "apify")
        if node_id in identifiers.values():
            node_id += "-" + str(len(nodes))
        identifiers[key] = node_id
        col = columns[depths[key]]
        nodes.append({"id": node_id, "type": "skill", "data": data,
                      "position": {"x": depths[key] * 222, "y": (2 * col.index(key) - len(col) + 1) * 91}})
        for parent in direct:
            source = identifiers[parent]
            edges.append({"id": source + ">" + node_id, "source": source, "target": node_id})
    require(len(skills) <= 16, "Use up to 16 distinct skills")
    graph = Graph(nodes=nodes, edges=edges).model_dump(exclude_none=True)
    return {"graph": graph, "skills": skills, "created": created}
