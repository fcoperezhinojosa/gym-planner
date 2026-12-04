---
name: ship-to-main
description: >-
  Run a structured release workflow: self code review, automated verification
  (tests, typecheck, lint, build), conventional commit, worktree-safe merge to
  main, post-push CI/deploy verification, and automatic branch/worktree cleanup.
  Use when the user asks to review, test, commit, merge to main, ship, or deploy
  changes to production.
---

# Ship to Main (Review, Test, Commit, Merge & Cleanup)

Structured procedure for reviewing changes, verifying quality gates, committing
cleanly, merging safely into `main` (including from linked/fallback git
worktrees without clobbering parallel chats), confirming CI/production
deployment, and cleaning up the merged branch and temporary worktree.

## Working Directory Note

If this conversation created a fallback worktree via `start-task` (e.g.,
`<artifactDir>/scratch/wt-<slug>`), run Steps 1–4 inside that `WORKTREE_PATH`.
If running inside an Antigravity-managed worktree (`New Worktree Mode`), the
current workspace `$PWD` already IS `WORKTREE_PATH`.

## Steps

### 1. Inspect Git State & Sync Remote

Inside `WORKTREE_PATH`, check the current branch, working tree, worktree list,
and distance from `origin/main`:

```bash
git status --short
git branch --show-current
git fetch origin main
git rev-list --left-right --count origin/main...HEAD
git worktree list
```

- Confirm you are on the expected task branch and that no unrelated untracked
  files (e.g., `.claude/`, `.env*`, `.pglite/`, temporary scratch files) will be
  swept into the commit.
- If `origin/main` has moved ahead while you worked (first number from
  `rev-list` is `> 0`), sync your task branch cleanly inside `WORKTREE_PATH`
  after committing or before running Step 3:
  ```bash
  git rebase origin/main   # or `git merge --no-edit origin/main` if preferred
  ```
  Resolve any conflicts inside `WORKTREE_PATH` before continuing to Step 2/3.

### 2. Code Review (Before Committing)

Inspect the full change set (`git diff origin/main...HEAD`, unstaged `git diff`,
and new files) against this checklist:

- **Correctness & edge cases**: null/undefined handling, date/timezone logic,
  idempotency, race conditions, error paths.
- **Auth & security**: verify `requireUser()` / `userId` ownership scoping on
  actions and API routes, validate inputs, sanitize redirect paths, and ensure
  zero hardcoded secrets or keys.
- **Database & migrations**: if `src/db/schema.ts` changed, confirm a matching
  Drizzle migration exists in `drizzle/` (generated via `npm run db:generate`)
  and is backwards-compatible (additive columns with defaults) for zero-downtime
  deploys.
- **Framework conventions**: check Next.js `cacheComponents` rules (`io()`
  before `new Date()` outside `"use cache"`, proper `<Suspense>` boundaries,
  `updateTag`/`revalidateTag` cache invalidation).
- **Android (`mobile/`)**: if native files changed, check Java imports/APIs,
  `AndroidManifest.xml` declarations, and backwards compatibility with older
  APKs.
- **Test coverage**: confirm new behavior and schema migrations are covered by
  unit/DB tests.

If any blocker or bug is found, fix it before continuing. Summarize findings
concisely (blockers fixed, minor notes, or clean).

### 3. Run Quality Gates

Run all verification checks inside `WORKTREE_PATH` in order and require every
gate to exit `0`:

```bash
npm test && npm run typecheck && npm run lint && npm run build
```

- If any check fails, fix the underlying issue and re-run the full command until
  all four pass cleanly.
- Never bypass failing checks or hooks.

### 4. Stage & Commit

- Stage only intended files explicitly (avoid blind `git add -A` when unrelated
  untracked files exist).
- Review `git diff --cached --stat` to confirm the staged file list matches the
  scope of the task.
- Commit using Conventional Commits (`feat(scope): ...`, `fix(scope): ...`,
  `refactor(scope): ...`, `chore(scope): ...`, `docs(scope): ...`):

```bash
git commit -m "<type>(<scope>): <concise summary>"
```

### 5. Worktree-Safe Merge into `main` & Push

Refresh `origin/main` right before merging (`git fetch origin main`). If
`origin/main` advanced again during Step 3, sync the branch with `origin/main`
and re-run Step 3 before merging.

- **If on a feature branch** (`BRANCH != main`):
  Locate the primary worktree and check whether it is cleanly on `main`:
  ```bash
  BRANCH=$(git branch --show-current)
  MAIN_WT=$(git worktree list --porcelain | awk '/^worktree /{print substr($0, 10); exit}')
  MAIN_BRANCH=$(git -C "$MAIN_WT" branch --show-current)
  MAIN_DIRTY=$(git -C "$MAIN_WT" status --porcelain)
  ```
  - **Case A — Primary checkout is on `main` and completely clean** (`MAIN_BRANCH == "main"` and `MAIN_DIRTY` is empty):
    ```bash
    git -C "$MAIN_WT" pull --ff-only origin main
    git -C "$MAIN_WT" merge --no-ff "$BRANCH" -m "Merge branch '$BRANCH' into main"
    git -C "$MAIN_WT" push origin main
    ```
    *(Works even when running from a linked worktree where `git checkout main`
    is disallowed because `main` is already checked out in `$MAIN_WT`.)*
  - **Case B — Primary checkout is dirty OR on another branch** (never touch or
    clobber `$MAIN_WT`):
    ```bash
    TMP_MERGE_WT=$(mktemp -d "${TMPDIR:-/tmp}/merge-main-XXXXXX")
    git worktree add --detach "$TMP_MERGE_WT" origin/main
    git -C "$TMP_MERGE_WT" merge --no-ff "$BRANCH" -m "Merge branch '$BRANCH' into main"
    git -C "$TMP_MERGE_WT" push origin HEAD:main
    git worktree remove "$TMP_MERGE_WT"
    ```
    If `MAIN_BRANCH != "main"`, also fast-forward local `main`:
    `git fetch origin main:main 2>/dev/null || true`.
    If `MAIN_BRANCH == "main"` and dirty, note in the final summary that
    `origin/main` was pushed without touching local edits in `$MAIN_WT`.
  - If merge conflicts occur or `git push` is rejected (`non-fast-forward` due
    to a parallel push), abort/remove any temporary merge worktree, run
    `git fetch origin main`, sync `$BRANCH` in `WORKTREE_PATH`, re-run Step 3,
    and retry.

- **If already on `main`** (only when explicitly requested by the user):
  ```bash
  git pull --rebase origin main
  git push origin main
  ```

- **Never force-push `main`.**

### 6. Verify CI & Production Deploy

Fetch the pushed `origin/main` ref and confirm downstream checks finish cleanly
on that exact commit:

```bash
git fetch --quiet origin main
SHA=$(git rev-parse origin/main)
gh run list --commit "$SHA"
gh api "repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/commits/$SHA/statuses" \
  --jq 'map({context, state, description, target_url})'
```

- If a GitHub Actions workflow triggered (e.g., `Build Android APK`), watch it
  to completion with `gh run watch <run-id> --exit-status`.
- Confirm Vercel deployment status reaches `success` (report any failure with
  its deployment URL immediately).

### 7. Automatic Cleanup (Merged Branch & Worktree)

Run **after** Step 5 push and Step 6 verification complete:

- **Fallback worktree created by `start-task`** (`WORKTREE_PATH != $PWD`, e.g.,
  `<artifactDir>/scratch/wt-*`):
  ```bash
  git -C "$MAIN_WT" worktree remove "$WORKTREE_PATH"
  git -C "$MAIN_WT" branch -d "$BRANCH"
  git -C "$MAIN_WT" worktree prune
  ```
- **Antigravity-managed worktree (`New Worktree Mode`)** (`WORKTREE_PATH == $PWD`
  and linked worktree):
  Do **not** delete `$PWD` while this conversation is still open (otherwise
  follow-up turns fail with `ENOENT`). Instead, detach HEAD onto the updated
  `origin/main` and delete the merged branch immediately:
  ```bash
  git checkout --detach origin/main
  git branch -d "$BRANCH"
  git worktree prune
  ```
- **Feature branch directly in primary checkout**:
  ```bash
  git checkout main
  git branch -d "$BRANCH"
  ```
- **Remote feature branch** (if `$BRANCH` had been pushed to `origin`):
  ```bash
  if git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1; then
    git push origin --delete "$BRANCH"
  fi
  ```

## Output Summary

Report back concisely with:
1. **Code review**: key findings / fixes (or clean).
2. **Checks**: test count, `typecheck`, `lint`, and `build` status.
3. **Git**: commit SHA, merged branch → `main`, push status, and cleanup result
   (deleted branch / removed or detached worktree).
4. **Deploy / CI**: Vercel deploy status/URL and any GitHub Actions run result.
