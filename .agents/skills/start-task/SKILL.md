---
name: start-task
description: >-
  Prepare a clean, isolated git branch based on the latest origin/main before
  editing code in a new task. Works seamlessly in Antigravity New Worktree Mode
  and falls back to an isolated git worktree when running in Local Mode so
  parallel chats never collide. Use before making the first file edit of any
  code-change task. Do NOT use for read-only Q&A, research, or explanations.
---

# Start Task (Clean Branch & Parallel-Safe Worktree Setup)

Ensure every coding task starts clean from the latest `origin/main` on its own
semantic branch, with full isolation from parallel chats and the primary
checkout.

## When to Run

- **Run ONCE** before making the first file edit of a task (feature, bugfix,
  refactor, docs/config change, etc.).
- **Skip** for read-only conversations (questions, architecture discussions,
  codebase exploration, status checks).
- **Skip** if this conversation already prepared its task branch/worktree in an
  earlier turn.

## Steps

### 1. Pick a Semantic Branch Name

Choose a concise lowercase kebab-case branch name matching `<type>/<slug>`:

- `feat/<slug>` — new feature or enhancement
- `fix/<slug>` — bug fix
- `refactor/<slug>` — code restructuring without behavior change
- `perf/<slug>` — performance optimization
- `docs/<slug>` — documentation only
- `chore/<slug>` — tooling, config, maintenance
- `test/<slug>` — tests only

### 2. Run the Preparation Helper

Run `.agents/skills/start-task/scripts/prepare-branch.sh`:

- **In Antigravity New Worktree Mode** (already inside a linked worktree):
  ```bash
  bash .agents/skills/start-task/scripts/prepare-branch.sh <type>/<slug>
  ```
  The script fetches `origin/main`, verifies the worktree is clean with 0 unique
  commits, checks out `<type>/<slug>` directly from `origin/main`, removes any
  unused auto-generated empty branch, and prepares `node_modules` / `.env.local`.

- **In Local Mode** (primary checkout `/Users/francisco.perez/Documents/GitHub/gym-planner`):
  Pass a conversation-scoped fallback path inside your artifact scratch
  directory so the primary checkout is never touched and parallel Local Mode
  chats cannot collide:
  ```bash
  bash .agents/skills/start-task/scripts/prepare-branch.sh \
    <type>/<slug> \
    "<artifactDir>/scratch/wt-<slug>"
  ```
  Replace `<artifactDir>` with this conversation's Artifact Directory Path.

> **Tip:** You can pass the fallback path unconditionally in both modes — when
> already inside a linked worktree, the script ignores the 2nd argument and
> operates directly in the current worktree.

### 3. Act on Script Output

Inspect the `KEY=VALUE` lines printed by the script:

1. **`WORKTREE_PATH`**:
   - If `MODE=linked-worktree*`: edit files and run commands normally in the
     current workspace (`WORKTREE_PATH == $PWD`).
   - If `MODE=fallback-worktree`: perform **all** file reads/edits (`read_file`,
     `edit_file`, `write_file`) and shell commands (`cd "$WORKTREE_PATH" && ...`)
     inside `WORKTREE_PATH` — never edit files in `MAIN_WORKTREE`.
2. **`BOOTSTRAP_NODE_MODULES`**:
   - `apfs-clone` or `already-present`: ready immediately.
   - `npm-ci-needed`: run `(cd "$WORKTREE_PATH" && npm ci)` before running
     tests, typecheck, lint, or build.
3. **Branch collision (exit code 3)**: pick a distinct `<slug>` and re-run.

### 4. Finish & Ship

When the user asks to review, commit, merge, or ship the task, follow the
[`ship-to-main`](../ship-to-main/SKILL.md) skill, passing/using `WORKTREE_PATH`
so the merge to `main`, deploy check, and automatic branch/worktree cleanup all
run cleanly.
