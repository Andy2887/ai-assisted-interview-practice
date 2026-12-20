from events.models import Registration

from .base import CANCELLED, CONFIRMED, WAITLISTED, EventTestCase


class RegisterTests(EventTestCase):
    def test_register_is_confirmed_when_spots_are_left(self):
        event = self.make_event(capacity=2)

        response = self.register(event)

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "confirmed")

    def test_register_is_waitlisted_when_event_is_full(self):
        event = self.make_event(capacity=1)
        self.add_registration(event, CONFIRMED)

        response = self.register(event)

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "waitlisted")

    def test_cancelled_registrations_do_not_take_up_spots(self):
        event = self.make_event(capacity=1)
        self.add_registration(event, CANCELLED)

        response = self.register(event)

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "confirmed")

    def test_cannot_register_twice(self):
        event = self.make_event(capacity=5)
        self.register(event)

        response = self.register(event)

        self.assertEqual(response.status_code, 400)

    def test_cannot_join_the_waitlist_twice(self):
        event = self.make_event(capacity=1)
        self.add_registration(event, CONFIRMED)
        self.register(event)

        response = self.register(event)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Registration.objects.filter(user=self.me).count(), 1)

    def test_can_register_again_after_cancelling(self):
        event = self.make_event(capacity=5)
        self.add_registration(event, CANCELLED, user=self.me)

        response = self.register(event)

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "confirmed")

    def test_cannot_register_for_an_event_that_has_started(self):
        event = self.make_event(days_from_now=-1)

        response = self.register(event)

        self.assertEqual(response.status_code, 400)


class MyRegistrationsTests(EventTestCase):
    def test_lists_only_my_registrations(self):
        event = self.make_event()
        self.add_registration(event, CONFIRMED, user=self.me)
        self.add_registration(event, CONFIRMED)

        response = self.client.get("/api/registrations/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["event_title"], "Workshop")
