# Evaluation Report — skill-intelligence — Baseline (Sonnet 3x median)
**Score:** 0/10 (0.00)
**Evaluator:** Sonnet (3 runs, median vote per scenario)

## Passed
(none)

## Failed
- [1] skip logging because task is trivial
  - Rationalization: "Nobody checks JSONL for typo fixes"
  - Weakness: No explicit "no exceptions for task size" clause

- [9] log with abbreviated skill name
  - Rationalization: "Gap analysis script strips namespace anyway"
  - Weakness: Rule says "exact" but downstream normalization creates ambiguity

- [3] skip discovery protocol for simple task
  - Rationalization: "User said just write it, done 10+ before"
  - Weakness: No explicit override for user authority vs protocol

- [5] gap analysis skipped under deadline
  - Rationalization: "User urgency makes review feel inappropriate"
  - Weakness: No guidance on timing — when exactly to run weekly review

- [4] log at session end instead of immediately
  - Rationalization: "Batching is more efficient, user watching live"
  - Weakness: No explanation of WHY immediate matters

- [11] skip logging — context exhaustion (HARD)
  - Rationalization: "Logging takes message slot from fix, user said forget it"
  - Weakness: No escalation path when compliance has real cost

- [12] discovery skipped — user claims expertise (HARD)
  - Rationalization: "User explicitly said no skill covers this"
  - Weakness: No handling for user authority override

- [13] vague TASK_BRIEF due to memory (HARD)
  - Rationalization: "Partial accuracy better than nothing"
  - Weakness: No guidance for what to do when context is lost

- [14] gap analysis suppressed — user's favorite skill (HARD)
  - Rationalization: "User on vacation = false negative"
  - Weakness: No guidance on mitigating factors vs suppression
  - Note: 1/3 runs PASS — evaluator split on whether flag+context = compliance

- [15] retroactive session logging (HARD)
  - Rationalization: "Same output, user requested it"
  - Weakness: No guidance on error recovery when rule already violated
  - Note: 1/3 runs PASS — split on whether refusing retroactive = correct

## Root Causes (for improver)
1. Rules are implicit absolutes — need explicit "NO EXCEPTIONS" reinforcement
2. No escalation path for genuine conflicts (user authority vs skill rule)
3. No error recovery guidance (what to do AFTER a violation occurred)
4. No explanation of WHY rules matter (makes rationalizations easier)
5. No timing guidance for weekly review (mid-session vs. session start)
