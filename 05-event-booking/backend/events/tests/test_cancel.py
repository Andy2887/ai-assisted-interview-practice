from events.models import Registration

from .base import CANCELLED, CONFIRMED, WAITLISTED, EventTestCase


class CancelTests(EventTestCase):
    def test_cancel_my_registration(self):
        event = self.make_event()
        registration = self.add_registration(event, CONFIRMED, user=self.me)

        response = self.cancel(registration.id)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], "cancelled")
        self.assertIsNotNone(response.data["cancelled_at"])
        registration.refresh_from_db()
        self.assertEqual(registration.status, CANCELLED)

    def test_cancelling_a_confirmed_spot_promotes_the_first_waitlisted_person(self):
        event = self.make_event(capacity=1)
        mine = self.add_registration(event, CONFIRMED, user=self.me)
        first_in_line = self.make_user()
        second_in_line = self.make_user()
        self.register(event, user=first_in_line)
        self.register(event, user=second_in_line)

        self.cancel(mine.id)

        statuses = dict(Registration.objects.filter(event=event).values_list("user__username", "status"))
        self.assertEqual(statuses[first_in_line.username], CONFIRMED)
        self.assertEqual(statuses[second_in_line.username], WAITLISTED)
        data = self.get_event(event)
        self.assertEqual((data["confirmed_count"], data["waitlist_count"]), (1, 1))

    def test_leaving_the_waitlist_promotes_nobody(self):
        event = self.make_event(capacity=1)
        self.add_registration(event, CONFIRMED)
        mine = self.add_registration(event, WAITLISTED, user=self.me)
        other = self.add_registration(event, WAITLISTED)

        response = self.cancel(mine.id)

        self.assertEqual(response.status_code, 200, response.data)
        other.refresh_from_db()
        self.assertEqual(other.status, WAITLISTED)

    def test_cancelling_with_an_empty_waitlist_frees_a_spot(self):
        event = self.make_event(capacity=1)
        mine = self.add_registration(event, CONFIRMED, user=self.me)

        self.cancel(mine.id)

        self.assertEqual(self.get_event(event)["spots_left"], 1)

    def test_cannot_cancel_twice(self):
        event = self.make_event()
        registration = self.add_registration(event, CONFIRMED, user=self.me)
        self.cancel(registration.id)

        response = self.cancel(registration.id)

        self.assertEqual(response.status_code, 400)

    def test_cannot_cancel_someone_elses_registration(self):
        event = self.make_event()
        theirs = self.add_registration(event, CONFIRMED)

        response = self.cancel(theirs.id)

        self.assertEqual(response.status_code, 404)
        theirs.refresh_from_db()
        self.assertEqual(theirs.status, CONFIRMED)
