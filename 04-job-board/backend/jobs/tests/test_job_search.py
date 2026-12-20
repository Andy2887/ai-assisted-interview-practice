from .base import JobBoardTestCase


class JobSearchTests(JobBoardTestCase):
    """Part 1: search and filters."""

    def test_only_open_jobs_are_listed(self):
        self.make_job("Open Role")
        self.make_job("Filled Role", is_open=False)

        self.assertEqual(self.titles(), ["Open Role"])

    def test_newest_jobs_come_first(self):
        self.make_job("Middle", hours_ago=5)
        self.make_job("Oldest", hours_ago=50)
        self.make_job("Newest", hours_ago=1)

        self.assertEqual(self.titles(), ["Newest", "Middle", "Oldest"])

    def test_q_matches_title_case_insensitively(self):
        self.make_job("Senior Python Developer")
        self.make_job("Java Developer")

        self.assertEqual(self.titles("?q=python"), ["Senior Python Developer"])

    def test_q_matches_company_name(self):
        self.make_job("Designer", company=self.initech)
        self.make_job("Engineer", company=self.globex)

        self.assertEqual(self.titles("?q=initech"), ["Designer"])

    def test_location_filter_is_case_insensitive_exact_match(self):
        self.make_job("A", location="New York")
        self.make_job("B", location="New York City")
        self.make_job("C", location="Austin")

        self.assertEqual(self.titles("?location=new%20york"), ["A"])

    def test_remote_filter(self):
        self.make_job("Remote Role", is_remote=True)
        self.make_job("Office Role", is_remote=False)

        self.assertEqual(self.titles("?remote=true"), ["Remote Role"])

    def test_min_salary_keeps_jobs_whose_range_reaches_it(self):
        self.make_job("Low", salary_min=60_000, salary_max=90_000)
        self.make_job("Overlapping", salary_min=90_000, salary_max=130_000)
        self.make_job("High", salary_min=150_000, salary_max=180_000)

        self.assertEqual(self.titles("?min_salary=120000"), ["Overlapping", "High"])

    def test_filters_can_be_combined(self):
        self.make_job("Python Remote Rich", is_remote=True, salary_max=200_000)
        self.make_job("Python Remote Poor", is_remote=True, salary_max=80_000)
        self.make_job("Python Office Rich", is_remote=False, salary_max=200_000)
        self.make_job("Go Remote Rich", is_remote=True, salary_max=200_000)

        self.assertEqual(
            self.titles("?q=python&remote=true&min_salary=150000"), ["Python Remote Rich"]
        )

    def test_invalid_min_salary_returns_400(self):
        response = self.client.get("/api/jobs/?min_salary=lots")

        self.assertEqual(response.status_code, 400)
        self.assertIn("min_salary", response.data)
