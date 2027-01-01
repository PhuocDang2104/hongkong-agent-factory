"""Shared model failures. Public Studio does not install the Recorder storage stack."""


class Busy(Exception):
    def __init__(self, retry_after: int = 5):
        super().__init__()
        self.retry_after = retry_after


# Telemetry exports only the exception class. Preserve the public 429 contract.
class SessionBusy(Busy):
    pass


class CapacityBusy(Busy):
    pass


class HourlyLimit(Busy):
    pass


class Unavailable(Exception):
    pass


class PlanningTimeout(Unavailable):
    def __init__(self):
        super().__init__("PLANNING_TIMEOUT")


class InvalidModelOutput(Unavailable):
    def __init__(self):
        super().__init__("INVALID_MODEL_OUTPUT")
