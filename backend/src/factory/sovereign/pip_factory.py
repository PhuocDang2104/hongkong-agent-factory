"""Pip owns the conversation. Only an explicit reviewed brief enters the design subgraph."""
from time import monotonic
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from pydantic import ValidationError

from factory.application.telemetry import graph_step, isolated, observe
from factory.domain.conversation import Chat
from factory.domain.automation import Device
from factory.domain.links import hide
from factory.domain.manual_register import bind_register, register_form

from factory.application.services.factory_context import effort, protect, retrieve
from factory.application.services.skill_registry import graph_effects
from factory.application.services.verification_attempts import route_attempt, to_pip
from factory.application.services.verification_runner import normalize_flags
from factory.domain.intent import manifests
from factory.domain.projects import ProjectReview
from factory.application.services.studio_dag import compile_plan, library_index
from factory.application.ports.planning_errors import InvalidModelOutput, PlanningTimeout, Unavailable

# A repair must leave time for a separate critic. Never accept a late, unreviewed repair.
REVIEW_RESERVE_SECONDS = 8
MIN_REPAIR_SECONDS = 8


class FactoryState(TypedDict, total=False):
    request: dict
    deadline: float
    knowledge: dict
    capabilities: dict
    reasoning: str
    candidate: dict
    compiled: dict
    verification: dict
    examples: dict | None
    counterexample: dict | None
    issues: list[str]
    history: list[dict]
    reasonCode: str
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
    check_only: bool
    checked_plan: dict
    source_scope: str
    device: Device
    request_recipes: list
    suggestion: dict
    controls: list


def require_response(value):
    if not value:
        raise Unavailable("PROVIDER_UNAVAILABLE")
    return value


def resume_blocked(reason, locale):
    message = {
        "busy": ("Bạn hoàn tất phiên trình duyệt đang mở rồi thử lại nhé.",
                 "Please finish the active browser session first."),
        "setup": ("Agent này cần tiện ích ATOMS Skill Recorder 2.0 để xin quyền trên tab bạn chọn.",
                  "This agent needs ATOMS Skill Recorder 2.0 for access to the tabs you choose."),
        "recording": ("Bản ghi của agent đã ngừng chia sẻ hoặc đã đổi. Bạn muốn chọn kỹ năng khác không?",
                      "Its recording was changed or unshared. Which skill should replace it?"),
        "lookup": ("Mình chưa xác định được một dòng duy nhất. Bạn kiểm tra lại mã cần tra nhé.",
                   "That key doesn’t identify exactly one row. Could you check it?"),
        "stale": ("Nguồn hoặc kỹ năng của agent đã thay đổi. Mình chưa thể chạy lại.",
                  "The source or skill has changed. I can’t verify this run."),
    }
    return message[reason][0 if locale == "vi" else 1]


def make_pip(advisor, factory, conversation, automation=None, *, checks):
    def gather(state, runtime: Runtime[ChatContext]):
        request, ctx = state["request"], runtime.context
        # The caller has already checked the assessment. Keep raw rows outside graph state.
        capabilities = factory.capabilities(ctx["session"], ctx["catalog"], request["input_reports"], ctx["extensions"])
        library = library_index(request["recipes"])
        goal = hide(request["brief"])
        knowledge = retrieve(goal, ctx["catalog"], request["input_reports"], library, request["language"])
        # Only a fully assessed brief needs room for both output repair and the independent critic.
        # Keep quick checks of speculative alternatives on their original budget.
        budget = 150
        if ctx.get("check_only"):
            budget = 90 if request.get("intent", {}).get("decisions") else 45
        initial = bool(ctx.get("check_only") and not request.get("effect") and not library)
        deadline = monotonic() + budget
        criteria_request = request | {"controls": ctx["controls"]} if ctx.get("controls") else request
        prepared = checks.prepare(criteria_request, knowledge, capabilities, deadline, ctx.get("checked_plan"))
        return {"knowledge": knowledge, "capabilities": capabilities, "reasoning": effort(goal, initial=initial),
                "attempt": 0, "deadline": deadline, **prepared}

    def view(state):
        request = state["request"]
        # Keep the matching rules local. Only skill names and operation vocabulary reach the planner.
        library = {key: [row["op"] for row in value["steps"]]
                   for key, value in state["knowledge"]["library"].items()}
        requirements = {"acceptance": state["verification"]["summary"]} if state.get("verification") else {}
        return {**requirements, "brief": hide(request["brief"]), "language": request["language"],
                "intent": request.get("intent", {}),
                "effects": manifests(state["knowledge"]["available_skills"])} | state["capabilities"] | {
            "knowledge": state["knowledge"] | {"library": library}, "reasoning": state["reasoning"]}

    def execution_context(state, ctx):
        request = state["request"]
        return {"goal": hide(request["brief"]), "effect": request["effect"], "language": request["language"],
                "intent": request.get("intent", {}),
                "registry": automation.catalog(ctx["session"], ctx["catalog"], ctx["device"])}

    def plan(state, runtime: Runtime[ChatContext]):
        if (checked := runtime.context.get("checked_plan")) and not state["attempt"]:
            return {"candidate": {k: v for k, v in checked.items() if not k.startswith("_")}, "attempt": 1}
        deadline = state["deadline"] - REVIEW_RESERVE_SECONDS
        if state["attempt"] and deadline - monotonic() < MIN_REPAIR_SECONDS:
            raise PlanningTimeout
        if state["request"].get("effect"):
            context = execution_context(state, runtime.context)
            if state["attempt"]:
                context.update(previous=state["candidate"], feedback=state["issues"])
            proposed = automation.learning.provider(automation.advisor.plan, context, deadline)
            candidate = {"issue": proposed} if isinstance(proposed, str) else {"automation": proposed.model_dump()}
            return {"candidate": candidate, "attempt": state["attempt"] + 1}
        context = view(state)
        if state["attempt"]:
            context.update(previous=state["candidate"], critique=state["issues"], reasoning="high")
            if example := state.get("counterexample"):
                context["counterexample"] = example
        candidate = require_response(advisor.project(context, deadline=deadline))
        candidate = register_form(candidate, state.get("verification"))
        if state.get("verification") and isinstance(candidate.get("design"), dict):
            candidate = candidate | {"design": normalize_flags(candidate["design"],
                                        state["verification"].get("schema", {}),
                                        state["capabilities"].get("complete_fields"))}
        return {"candidate": candidate, "attempt": state["attempt"] + 1, "reasoning": context["reasoning"]}

    def critique(state, runtime: Runtime[ChatContext]):
        decision = assess(state, runtime)
        if state["request"].get("effect"):
            return decision
        return route_attempt(state, decision)

    def assess(state, runtime: Runtime[ChatContext]):
        candidate = state["candidate"]
        if state["request"].get("effect"):
            ctx = runtime.context
            pinned = bool(ctx.get("checked_plan"))
            result = automation.evaluate(ctx["session"], ctx["catalog"], ctx["device"], execution_context(state, ctx),
                                         candidate, state["deadline"], pinned)
            if pinned and result["verdict"] != "pass":
                return {"verdict": "clarify", "result": {"issue": "changed"}}
            return result
        if "invalid" in candidate:
            return {"issues": [candidate["invalid"]], "verdict": "revise", "reasonCode": "invalid_output"}
        if "spec" not in candidate and "design" not in candidate:
            return {"result": {"clarify": protect(candidate["reply"])}, "verdict": "clarify"}
        try:
            if "design" in candidate:
                factory.check_table(candidate, state["capabilities"], runtime.context["catalog"])
                compiled = {}
            else:
                compiled = compile_plan(candidate["steps"], state["knowledge"])
                bind_register(candidate, compiled, state.get("verification"))
            if runtime.context.get("check_only"):
                factory.preflight(candidate | compiled, state["request"], runtime.context)
        except (KeyError, TypeError, AttributeError, ValueError, ArithmeticError) as exc:
            if runtime.context.get("checked_plan"):
                return {"verdict": "clarify", "result": {"issue": "changed"}}
            reason = str(exc)[:180] if type(exc) is ValueError else "Check the node types, links and cycles"
            return {"issues": [protect(reason)], "verdict": "revise", "reasonCode": "unsupported"}
        pinned = runtime.context.get("checked_plan")
        # Budget examples and sandbox time against the same absolute deadline as the plan.
        budget = state["deadline"] - (0 if pinned else REVIEW_RESERVE_SECONDS)
        if monotonic() >= budget:
            raise PlanningTimeout
        examples, failure = checks.verify(state | {"deadline": budget}, compiled, runtime.context["catalog"], pinned,
                                          runtime=runtime.context)
        if monotonic() >= budget:
            raise PlanningTimeout
        if failure:
            if pinned:
                return {"verdict": "clarify", "result": {"issue": "changed"}}
            return {"examples": examples, "counterexample": failure.get("example"),
                    "issues": [failure["issue"]], "verdict": "revise"}
        if pinned and state["attempt"] == 1:
            # The critic already reviewed this exact candidate and brief. We just recompiled
            # it against the current registry. Assembly and sandbox checks still follow.
            return {"compiled": compiled, "examples": examples, "verdict": "pass"}
        candidate_view = view(state) | {"candidate": candidate}
        if examples and "coverage" in examples:
            candidate_view["coverage"] = examples["coverage"]
        if compiled.get("graph"):
            candidate_view["realized"] = graph_effects(compiled["graph"])
        response = require_response(advisor.project(candidate_view, review=True,
                                                    deadline=state["deadline"]))
        # Recheck at the graph boundary even if an alternate advisor bypasses the model adapter.
        try:
            review = ProjectReview.model_validate(response)
        except ValidationError:
            raise InvalidModelOutput from None
        if review.verdict == "clarify":
            return {"result": {"clarify": protect(review.question)}, "verdict": "clarify"}
        if review.verdict == "revise":
            return {"issues": [protect(i) for i in review.issues], "examples": examples, "verdict": "revise"}
        return {"compiled": compiled, "examples": examples, "verdict": "pass"}

    def route(state):
        if state["verdict"] == "revise":
            attempts = 3 if state["request"].get("effect") else 2
            if state.get("verification") and state["deadline"] - monotonic() < (
                    MIN_REPAIR_SECONDS + REVIEW_RESERVE_SECONDS):
                return "return_to_pip"
            return "refine" if state["attempt"] < attempts else "return_to_pip"
        return "test" if state["verdict"] == "pass" else END

    def blocked(state, runtime: Runtime[ChatContext]):
        if state.get("reasonCode"):
            return {"result": to_pip(state, state["request"]["language"] == "vi")}
        lead = ("Mình chưa thể kiểm chứng quy trình này. Bạn có thể làm rõ bước sau không?"
                if state["request"]["language"] == "vi" else
                "I couldn't verify this workflow. Could you clarify this step?")
        if state.get("counterexample"):
            return {"result": {"issue": "business_check", "stuck": "unverified"}}
        result = {"clarify": " ".join([lead, *state["issues"][:2]])}
        if runtime.context.get("check_only"):
            result["stuck"] = "unsafe" if "UNSAFE_GOAL" in state["issues"] else "unverified"
        return {"result": result}

    def test(state, runtime: Runtime[ChatContext]):
        request, candidate, compiled = state["request"], state["candidate"], state["compiled"]
        ctx = runtime.context
        if "binding" in compiled:
            if ctx.get("check_only"):
                return {"result": {"checked_plan": compiled | {"_attempts": state["attempt"]}}}
            attempts = (ctx.get("checked_plan") or {}).get("_attempts", state["attempt"])
            job = automation.preview(compiled, request, attempts)
            return {"result": {"job": job, "review": {"attempts": attempts,
                                                       "prechecked": bool(ctx.get("checked_plan"))}}}
        if ctx.get("check_only"):
            # A scope proposal cannot start a job, stage generated code or grant approval.
            checked = candidate | {"_attempts": state["attempt"]}
            if verification := state.get("verification"):
                checked["_verification"] = verification
                checked["_history"] = state.get("history", [])
            if examples := state.get("examples"):
                checked["_examples"] = examples
            return {"result": {"checked_plan": checked}}
        # The assembly graph owns a separate checkpoint thread. Its human interrupt must not
        # suspend the stateless parent or inherit a LangGraph thread ID from the model call.
        assembly = candidate | compiled
        if state.get("examples", {}) and state["examples"].get("deferred"):
            assembly["_verification"] = state["verification"]
        job = isolated(factory)(ctx["session"], request["brief"], request["language"],
                            request["input_reports"], ctx["catalog"], assembly, ctx["extensions"])
        review = {"attempts": state["attempt"], "reasoning": state["reasoning"],
                  "catalog": state["knowledge"]["edition"], "sources": list(state["knowledge"]["evidence"])}
        if pin := state.get("verification"):
            review["verification"] = {"digest": pin["suite_digest"], "seed": pin["seed"],
                                      "history": (ctx.get("checked_plan") or {}).get("_history", state["history"])}
        if tests := state.get("examples"):
            count = tests.get("count", len(tests.get("suite", {}).get("cases", [])))
            if tests.get("deferred"):
                count = getattr(job, "verified_batches", 0)
                if not count:
                    return {"result": {"issue": "business_check", "stuck": "unverified"}}
            review["business_test"] = {"scope": tests["kind"], "passed": count}
        if ctx.get("checked_plan") and state["attempt"] == 1:
            review["prechecked"] = True
            review["attempts"] = ctx["checked_plan"].get("_attempts", 1)
        return {"result": {"job": job, "review": review}}

    flow = StateGraph(FactoryState, context_schema=ChatContext)
    for key, handler in (("retrieve", gather), ("plan", plan), ("critique", critique),
                         ("refine", plan), ("return_to_pip", blocked), ("test", test)):
        flow.add_node(key, graph_step(key, handler))
    flow.add_edge(START, "retrieve")
    flow.add_conditional_edges("retrieve", lambda s: END if s.get("result") else "plan", ["plan", END])
    flow.add_edge("plan", "critique")
    flow.add_conditional_edges("critique", route, ["refine", "test", "return_to_pip", END])
    flow.add_edge("refine", "critique")
    flow.add_edge("return_to_pip", END)
    flow.add_edge("test", END)

    factory_graph = flow.compile(name="Agentic Factory")

    def answer(state):
        view = state["canvas"]
        answer = advisor.answer(view, False)
        if not answer and "observed_edit" in view:
            return {"result": {"reply": None}}
        return {"result": require_response(answer)}

    def discuss(state, runtime: Runtime[ChatContext]):
        ctx = runtime.context
        body = ctx["body"]

        def check_alternative(brief, catalog, effect="", *, decisions=None, source_scope="", controls=()):
            request = dict(brief=brief, language=body.locale, input_reports=body.input_reports,
                           recipes=ctx.get("request_recipes", []), effect=effect,
                           intent={"decisions": decisions or {}})
            probe = dict(session=ctx["session"], extensions=ctx.get("extensions"), catalog=catalog,
                         check_only=True, device=body.device, source_scope=source_scope)
            if controls:
                probe["controls"] = controls
            try:
                with observe("factory.precheck", "agent", check_only=True, payload=request) as check:
                    result = isolated(factory_graph.invoke)({"request": request}, context=probe)["result"]
                    check["outcome"] = "checked" if "checked_plan" in result else "blocked"
                    check["payload"] = result
            except TimeoutError:
                raise PlanningTimeout from None
            except ValueError:
                return None
            if decisions is not None and result.get("reasonCode") and "checked_plan" not in result:
                return {"issue": result.get("issue", "verification"), "reasonCode": result["reasonCode"],
                        "clarify": result.get("clarify", "")}
            if effect and "issue" in result:
                return {"issue": result["issue"]}
            return result.get("checked_plan")

        saved = automation.library(ctx["session"]) if automation and body.view.discovery else []
        result = conversation.reply(ctx["session"], body, check_alternative=check_alternative,
                                    saved_items=saved, suggestion=ctx.get("suggestion"))
        if project := result.get("resume"):
            item = next(a for a in saved if a["id"] == project)
            reason = automation.check_resume(ctx["session"], body, item, result.get("lookup", ""))
            if reason:
                result.pop("resume")
                result.pop("lookup", None)
                result["reply"] = resume_blocked(reason, body.locale)
        return {"result": result}

    def entry(state):
        if state.get("chat"):
            return "discuss"
        return "query" if "canvas" in state else "factory"

    pip = StateGraph(PipState, context_schema=ChatContext)
    pip.add_node("discuss", discuss)
    pip.add_node("factory", factory_graph)
    pip.add_node("query", answer)
    pip.add_conditional_edges(START, entry, ["discuss", "query", "factory"])
    pip.add_edge("discuss", END)
    pip.add_edge("factory", END)
    pip.add_edge("query", END)
    return pip.compile(name="Pip")
