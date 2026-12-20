from django.db import connection
from django.test.utils import CaptureQueriesContext

from .base import CANCELLED, CONFIRMED, WAITLISTED, EventTestCase


class EventListTests(EventTestCase):
    def test_lists_upcoming_events_in_start_order(self):
        self.make_event("Later", days_from_now=10)
        self.make_event("Past", days_from_now=-1)
        self.make_event("Sooner", days_from_now=2)

        response = self.client.get("/api/events/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([e["title"] for e in response.data], ["Sooner", "Later"])

    def test_counts_only_include_active_registrations(self):
        event = self.make_event(capacity=3)
        self.add_registration(event, CONFIRMED)
        self.add_registration(event, CONFIRMED)
        self.add_registration(event, WAITLISTED)
        self.add_registration(event, CANCELLED)

        data = self.get_event(event)

        self.assertEqual(data["confirmed_count"], 2)
        self.assertEqual(data["waitlist_count"], 1)
        self.assertEqual(data["spots_left"], 1)

    def test_spots_left_is_never_negative(self):
        event = self.make_event(capacity=3)
        for _ in range(3):
            self.add_registration(event, CONFIRMED)
        event.capacity = 2
        event.save()

        self.assertEqual(self.get_event(event)["spots_left"], 0)

    def test_my_status_shows_my_active_registration(self):
        waitlisted = self.make_event("Waitlisted")
        cancelled = self.make_event("Cancelled")
        untouched = self.make_event("Untouched")
        self.add_registration(waitlisted, WAITLISTED, user=self.me)
        self.add_registration(cancelled, CANCELLED, user=self.me)

        self.assertEqual(self.get_event(waitlisted)["my_status"], "waitlisted")
        self.assertIsNone(self.get_event(cancelled)["my_status"])
        self.assertIsNone(self.get_event(untouched)["my_status"])


class EventListPerformanceTests(EventTestCase):
    def make_busy_events(self, count):
        for i in range(count):
            event = self.make_event(f"Event {i}", capacity=2)
            self.add_registration(event, CONFIRMED, user=self.me)
            self.add_registration(event, CONFIRMED)
            self.add_registration(event, WAITLISTED)
            self.add_registration(event, CANCELLED)

    def count_list_queries(self):
        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get("/api/events/")
        self.assertEqual(response.status_code, 200)
        return len(ctx.captured_queries)

    def test_query_count_does_not_grow_with_the_number_of_events(self):
        self.make_busy_events(2)
        queries_for_2 = self.count_list_queries()

        self.make_busy_events(10)
        queries_for_12 = self.count_list_queries()

        self.assertEqual(queries_for_2, queries_for_12)
        self.assertLessEqual(queries_for_12, 3)
