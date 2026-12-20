from .base import JobBoardTestCase


class ExistingEndpointTests(JobBoardTestCase):
    def test_job_detail_includes_description(self):
        job = self.make_job("Data Engineer")

        response = self.client.get(f"/api/jobs/{job.id}/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["title"], "Data Engineer")
        self.assertEqual(response.data["company"], {"id": self.globex.id, "name": "Globex"})
        self.assertIn("description", response.data)

    def test_companies_are_listed_by_name(self):
        response = self.client.get("/api/companies/")

        self.assertEqual([c["name"] for c in response.data], ["Globex", "Initech"])
