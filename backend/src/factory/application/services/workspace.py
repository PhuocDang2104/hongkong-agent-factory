from factory.application.ports.workspace import SampleRunner
from factory.application.services.teaching import Learning
from factory.domain.workspace import Check, checked_row, compile_recording, orders
from factory.sovereign.recorder import Conflict


class Workspace:
    def __init__(self, learning: Learning, runner: SampleRunner):
        self.learning, self.runner = learning, runner

    def sources(self):
        return orders(self.learning.catalog())

    def check(self, check: Check):
        catalog = self.learning.catalog()
        if catalog["revision"] != check.revision:
            raise Conflict
        program, edit, plan = compile_recording(catalog, check)
        return checked_row(check, self.runner.run(catalog, program, edit), plan)
