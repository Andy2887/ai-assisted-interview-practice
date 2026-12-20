from tasks.models import Task

from .base import TaskAPITestCase


class TaskDetailTests(TaskAPITestCase):
    def setUp(self):
        super().setUp()
        self.bobs_task = self.make_task(self.apollo, "Bob's task", self.bob)

    def test_user_without_access_gets_404(self):
        self.login(self.dave)

        response = self.client.get(f"/api/tasks/{self.bobs_task.id}/")

        self.assertEqual(response.status_code, 404)

    def test_member_can_update_status(self):
        self.login(self.carol)

        response = self.client.patch(
            f"/api/tasks/{self.bobs_task.id}/", {"status": "in_progress"}, format="json"
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.bobs_task.refresh_from_db()
        self.assertEqual(self.bobs_task.status, "in_progress")

    def test_owner_can_view_and_update_a_task(self):
        self.login(self.alice)

        self.assertEqual(self.client.get(f"/api/tasks/{self.bobs_task.id}/").status_code, 200)
        response = self.client.patch(
            f"/api/tasks/{self.bobs_task.id}/", {"status": "done"}, format="json"
        )

        self.assertEqual(response.status_code, 200)

    def test_task_cannot_be_moved_to_another_project(self):
        self.login(self.bob)

        response = self.client.patch(
            f"/api/tasks/{self.bobs_task.id}/", {"project": self.zephyr.id}, format="json"
        )

        self.assertEqual(response.status_code, 400)


class TaskDeleteTests(TaskAPITestCase):
    def setUp(self):
        super().setUp()
        self.bobs_task = self.make_task(self.apollo, "Bob's task", self.bob)

    def test_creator_can_delete(self):
        self.login(self.bob)

        response = self.client.delete(f"/api/tasks/{self.bobs_task.id}/")

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Task.objects.filter(pk=self.bobs_task.pk).exists())

    def test_project_owner_can_delete_any_task(self):
        self.login(self.alice)

        response = self.client.delete(f"/api/tasks/{self.bobs_task.id}/")

        self.assertEqual(response.status_code, 204)

    def test_other_members_cannot_delete(self):
        self.login(self.carol)

        response = self.client.delete(f"/api/tasks/{self.bobs_task.id}/")

        self.assertEqual(response.status_code, 403)
        self.assertTrue(Task.objects.filter(pk=self.bobs_task.pk).exists())
