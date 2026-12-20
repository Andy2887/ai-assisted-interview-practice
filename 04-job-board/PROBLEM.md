# Problem: Job Board

**Type:** Feature implementation · **Difficulty:** Medium · **Time limit:** 60 minutes

## Background

The frontend team has already built the new job board UI against an agreed API contract. On the backend, only the basics exist: listing companies, listing every job with no filtering, and viewing one job. Your job is to build the rest of the API so that it matches the contract below.

The work is split into three parts. Each part has its own test file, so you can tackle them one at a time.

## Part 1: Search and filters

**Tests:** `backend/jobs/tests/test_job_search.py`

`GET /api/jobs/` must:

- Return **open jobs only** (`is_open=True`).
- Sort by **newest first** (`posted_at` descending).
- Support these optional query parameters. Any combination of them can be used at once.

| Parameter | Behavior |
| --- | --- |
| `q` | Case-insensitive **substring** match against the job title **or** the company name. |
| `location` | Case-insensitive **exact** match against the job's location. |
| `remote=true` | Remote jobs only. |
| `min_salary` | Jobs whose salary range reaches the value, meaning `salary_max >= min_salary`. If it isn't a whole number, return `400` with an error keyed by `min_salary`. |

## Part 2: Pagination

**Tests:** `backend/jobs/tests/test_pagination.py`

`GET /api/jobs/` returns **10 jobs per page** and accepts `?page=N` (default `1`). The response must have exactly this shape:

```json
{
  "count": 23,
  "page": 1,
  "total_pages": 3,
  "results": [ ...jobs... ]
}
```

- `count` is the number of jobs that match the filters, across all pages.
- If nothing matches, the response is a single empty page: `{"count": 0, "page": 1, "total_pages": 1, "results": []}`.
- A page number past the last page returns `404`.

## Part 3: Applying to a job

**Tests:** `backend/jobs/tests/test_apply.py`

`POST /api/jobs/<id>/apply/` with:

```json
{ "full_name": "Grace Hopper", "email": "grace@example.com", "cover_letter": "optional" }
```

- On success, returns `201` with the new application: `id`, `job`, `full_name`, `email`, `cover_letter`, `created_at`.
- `full_name` and `email` are required. `cover_letter` is optional.
- Emails are stored **in lowercase**.
- A person can apply to a given job only **once**. Another application to the same job with the same email (compared case-insensitively) returns `400`. Applying to different jobs is fine.
- Applying to a **closed** job returns `400`.
- An unknown job ID returns `404`.

## Your task

- Some tests in `backend/jobs/tests/` fail at the start. You're done when **all tests pass**.
- **Don't modify the tests.** You may add new files, such as a pagination class or new serializers.
- The React frontend already uses this API, so it will start working as you finish each part. You don't need to change it.
