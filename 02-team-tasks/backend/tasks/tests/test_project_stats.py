from .base import TaskAPITestCase


class ProjectStatsTests(TaskAPITestCase):
    def test_counts_tasks_by_status(self):
        self.make_task(self.apollo, "A", self.alice, status="todo")
        self.make_task(self.apollo, "B", self.alice, status="todo")
        self.make_task(self.apollo, "C", self.alice, status="in_progress")
        self.make_task(self.apollo, "D", self.alice, status="done")
        self.make_task(self.zephyr, "Elsewhere", self.dave, status="todo")
        self.login(self.bob)

        response = self.client.get(f"/api/projects/{self.apollo.id}/stats/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"todo": 2, "in_progress": 1, "done": 1, "total": 4})

    def test_statuses_without_tasks_are_reported_as_zero(self):
        self.make_task(self.apollo, "A", self.alice, status="done")
        self.login(self.bob)

        response = self.client.get(f"/api/projects/{self.apollo.id}/stats/")

        self.assertEqual(response.data, {"todo": 0, "in_progress": 0, "done": 1, "total": 1})

    def test_empty_project(self):
        self.login(self.alice)

        response = self.client.get(f"/api/projects/{self.apollo.id}/stats/")

        self.assertEqual(response.data, {"todo": 0, "in_progress": 0, "done": 0, "total": 0})

    def test_user_without_access_gets_404(self):
        self.login(self.bob)

        response = self.client.get(f"/api/projects/{self.zephyr.id}/stats/")

        self.assertEqual(response.status_code, 404)
