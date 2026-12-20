from .base import JobBoardTestCase


class JobPaginationTests(JobBoardTestCase):
    """Part 2: pagination."""

    def make_jobs(self, count, **kwargs):
        for i in range(count):
            self.make_job(f"Job {i + 1:02d}", **kwargs)

    def test_response_shape(self):
        self.make_jobs(3)

        data = self.search()

        self.assertEqual(set(data.keys()), {"count", "page", "total_pages", "results"})
        self.assertEqual(data["count"], 3)
        self.assertEqual(data["page"], 1)
        self.assertEqual(data["total_pages"], 1)

    def test_ten_jobs_per_page(self):
        self.make_jobs(23)

        first = self.search()
        third = self.search("?page=3")

        self.assertEqual(len(first["results"]), 10)
        self.assertEqual(first["results"][0]["title"], "Job 01")
        self.assertEqual(first["total_pages"], 3)
        self.assertEqual(third["page"], 3)
        self.assertEqual([job["title"] for job in third["results"]], ["Job 21", "Job 22", "Job 23"])

    def test_page_out_of_range_returns_404(self):
        self.make_jobs(5)

        response = self.client.get("/api/jobs/?page=2")

        self.assertEqual(response.status_code, 404)

    def test_no_results_is_a_single_empty_page(self):
        data = self.search("?q=nothing-matches")

        self.assertEqual(data, {"count": 0, "page": 1, "total_pages": 1, "results": []})

    def test_count_reflects_filters(self):
        self.make_jobs(12, is_remote=True)
        self.make_jobs(4, is_remote=False)

        data = self.search("?remote=true")

        self.assertEqual(data["count"], 12)
        self.assertEqual(data["total_pages"], 2)
