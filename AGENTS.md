# Rules for every AI coding agent in this repo (any tool)

Read docs/product/PRD_SRS.md (what we build) and docs/team/TEAM_TASKS.md (who owns which files) before doing anything. If the user has not said which team member they are, ask.

1. Edit ONLY the paths that person owns (docs/team/TEAM_TASKS.md section 3, machine copy in scripts/ownership.json). Every other file is read-only: do not edit, reformat, rename, move or delete it, even to fix a bug or a type error.
2. If the task needs a change outside those paths, stop, write one line in requests/<name>.md (file, what, why) and tell the user.
3. Never change packages/core/src/schema.ts or packages/core/src/ports.ts unless the user is Yash.
4. Never add dependencies or change package-lock.json unless the user is Yash.
5. Never commit .env files, API keys or Supabase keys.
6. Keep the product idea (docs/team/TEAM_TASKS.md section 0): voice first, confirmation card with Undo, "pakka?" on risky saves, the AI never writes to the database directly.
7. New files are fine inside the person's own paths; new top-level folders or packages need Yash.
8. MANDATORY: after every `git pull`, read all docs/progress/*.md before writing code. Before every push, update docs/progress/<name>.md (done, next, blockers, contracts used) and commit it with the work. Edit only that person's own progress file.
9. Before proposing a commit run `npm run check-owners -- <name>` and `npm test`; both must pass.
