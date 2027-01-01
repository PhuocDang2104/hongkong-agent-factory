import pytest

from factory.application.ports.planning_errors import CapacityBusy, HourlyLimit, SessionBusy
from factory.application.services import teaching
from factory.bootstrap import teaching_service


def test_configured_budget_is_rolling_and_shared(monkeypatch):
    monkeypatch.setenv("ATOMS_PA_HOURLY_LIMIT", "600")
    now = 100.0
    monkeypatch.setattr(teaching, "monotonic", lambda: now)
    service = teaching_service()
    with service.budget("first"):
        pass
    now += 60
    for i in range(599):
        with service.budget(i % 2):
            pass
    now = 3699.5
    with pytest.raises(HourlyLimit) as blocked, service.budget("other"):
        pytest.fail("The shared limit must apply to new sessions too")
    assert blocked.value.retry_after == 1
    now += blocked.value.retry_after
    with service.budget("other"):
        pass
    with pytest.raises(HourlyLimit) as second, service.budget("first"):
        pytest.fail("Only the oldest slot has expired")
    assert second.value.retry_after == 60


def test_more_hourly_capacity_preserves_concurrency_guards(monkeypatch):
    monkeypatch.setenv("ATOMS_PA_HOURLY_LIMIT", "600")
    service = teaching_service()
    with service.budget("one"):
        with pytest.raises(SessionBusy), service.budget("one"):
            pytest.fail("Second concurrent request in one session")
        with service.budget("two"), service.budget("three"):
            with pytest.raises(CapacityBusy), service.budget("four"):
                pytest.fail("Fourth simultaneous request")
    assert not service.inflight and len(service.spent) == 3


@pytest.mark.parametrize("limit", ["0", "-1", "3601", "unlimited"])
def test_invalid_budget_cannot_remove_guard(monkeypatch, limit):
    monkeypatch.setenv("ATOMS_PA_HOURLY_LIMIT", limit)
    with pytest.raises(ValueError):
        teaching_service()
