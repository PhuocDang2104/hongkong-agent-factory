from datetime import UTC, datetime, timedelta
from unittest import TestCase
from uuid import uuid4

from pydantic import ValidationError

from factory.application.ports.studio import Change, Conflict, Settings, SupplierConfig, TrackerCommand
from factory.application.services.supplier import advance, due, idle


NOW = datetime(2026, 12, 22, 0, tzinfo=UTC)  # Tuesday 08:00 HKT
ALL_DAYS = [1, 2, 3, 4, 5, 6, 7]
SETTINGS = dict(action="report", keywords="", source="", next="", frequency="daily", clock="08:00")


def step(state, action, now=NOW, automatic=False, **payload):
    cmd = TrackerCommand(mutation=uuid4(), revision=state["revision"], action=action, **payload)
    return advance(state, cmd, now, automatic=automatic)[0]


class ScheduleTests(TestCase):
    def test_preview_and_live_schedule_have_separate_weekdays(self):
        preview = step(idle(), "preview", config=SupplierConfig(gmail=False, scheduleDays=[1, 3, 5]))
        self.assertEqual(preview["scheduleDays"], [1, 3, 5])
        with self.assertRaises(Conflict):
            step(preview, "schedule", scheduleDays=[2])
        review = step(preview, "run")
        enabled = step(review, "schedule")
        changed = step(enabled, "schedule", time="08:00", scheduleDays=[3, 7])
        self.assertEqual(changed["config"], preview["config"])
        self.assertEqual(changed["scheduleDays"], [3, 7])
        self.assertFalse(due(changed, NOW + timedelta(days=1)))
        with self.assertRaises(Conflict):
            step(changed, "schedule", time="08:00", scheduleDays=[3, 7])
        timed = step(changed, "schedule", time="07:15")
        paused = step(timed, "pause")
        resumed = step(paused, "schedule")
        self.assertEqual(resumed["scheduleDays"], [3, 7])
        self.assertEqual(resumed["scheduleTime"], "07:15")
        self.assertEqual(resumed["phase"], "review")
        replacement = step(resumed, "preview", config=SupplierConfig())
        self.assertFalse(replacement["scheduled"])
        self.assertEqual(replacement["scheduleDays"], ALL_DAYS)

    def test_selected_days_use_the_hkt_calendar_and_require_approval(self):
        preview = step(idle(), "preview", config=SupplierConfig(gmail=False, hour=0, minute=5))
        complete = step(step(preview, "run"), "review")
        scheduled = step(complete, "schedule", scheduleDays=[3, 7])
        wed = datetime(2026, 12, 22, 16, 5, tzinfo=UTC)  # Wednesday 00:05 HKT
        self.assertFalse(due(scheduled, wed - timedelta(seconds=1)))
        self.assertTrue(due(scheduled, wed))
        self.assertTrue(due(scheduled, wed + timedelta(days=4)))
        self.assertFalse(due(scheduled, wed + timedelta(days=1)))
        self.assertFalse(due(step(scheduled, "pause"), wed))
        with self.assertRaises(Conflict):
            step(scheduled, "run", wed + timedelta(days=1), automatic=True)
        pending = step(scheduled, "run", wed, automatic=True)
        self.assertEqual(pending["phase"], "review")
        self.assertFalse(due(pending, wed + timedelta(days=4)))
        reviewed = step(pending, "review", wed)
        self.assertFalse(due(reviewed, wed + timedelta(hours=2)))
        self.assertTrue(due(reviewed, wed + timedelta(days=4)))

    def test_receipts_distinguish_selected_days_and_every_day(self):
        preview = step(idle(), "preview", config=SupplierConfig(gmail=False))
        complete = step(step(preview, "run"), "review")
        wed = datetime(2026, 12, 23, 1, 15, tzinfo=UTC)  # Wednesday 09:15 HKT
        for days, suffix, trigger in [([1, 3, 5], " · Mon, Wed, Fri", "Scheduled run"),
                                      (ALL_DAYS, "", "Daily run")]:
            cmd = TrackerCommand(mutation=uuid4(), revision=complete["revision"], action="schedule",
                                 time="09:15", scheduleDays=days)
            scheduled, receipt = advance(complete, cmd, NOW)
            self.assertEqual(receipt["trigger"], "Schedule enabled · 09:15 HKT" + suffix)
            self.assertFalse(due(scheduled, wed - timedelta(seconds=1)))
            run = TrackerCommand(mutation=uuid4(), revision=scheduled["revision"], action="run")
            _, automatic = advance(scheduled, run, wed, automatic=True)
            self.assertEqual(automatic["trigger"], trigger)

    def test_legacy_records_default_to_all_days(self):
        legacy = step(idle(), "preview", config=SupplierConfig(gmail=False))
        del legacy["config"]["scheduleDays"], legacy["scheduleDays"], legacy["scheduleTime"]
        Change(id=uuid4(), base=1, items={"supplierConfig": legacy["config"]})
        review = step(legacy, "run", config=SupplierConfig(gmail=False, scheduleDays=ALL_DAYS))
        scheduled = step(step(review, "review"), "schedule")
        for days in range(1, 8):
            self.assertTrue(due(scheduled, NOW + timedelta(days=days)))
        self.assertEqual(Settings(**SETTINGS).scheduleDays, ALL_DAYS)
        self.assertNotIn("scheduleDays", TrackerCommand(mutation=uuid4(), revision=1, action="pause").model_dump())

    def test_validate_weekdays_in_commands_and_workspace_items(self):
        desk = {"edit": 1, "settings": SETTINGS | {"scheduleDays": [1, 6]}, "due": 0, "seen": []}
        Change(id=uuid4(), base=1, items={"desk:sample": desk})
        with self.assertRaises(ValidationError):
            TrackerCommand(mutation=uuid4(), revision=1, action="pause", scheduleDays=[4])
        for days in (None, [], [0], [8], [3, 3], [4, 1], [True], ["1"], [2.5]):
            with self.subTest(days=days):
                with self.assertRaises(ValidationError):
                    SupplierConfig(scheduleDays=days)
                with self.assertRaises(ValidationError):
                    TrackerCommand(mutation=uuid4(), revision=1, action="schedule", scheduleDays=days)
                with self.assertRaises(ValidationError):
                    Settings(**SETTINGS, scheduleDays=days)
