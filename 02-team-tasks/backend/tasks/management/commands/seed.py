from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from tasks.models import Project, Task

User = get_user_model()
PASSWORD = "password123"


class Command(BaseCommand):
    help = "Load sample users, projects, and tasks."

    def handle(self, *args, **options):
        Task.objects.all().delete()
        Project.objects.all().delete()
        User.objects.filter(username__in=["alice", "bob", "carol", "dave"]).delete()

        users = {}
        for name in ["alice", "bob", "carol", "dave"]:
            users[name] = User.objects.create_user(name, f"{name}@example.com", PASSWORD, is_staff=True)

        apollo = Project.objects.create(name="Apollo", owner=users["alice"])
        apollo.members.set([users["bob"], users["carol"]])
        zephyr = Project.objects.create(name="Zephyr", owner=users["dave"])
        zephyr.members.set([users["carol"]])

        Task.objects.create(project=apollo, title="Design onboarding flow", status="in_progress", assignee=users["bob"], created_by=users["alice"])
        Task.objects.create(project=apollo, title="Write API docs", status="todo", assignee=users["carol"], created_by=users["bob"])
        Task.objects.create(project=apollo, title="Set up CI", status="done", created_by=users["alice"])
        Task.objects.create(project=zephyr, title="Pick a database", status="todo", assignee=users["dave"], created_by=users["dave"])

        self.stdout.write(self.style.SUCCESS(f"Seeded sample data. Users: alice, bob, carol, dave (password: {PASSWORD})"))
