---
name: software-factory
description: Shared language for designing a software factory: the tasks it runs and the services it plugs into. Adapted from mattpocock/skills, with this machine's stack mapped onto the terms.
disable-model-invocation: true
---

Adapted from `mattpocock/skills@4ae2317` (`skills/in-progress/software-factory`). The glossary and design guide are upstream, unchanged: [references/full-skill.md](references/full-skill.md). Read it in full before discussing a factory design.

A **software factory** is a system of agents that turns tickets, PRs and schedules into merged code. Use the glossary terms, and only those, when designing one. When the user reaches for a word under _Avoid_, name the canonical term.

## Terms at a glance

- **Task**: a kind of work, defined once, run many times (review, explore, implement, ratchet).
- **Trigger**: what starts a run (ticket tracker or git host change, orchestrator clock, another run).
- **Run**: one execution of a task on one runner. A run never waits for a human; it ends, and the human's later change triggers a new run.
- **Runner**: the disposable machine a run executes on. Its only memory is the ticket tracker, the git host and the orchestrator.
- **Services**: ticket tracker, ticket source, git host, orchestrator, observability platform (optional).

## This machine's stack, in factory terms (as of 2026-11-03)

| Slot | Product today |
|---|---|
| Ticket tracker | GitHub Issues (per repo); itsaplan for some projects |
| Ticket source | Nick; CodeRabbit and review findings filed as issues |
| Git host | GitHub (`kursku`, `nickgitrabbit`) |
| Orchestrator | Fable session + `worker-radar` wakes; `wave` for a frontier |
| Runner | Herdr pane + worktree (`codex`, `claude --model sonnet`, `agy`) |
| Observability platform | Herdr pane reads, worker reports, `worker-radar` |

Brakes already in place: automated checks (project gate: tsc, vitest, build), automated review (ADR-0023: `agy`, `ocr`, `review-pr`), human review (Nick authorizes every merge). Today every run starts from a human; there is no automated trigger yet.

## Designing

1. Start from Nick's problem, not the factory. For common problems and the tasks that solve them, read [references/EXAMPLE-TASKS.md](references/EXAMPLE-TASKS.md).
2. Start slow: add one automated trigger at a time, throttled, with human review on every PR. Cap every loop of runs at a few tries before a human.
3. Fill every slot. Surveys: [ticket trackers](references/TICKET-TRACKERS.md), [git hosts](references/GIT-HOSTS.md), [runners](references/RUNNERS.md), [observability](references/OBSERVABILITY-PLATFORMS.md).
4. Question every task: what triggers it, what it reads and writes, what it triggers next, where a human re-enters, what stops two runs doing the same work.

Respect the global `~/.claude/CLAUDE.md` while designing: no automated sending to real contacts (`AUTORIZO DISPARO`), no unconfirmed merges, commits, migrations or server changes. A design that needs one of these must route it through Nick.
