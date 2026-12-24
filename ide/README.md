# interview-ide

A local, HackerRank-style assessment for the practice problems in the parent folder: read the problem, edit the code, run the real Django
tests, and ask an assistant that follows the practice repo's interview rules.

## Run

```bash
npm run dev
```

Run it from `ide/`.

Then open http://127.0.0.1:5173. This runs the Python API (port 8790, reloads on change) and the
Vite dev server (hot reload). Ctrl-C stops both.

`npm start` (or `./run.sh`) builds the UI instead and serves everything from http://127.0.0.1:8790. Needs macOS, Python 3.10+, Node 20.19+ and, optionally,
[uv](https://docs.astral.sh/uv/) (faster environment setup). The first run installs
dependencies; the first test run builds the Django venv.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PRACTICE_REPO` | the parent of `ide/` | Folder holding the `NN-name/` problems |
| `IDE_PORT` | `8790` | API port (always bound to 127.0.0.1) |
| `IDE_WEB_PORT` | `5173` | Vite port under `npm run dev` |

## What you get

- The practice repo is only read. Each attempt is a copy in `data/workspaces/`; **Reset** restores it.
- An IDE layout: problem, explorer, editor tabs, terminal and assistant panel. Drag any divider
  to resize; fold panes with the side icons or the shortcuts below.

| Shortcut | Action |
| --- | --- |
| ⌘ Return | Run tests |
| ⌘E / ⌘B | Show or hide the problem / explorer |
| ⌘J | Show or hide the terminal |
| ⌥⌘B | Show or hide the assistant |
| ⌥W | Close the current tab |

- **New file** adds a `.py` file under `backend/`. There is no rename, delete or shell; no
  problem needs `makemigrations`.
- **Run tests** (⌘ Return) runs `manage.py test` and prints its raw output in the terminal, as it arrives.
  The terminal is output only; you cannot type in it. Test files are read-only.
  Each click also migrates, seeds, and starts that problem's backend at http://127.0.0.1:8000.
  The first click builds a Django environment from the problem's `requirements.txt`.
- A 60-minute timer. It warns at 10 minutes and locks nothing.

## Connecting an assistant

| Connection | Setup |
| --- | --- |
| Claude Code | Install the CLI, run `claude`, then `/login` |
| Codex | Install the CLI, run `codex login` |
| Anthropic / OpenAI API | Paste the key in Settings, or export `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` |

Keys are stored in `data/settings.json` (mode 0600, gitignored) and are never sent back to the browser.
Code you ask about is sent to whichever provider you choose.

## Submit and report

**Submit** runs every test and ends the attempt. The report shows tests passed, time used since Start, files
changed and every question you asked. It is saved as a snapshot: you can keep editing.
Clear chat does not remove questions from it; only **Reset** clears it.

## Window size

Side-by-side panes from 900px wide. Narrower than that, one view fills the window and a tab strip picks it.

## Interview and open modes

Pick one on the start screen, or switch in the assistant's header. In both, the assistant is sent the
statement, source and tests (up to 60,000 characters) and has no tools: it cannot run or write anything.

- **Interview** (default): the instructions are `../CLAUDE.md`, the practice repo's own rules, read on
  every message. It should explain what the code does and decline to find or fix bugs. **Nothing else
  enforces this.** Replies are not checked, so a model can slip or be talked round.
- **Open**: for rounds that allow AI. It may find problems and write code, and proposes whole-file
  changes. You review a diff and apply or reject each one; test files are never offered.

Answers from open mode are not replayed to the assistant in interview mode.

## What has been verified

| Path | How |
| --- | --- |
| Tests on all five problems, editing, reset | Real runs |
| Interview mode, Claude Code | Three live questions (Sonnet): one location answered, two requests for bugs declined. Real CLI against a fake endpoint in `npm test` |
| Interview mode, Codex | Not run since it changed to use `CLAUDE.md` |
| Anthropic API, OpenAI API | Fake endpoint only; **never run against the real services** |

## Limits

- **Stop** in the chat stops waiting; the model request finishes or times out in the background.
- Tests run your code with your user's permissions, as `manage.py test` would in a terminal.
- The problems' own React frontends are not run here.

## Development

```bash
npm test
```

The UI is React, TypeScript and Vite. `npm --prefix web run build` type-checks and rebuilds it.
