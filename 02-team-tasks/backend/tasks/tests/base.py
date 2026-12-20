from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from tasks.models import Project, Task

User = get_user_model()


class TaskAPITestCase(APITestCase):
    """
    Apollo: owned by alice, members bob and carol.
    Zephyr: owned by dave, member erin.
    """

    def setUp(self):
        self.alice = User.objects.create_user("alice")
        self.bob = User.objects.create_user("bob")
        self.carol = User.objects.create_user("carol")
        self.dave = User.objects.create_user("dave")
        self.erin = User.objects.create_user("erin")

        self.apollo = Project.objects.create(name="Apollo", owner=self.alice)
        self.apollo.members.set([self.bob, self.carol])
        self.zephyr = Project.objects.create(name="Zephyr", owner=self.dave)
        self.zephyr.members.set([self.erin])

    def login(self, user):
        self.client.force_authenticate(user)

    def make_task(self, project, title, created_by, **kwargs):
        return Task.objects.create(project=project, title=title, created_by=created_by, **kwargs)

    def titles(self, response):
        self.assertEqual(response.status_code, 200, response.data)
        return [task["title"] for task in response.data]
