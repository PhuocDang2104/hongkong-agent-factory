from collections import deque
from threading import Lock
from time import monotonic

from factory.application.ports.recorder import Advisor, Turn
from factory.domain.invoices import SIGNS, SCOPES
from factory.sovereign.knowledge_store import SECRET, mask
from factory.sovereign.recorder import ORDERS, RULE


def display_answer(text):
    # The general identifier mask also matches grouped nine-digit VND amounts.
    # Only preserve numeric matches which are exact values of published demo fixtures.
    amounts = {str(row[field]) for row in ORDERS for field in ("amount", "billed")}

    def clean(match):
        value = match.group()
        if value.replace(".", "").replace(" ", "") in amounts:
            return value
        return "[masked]"

    return SECRET.sub(clean, text)


class Assistant:
    """Bound requests globally for the isolated test service. No remote conversation state."""
    def __init__(self, advisor: Advisor):
        self.advisor = advisor
        self.lock = Lock()
        self.spent = deque()
        self.inflight = set()

    def reply(self, session, turn: Turn, job):
        with self.lock:
            now = monotonic()
            while self.spent and self.spent[0] < now - 3600:
                self.spent.popleft()
            if session in self.inflight or len(self.inflight) >= 4 or len(self.spent) >= 100:
                return None
            self.spent.append(now)
            self.inflight.add(session)
        try:
            choices = {}
            for action in turn.actions:
                if action in SIGNS or action in ("formula_plus", "formula_minus"):
                    choices["sign"] = {"formula_plus": SIGNS[0], "formula_minus": SIGNS[1]}.get(action, action)
                if action in SCOPES:
                    choices["scope"] = action
            context = {"locale": turn.locale, "step": turn.step, "choices": choices,
                       "trace": turn.actions[-12:], "policy": {"DC-04": RULE[5 if turn.locale == "vi" else 6]},
                       "sample_orders": ORDERS, "source": "synthetic", "demo_invoice": "HD-010",
                       "recent": [mask(s[:550]) for s in turn.recent], "utterance": mask(turn.text)}
            if job and turn.step in ("factory", "run"):
                context["phase"] = job["phase"]
                if job["result"]:
                    context["displayed_result"] = job["result"]["rows"]
            answer, usage = self.advisor.respond(context)
            if turn.step in ("factory", "run"):
                answer.sign = answer.scope = None
            return {**answer.model_dump(), "reply": display_answer(answer.reply), **usage}
        finally:
            with self.lock:
                self.inflight.discard(session)
