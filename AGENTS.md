<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Git Branching & Parallel Chat Workflow

- **Read-only chats** (questions, exploration, explanations without edits): do **not** create branches or worktrees.
- **Before the first file edit of any coding task**:
  1. Never edit files directly on `main` (unless the user explicitly asks to apply a config change directly on `main`) and never switch branches (`git checkout`) in the primary checkout where another chat or editor may be working.
  2. Read and follow the `start-task` skill (`.agents/skills/start-task/SKILL.md`) to prepare a clean semantic branch (`feat/<slug>`, `fix/<slug>`, `refactor/<slug>`, `perf/<slug>`, `docs/<slug>`, `chore/<slug>`, `test/<slug>`) starting from the latest `origin/main`:
     - In **Antigravity New Worktree Mode**, it synchronizes the current worktree with `origin/main` and creates the semantic branch.
     - In **Local Mode**, it creates an isolated fallback `git worktree` under this conversation's artifact scratch directory (`<artifactDir>/scratch/wt-<slug>`) so the primary checkout stays untouched and parallel chats never collide.
  3. When working in a fallback worktree, perform all file edits and commands inside that worktree path (`WORKTREE_PATH`).
- **When finishing / shipping changes**: follow the `ship-to-main` skill (`.agents/skills/ship-to-main/SKILL.md`) to review, run quality gates, merge safely into `main`, verify CI/Vercel deployment, and automatically clean up the merged branch and any temporary worktree.
