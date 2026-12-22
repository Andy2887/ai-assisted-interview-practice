# AI-Assisted Coding Interview Practice

Practice problems for **AI-assisted coding interviews**, the HackerRank-style format. You get an unfamiliar codebase, a failing test suite, and an AI assistant that can **explain** the code but won't **find bugs or write the solution** for you.

Every problem uses a **Django + Django REST Framework** backend and a **React (Vite)** frontend. Most of the work is in the backend.

## How it works

1. Each problem lives in its own folder with:
   - `README.md`: setup and how to run the tests
   - `PROBLEM.md`: the task (intended behavior and bug reports, with no solutions)
   - `backend/`: the Django API and its test suite
   - `frontend/`: a React UI for trying the app by hand
2. Some tests **fail at the start**. You've solved the problem when **all tests pass**.
3. **Time limit: 60 minutes per problem.**
4. Don't modify the tests.

## Problems

| # | Problem | Type | Difficulty |
| --- | --- | --- | --- |
| 1 | [Library Lending](01-library-lending/) | Bug fix | Easy |
| 2 | [Team Tasks](02-team-tasks/) | Bug fix (permissions, querysets) | Medium |
| 3 | [Shop Checkout](03-shop-checkout/) | Bug fix (money, data integrity) | Medium–Hard |
| 4 | [Job Board](04-job-board/) | Feature implementation | Medium |
| 5 | [Event Booking](05-event-booking/) | Bug fix + feature + performance | Hard |

## The AI assistant

[`CLAUDE.md`](CLAUDE.md) sets up [Claude Code](https://claude.com/claude-code) to act like an interview platform's built-in assistant:

- ✅ Explains the project structure, what existing code does, syntax, and framework concepts
- ✅ Finds where things are defined
- ❌ Doesn't point out bugs, suggest fixes, or say whether your idea is right
- ❌ Doesn't edit files or run tests

To use it, start Claude Code from inside a problem folder (or from the repo root). It loads `CLAUDE.md` automatically.

```bash
cd 01-library-lending
claude
```

You can use any other AI assistant too. Just give it the rules in `CLAUDE.md`.

## Advice

Here's a general flow for approaching an AI-assisted round:

1. **Understand the failure.** Paste the failing test and its error message into the AI, and ask it to explain what they mean.
2. **Find the code.** From that explanation, work out which piece of logic is broken, then ask the AI where the code that handles it lives. Read that code yourself, and ask about any syntax or framework features you don't understand.
3. **Fix it.** While writing your fix, ask the AI whether Django or this repository already has a function that does what you need, for example "Is there a Django function that does X?"

## Quick start

```bash
cd 01-library-lending/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py test
```

Each problem's README explains how to run the full app (backend and frontend).

## Requirements

- Python 3.10+
- Node 18+ (only to run the frontends)

## Resetting a problem

Solving a problem changes its files. To start over:

```bash
git checkout -- 01-library-lending/
git clean -fd 01-library-lending/
```
