from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from events.models import Event, Registration

User = get_user_model()
CONFIRMED = Registration.Status.CONFIRMED
WAITLISTED = Registration.Status.WAITLISTED
CANCELLED = Registration.Status.CANCELLED


class EventTestCase(APITestCase):
    def setUp(self):
        self.me = User.objects.create_user("me")
        self.client.force_authenticate(self.me)
        self._user_count = 0

    def make_user(self):
        self._user_count += 1
        return User.objects.create_user(f"user{self._user_count}")

    def make_event(self, title="Workshop", capacity=2, days_from_now=7):
        return Event.objects.create(
            title=title,
            venue="Room 1",
            capacity=capacity,
            starts_at=timezone.now() + timedelta(days=days_from_now),
        )

    def add_registration(self, event, status=CONFIRMED, user=None):
        return Registration.objects.create(event=event, user=user or self.make_user(), status=status)

    def register(self, event, user=None):
        if user is not None:
            self.client.force_authenticate(user)
        response = self.client.post(f"/api/events/{event.id}/register/")
        if user is not None:
            self.client.force_authenticate(self.me)
        return response

    def cancel(self, registration_id):
        return self.client.post(f"/api/registrations/{registration_id}/cancel/")

    def get_event(self, event):
        response = self.client.get(f"/api/events/{event.id}/")
        self.assertEqual(response.status_code, 200)
        return response.data
