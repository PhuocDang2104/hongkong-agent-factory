"""A release only references registered node IDs. No expressions or generated code are run."""

import operator
from typing import Annotated, TypedDict

from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, Send, interrupt

from factory.application.telemetry import observe, recording_io

from .execution import merge_results, run_step


class RunState(TypedDict, total=False):
    run_id: str
    release_id: str
    source: dict
    values: Annotated[dict, operator.or_]
    parts: Annotated[list, operator.add]
    result: dict


def compiled_graph(release, *, runner=run_step):
    g = StateGraph(RunState)

    def step(key):
        def process(state):
            values = state.get("values", {})
            if runner is run_step and (recording_io("recorder.run") or recording_io("factory.run")):
                graph = release["workflow"]
                node = next(n for n in graph["nodes"] if n["id"] == key)
                inputs = {e["source"]: values[e["source"]] for e in graph["edges"] if e["target"] == key}
                with observe("node." + node["skill"], "tool",
                             payload={"node": key, "config": node["config"], "values": inputs or state["source"]}) as log:
                    value = runner(release, key, values, state["source"])
                    log["payload"] = value
            else:
                value = runner(release, key, values, state["source"])
            return {"values": {key: value}}
        return process

    for key in release["order"]:
        g.add_node(key, step(key))
        parents = [e["source"] for e in release["workflow"]["edges"] if e["target"] == key]
        g.add_edge(parents or START, key)
    g.add_node("finish_run", lambda s: {"result": s["values"]["output"]})
    g.add_edge("output", "finish_run")
    g.add_edge("finish_run", END)
    return g


def run_graph(db, release, source, run_id):
    g = compiled_graph(release)
    if release["kind"] == "tracker":
        case = g.compile()
        g = StateGraph(RunState)

        def fanout(s):
            return [Send("case", {"source": s["source"] | {"cases": [row]}}) for row in s["source"]["cases"]]

        def evaluate(s):
            return {"parts": [case.invoke(s)["result"]]}

        g.add_conditional_edges(START, fanout)
        g.add_node("case", evaluate)
        g.add_node("join_cases", lambda s: {"result": merge_results(s["parts"])})
        g.add_edge("case", "join_cases")
        g.add_edge("join_cases", END)
    compiled = g.compile(checkpointer=PostgresSaver(db.conn))
    initial = {"source": source, "run_id": run_id, "release_id": release["id"]}
    return compiled.invoke(initial, db.thread("run", run_id), durability="sync")["result"]


class Ticket(TypedDict, total=False):
    ticket: str
    fingerprint: str
    answer: dict


def review(db, item, response=None):
    def wait(state):
        return {"answer": interrupt({"ticket": state["ticket"], "fingerprint": state["fingerprint"]})}

    g = StateGraph(Ticket)
    g.add_node("wait_for_review", wait)
    g.add_edge(START, "wait_for_review")
    g.add_edge("wait_for_review", END)
    graph = g.compile(checkpointer=PostgresSaver(db.conn))
    command = Command(resume=response) if response else {"ticket": item["id"], "fingerprint": item["binding"]}
    return graph.invoke(command, db.thread("review", item["id"]), durability="sync")
