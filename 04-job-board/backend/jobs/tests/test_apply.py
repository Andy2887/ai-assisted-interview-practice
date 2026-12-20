from jobs.models import Application

from .base import JobBoardTestCase


class JobApplyTests(JobBoardTestCase):
    """Part 3: applying to a job."""

    def setUp(self):
        super().setUp()
        self.job = self.make_job("Backend Engineer")

    def apply(self, job_id=None, **overrides):
        payload = {
            "full_name": "Grace Hopper",
            "email": "grace@example.com",
            "cover_letter": "I like debugging.",
        }
        payload.update(overrides)
        return self.client.post(f"/api/jobs/{job_id or self.job.id}/apply/", payload, format="json")

    def test_apply_creates_an_application(self):
        response = self.apply()

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["job"], self.job.id)
        self.assertEqual(response.data["full_name"], "Grace Hopper")
        self.assertIn("id", response.data)
        self.assertIn("created_at", response.data)
        self.assertEqual(Application.objects.filter(job=self.job).count(), 1)

    def test_email_is_stored_in_lowercase(self):
        response = self.apply(email="Grace@Example.COM")

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["email"], "grace@example.com")
        self.assertEqual(Application.objects.get().email, "grace@example.com")

    def test_cover_letter_is_optional(self):
        response = self.client.post(
            f"/api/jobs/{self.job.id}/apply/",
            {"full_name": "Grace Hopper", "email": "grace@example.com"},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)

    def test_name_and_email_are_required(self):
        response = self.client.post(f"/api/jobs/{self.job.id}/apply/", {}, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("full_name", response.data)
        self.assertIn("email", response.data)

    def test_cannot_apply_twice_with_the_same_email(self):
        self.apply(email="grace@example.com")

        response = self.apply(email="GRACE@example.com")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Application.objects.count(), 1)

    def test_same_person_can_apply_to_different_jobs(self):
        other_job = self.make_job("Frontend Engineer")
        self.apply()

        response = self.apply(job_id=other_job.id)

        self.assertEqual(response.status_code, 201, response.data)

    def test_cannot_apply_to_a_closed_job(self):
        closed = self.make_job("Filled", is_open=False)

        response = self.apply(job_id=closed.id)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Application.objects.count(), 0)

    def test_unknown_job_returns_404(self):
        response = self.apply(job_id=9999)

        self.assertEqual(response.status_code, 404)
