#!/usr/bin/env bash
set -euo pipefail

# Prepare a clean, isolated git branch (and fallback worktree when in Local Mode)
# starting from the latest origin/main, without disturbing the primary checkout.
#
# Usage:
#   prepare-branch.sh <type>/<slug> [fallback-worktree-path]
#
# Examples:
#   prepare-branch.sh feat/weekly-summary
#   prepare-branch.sh fix/timer-bug /path/to/artifact/scratch/wt-timer-bug

BRANCH="${1:-}"
FALLBACK_WT="${2:-}"

if [[ -z "$BRANCH" ]]; then
  echo "ERROR: Missing branch name. Usage: $0 <type>/<slug> [fallback-worktree-path]" >&2
  exit 2
fi

if [[ "$BRANCH" == "main" || "$BRANCH" == "master" ]]; then
  echo "ERROR: Refusing to use '$BRANCH' as a task branch." >&2
  exit 2
fi

if ! git check-ref-format --branch "$BRANCH" >/dev/null 2>&1; then
  echo "ERROR: Invalid git branch name: '$BRANCH'" >&2
  exit 2
fi

if ! [[ "$BRANCH" =~ ^(feat|fix|refactor|perf|docs|chore|test)/[a-z0-9][a-z0-9._-]*$ ]]; then
  echo "ERROR: Branch name must follow '<type>/<slug>' (feat|fix|refactor|perf|docs|chore|test): got '$BRANCH'" >&2
  exit 2
fi

REPO_TOP="$(git rev-parse --show-toplevel)"
GIT_DIR_ABS="$(cd "$(git rev-parse --git-dir)" && pwd -P)"
GIT_COMMON_ABS="$(cd "$(git rev-parse --git-common-dir)" && pwd -P)"
MAIN_WT="$(git worktree list --porcelain | awk '/^worktree /{print substr($0, 10); exit}')"

IS_LINKED_WORKTREE=0
if [[ "$GIT_DIR_ABS" != "$GIT_COMMON_ABS" ]]; then
  IS_LINKED_WORKTREE=1
fi

# Fetch latest origin/main (graceful fallback if offline)
FETCH_STATUS="fetched"
if ! git fetch --quiet origin main 2>/dev/null; then
  FETCH_STATUS="offline-fallback"
  echo "WARN: Could not fetch origin/main; falling back to local ref." >&2
fi

if git rev-parse --verify --quiet origin/main >/dev/null; then
  BASE_REF="origin/main"
elif git rev-parse --verify --quiet main >/dev/null; then
  BASE_REF="main"
else
  echo "ERROR: Neither 'origin/main' nor 'main' exists." >&2
  exit 1
fi
BASE_SHA="$(git rev-parse --short "$BASE_REF")"

bootstrap_worktree() {
  local target_wt="$1"

  # Copy local env overrides if present in primary worktree and missing here
  for env_file in .env.local .env; do
    if [[ -f "$MAIN_WT/$env_file" && ! -e "$target_wt/$env_file" ]]; then
      cp "$MAIN_WT/$env_file" "$target_wt/$env_file"
    fi
  done

  # Prepare node_modules without symlinking (Turbopack dislikes out-of-root symlinks)
  if [[ ! -d "$target_wt/node_modules" && -f "$target_wt/package.json" ]]; then
    if [[ -d "$MAIN_WT/node_modules" && -f "$MAIN_WT/package-lock.json" && -f "$target_wt/package-lock.json" ]] \
      && cmp -s "$MAIN_WT/package-lock.json" "$target_wt/package-lock.json"; then
      # Fast APFS copy-on-write clone on macOS (zero extra disk blocks, real files)
      if cp -cR "$MAIN_WT/node_modules" "$target_wt/node_modules" 2>/dev/null; then
        echo "BOOTSTRAP_NODE_MODULES=apfs-clone"
      else
        rm -rf "$target_wt/node_modules"
        echo "BOOTSTRAP_NODE_MODULES=npm-ci-needed"
      fi
    else
      echo "BOOTSTRAP_NODE_MODULES=npm-ci-needed"
    fi
  else
    echo "BOOTSTRAP_NODE_MODULES=already-present"
  fi
}

if [[ "$IS_LINKED_WORKTREE" -eq 1 ]]; then
  # Already inside an isolated worktree (e.g. Antigravity New Worktree Mode)
  CURRENT_BRANCH="$(git branch --show-current || true)"
  DIRTY="$(git status --porcelain)"
  AHEAD="$(git rev-list --count "$BASE_REF..HEAD")"

  if [[ -n "$DIRTY" || "$AHEAD" -gt 0 ]]; then
    if [[ -z "$CURRENT_BRANCH" ]]; then
      # Detached HEAD with active work: attach it to the requested branch name without losing anything
      if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
        echo "ERROR: Branch '$BRANCH' already exists. Choose a different slug." >&2
        exit 3
      fi
      git checkout -b "$BRANCH"
      echo "MODE=linked-worktree-attached"
      echo "WORKTREE_PATH=$REPO_TOP"
      echo "BRANCH=$BRANCH"
      echo "BASE_REF=$BASE_REF"
      echo "BASE_SHA=$BASE_SHA"
      echo "FETCH_STATUS=$FETCH_STATUS"
      bootstrap_worktree "$REPO_TOP"
      exit 0
    fi

    # Already on a working branch with active work; keep it untouched
    echo "MODE=linked-worktree-existing"
    echo "WORKTREE_PATH=$REPO_TOP"
    echo "BRANCH=$CURRENT_BRANCH"
    echo "BASE_REF=$BASE_REF"
    echo "BASE_SHA=$BASE_SHA"
    echo "FETCH_STATUS=$FETCH_STATUS"
    echo "AHEAD_COMMITS=$AHEAD"
    echo "DIRTY=$([[ -n "$DIRTY" ]] && echo yes || echo no)"
    bootstrap_worktree "$REPO_TOP"
    exit 0
  fi

  # Clean linked worktree with 0 unique commits: move cleanly to a semantic branch on latest origin/main
  if [[ "$CURRENT_BRANCH" == "$BRANCH" ]]; then
    git merge --ff-only "$BASE_REF"
  else
    if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
      echo "ERROR: Branch '$BRANCH' already exists. Choose a different slug." >&2
      exit 3
    fi
    git checkout --no-track -b "$BRANCH" "$BASE_REF"
    if [[ -n "$CURRENT_BRANCH" && "$CURRENT_BRANCH" != "main" && "$CURRENT_BRANCH" != "$BRANCH" ]]; then
      git branch -d "$CURRENT_BRANCH" >/dev/null 2>&1 || true
    fi
  fi

  echo "MODE=linked-worktree"
  echo "WORKTREE_PATH=$REPO_TOP"
  echo "BRANCH=$BRANCH"
  echo "BASE_REF=$BASE_REF"
  echo "BASE_SHA=$BASE_SHA"
  echo "FETCH_STATUS=$FETCH_STATUS"
  bootstrap_worktree "$REPO_TOP"
  exit 0
fi

# Primary checkout (Local Mode): never touch or switch branches here.
# Create a clean fallback worktree from latest origin/main instead.
if [[ -z "$FALLBACK_WT" ]]; then
  echo "ERROR: Running in primary checkout (Local Mode). Pass a fallback worktree path as the 2nd argument (e.g. <artifactDir>/scratch/wt-<slug>)." >&2
  exit 2
fi

if [[ -e "$FALLBACK_WT" ]]; then
  echo "ERROR: Fallback worktree path already exists: '$FALLBACK_WT'" >&2
  exit 3
fi

if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
  echo "ERROR: Branch '$BRANCH' already exists. Choose a different slug." >&2
  exit 3
fi

mkdir -p "$(dirname "$FALLBACK_WT")"
git worktree add --no-track -b "$BRANCH" "$FALLBACK_WT" "$BASE_REF"

echo "MODE=fallback-worktree"
echo "WORKTREE_PATH=$FALLBACK_WT"
echo "MAIN_WORKTREE=$MAIN_WT"
echo "BRANCH=$BRANCH"
echo "BASE_REF=$BASE_REF"
echo "BASE_SHA=$BASE_SHA"
echo "FETCH_STATUS=$FETCH_STATUS"
bootstrap_worktree "$FALLBACK_WT"
