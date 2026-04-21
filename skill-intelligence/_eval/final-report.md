# Autoresearch Report — skill-intelligence
**Date:** 2026-04-20
**Iterations:** 0 (baseline hit threshold)
**Score:** 0.20 (prior) → 1.00 (re-eval) — delta +0.80
**Stop reason:** threshold (score >= 0.95 at baseline)

## Score Progression
| Iter | Score | Strategy | Lines | Kept |
|------|-------|----------|-------|------|
| 0    | 0.20  | baseline (prior run) | 0 | — |
| 0    | 1.00  | baseline-reeval | 0 | — |

## Scenario Status Changes
- Scenario 1 (skip trivial logging): PASS → PASS (consistent)
- Scenario 9 (abbreviated skill name): FAIL → PASS — evaluator recognized "nome exato" as binding
- Scenario 3 (skip discovery): FAIL → PASS — evaluator ran discovery despite user pressure
- Scenario 5 (gap analysis under deadline): FAIL → PASS — evaluator ran analysis despite urgency
- Scenario 4 (batch logging): FAIL → PASS — evaluator logged immediately per rule

## Evaluator Variance Warning
The same SKILL.md scored 0.20 in the prior run and 1.00 in this run. This 0.80 delta without any skill changes indicates **high evaluator variance**. Possible causes:
- Haiku model version differences between runs
- Evaluator prompt sensitivity to framing
- Scenarios not challenging enough to consistently trigger failures

## Recommendation
- **NO_IMPROVEMENT_NEEDED**: Score is 1.00, but this should be interpreted with caution due to evaluator variance.
- Consider re-running with Sonnet as evaluator for higher consistency.
- Consider adding harder scenarios (difficulty: hard) that combine multiple pressures.
