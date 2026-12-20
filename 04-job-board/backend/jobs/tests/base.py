from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from jobs.models import Company, Job


class JobBoardTestCase(APITestCase):
    def setUp(self):
        self.now = timezone.now()
        self.globex = Company.objects.create(name="Globex")
        self.initech = Company.objects.create(name="Initech")
        self._age = 0

    def make_job(self, title="Engineer", company=None, location="Austin", is_remote=False,
                 salary_min=100_000, salary_max=120_000, is_open=True, hours_ago=None):
        """Jobs made later are older unless hours_ago is given."""
        if hours_ago is None:
            self._age += 1
            hours_ago = self._age
        return Job.objects.create(
            company=company or self.globex,
            title=title,
            location=location,
            is_remote=is_remote,
            salary_min=salary_min,
            salary_max=salary_max,
            is_open=is_open,
            posted_at=self.now - timedelta(hours=hours_ago),
        )

    def search(self, query=""):
        response = self.client.get(f"/api/jobs/{query}")
        self.assertEqual(response.status_code, 200, getattr(response, "data", None))
        return response.data

    def titles(self, query=""):
        return [job["title"] for job in self.search(query)["results"]]
