from tasks.models import Task

from .base import TaskAPITestCase


class TaskCreateTests(TaskAPITestCase):
    def test_member_can_create_a_task(self):
        self.login(self.bob)

        response = self.client.post(
            "/api/tasks/", {"project": self.apollo.id, "title": "New task"}, format="json"
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "todo")
        self.assertEqual(response.data["created_by"], self.bob.id)

    def test_created_by_cannot_be_spoofed(self):
        self.login(self.bob)

        response = self.client.post(
            "/api/tasks/",
            {"project": self.apollo.id, "title": "Sneaky", "created_by": self.alice.id},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Task.objects.get(title="Sneaky").created_by, self.bob)

    def test_cannot_create_a_task_in_someone_elses_project(self):
        self.login(self.bob)

        response = self.client.post(
            "/api/tasks/", {"project": self.zephyr.id, "title": "Intrusion"}, format="json"
        )

        self.assertEqual(response.status_code, 403)
        self.assertFalse(Task.objects.filter(title="Intrusion").exists())

    def test_assignee_must_have_access_to_the_project(self):
        self.login(self.bob)

        response = self.client.post(
            "/api/tasks/",
            {"project": self.apollo.id, "title": "Hand off", "assignee": self.dave.id},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("assignee", response.data)
