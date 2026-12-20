from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from events.models import Event, Registration

User = get_user_model()
PASSWORD = "password123"
USERNAMES = ["alice", "bob", "carol", "dave", "erin"]


class Command(BaseCommand):
    help = "Load sample users, events, and registrations."

    def handle(self, *args, **options):
        Registration.objects.all().delete()
        Event.objects.all().delete()
        User.objects.filter(username__in=USERNAMES).delete()

        users = {
            name: User.objects.create_user(name, f"{name}@example.com", PASSWORD, is_staff=True)
            for name in USERNAMES
        }
        now = timezone.now()

        workshop = Event.objects.create(
            title="Intro to Django Workshop", venue="Room 101", capacity=3,
            starts_at=now + timedelta(days=3), description="Hands-on, bring a laptop.",
        )
        meetup = Event.objects.create(
            title="Frontend Meetup", venue="Main Hall", capacity=50,
            starts_at=now + timedelta(days=10), description="Talks and pizza.",
        )
        Event.objects.create(
            title="Board Game Night", venue="Lounge", capacity=8,
            starts_at=now + timedelta(days=5), description="Bring your favorite game.",
        )

        for name in ["bob", "carol", "dave"]:
            Registration.objects.create(event=workshop, user=users[name])
        Registration.objects.create(event=workshop, user=users["erin"], status=Registration.Status.WAITLISTED)
        Registration.objects.create(event=meetup, user=users["bob"])

        self.stdout.write(self.style.SUCCESS(f"Seeded sample data. Users: {', '.join(USERNAMES)} (password: {PASSWORD})"))
