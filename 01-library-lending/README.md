# Library Lending

A community library's lending system: books, members, loans, and an overdue report.

**👉 Start with [`PROBLEM.md`](PROBLEM.md). It describes your task.**

## Project structure

```
01-library-lending/
├── PROBLEM.md            # The task
├── backend/              # Django + Django REST Framework API
│   ├── config/           # Settings and root URLs
│   └── library/          # The app: models, serializers, views, urls, tests/
└── frontend/             # React (Vite) UI that calls the API
```

## Running the tests

This is how your solution is checked. You're done when every test passes.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python manage.py test                                # run everything
python manage.py test library.tests.<module>         # run one test file
```

Some tests fail at the start. That's expected.

## Running the app (optional)

You don't need to run the app to solve the task, but clicking through it can help you understand the code.

**Backend** (in one terminal):

```bash
cd backend
source .venv/bin/activate
python manage.py migrate
python manage.py seed          # loads sample data (and resets it)
python manage.py runserver     # http://127.0.0.1:8000
```

**Frontend** (in a second terminal, requires Node 18+):

```bash
cd frontend
npm install
npm run dev                    # http://127.0.0.1:5173
```

The frontend forwards `/api/*` requests to the Django server on port 8000.

## Rules

- Change only code under `backend/`. **Don't modify the tests.**
- You can use the AI assistant to explain the code, the syntax, and the frameworks. It won't find bugs or write the solution for you.
