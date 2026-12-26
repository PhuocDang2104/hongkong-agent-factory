"""This service has no tab handles, stored recipes or capability to execute a plan."""
from factory.application.ports.browser import BrowserPlanner
from factory.domain.direct_browser import BrowserTask, Proposal, validate_plan


class DirectBrowser:
    def __init__(self, planner: BrowserPlanner, learning):
        self.planner = planner
        self.learning = learning

    def plan(self, session, task: BrowserTask):
        with self.learning.budget(session):
            proposal = self.learning.provider(self.planner.propose, task)
            try:
                return validate_plan(task, proposal)
            except ValueError:
                return Proposal(reason="ambiguous", edits=[])
