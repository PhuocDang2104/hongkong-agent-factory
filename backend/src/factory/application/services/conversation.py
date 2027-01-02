"""Read-only conversation, validated previews and a separate, user-driven draft adoption."""
import re
from collections import OrderedDict
from copy import deepcopy
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from time import monotonic
from uuid import uuid4

from factory.application.ports.browser import Sources
from factory.application.ports.conversation import ConversationalModel
from factory.application.ports.teaching import Findings, Suggestion
from factory.application.services.browser import checked_rows
from factory.application.services.agents import SavedAgents
from factory.application.services.teaching import Learning, shareable, training_message, validated
from .privacy import ALIAS, protect_text, semantic
from .private_table import summary_answer
from .privacy_intake import ColumnReview
from factory.application.services.skill_registry import capabilities
from factory.domain.conversation import Chat, Note, Preview, QueryTurn, View
from factory.domain.links import Links
from factory.domain.requirements import Evaluation
from factory.domain.sheets import OPERATORS, Program, ensure, execute
from factory.domain.training_graph import MEANINGS, planner_context, record_key
from factory.domain.workflow import digest
from factory.sovereign.knowledge_store import mask
from factory.sovereign.recorder import Conflict


def ref(item):
    return {"id": item["id"], "version": item["version"]} if item else None


def stamp(draft, job):
    return digest([ref(draft), ref(job), job and job["phase"], job and job["result"]])


def selection(view: View, draft, job):
    """Resolve exactly what Review.tsx renders, including a changed batch or an unsaved edit."""
    if view.page == "review":
        if not job or not view.job or view.job.model_dump() != ref(job):
            raise Conflict
        batch = view.batch or "changed"
        edit = view.edit.model_dump() if view.edit else None
        result = job["result"]
        if result and result["code"] == batch and result.get("edit") == edit:
            return {"label": "run", "batch": batch, "rows": result["rows"], "saved": bool(result["receipt"])}
        if edit:
            return {"label": "edit_not_run", "batch": batch}
        if job["report"]:
            return {"label": "tested", "batch": batch,
                    "rows": job["report"]["rows" if batch == "sample" else "changed"]}
        return {"label": "no_test_yet"}
    if view.page == "proposal" and (not draft or not view.draft or view.draft.model_dump() != ref(draft)):
        raise Conflict
    if view.page == "canvas" and job and job["result"]:
        return {"label": "last_recorder_run", "batch": job["result"]["code"], "rows": job["result"]["rows"]}
    if draft and draft["preview"] and view.page in ("proposal", "canvas", "home", "catalog", "assistant"):
        return {"label": "draft_preview", "rows": draft["preview"]["rows"]}
    return {"label": "no_visible_rows"}


def program_snapshot(draft):
    if not draft:
        return None
    plan = draft["suggestion"]
    return {"title": plan["title"], "state": plan["state"], "source": plan["source"],
            "steps": plan["steps"], "last_question": plan["reply"] if plan["state"] == "clarify" else "",
            "observations": [r["fact"] for r in draft["findings"]["observations"][-8:]]}


def context(request: Chat, catalog, draft, job, visible, links: Links):
    def clean(value):
        return training_message(links.hide(value), catalog)

    view = request.view
    turns = []
    for exchange in request.history:
        turn = {"user": clean(exchange.user), "assistant": clean(exchange.assistant)}
        if view.discovery and (prior := exchange.discovery):
            turn["discovery"] = {"stage": prior.stage, "choices": [clean(c) for c in prior.choices],
                                 "brief": clean(prior.brief)}
        turns.append(turn)
    return {
        "discovery": view.discovery,
        **({"verified_column_statistics": request._statistics} if request._statistics else {}),
        **({"capabilities": capabilities(catalog, request.input_reports, request.device)} if view.discovery else {}),
        **({"references": [{"name": clean(f.name), "text": text[:60_000],
                            "clipped": f.clipped or len(text) > 60_000}
                            for f in request.references for text in [clean(f.text)]]} if request.references else {}),
        "language": request.locale, "today_in_Vietnam": datetime.now(timezone(timedelta(hours=7))).date().isoformat(),
        "workspace": {"page": view.page, "section": clean(view.section), "canvas_agent": clean(view.agent),
                      "demo_role": clean(view.role), "matching_role_sample": clean(view.sample),
                      "recorder_draft": program_snapshot(draft),
                      "review": {"phase": job["phase"], "title": job["trace"]["title"],
                                 "program": job["spec"]["program"]} if job else None,
                      "result": {k: v for k, v in visible.items() if k != "rows"},
                      "row_count": len(visible["rows"]) if "rows" in visible else None},
        "graph": {"tables": {k: {"columns": list(t["fields"]), "meaning": MEANINGS.get(k, k), **record_key(t),
                                 "linked_rules": t.get("binding", {}).get("policies", [])}
                             for k, t in catalog["tables"].items()},
                  **({} if view.discovery else {"operators": {k: v for k, v in OPERATORS.items()
                                                            if k in catalog["skills"]}}),
                  "joins": [[p["from"], p["key"], p["to"]] for p in catalog["paths"]]},
        **({"workspace_demo": view.workspaceDemo} if view.workspaceDemo else {}),
        "preferences": [] if view.workspaceDemo else [clean(note) for note in request.preferences],
        "conversation": turns, "memory_summary": clean(request.memory_summary),
        "latest_user_message": clean(request.message),
    }


def preview_plan(catalog, proposal, old, message):
    if proposal.intent == "revise" and old is None:
        raise ValueError("NO_DRAFT_TO_REVISE")
    prior = old if proposal.intent == "revise" else None
    program = {"source": proposal.source, "steps": [step.model_dump() for step in proposal.steps]}
    if old and old["spec"] and old["spec"]["program"] == program:
        raise ValueError("UNCHANGED")
    refs = deepcopy(prior["refs"]) if prior else {}
    number = max((int(k[1:]) for k in refs if k.startswith("U")), default=0) + 1
    ensure(number <= 99, "NEW_DRAFT_REQUIRED")
    key = f"U{number}"
    # An explicit adoption may keep a proposed program, never the temporary chat behind it.
    refs[key] = program if message is None else {"user": message}
    findings = prior["findings"] if prior else Findings(observations=[], unclear=[], candidates=[]).model_dump()
    evidence = []
    for step in program["steps"]:
        citations = [key]
        if prior and prior["suggestion"]["source"] == proposal.source:
            before = prior["suggestion"]
            if step in before["steps"]:
                citations = before["evidence"][before["steps"].index(step)]
        evidence.append(citations)
    suggestion = Suggestion(state="ready", title=proposal.title, reply=proposal.title, choices=[],
                            source=proposal.source, steps=proposal.steps, evidence=evidence)
    spec, preview = validated(catalog, suggestion, refs, findings, None)
    turns = prior["turns"][-15:] if prior else []
    if message is not None:
        turns.append({"message": message, "reply": proposal.title})
    return {"id": prior["id"] if prior else str(uuid4()), "version": prior["version"] + 1 if prior else 1,
            "refs": refs, "turns": turns,
            "findings": findings, "suggestion": suggestion.model_dump(), "usage": [],
            "revision": catalog["revision"], "graph": catalog["source"], "spec": spec, "preview": preview}


class Tools:
    def __init__(self, catalog, draft, visible, data, sources):
        self.catalog, self.draft, self.visible = catalog, draft, visible
        self.data, self.sources = data, sources
        self.plan = self.note = self.discovery = None
        self.assessment: Evaluation | None = None
        self.used = []

    def invoke(self, name, args):
        try:
            result = self.read(name, args)
        except (ValueError, TypeError, IndexError, KeyError, ArithmeticError) as error:
            code = str(error) if type(error) is ValueError and str(error).isupper() else "INVALID_ARGUMENTS"
            return {"error": code[:48]}
        if self.data["discovery"] and name in ("query_table", "graph_details", "read_connector"):
            self.data.setdefault("observed", {})[name + ":" + str(args.get("source", args.get("name")))] = result
        self.used.append({"name": name, "source": args.get("source", args.get("name", "")),
                          "count": len(result["rows"]) if "rows" in result else None})
        return result

    def read(self, name, args):
        if name == "read_results" and not args:
            return self.visible
        if name == "query_table":
            if self.data["discovery"]:
                ensure(set(args) == {"source"}, "READ_ONLY_SOURCE")
                args = {"source": args["source"], "steps": []}
            program = Program.model_validate(args)
            return execute(self.catalog, program).view()
        if name == "graph_details" and set(args) == {"source"}:
            key = args["source"]
            details = planner_context(self.catalog, self.data["language"], [key])
            return {"source": details["tables"][key], "rules": details["rules_for_context_only"],
                    "joins": details["lookup_paths"],
                    **({} if self.data["discovery"] else {"skills": details["skills"]})}
        if name == "read_connector" and set(args) == {"name"} and args["name"] in ("rest", "excel", "sheets"):
            try:
                rows, _, demo = self.sources.read(args["name"], sample_only=True)
                ensure(demo, "PRIVATE_CONNECTOR")
                checked_rows(rows, sample_currency=args["name"] != "rest")
            except Exception:
                raise ValueError("SAMPLE_UNAVAILABLE") from None
            return {"simulated": True, "rows": rows}
        if name == "suggest_memory" and not self.data.get("workspace_demo"):
            note = Note.model_validate(args)
            ensure(mask(note.text) == protect_text(note.text) == note.text and not ALIAS.search(note.text)
                   and "[masked]" not in note.text
                   and not re.search(r"password|passcode|mật khẩu|api.?key|token|secret|mã pin|otp\b|số tài khoản|"
                                     r"https?://|cccd|[A-Za-z0-9_-]{32,}", note.text, re.I), "PRIVATE_NOTE")
            ensure((note.text in self.data["preferences"]) == (note.action == "forget"), "CHECK_SAVED_NOTES")
            self.note = note.model_dump()
            return {"awaiting_user_button": True, "preference": self.note}
        if name == "prepare_query" and self.data["discovery"]:
            args = args.copy()
            # A combined report is internal to this tool call. It never comes from the browser.
            assessment = None
            if "decisions" in args or "feasibility" in args:
                assessment = {"decisions": args.pop("decisions"), "feasibility": args.pop("feasibility"),
                              "claims": args.pop("claims", [])}
            if args.get("stage") == "ready" and args.get("brief") == "$request":
                args["brief"] = self.data["latest_user_message"]
            turn = QueryTurn.model_validate(args)
            for value in (turn.brief, *turn.choices):
                ensure(shareable(value, self.catalog, [self.data["latest_user_message"],
                                 *(x["user"] for x in self.data["conversation"])]), "PRIVATE_BRIEF")
            self.assessment = Evaluation.from_turn(turn, **assessment) if assessment else None
            self.discovery = turn.model_dump(exclude={"reply"})
            return {"reply": turn.reply}
        if name == "propose_workflow" and not self.data["discovery"]:
            proposed = Preview.model_validate(args)
            if self.data["workspace"]["page"] == "agent":
                # A saved agent is immutable. A requested change proposes a fresh draft, never a
                # revision of the unrelated draft that may also be open in this browser.
                proposed = proposed.model_copy(update={"intent": "create"})
            message = None if self.data.get("workspace_demo") else self.data["latest_user_message"]
            self.plan = preview_plan(self.catalog, proposed, self.draft, message)
            return {"awaiting_user_button": True, "title": proposed.title, "rows": self.plan["preview"]["rows"]}
        raise ValueError("INVALID_TOOL")


@dataclass
class Pending:
    expires: float
    session: object
    expected: str
    draft: dict


class Conversation:
    def __init__(self, learning: Learning, model: ConversationalModel, sources: Sources,
                 assessments, agents: SavedAgents | None = None):
        self.assessments = assessments
        self.learning, self.model, self.sources = learning, model, sources
        self.agents = agents
        self.pending = OrderedDict()
        self.columns = ColumnReview()

    def expire(self):
        while self.pending and next(iter(self.pending.values())).expires <= monotonic():
            self.pending.popitem(last=False)

    def reply(self, session, request: Chat, *, check_alternative=None, saved_items=None, suggestion=None):
        learning = self.learning
        with learning.budget(session):
            # Admission must precede any mutation of pending decisions. A column
            # question supersedes earlier build grants just like an ordinary turn.
            request, question = self.columns.check(session, request)
            if question:
                self.assessments.pause(session, request.thread)
                return question
            snapshot = learning.context(session)
            catalog, draft, job = (snapshot[k] for k in ("catalog", "draft", "job"))
            # A new project is independent of an older Recorder preview in this browser.
            shown_draft, shown_job = (None, None) if request.view.discovery else (draft, job)
            visible = selection(request.view, shown_draft, shown_job)
            saved = None
            if request.view.page == "agent":
                ensure(self.agents and request.view.saved, "NO_SAVED_AGENT")
                receipt = request.view.receipt if request.view.history_run else None
                saved = self.agents.get(session, request.view.saved, receipt)
                result = saved["latest"]
                if request.view.receipt != (result and result["receipt"]):
                    raise Conflict
                visible = ({"label": "saved_run", "batch": result["batch"], "rows": result["rows"], "saved": True}
                           if result else {"label": "not_run"})
            links = Links([*(turn.user for turn in request.history), request.message])
            data = context(request, catalog, shown_draft, shown_job, visible, links)
            if saved:
                data["workspace"]["canvas_agent"] = {
                    "title": training_message(saved["title"], catalog), "program": saved["spec"]["program"],
                    "selected_run": saved["latest"] and saved["latest"]["at"], "history": request.view.history_run}
                data["workspace"]["recorder_draft"] = None
                data["workspace"]["review"] = None
            if self.agents and request.view.page == "assistant":
                library = self.agents.index(session)["agents"]
                data["workspace"]["agent_count"] = len(library)
                data["workspace"]["recent_agents"] = [
                    {"title": training_message(a["title"], catalog), "source": a["source"],
                     "last_run": a["lastRun"] and a["lastRun"]["at"]} for a in library[:6]]
            selected_plan = None
            if request.view.discovery:
                data["workspace"]["automations"] = [{"slot": i, "title": item["title"],
                                                    "lookup_key": "" if "source" in item["tabs"] else item["match"]}
                                                     for i, item in enumerate(saved_items or [], 1)]
                selected_plan, decision_check = self.assessments.previous(session, request, data, catalog)
                if suggestion and "selected_scope" not in data:
                    data["selected_scope"] = data["latest_user_message"]
                    selected_plan = suggestion
                if data.get("selected_scope") == "" or decision_check and decision_check.cancel:
                    self.assessments.pause(session, request.thread)
                    return {"reply": ("Mình dừng ở đây. Khi muốn tiếp tục, bạn có thể mở lại cuộc trò chuyện này."
                                      if request.locale == "vi" else "I’ll pause here. You can return to this chat later."),
                            "tools": [], "memory": None, "proposal": None, "discovery": None}
            tools = Tools(catalog, draft, visible, data, self.sources)
            started = monotonic()
            answer = learning.provider(self.model.reply, data, tools.invoke)
            if saved:
                current = self.agents.get(session, request.view.saved, receipt)
                if current["latest"] != saved["latest"]:
                    raise Conflict
            result = {"reply": training_message(semantic(answer), catalog), "tools": tools.used,
                      "memory": tools.note, "proposal": None}
            if request.view.discovery:
                result["discovery"] = None
                proposed = tools.discovery
                if selected_plan:
                    proposed = {"stage": "ready", "brief": data["selected_scope"], "choices": []}
                if not proposed and decision_check and decision_check.answer:
                    proposed = {"stage": "ready", "brief": data["latest_user_message"], "choices": []}
                if not proposed:
                    audit = self.assessments.audit(learning, {
                        "phase": "chat", "user": data["latest_user_message"], "answer": result["reply"],
                        "saved": data["workspace"].get("automations", []),
                    })
                    if audit.intent == "request":
                        proposed = {"stage": "ready", "brief": data["latest_user_message"], "choices": []}
                    elif audit.intent == "reuse":
                        if 1 <= audit.saved_slot <= len(saved_items or []):
                            result["resume"] = saved_items[audit.saved_slot - 1]["id"]
                            result["lookup"] = audit.lookup
                            result["reply"] = ("Bạn xem lại tác vụ và xác nhận chạy nhé." if request.locale == "vi"
                                               else "Review the saved task and confirm this run.")
                        else:
                            result["reply"] = ("Bạn muốn chạy lại agent nào?" if request.locale == "vi"
                                               else "Which saved agent would you like to run?")
                    elif audit.intent != "dialogue":
                        result["reply"] = ("Mình chưa xác minh được thao tác đó. Bạn muốn xử lý dữ liệu nào?"
                                           if request.locale == "vi" else
                                           "I can’t verify that operation. Which data do you want to work with?")
                if proposed:
                    self.assessments.check(session, request, data, proposed, result, learning, catalog,
                                           links=links, allow_retry=monotonic() - started < 165,
                                           selected_plan=selected_plan, inline=tools.assessment, decision_check=decision_check,
                                           check_alternative=check_alternative if monotonic() - started < 145 else None)
            with learning.lock:
                space = learning.current(session)
                expected = stamp(draft, job)
                if stamp(space.draft, space.job.view() if space.job else None) != expected:
                    raise Conflict
                self.expire()
                if tools.plan:
                    ticket = str(uuid4())
                    self.pending[ticket] = Pending(monotonic() + 600, session, expected, tools.plan)
                    while len(self.pending) > 64:
                        self.pending.popitem(last=False)
                    result["proposal"] = {"ticket": ticket, "title": tools.plan["suggestion"]["title"],
                                          "program": tools.plan["spec"]["program"],
                                          "count": len(tools.plan["preview"]["rows"]),
                                          "replaces": bool(draft or job), "phase": job and job["phase"]}
            # A completed local computation is a tool result. A non-building assessment
            # must not discard it when deciding there is no workflow to create.
            if (not result.get("discovery") and not result.get("resume") and not result.get("proposal")
                    and (answer := summary_answer(request))):
                result["reply"] = answer
                result["tools"].append({"name": "sheet.aggregate", "source": "",
                                        "count": request._statistics[0]["numeric_rows"]
                                        if len(request._statistics) == 1 else None})
            result["reply"] = links.plain(result["reply"])
            return result

    def adopt(self, session, ticket):
        learning = self.learning
        catalog = learning.catalog()
        with learning.lock:
            self.expire()
            pending = self.pending.get(ticket)
            if not pending or pending.session != session:
                raise Conflict
            space = learning.current(session)
            current = stamp(space.draft, space.job.view() if space.job else None)
            if (current != pending.expected or pending.expires <= monotonic()
                    or pending.draft["revision"] != catalog["revision"]):
                raise Conflict
            self.pending.pop(ticket)
            space.draft = pending.draft
            space.job = None
            return space.draft
