# Problem: Team Tasks

**Type:** Bug fix (permissions and querysets) · **Difficulty:** Medium · **Time limit:** 60 minutes

## Background

Team Tasks is an internal tool where teams track work inside projects. Every project has one **owner** and any number of **members**. The API went live last week, and the support inbox is already filling up.

## Intended behavior

**Access**
- A user *has access to* a project if they are its **owner** or one of its **members**. (An owner doesn't have to be in the members list.)
- Every endpoint requires a logged-in user.
- A user without access to a project must not be able to see or change its tasks. Requests for tasks or projects they can't access return `404`.

**Listing tasks:** `GET /api/tasks/`
- Returns every task from every project the user has access to. Each task appears **exactly once**, ordered by creation time.
- Optional filters, which can be combined:
  - `?status=todo|in_progress|done`
  - `?project=<id>`
  - `?assignee=me`: tasks assigned to the current user

**Creating and editing tasks**
- Anyone with access to a project can create tasks in it. Creating a task in a project you can't access returns `403`.
- `created_by` is always the logged-in user. Clients can't set it.
- An assignee must have access to the project.
- Anyone with access can update a task. A task can't be moved to another project.

**Deleting tasks:** `DELETE /api/tasks/<id>/`
- Only the task's **creator** or the **project owner** can delete a task. Anyone else gets `403`.

**Project stats:** `GET /api/projects/<id>/stats/`
- Returns the number of tasks in each status, plus a total. **All four keys are always present**:
  ```json
  { "todo": 2, "in_progress": 1, "done": 0, "total": 3 }
  ```

## Reported issues

- "As a project owner, I see some tasks two or three times on my list. Sometimes opening a task gives me a server error."
- "Filtering by status does nothing. I still get every task."
- "A teammate deleted a task I created. I thought only I or the owner could do that."
- "The stats bar shows `?` instead of a number for some statuses."

## Your task

Fix the backend so that it follows the intended behavior above.

- Some tests in `backend/tasks/tests/` fail at the start. You're done when **all tests pass**.
- **Don't modify the tests.**
- The React frontend is provided so you can try the app by hand. You don't need to change it.

## API reference

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/me/` | The logged-in user. |
| GET | `/api/projects/` | Projects the user has access to. |
| GET | `/api/projects/<id>/stats/` | Task counts by status. |
| GET | `/api/tasks/` | List tasks (see filters above). |
| POST | `/api/tasks/` | Create a task. Body: `{"project", "title", "description"?, "assignee"?, "due_on"?}` |
| GET / PATCH / DELETE | `/api/tasks/<id>/` | Retrieve, update, or delete a task. |
