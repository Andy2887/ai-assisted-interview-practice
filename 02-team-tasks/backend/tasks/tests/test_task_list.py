from .base import TaskAPITestCase


class TaskListTests(TaskAPITestCase):
    def setUp(self):
        super().setUp()
        self.make_task(self.apollo, "Write spec", self.alice, status="done")
        self.make_task(self.apollo, "Build API", self.bob, status="in_progress", assignee=self.bob)
        self.make_task(self.apollo, "Build UI", self.carol, status="todo", assignee=self.carol)
        self.make_task(self.zephyr, "Secret plan", self.dave)

    def test_anonymous_users_are_rejected(self):
        response = self.client.get("/api/tasks/")

        self.assertEqual(response.status_code, 403)

    def test_member_sees_only_tasks_from_their_projects(self):
        self.login(self.bob)

        self.assertEqual(
            self.titles(self.client.get("/api/tasks/")),
            ["Write spec", "Build API", "Build UI"],
        )

    def test_owner_sees_each_task_exactly_once(self):
        self.login(self.alice)

        self.assertEqual(
            self.titles(self.client.get("/api/tasks/")),
            ["Write spec", "Build API", "Build UI"],
        )

    def test_user_outside_all_projects_sees_nothing(self):
        outsider = self.alice.__class__.objects.create_user("mallory")
        self.login(outsider)

        self.assertEqual(self.titles(self.client.get("/api/tasks/")), [])

    def test_filter_by_status(self):
        self.login(self.bob)

        self.assertEqual(self.titles(self.client.get("/api/tasks/?status=todo")), ["Build UI"])

    def test_filter_by_project(self):
        self.login(self.carol)
        self.zephyr.members.add(self.carol)

        self.assertEqual(
            self.titles(self.client.get(f"/api/tasks/?project={self.zephyr.id}")),
            ["Secret plan"],
        )

    def test_filter_assigned_to_me(self):
        self.login(self.carol)

        self.assertEqual(self.titles(self.client.get("/api/tasks/?assignee=me")), ["Build UI"])
