"""Pip owns the conversation. Only an explicit reviewed brief enters the design subgraph."""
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


class ChatContext(TypedDict):
    # Private session and unfiltered incoming message never become graph state.
    session: str
    body: Chat


def require_response(value):
    if not value:
        raise Unavailable("PROVIDER_UNAVAILABLE")
    return value


def make_pip(learning, advisor, factory, conversation):
    def gather(state):
        request = state["request"]
        # Leave headroom for serialization and the public 110s PA proxy timeout.
        deadline = monotonic() + 96
        library = library_index(request["recipes"])
        knowledge = retrieve(request["brief"], learning.catalog(), request["input_reports"], library, request["language"])
        return {"knowledge": knowledge, "reasoning": effort(request["brief"]), "attempt": 0, "deadline": deadline}

    def view(state):
        request = state["request"]
        # Keep the matching rules local. Only skill names and operation vocabulary reach the planner.
        library = {key: [row["op"] for row in value["steps"]]
                   for key, value in state["knowledge"]["library"].items()}
        return {key: request[key] for key in ("brief", "language", "history", "memory_summary")} | {
            "knowledge": state["knowledge"] | {"library": library}, "reasoning": state["reasoning"]}

    def plan(state):
        context = view(state)
        if state["attempt"]:
            context.update(previous=state["candidate"], critique=state["issues"], reasoning="high")
        candidate = require_response(advisor.project(context, deadline=state["deadline"]))
        return {"candidate": candidate, "attempt": state["attempt"] + 1, "reasoning": context["reasoning"]}

    def critique(state):
        candidate = state["candidate"]
        if "invalid" in candidate:
            return {"issues": [candidate["invalid"]], "verdict": "revise"}
        if "spec" not in candidate:
            return {"result": {"clarify": protect(candidate["reply"])}, "verdict": "clarify"}
        try:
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

    def test(state):
        request, candidate, compiled = state["request"], state["candidate"], state["compiled"]
        job = factory(request["project"], request["brief"], candidate | compiled)
        draft = job.draft()
        return {"result": {"factory": draft, "checkpoints": job.checkpoints, "skills": compiled["skills"],
                           "spec": candidate["spec"], "reply": protect(candidate["reply"]),
                           "model": candidate["model"], "created_skills": compiled["created"],
                           "review": {"attempts": state["attempt"], "reasoning": state["reasoning"],
                                      "catalog": state["knowledge"]["edition"],
                                      "sources": list(state["knowledge"]["evidence"])}}}

    flow = StateGraph(FactoryState)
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
