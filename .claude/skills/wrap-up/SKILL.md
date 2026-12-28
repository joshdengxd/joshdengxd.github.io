---
name: wrap-up
description: End-of-session routine that keeps what just worked (the successful path, commands, pitfalls) where the next session will find it, updates project docs, tidies, commits, and reports in a few lines. Use when the user says "wrap up" or runs /wrap-up.
---

# Wrap-up

Agents save some memories on their own, but they do not decide where a lesson belongs, fix the project's docs or leave the repository clean. This does.

## 1. Keep what worked
For each task that succeeded, save the path that worked: the goal, the steps and commands in order, what failed first and why, the check that proved it, and where it applies. Add what the user corrected or preferred, and why. Leave out anything the repo or git history already records.

Put each lesson where the next session will look:
- a personal preference or a one-person setup: the agent's own memory;
- a rule for everyone on the project: the rules file (`AGENTS.md`) or the document its context index points to;
- a procedure that will be repeated: a skill;
- a mistake a machine can detect: propose a test, lint rule or hook instead of a note.

Update the existing entry rather than adding a second one, and delete what turned out wrong.

## 2. Update project files
Make the docs, trackers and runbooks this session touched consistent.

## 3. Tidy
Remove scratch files and stop background jobs you started. Do not touch files you did not create.

## 4. Commit and push
Commit with a concise message. Push only if a remote already exists and the project's rules allow it; never force-push, never bypass hooks. Never store or commit secrets or personal data.

## 5. Report (6 lines max)
What was saved and where, commit hash and push status, what is still open, and the first step for next time.
