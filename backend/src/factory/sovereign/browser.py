"""Compile the observed sequence as typed LangGraph nodes. DOM effects stay in the extension."""
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from factory.domain.browser import Binding, Recipe, parameter


class Resolution(TypedDict):
    row: dict
    values: list[str | None]


def resolve_step(step: Binding):
    def visit(state: Resolution):
        return {"values": [*state["values"], parameter(step, state["row"])]}
    return visit


class BrowserWorkshop:
    def resolve(self, recipe: Recipe, row: dict):
        graph = StateGraph(Resolution)
        last = START
        for index, step in enumerate(recipe.steps):
            node = f"{index}_{step.kind}"
            graph.add_node(node, resolve_step(step))
            graph.add_edge(last, node)
            last = node
        graph.add_edge(last, END)
        result = graph.compile().invoke({"row": row, "values": []}, {"recursion_limit": 44})
        return result["values"]
