"""Pip owns the conversation. Only an explicit reviewed brief enters the design subgraph."""
from contextvars import Context
from time import monotonic
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime

from factory.domain.conversation import Chat

from factory.application.services.factory_context import effort, protect, retrieve
from factory.application.services.studio_dag import compile_plan, library_index
from factory.application.services.teaching import Unavailable


class FactoryState(TypedDict, total=False):
    request: dict
    deadline: float
    knowledge: dict
    capabilities: dict
    reasoning: str
    candidate: dict
    compiled: dict
    issues: list[str]
    attempt: int
    verdict: str
    result: dict


class PipState(FactoryState, total=False):
    canvas: dict
    chat: bool


class ChatContext(TypedDict, total=False):
    # Private session and unfiltered incoming message never become graph state.
    session: str
    body: Chat
    catalog: dict
    extensions: object


def require_response(value):
    if not value:
        raise Unavailable("PROVIDER_UNAVAILABLE")
    return value


def make_pip(advisor, factory, conversation):
    def gather(state, runtime: Runtime[ChatContext]):
        request, ctx = state["request"], runtime.context
        # The caller has already checked the assessment. Keep raw rows outside graph state.
        capabilities = factory.capabilities(ctx["session"], ctx["catalog"], request["input_reports"], ctx["extensions"])
        library = library_index(request["recipes"])
        knowledge = retrieve(request["brief"], ctx["catalog"], request["input_reports"], library, request["language"])
        return {"knowledge": knowledge, "capabilities": capabilities, "reasoning": effort(request["brief"]),
                "attempt": 0, "deadline": monotonic() + 150}

    def view(state):
        request = state["request"]
        # Keep the matching rules local. Only skill names and operation vocabulary reach the planner.
        library = {key: [row["op"] for row in value["steps"]]
                   for key, value in state["knowledge"]["library"].items()}
        return {key: request[key] for key in ("brief", "language")} | state["capabilities"] | {
            "knowledge": state["knowledge"] | {"library": library}, "reasoning": state["reasoning"]}

    def plan(state):
        context = view(state)
        if state["attempt"]:
            context.update(previous=state["candidate"], critique=state["issues"], reasoning="high")
        candidate = require_response(advisor.project(context, deadline=state["deadline"]))
        return {"candidate": candidate, "attempt": state["attempt"] + 1, "reasoning": context["reasoning"]}

    def critique(state, runtime: Runtime[ChatContext]):
        candidate = state["candidate"]
        if "invalid" in candidate:
            return {"issues": [candidate["invalid"]], "verdict": "revise"}
        if "spec" not in candidate and "design" not in candidate:
            return {"result": {"clarify": protect(candidate["reply"])}, "verdict": "clarify"}
        try:
            if "design" in candidate:
                factory.check_table(candidate, state["capabilities"], runtime.context["catalog"])
                compiled = {}
            else:
                compiled = compile_plan(candidate["steps"], state["knowledge"])
        except (KeyError, TypeError, AttributeError, ValueError) as exc:
            reason = str(exc)[:180] if type(exc) is ValueError else "Check the node types, links and cycles"
            return {"issues": [protect(reason)], "verdict": "revise"}
        review = require_response(advisor.project(view(state) | {"candidate": candidate}, review=True,
                                                  deadline=state["deadline"]))
        if review["verdict"] == "clarify" and review["question"].strip():
            return {"result": {"clarify": protect(review["question"][:800])}, "verdict": "clarify"}
        issues = [protect(i[:300]) for i in review["issues"][:5]]
        if review["verdict"] != "pass":
            return {"issues": issues, "verdict": "revise"}
        return {"compiled": compiled, "verdict": "pass"}

    def route(state):
        if state["verdict"] == "revise":
            return "refine" if state["attempt"] < 2 else "return_to_pip"
        return "test" if state["verdict"] == "pass" else END

    def blocked(state):
        lead = ("Mình chưa thể kiểm chứng quy trình này. Bạn có thể làm rõ bước sau không?"
                if state["request"]["language"] == "vi" else
                "I couldn't verify this workflow. Could you clarify this step?")
        return {"result": {"clarify": " ".join([lead, *state["issues"][:2]])}}

    def test(state, runtime: Runtime[ChatContext]):
        request, candidate, compiled = state["request"], state["candidate"], state["compiled"]
        ctx = runtime.context
        # The assembly graph owns a separate checkpoint thread. Its human interrupt must not
        # suspend the stateless parent or inherit a LangGraph thread ID from the model call.
        job = Context().run(factory, ctx["session"], request["brief"], request["language"],
                            request["input_reports"], ctx["catalog"], candidate | compiled, ctx["extensions"])
        review = {"attempts": state["attempt"], "reasoning": state["reasoning"],
                  "catalog": state["knowledge"]["edition"], "sources": list(state["knowledge"]["evidence"])}
        return {"result": {"job": job, "review": review}}

    flow = StateGraph(FactoryState, context_schema=ChatContext)
    for key, handler in (("retrieve", gather), ("plan", plan), ("critique", critique),
                         ("refine", plan), ("return_to_pip", blocked), ("test", test)):
        flow.add_node(key, handler)
    flow.add_edge(START, "retrieve")
    flow.add_edge("retrieve", "plan")
    flow.add_edge("plan", "critique")
    flow.add_conditional_edges("critique", route, ["refine", "test", "return_to_pip", END])
    flow.add_edge("refine", "critique")
    flow.add_edge("return_to_pip", END)
    flow.add_edge("test", END)

    def answer(state):
        return {"result": require_response(advisor.answer(state["canvas"], False))}

    def discuss(state, runtime: Runtime[ChatContext]):
        ctx = runtime.context
        return {"result": conversation.reply(ctx["session"], ctx["body"])}

    def entry(state):
        if state.get("chat"):
            return "discuss"
        return "query" if "canvas" in state else "factory"

    pip = StateGraph(PipState, context_schema=ChatContext)
    pip.add_node("discuss", discuss)
    pip.add_node("factory", flow.compile(name="Agentic Factory"))
    pip.add_node("query", answer)
    pip.add_conditional_edges(START, entry, ["discuss", "query", "factory"])
    pip.add_edge("discuss", END)
    pip.add_edge("factory", END)
    pip.add_edge("query", END)
    return pip.compile(name="Pip")
