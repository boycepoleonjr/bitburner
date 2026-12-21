# Predictor lab log (F-002)

One pre-registered experiment per run of the "Bitburner predictor lab" routine. Each entry is written BEFORE the
experiment runs (hypothesis, windows, metric, acceptance rule) and the result is appended after. Negative results stay.
Data is a read-only snapshot of the live game (`POST /api/ro/read`), never committed. Backlog order: (a) hybrid point,
(b) regime-aware reset prior, (c) install-aware censoring, (d) cycle-phase cells with shrinkage, (e) quantile regression
+ conformal, (f) local-linear-trend / change-point base model, (g) ensemble weights by recent pinball loss with forgetting.

Standing acceptance rule (every experiment): held-out interval score improves by >= 5% with a block-bootstrap 95% CI
(resampling install cycles) of the paired difference that excludes 0; median |log error| no worse than +10% on any
held-out kind x bucket with n >= 30; overall 80%-band coverage moves toward 80%; RAM/CPU limits of
docs/specs/predictor-v3.md hold (pure predcal.js, no new ns calls, calibration time about the same).

PR policy (owner, 2026-11-24): every run opens its own non-draft PR for its log entry, any day of the week, changing
only this file. This replaces "Mondays only" in the routine prompt. Never leave a lab branch without a PR.

Queue ahead of the backlog (owner, 2026-11-29). Before the next untried backlog item, a run takes the first item
below whose data condition is met, one per run as usual:
1. Retune of `DEFAULTS` (`gamma 0, dedup 1`, the grid point the backtest's tuning half picked on the 2026-11-27 and
   2026-11-29 snapshots). Pre-register it with the config frozen as it stands. Held-out = only predictions made after
   2026-11-29 10:28 UTC, once at least 150 of them have resolved. Standing rule applies.
2. Confirmation of experiment (e) as frozen in the 2026-11-29 entry, on the same fresh rows.
The two may share the same held-out rows, because neither is tuned on them.
Logged prediction context (`ctx`: homeRam, netRam, income, repRate, hack) arrives with PR #69 once it is merged and
pushed. Records made before then have no `ctx`.

## Snapshot limits (read before comparing runs)
`/api/ro/read` returns at most the last 2,000,000 bytes of `data/pred2.txt`, so a lab snapshot starts later than the
v3 PR's full-file snapshot (first prediction 2026-09-27). Lab numbers are recomputed on the lab snapshot for both the
baseline and the candidate; they are not directly comparable with the PR #52 tables.

---

## Run 2026-11-16 — experiment (a): hybrid point per cell

Data: snapshot 2026-11-16 ~13:15 UTC. `pred2.txt` tail: 4,060 predictions (first 2026-10-08 13:34 UTC), 2,336 resolved
with their prediction present, 1,707 voided by an install; `install-log.txt` 164 installs. New since the v3 PR snapshot
(2026-11-14 03:10 UTC): 342 resolved outcomes (317 answered by v3 live, live since 2026-11-14 04:45 UTC).

### Pre-registration (written before the experiment ran)
- Hypothesis: v3's ensemble point is worse than a simpler point (v2's own logged point, or the plain median of the base
  models) in a few long-horizon cells (PR #52: level >3h +12%, money >3h +34% median error). Using the better point in
  those cells and calibrating v3's conformal band around it (honest residuals against the point actually used, same
  ACI + shrinkage) lowers point error there and, because the residual spread shrinks, the interval score.
- Windows: tuning = predictions made before the median `made` time of the snapshot (2026-10-29 22:11 UTC; 1,205
  resolved); held-out = made at or after it (1,131 resolved). Replay is rolling-origin over the whole snapshot (no
  look-ahead); only the cell choice is fit, on tuning rows only.
- Selection rule (tuning half only): for each kind x bucket with >= 30 tuning outcomes, compare the median |log error|
  of v3's point, v2's logged point and the base-model median; override the cell with the best alternative only if it
  beats v3's point by >= 10%. The override set is frozen before held-out rows are scored.
- Candidate: shipped `DEFAULTS` plus `pointOverride = {cell: "v2" | "med"}` for the chosen cells (band = v3's
  conformal band computed on residuals of the overridden point). A literal variant (v3's lo/hi kept, only the point
  swapped) is reported for point error only: its interval score equals v3's by construction.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate - v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7); secondary: median |log error| per bucket, coverage.
- Acceptance: the standing rule above.

### Baseline backtest (shipped v3 `DEFAULTS`, lab snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] |
|---|---|---|---|---|---|---|---|---|
| PR #52 held-out (2026-10-21 08:21 → 11-14 03:10) | 1,231 | 45 | 0.530 | 0.769 [0.680, 0.847] | 4.27 | 3.20 [2.39, 4.01] | 0.204 | 0.120 [0.052, 0.275] |
| PR #52 as published (full file) | 1,222 | 61 | 0.528 | 0.729 [0.651, 0.818] | 4.29 | 3.18 | 0.204 | 0.114 |
| new since v3 snapshot (made ≥ 11-14 03:10) | 333 | 6 | 0.616 | 0.865 [0.747, 0.886] | 2.59 | 2.49 [1.94, 4.07] | 0.165 | 0.161 [0.045, 0.606] |
| lab held-out (made ≥ 10-29 22:11) | 1,131 | 34 | 0.560 | 0.811 [0.719, 0.867] | 3.69 | 2.91 [2.29, 3.80] | 0.195 | 0.147 [0.067, 0.267] |

Paired v3 − v2 interval score: lab held-out −0.77 [−1.87, −0.02]; new data −0.10 [−1.62, +0.47] (6 cycles, not
significant). Censored definite misses, lab held-out: v2 20.0%, v3 3.2%. Calibration replay of 4,060 predictions: 3.1 s.
v3 now slightly over-covers on new data (86.5%; rep 20-60m 0.97, level >3h 0.94), matching the live check-in (86%).

### Result
Override set chosen on the tuning half (>= 10% better than v3's point there): money >3h → v2, money 20-60m → v2,
rep >3h → med, rep 1-3h → med, level >3h → med.

| held-out | v3 | hybrid | change |
|---|---|---|---|
| interval score | 2.912 | 3.067 | +5.3% (worse), paired CI [−0.001, +0.362] |
| coverage | 0.811 | 0.799 | toward 80% |
| median log err, money >3h (n 194) | 0.766 | 0.578 | −25% |
| median log err, money 20-60m (n 58) | 0.468 | 0.578 | +24% |
| median log err, rep >3h (n 209) | 0.125 | 0.192 | +54% |
| median log err, rep 1-3h (n 138) | 0.013 | 0.013 | 0% |
| median log err, level >3h (n 105) | 0.963 | 0.980 | +2% |

Verdict: **rejected.** Interval score is worse, not 5% better, and two buckets with n >= 30 lose more than 10% point
accuracy. Same direction on the PR #52 window (+1.6%) and on the new data (+3.2%). The literal variant (v3 band kept)
has the hybrid's point errors and v3's interval score, so it fails the same rule.

Learned: per-cell point rankings from the tuning half mostly do not transfer (rep >3h median was 35% better than v3 on
tuning and 54% worse held-out; level >3h 65% better, then 2% worse). The prequential ensemble already adapts to this.
The one ranking that held in all three windows is money >3h → v2's point (tuning −24%, held-out −25%, new −32%).
That was found after looking at held-out data, so it is a hypothesis, not a result. If it is tested, it gets its own
pre-registration and only data made after 2026-11-16 13:15 UTC counts as held-out.

---

## Run 2026-11-17 — experiment (b): regime-aware reset prior

Data: snapshot 2026-11-17 ~13:15 UTC. `pred2.txt` tail (2 MB cap): 4,028 predictions (first 2026-10-12 07:37 UTC),
2,352 resolved, 1,658 voided by an install; `install-log.txt` 166 installs. New since the 2026-11-16 run: 202 resolved
outcomes (known at or after 2026-11-16 13:15 UTC), 193 of them made after it.

### Pre-registration (written before the experiment ran)
- Hypothesis: the base models extrapolate rates measured across the install reset, so early-cycle predictions of
  recurring targets (same kind, faction and target value; 66 rep and 28 money targets recur in >= 3 cycles) are biased.
  A new ensemble member `pri` built only from earlier cycles — the time since install at which the same target was
  reached in each earlier cycle (median per cycle, then median over the last K cycles), minus the current time since
  install — gives the prequential ensemble an anchor that does not extrapolate across the reset. Expected: lower point
  error on rep and money (all horizons), therefore narrower honest residuals and a lower interval score.
- Member rules (no look-ahead): only outcomes with knownAt <= made and an earlier `lastAug` count; at least `minCycles`
  earlier cycles with the same `tkey`; the member is offered only if the prior is > 60 s. It is never part of `med`
  and gets weight only through the existing prequential loss (minModelN 8, tau 0.3). Bands unchanged (v3 conformal on
  the honest residual of whatever point the ensemble produced).
- Windows: tuning = made before the snapshot's median made time (2026-11-04 14:05 UTC; 1,173 resolved); held-out = made
  at or after it (1,179 resolved, 40 install cycles). Replay is rolling-origin over the whole snapshot.
- Tuning (tuning half only): K in {3, 5, all} x minCycles in {2, 3}, chosen by the backtest objective (interval score +
  coverage penalty). Frozen before held-out rows are scored.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate − v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage. Also
  reported on rows made after 2026-11-16 13:15 UTC (never seen by any lab run).
- Acceptance: the standing rule above.

### Baseline backtest (shipped v3 `DEFAULTS`, this snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made ≥ 11-04 14:05) | 1,179 | 33 | 0.595 | 0.781 [0.687, 0.855] | 3.23 | 2.74 [2.12, 3.55] | 0.178 | 0.138 [0.071, 0.219] | −0.48 [−1.41, +0.11] |
| 2026-11-16 lab held-out (made ≥ 10-29 22:11) | 1,333 | 36 | 0.572 | 0.778 [0.701, 0.844] | 3.65 | 2.85 [2.27, 3.60] | 0.196 | 0.152 [0.083, 0.270] | −0.80 [−1.88, −0.02] |
| new since 2026-11-16 run (made ≥ 11-16 13:15) | 193 | 3 | 0.663 | 0.617 [0.306, 0.782] | 3.39 | 2.49 [1.17, 4.93] | 0.193 | 0.191 [0.078, 1.196] | −0.91 [−2.94, +0.18] |

Same-window comparison with the 2026-11-16 run (made ≥ 10-29 22:11): coverage 0.811 → 0.778, interval score 2.91 → 2.85,
median log error 0.147 → 0.152 (the snapshot also lost its oldest four days to the 2 MB cap). The new rows are the
story: v3 covers only 61.7%, with 34% of outcomes EARLY (reached before the lower edge). It is concentrated in rep >3h
(new rows n 62: coverage 0.26, early 0.71), matching live `liveCoverage` rep|>3h 0.46 and the open check-in attention.
Censored definite misses (held-out): 3.2%. Calibration replay of 4,028 predictions: 3.4 s (candidate 3.4 s).

### Result
Tuning half chose K = 3, minCycles = 2 (objective 3.280 vs v3 3.312; every grid point within 0.04). The member was
offered on 771 tuning and ~550 held-out predictions, but the prequential ensemble gave it little weight (mean weight
0.2-4% per cell; highest money <20m 4.1%, money >3h 2.7%, rep >3h 1.7%).

| held-out (made ≥ 11-04 14:05) | v3 | prior member | change |
|---|---|---|---|
| interval score | 2.742 | 2.718 | −0.9%, paired CI [−0.066, +0.028] |
| coverage | 0.781 | 0.779 | away from 80% (slightly) |
| median log err, rep 1-3h (n 159) | 0.013 | 0.016 | +23% (fails the 10% rule) |
| median log err, money <20m (n 32) | 1.177 | 0.921 | −22% |
| median log err, money >3h (n 224) | 0.785 | 0.743 | −5% |
| median log err, other buckets n ≥ 30 | — | — | within ±4% |
| new rows (made ≥ 11-16 13:15), IS | 2.486 | 2.450 | −1.4%, paired CI [−0.074, +0.041] (3 cycles) |

Verdict: **rejected.** Interval score improves 0.9%, not 5%, and its CI includes 0; rep 1-3h point error is 23% worse.

Learned: a "same target, earlier cycles" anchor is mostly redundant with the base models plus per-cell bias
correction; the ensemble already learns not to trust it. It helps a little on money (<20m −22%, >3h −5%), where
spending inside a cycle breaks the rate models, but not enough to move the band. The bigger, newer problem is rep >3h
going early since ~2026-11-16 (outcomes arrive far sooner than any model predicts, and ACI is not catching up within
the 50-outcome window). Donations are not the cause (last `donate` in audit.txt: 2026-11-12 12:55 UTC). To check
next: a work switch or a jump in share RAM that raised the rep rate after the predictions were made. Next backlog item: (c) install-aware censoring; a rep-jump-aware
member (donation / work-switch flag) deserves its own pre-registration.

---

## Run 2026-11-19 — experiment (c): install-aware censoring

Data: snapshot 2026-11-19 ~13:15 UTC. `pred2.txt` tail (2 MB cap; `POST /api/ro/read` without `tailLines`, since
`tailLines` is capped at 5,000 lines): 3,972 predictions (first 2026-10-15 02:55 UTC), 2,344 resolved, 1,608 voided by
an install; `install-log.txt` 168 installs. New since the 2026-11-17 run: 180 resolved outcomes (resolved at or after
2026-11-17 13:15 UTC), 162 of them made after it. No lab run was logged for 2026-11-18.

### Pre-registration (written before the experiment ran)
- Hypothesis: 41% of predictions (1,608; 84% of them in money >3h and rep >3h) are voided by an install and never reach
  the calibrator. The resolved long-horizon outcomes it does see come from cycles that lasted long enough, so they lean
  early. Treating a voided prediction as right-censored at its install (actual > censor time) and feeding that to the
  band brings back the information on the late side. Expected: fewer censored definite misses, coverage toward 80% in
  the >3h cells, and a lower interval score.
- Candidate (pure predcal.js change; point and ensemble weights untouched, they still learn from resolved outcomes only):
  - `censor: "aci"`: when the install voids a prediction, its band's per-edge ACI step uses the expected miss
    indicators given actual > c (redistribution to the right under the band's own piecewise-lognormal distribution,
    10% / 50% / 90% at lo / d / hi): late = 1 if c >= hi else S(hi) / S(c); early = 0 if c >= lo else
    (F(lo) - F(c)) / S(c). Scaled by a censored weight `cw`.
  - `censor: "km"`: as "aci", and the band quantiles of each cell also take censored residuals ln(c / d) through a
    Kaplan-Meier (redistribution-to-the-right) estimate of the residual distribution, with weight `cw`; mass left
    after the last resolved residual sits at the largest censored residual.
  - The censor time is known only at the install (the void record's `at`); it is fed in time order like any outcome
    (no look-ahead).
- Windows: tuning = made before the snapshot's median made time (2026-11-08 03:39 UTC; 1,122 resolved); held-out = made
  at or after it (1,222 resolved, 29 install cycles, 746 censored). Replay is rolling-origin over the whole snapshot.
  Also reported on rows made after 2026-11-17 13:15 UTC (never seen by any lab run).
- Tuning (tuning half only): `censor` in {aci, km} x `cw` in {0.5, 1}, chosen by the backtest objective (interval score
  + coverage penalty). Frozen before held-out rows are scored.
- Metric: held-out interval score (log space, alpha 0.2) on resolved outcomes, paired difference candidate − v3 with a
  95% block bootstrap over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket,
  coverage, censored definite misses (band ends before the install).
- Acceptance: the standing rule above. Caveat stated in advance: the primary metric is scored on resolved outcomes only,
  which is the selection this experiment corrects, so a candidate can improve censored misses and still fail the rule.
  The rule is applied as written.

### Baseline backtest (shipped v3 `DEFAULTS`, this snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage | v3 coverage [CI] | v2 IS | v3 IS | v2 median log err | v3 median log err | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made ≥ 11-08 03:39) | 1,222 | 29 | 0.623 | 0.789 [0.665, 0.869] | 3.59 | 3.12 | 0.161 | 0.115 | −0.47 [−1.52, +0.16] |
| new since 2026-11-17 run (made ≥ 11-17 13:15) | 162 | 3 | 0.759 | 0.864 [0.316, 0.984] | 5.30 | 3.60 | 0.033 | 0.046 | −1.69 [−14.8, +0.50] |
| whole snapshot (rolling origin) | 2,291 | 71 | 0.567 | 0.778 [0.709, 0.836] | 3.75 | 3.14 | 0.170 | 0.110 | −0.61 [−1.43, +0.04] |

Censored definite misses: held-out v2 12.3%, v3 12.1% (746 censored; money >3h 25.7% of 210, money 1-3h 21.6%);
whole snapshot v2 17.1%, v3 6.1%. Held-out cells with n >= 30 outside 70-90%: level >3h 0.585 (n 53), money <20m 0.645
(n 31), rep 20-60m 0.909 (n 132). Calibration replay of 3,972 predictions: 3.2 s (candidate 3.3 s).

### Result
Tuning half: every candidate was worse than shipped v3 (objective: v3 3.308; aci/0.5 3.726, aci/1 3.749, km/0.5 3.897,
km/1 4.054; coverage fell 0.765 → 0.72-0.74). The rule picks the best grid point, aci with cw 0.5, frozen before scoring
held-out rows. A check run with `censor: "none"` reproduced the shipped scores exactly.

| held-out (made ≥ 11-08 03:39) | v3 | censored ACI (cw 0.5) | change |
|---|---|---|---|
| interval score | 3.122 | 2.952 | −5.4%, paired CI [−0.399, +0.052] (includes 0) |
| coverage | 0.789 | 0.767 | away from 80% |
| early / late | 0.120 / 0.091 | 0.156 / 0.077 | more early misses |
| censored definite misses | 12.1% | 12.1% | unchanged |
| rep >3h (n 292): coverage, IS | 0.760, 4.15 | 0.671, 3.47 | narrower band, coverage out of 70-90% |
| money >3h (n 211): coverage, IS | 0.735, 4.07 | 0.749, 3.95 | slightly better |
| median log err, every bucket | — | — | unchanged (the point is untouched) |
| new rows (made ≥ 11-17 13:15), IS | 3.602 | 3.506 | −2.7%, paired CI [−0.110, 0.000] (3 cycles) |

Verdict: **rejected.** The interval score falls 5.4%, but the CI includes 0, coverage moves away from 80%, and the
tuning half preferred shipped v3 over every censoring variant.

Learned: censored rows mostly carry lower-edge information. Most voids happen after the band's lower edge, which
counts as "not early" and narrows the lower edge, so early misses rise (rep >3h coverage 0.76 → 0.67). On the upper edge
the late signal is real: the live snapshot has the upper ACI alpha pinned at its 0.25 ceiling (narrowest band) in money
>3h, rep >3h, level >3h and money 1-3h, because late outcomes are voided and never seen as resolved. The candidate drives
money >3h's upper alpha to the 0.01 floor, but the censored definite misses do not move (25.7%). The 99th percentile of
resolved residuals still ends before the install, because resolved residuals never include the long-late tail. ACI
cannot widen past data it has not seen. Kaplan-Meier residuals should fix that in principle, but were the worst on the
tuning half, because the censoring is not independent of the residual (cycles end when the augs are bought). A fair test of
censoring needs a metric that also scores voided rows (for example a censored interval score). The standing rule scores
resolved rows only, so it cannot reward this fix. Next backlog item: (d) cycle-phase cells with shrinkage.

## Run 2026-11-22 — experiment (b): regime-aware reset prior

Data: snapshot 2026-11-22 ~13:07 UTC. `pred2.txt` tail (2,000,000 bytes, truncated): 3,845 predictions (first
2026-10-26 18:48 UTC, last 2026-11-22 12:51 UTC), 2,122 resolved, 1,701 voided by an install, 60 install cycles;
`install-log.txt` 172 installs. New since the last run (2026-11-16 13:15 UTC): 923 resolved outcomes. 1,894 of the
2,122 resolved outcomes (89%) resolve inside the install cycle they were made in, so within-cycle data exists for
every bucket except level >3h (92 of 159).

### Pre-registration (written before the experiment ran)
- Hypothesis: v3 pools the last `maxObs` outcomes of a cell with equal weight, so right after an install its bias
  corrections, member weights, band residuals and ACI alphas are those of the end of the previous cycle (a different
  regime: fresh augs, reset money and RAM, new faction work). Treating earlier cycles as a prior with a bounded
  pseudo-count, and letting outcomes of the current cycle take over as they arrive, lowers the interval score.
- Candidate (pure predcal.js option, no new ns calls): `cyclePrior = K`. When the calibrator predicts for install
  cycle C (the sample's `lastAug`), each cell is fitted with weight 1 for outcomes made in cycle C and weight
  min(1, K / n_prior) for outcomes of earlier cycles (their total weight is capped at K). Weights apply to the bias
  correction, the prequential member losses and the band residual quantiles. `aciReset`: at the first prediction of
  a new cycle every kind|bucket ACI alpha restarts from that cell's mean alpha over all earlier steps (the prior)
  instead of carrying its last value. K = infinity is v3 as shipped.
- Windows: tuning = predictions made before the median `made` of the snapshot (2026-11-15 19:29 UTC; 1,035
  resolved); held-out = made at or after it (1,087 resolved). Rolling-origin replay over the whole snapshot (no
  look-ahead); only the configuration choice is fit, on tuning rows only.
- Tuning grid (6 configs): K in {20, 50, 150} x aciReset in {false, true}, all other options = shipped `DEFAULTS`.
  Choose the config with the lowest `objective()` of scripts/predictor-backtest.js (interval score + 10 x coverage
  distance beyond 0.02) on the tuning half. That one config is scored on the held-out half once, whatever its
  tuning rank against v3.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate - v3 with a 95% block
  bootstrap over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket,
  coverage, censored definite misses, replay time.
- Acceptance: the standing rule above.

### Baseline backtest (shipped v3 `DEFAULTS`, lab snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] |
|---|---|---|---|---|---|---|---|---|
| lab held-out (made ≥ 11-15 19:29) | 1,087 | 11 | 0.629 | 0.742 [0.611, 0.841] | 3.43 | 3.23 [2.06, 5.04] | 0.170 | 0.163 [0.066, 0.260] |
| new since last run (made ≥ 11-16 13:15) | 914 | 10 | 0.632 | 0.718 [0.570, 0.824] | 3.76 | 3.33 [2.00, 5.50] | 0.181 | 0.157 [0.064, 0.315] |
| whole snapshot | 2,117 | 44 | 0.577 | 0.736 [0.625, 0.828] | 3.89 | 3.79 [2.62, 5.34] | 0.196 | 0.180 [0.091, 0.266] |

Paired v3 − v2 interval score: lab held-out [−1.27, +0.33], new data [−1.74, +0.07] (both contain 0). Censored
definite misses, lab held-out: v2 10.4%, v3 7.6%. Last run's held-out (v3 coverage 0.811, IS 2.91, median 0.147) was
better than the new week: coverage drifted down to 0.72-0.74. Held-out cells outside 70-90%: rep >3h 0.661 (n 369,
CI 0.34-0.85), level >3h 0.467 (n 45, 5 cycles); live liveCoverage agrees (rep >3h 0.48, level >3h 0.54, last 50).
Both miss mostly early (outcome before the band): rep >3h early 24% / late 10%, median log bias −0.16; level >3h
early 40% / late 13%, bias −0.54; money >3h early 17% / late 7%, bias −0.56. Long horizons are reached sooner than
predicted. Calibration replay of 3,845 predictions: 1.6 s.

### Result
Tuning half (objective = IS + coverage penalty; v3 4.889): K 20 4.919, K 20 + reset 5.482, **K 50 4.857**, K 50 +
reset 5.427, K 150 4.875, K 150 + reset 5.473. Chosen: `cyclePrior 50, aciReset false` (0.7% better than v3 on
tuning). The scratch implementation with both options off reproduced v3 exactly (0 differing predictions).

| held-out | v3 | cycle prior K=50 | change |
|---|---|---|---|
| interval score | 3.226 | 3.316 | +2.8% (worse), paired CI [+0.002, +0.216] |
| coverage | 0.742 | 0.745 | +0.003 toward 80% |
| median log err, all | 0.163 | 0.162 | −0.6% |
| median log err, buckets with n ≥ 30 | — | — | all within ±1% |
| interval score, rep >3h (n 369) | 4.178 | 4.384 | +4.9% |
| interval score, money >3h (n 178) | 3.799 | 3.908 | +2.9% |
| censored definite misses | 7.6% | 8.4% | worse |
| new data only: interval score | 3.327 | 3.429 | +3.1% (worse), paired CI [+0.007, +0.226] |
| replay time | 1.60 s | 1.54 s | same |

Verdict: **rejected.** Interval score is worse, and the paired CI excludes 0 on the wrong side. Point error is
unchanged (within 1% on every bucket), so the limit holds, but the main rule fails.

Learned: earlier cycles are not a stale regime to be discounted; consecutive install cycles in one BitNode look
alike, and the outcomes inside one cycle are few and strongly autocorrelated (lag-1 ACF 0.65-0.84 on long buckets),
so up-weighting them adds noise. Resetting ACI at each install was clearly harmful on tuning (+11-12% objective):
the carried alpha is useful information. What the misses show instead is a one-sided bias: long horizons arrive
early (bias −0.16 to −0.56 in log), so the rate-extrapolating base models miss in-cycle acceleration (growing income,
rep multipliers, RAM). That points at (e) quantile regression on time-since-install / rates or (f) a trend model,
not at re-weighting. Found after looking at held-out data: a hypothesis for a later pre-registration, not a result.

---

## Run 2026-11-23 — experiment (b): regime-aware reset prior (within-cycle offset)

Data: snapshot 2026-11-23 ~13:15 UTC. `pred2.txt` tail (2 MB cap): 3,807 predictions (first 2026-10-31 02:52 UTC),
2,167 resolved with their prediction present, 1,602 voided by an install; `install-log.txt` 173 installs. New since
the 2026-11-16 run (made >= 11-16 13:15 UTC): 1,037 resolved outcomes in 11 install cycles. The snapshot now starts
after the 2026-11-16 one, so the replay starts cold on 2026-10-31 for every candidate.

### Pre-registration (written before the experiment ran)
- Hypothesis: v3 carries the state of earlier cycles straight into each new install cycle; nothing in it knows that
  outcomes from the current cycle share one regime (faction, rep multiplier, RAM, spend pattern; lag-1 autocorrelation
  0.6-0.8 in the long buckets). Treat the pooled cross-cycle v3 model as the prior every cycle starts from, and learn a
  per-cycle log offset from the honest residuals ln(actual / v3 point) of outcomes in the SAME install cycle (same
  `lastAug`) and kind that were known before the prediction was made: offset = median(residuals) x n / (n + K). At a
  reset n = 0, so the cycle starts exactly at the prior (no extrapolation from the previous cycle's tail). The offset
  shifts the point and both band edges (band width unchanged). This should cut point error and the interval score in
  the long buckets, where one cycle's bias dominates.
- Grid (tuning half only): K in {5, 15, 40} x scope in {kind, kind x bucket}. Pick the lowest tuning interval score;
  frozen before held-out rows are scored.
- Windows: the backtest's own split. Tuning = predictions made before 2026-11-16 08:43 UTC (the median `made` time of
  the snapshot); held-out = made at or after it. The held-out half is almost entirely data no earlier experiment saw.
  Replay is rolling-origin (the offset only uses outcomes with knownAt <= made).
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate - v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage.
- Acceptance: the standing rule above.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-11-23 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] |
|---|---|---|---|---|---|---|---|---|
| before the 11-16 run (made < 11-16 13:15) | 1,084 | 33 | 0.585 [0.48, 0.67] | 0.773 [0.65, 0.85] | 3.27 | 3.33 [2.52, 4.39] | 0.179 | 0.143 [0.07, 0.24] |
| new since the 11-16 run | 1,037 | 11 | 0.631 [0.51, 0.73] | 0.721 [0.59, 0.82] | 3.61 | 3.19 [2.01, 4.91] | 0.169 | 0.127 [0.07, 0.24] |
| lab held-out (made >= 11-16 08:43) | 1,073 | 12 | 0.634 [0.52, 0.73] | 0.721 [0.59, 0.81] | 3.54 | 3.14 [2.00, 4.72] | 0.167 | 0.120 [0.07, 0.23] |

Paired v3 − v2 interval score: held-out −0.40 [−1.50, +0.11]; new data −0.42 [−1.68, +0.11] (not significant).
Compared with the 2026-11-16 log, v3's coverage on new data fell from 0.865 (6 cycles) to 0.721 (11 cycles), while
point error improved (0.161 → 0.127). Held-out v3 by bucket (n >= 30): rep >3h 0.584 [0.32, 0.77] (n 320), level >3h
0.535 [0.05, 1.00] (n 43, 4 cycles), money >3h 0.698 [0.53, 0.81], money 1-3h 0.739, rep <20m 0.833, rep 20-60m 0.856,
rep 1-3h 0.869. Live liveCoverage (last 50 per cell, 2026-11-23 12:46 UTC) flags the same cells: rep >3h 0.40,
money >3h 0.50, level >3h 0.54, money 1-3h 0.68. Censored definite misses held-out: v2 10.7%, v3 8.9%. Replay of
3,807 predictions: about 1.5 s per candidate.

### Result
Chosen on the tuning half: K = 15, scope = kind (tuning interval score 3.380 → 3.281, −2.9%).

| held-out | v3 | candidate (b) | change |
|---|---|---|---|
| interval score | 3.141 | 3.224 | +2.6% (worse), paired CI [+0.008, +0.156] |
| coverage | 0.721 | 0.651 | away from 80% |
| median log err, rep >3h (n 320) | 0.111 | 0.153 | +38% |
| median log err, rep 1-3h (n 191) | 0.007 | 0.020 | +186% |
| median log err, rep 20-60m (n 104) | 0.011 | 0.020 | +82% |
| median log err, rep <20m (n 60) | 0.030 | 0.062 | +107% |
| median log err, money >3h (n 182) | 0.630 | 0.629 | 0% |
| median log err, money 1-3h (n 88) | 0.594 | 0.606 | +2% |
| median log err, level >3h (n 43) | 0.899 | 0.905 | +1% |

Verdict: **rejected.** The held-out interval score is significantly worse (the CI excludes 0 on the wrong side),
every rep bucket loses far more than 10% point accuracy, and coverage moves away from 80%. No grid point beat v3 on
the held-out half either (3.154 to 3.322 vs 3.141; reported, not used for selection).

Learned: the same-cycle residual is not a usable regime signal. The tuning-half gain (−2.9%) reversed out of sample,
as in experiment (a). Pooling by kind lets the large >3h residuals shift the already accurate short rep points; the
per-bucket scope has too few same-cycle outcomes before the long targets resolve. The live problem is now
under-coverage in the long buckets (rep >3h, level >3h, money >3h), which a point shift does not fix. The next
backlog items that target it directly are (c) install-aware censoring and (d) cycle-phase cells with shrinkage.

---

## Run 2026-11-27 — experiment (d): cycle-phase cells for bands, with shrinkage

Data: snapshot 2026-11-27 ~13:10 UTC (BN3, install #178). `pred2.txt` tail (2 MB cap): 3,672 predictions (first
2026-11-13 16:47 UTC, last 2026-11-27 13:01 UTC), 2,144 resolved, 1,458 voided by an install, 70 open, 23 install
cycles; `install-log.txt` 177 installs (4 since the last run; cycles now last 16-37 h). New since the 2026-11-23 run
(resolved at or after 2026-11-23 13:15 UTC): 657 resolved outcomes (619 made after it, 6 cycles).

### Pre-registration (written before the experiment ran)
- Hypothesis: the band of a kind x bucket cell pools residuals from every point in an install cycle, but the base
  models extrapolate current rates, and in-cycle acceleration (income growth, RAM, rep multipliers) depends on how far
  into the cycle a prediction is made. Long horizons made early in a cycle should arrive earlier than predicted than
  those made late. Splitting only the BAND quantiles by cycle phase (time since install), shrunk toward the
  kind x bucket band by n / (n + K), with the point left as shipped, should fit the early-miss asymmetry of rep >3h and
  money >3h and lower the interval score. The shipped `useCycle` (point and band split, no separate shrinkage) was
  rejected in PR #52 as too sparse; this variant keeps the point pooled and only splits the band.
- Candidate (pure predcal.js options, off by default, no new ns calls): `cycleBand: true` adds kind|bucket|phase cells
  used only for the band (point, member weights and bias corrections keep kind|bucket cells); `cycleShrinkK` = K for
  those cells (the existing ACI alpha of the kind|bucket cell sets the quantile level); `cycleCuts` = phase boundaries
  in hours since install.
- Grid (tuning half only, 6 configs): `cycleCuts` in {[1, 4] (shipped CYCLES), [4, 12]} x `cycleShrinkK` in
  {15, 30, 100}; all other options = shipped `DEFAULTS`. Choose the lowest `objective()` of
  scripts/predictor-backtest.js (interval score + 10 x coverage distance beyond 0.02) on the tuning half. That one
  config is scored on the held-out half once, whatever its tuning rank against v3. The shipped `useCycle: true` is
  reported as a reference only, not eligible.
- Windows: tuning = predictions made before the snapshot's median `made` (2026-11-21 00:26 UTC; 1,063 resolved);
  held-out = made at or after it (1,081 resolved, 9 install cycles, 686 voided). Rolling-origin replay over the whole
  snapshot (no look-ahead). Also reported on rows made after 2026-11-23 13:15 UTC (never seen by any lab run).
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate - v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage, censored
  definite misses, replay time.
- Acceptance: the standing rule above. Caveat stated in advance: the held-out half has only 9 install cycles, so the
  bootstrap CI will be wide.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-11-27 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS | v2 median log err | v3 median log err | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made ≥ 11-21 00:26) | 1,081 | 9 | 0.616 [0.46, 0.71] | 0.748 [0.63, 0.83] | 2.69 | 2.86 | 0.126 | 0.131 | +0.17 [−0.21, +0.44] |
| new since the 11-23 run (made ≥ 11-23 13:15) | 619 | 6 | 0.580 [0.38, 0.75] | 0.756 [0.59, 0.88] | 2.81 | 2.98 | 0.106 | 0.082 | +0.17 [−0.40, +0.45] |
| 11-23 run's held-out window (made ≥ 11-16 08:43) | 1,730 | 17 | 0.623 [0.52, 0.71] | 0.739 [0.66, 0.80] | 3.21 | 3.13 | 0.140 | 0.132 | −0.09 [−0.67, +0.25] |
| whole snapshot | 2,134 | 23 | 0.625 [0.54, 0.69] | 0.745 [0.68, 0.80] | 3.08 | 3.03 | 0.147 | 0.152 | −0.06 [−0.59, +0.25] |

Same window as the 2026-11-23 log (made ≥ 11-16 08:43): v3 coverage 0.721 → 0.739, interval score 3.14 → 3.13, median
log error 0.120 → 0.132 (the snapshot also lost 11-13 and earlier to the 2 MB cap). On the newest rows v3's interval
score is now slightly worse than v2's (not significant): v2's narrow bands miss often (coverage 0.58-0.62) but by
little. Held-out v3 cells with n >= 30 outside 70-90%: money >3h 0.628 [0.52, 0.72] (n 226; early 20% / late 17%),
money 1-3h 0.694 (n 85). rep >3h is 0.727 (n 399, early 22% / late 5%). Live liveCoverage (last 50) flags money >3h
0.60 and rep >3h 0.60. Censored definite misses, held-out: v2 4.2%, v3 3.4%. Replay of 3,672 predictions: 1.5 s.

### Result
Tuning half (objective; v3 3.588): cuts [1, 4] K 15 3.656, K 30 3.641, **K 100 3.543**; cuts [4, 12] K 15 4.007,
K 30 3.893, K 100 3.740. Chosen: `cycleBand: true, cycleCuts: [1, 4], cycleShrinkK: 100` (1.3% better than v3 on
tuning). The scratch implementation with the options off reproduced v3 exactly (0 differing predictions).

| held-out (made ≥ 11-21 00:26) | v3 | cycle-phase band (K 100) | change |
|---|---|---|---|
| interval score | 2.858 | 2.716 | −5.0% (−4.97%), paired CI [−0.407, +0.022] (includes 0; 9 cycles) |
| coverage | 0.748 | 0.751 | +0.003 toward 80% |
| early / late | 0.161 / 0.091 | 0.160 / 0.089 | about the same |
| median log err, every bucket | — | — | unchanged (the point is untouched) |
| money >3h (n 226): coverage, IS | 0.628, 3.80 | 0.695, 3.17 | −17% IS, coverage toward 80% |
| money 1-3h (n 85): coverage, IS | 0.694, 3.44 | 0.682, 3.56 | +3% IS |
| rep >3h (n 399): coverage, IS | 0.727, 3.42 | 0.734, 3.37 | −1% IS |
| rep 1-3h (n 154): coverage, IS | 0.896, 0.28 | 0.831, 0.30 | +8% IS, coverage toward 80% |
| censored definite misses | 3.4% | 3.1% | slightly better |
| new rows (made ≥ 11-23 13:15), IS | 2.975 | 2.805 | −5.7%, paired CI [−0.79, +0.09] (6 cycles) |
| 11-23 run's held-out window, IS | 3.125 | 3.015 | −3.5%, paired CI [−0.261, +0.002] (17 cycles; overlaps tuning) |
| replay time | 1.5 s | 1.9 s | +0.4 s per 3,672 predictions |

Verdict: **rejected.** The interval score falls 4.97%, just short of 5%, and the paired CI includes 0. Point error is
unchanged and coverage moves the right way, so only the main rule fails. This is the closest any lab candidate has come,
and the sign is the same in every window.

Learned: the mechanism is real for money >3h. Money >3h predictions made in the first 4 h of a cycle land early 41-44% of
the time (phase c0/c1, n 83), against 6% after 4 h (c2, n 143). A phase-specific band fixes most of that (IS −17%).
The longer cuts [4, 12] were worse on tuning: the early-cycle effect is in the first few hours. Most rep >3h misses are
early too, but within c1 (40% early) and c2 (16%), so a band split helps it less.
Two findings came from looking at held-out data. They are hypotheses for later pre-registrations, not results:
(1) the shipped `useCycle: true` (point and band split by phase), reported as a reference, scored held-out IS 2.596
(−9.2%) and cut median log error 0.131 → 0.113, but it was the worst option on the tuning half (objective 3.875).
(2) Re-running the backtest's own 144-point grid on this snapshot's tuning half picks `gamma 0, dedup 1, tau 0.1` (no
ACI, cluster-robust band, sharper ensemble). That config scores held-out IS 2.502 (−12.5% vs shipped `DEFAULTS`),
coverage 0.831 and median log error 0.111. It was chosen on the tuning half only, which is the retune the v3 handoff
asked for ("update `DEFAULTS` only through the tuning split"). It still needs its own pre-registration, with data
made after this snapshot (2026-11-27 13:01 UTC) as the held-out half, before any default changes.
Next backlog item: (e) quantile regression on features with conformal correction. A retune of `DEFAULTS` and a
money-only phase band each deserve their own pre-registration.

---

## Run 2026-11-29 — experiment (e): quantile regression on features, with conformal correction

Data: snapshot 2026-11-29 ~13:05 UTC (BN11, install #181; BN3 ended with the Red Pill install at 2026-11-29 10:07 UTC).
`pred2.txt` tail (2 MB cap): 3,619 predictions (first 2026-11-15 10:17 UTC, last 2026-11-29 10:28 UTC), 2,148 resolved,
1,469 voided by an install, 2 open, 21 install cycles; `install-log.txt` 180 installs (3 since the last run). New since the
2026-11-27 run (resolved at or after 2026-11-27 13:10 UTC): 242 resolved outcomes (195 made after it, 4 cycles).

### Pre-registration (written before the experiment ran)
- Hypothesis: v3's band is a per-cell constant offset around the point (kind x bucket quantiles of the honest residual),
  so it cannot follow conditions that vary inside a cell. The misses are one-sided and depend on where a prediction sits
  (early-cycle long horizons land early; model disagreement marks unstable regimes). A linear quantile regression of the
  honest residual r = ln(actual / v3 point) on per-prediction features, fitted per kind at the 10% and 90% levels and then
  conformalized per edge (honest scores r - q(x), the same ACI levels and kind x bucket shrinkage as v3), gives a band
  whose width and skew follow the features, and lowers the interval score.
- Features (all in the prediction record, so the in-game predictor can compute them with no new ns calls): bucket
  indicators, log horizon ln(v3 point in hours), cycle phase ln(1 + hours since install), base-model dispersion (sd of ln
  predictions), number of base models, ln(v3 point / model median), ln(v2 point / model median). The backlog also names
  RAM, income rate, rep rate and hacking level: `pred2.txt` does not log them, so they cannot be tested without a logging
  change in agent/predictor.txt (a follow-up, not part of this run). "basic" = bucket indicators + log horizon + phase;
  "full" = all of the above.
- Candidate (a layer on top of v3, pure JS): per kind, refit quantile regression (Hunter-Lange MM, ridge 1e-3) at levels
  0.1 / 0.5 / 0.9 on the last W outcomes known before the prediction, every 25 new outcomes of that kind; needs >= 60
  outcomes of the kind, else v3's band. Edges: lo = point x exp(q10(x) + Q_{a_lo}(r - q10(x))), hi = point x exp(q90(x) +
  Q_{1-a_hi}(r - q90(x))), conformal quantiles over the last 400 honest scores of the kind x bucket, shrunk toward the kind
  by n / (n + 30), per-edge ACI with gamma 0.1 (same as `DEFAULTS`). `pointShift`: point x exp(q50(x)) (else v3's point).
- Grid (tuning half only, 8 configs): W in {600, 2000} x features in {basic, full} x pointShift in {off, on}. Choose the
  lowest `objective()` of scripts/predictor-backtest.js (interval score + 10 x coverage distance beyond 0.02) on the
  tuning half. That one config is scored on the held-out half once, whatever its tuning rank against v3.
- Windows: tuning = predictions made before the snapshot's median `made` (2026-11-21 21:11 UTC; 1,012 resolved);
  held-out = made at or after it (1,136 resolved, 12 install cycles, 676 voided). Rolling-origin replay over the whole
  snapshot (no look-ahead). The held-out half overlaps windows earlier lab runs scored (with other candidates), so the
  rows made after 2026-11-27 13:10 UTC (195, never seen by any lab run) are reported separately.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate - v3 with a 95% block bootstrap over
  install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage, censored definite
  misses, replay time.
- Acceptance: the standing rule above. Caveat stated in advance: 12 held-out cycles, so the CI will be wide.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-11-29 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS | v2 median log err | v3 median log err | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made ≥ 11-21 21:11) | 1,136 | 12 | 0.610 [0.47, 0.73] | 0.721 [0.61, 0.82] | 2.87 | 2.97 | 0.115 | 0.089 | +0.10 [−0.41, +0.44] |
| new since the 11-27 run (made ≥ 11-27 13:10) | 195 | 4 | 0.785 [0.70, 0.96] | 0.821 [0.73, 0.94] | 2.16 | 1.76 | 0.040 | 0.030 | −0.41 [−0.79, −0.28] |
| 11-27 run's held-out window (made ≥ 11-21 00:26) | 1,323 | 12 | 0.627 [0.51, 0.73] | 0.741 [0.64, 0.83] | 2.69 | 2.79 | 0.118 | 0.101 | +0.09 [−0.33, +0.39] |
| whole snapshot | 2,148 | 21 | 0.622 [0.53, 0.69] | 0.737 [0.66, 0.80] | 3.07 | 3.06 | 0.136 | 0.120 | −0.02 [−0.40, +0.24] |

Same window as the 2026-11-27 log (made ≥ 11-21 00:26): v3 coverage 0.748 → 0.741, interval score 2.86 → 2.79, median
log error 0.131 → 0.101. Held-out v3 cells with n >= 30 outside 70-90%: money >3h 0.569 (n 211; early 20% / late 23%),
money 1-3h 0.603 (n 78), money 20-60m 0.692 (n 39), rep >3h 0.688 (n 429; early 25% / late 6%). Censored definite misses,
held-out: v2 10.5%, v3 6.4%. Live (pred-calib liveCoverage, last 50, 2026-11-29 12:39 UTC): money >3h 0.44, rep 1-3h 0.94,
rep >3h 0.98, all three flagged; v3 has not fallen back to v2. Replay of 3,619 predictions: 0.9-1.0 s.
`node scripts/predictor-backtest.js` (its own 144-point grid, tuning half only) again picks `gamma 0, dedup 1` (tau 0.3):
held-out IS 2.33, coverage 0.852 [0.77, 0.91], median log error 0.089. Second snapshot in a row where the tuning-half
retune beats shipped `DEFAULTS` held-out (2026-11-27: IS −12.5%; now −21.5%).

### Result
Tuning half (objective; v3 3.423, coverage 0.755, IS 3.173): every config scored 4.38-4.42 (coverage 0.661-0.665, IS
3.23). W 600 and W 2000 gave identical tuning scores (no kind had more than 600 outcomes before the cut), and
`pointShift` does not change the band. Chosen by the rule: `W 600, features basic, pointShift off`. It ranked 28% worse
than v3 on the tuning half and was scored on the held-out half once.

| held-out (made ≥ 11-21 21:11) | v3 | QR + conformal (W 600, basic) | change |
|---|---|---|---|
| interval score | 2.968 | 2.270 | −23.5%, paired CI [−1.572, −0.118] (12 cycles) |
| coverage | 0.721 | 0.732 [0.62, 0.84] | +0.011 toward 80% |
| early / late | 0.176 / 0.103 | 0.118 / 0.150 | more late misses |
| median log err, every bucket (as pre-registered: v3's point) | — | — | unchanged |
| median log err, as first run (point clamped into the band) | — | — | money 20-60m +27% (n 39), rep 1-3h +14% (n 179): fails the 10% rule |
| rep >3h (n 429): coverage, IS | 0.688, 3.43 | 0.758, 2.10 | −39% IS, toward 80% |
| money >3h (n 211): coverage, IS | 0.569, 4.29 | 0.597, 3.22 | −25% IS |
| money 1-3h (n 78): coverage, IS | 0.603, 4.33 | 0.667, 3.92 | −10% IS |
| money 20-60m (n 39): coverage, IS | 0.692, 4.22 | 0.692, 4.77 | +13% IS |
| rep 1-3h (n 179): coverage, IS | 0.899, 0.26 | 0.788, 0.63 | +142% IS, toward 80% |
| rep 20-60m (n 89): coverage, IS | 0.899, 0.48 | 0.787, 0.67 | +39% IS, toward 80% |
| censored definite misses | 6.4% | 11.2% | worse (band ends before the install more often) |
| new rows (made ≥ 11-27 13:10): coverage, IS | 0.821, 1.755 | 0.651, 1.702 | −3.0%, paired CI [−0.243, +0.413] (4 cycles); coverage away from 80% |
| replay time | 0.9-1.0 s | +0.8-0.85 s on top of v3 | about double (3 QR fits per kind every 25 outcomes) |

Verdict: **not accepted this run (inconclusive).** As pre-registered (band from QR + conformal, v3's point kept), the
held-out half meets the score parts of the standing rule: interval score −23.5% with a CI that excludes 0, point error
unchanged, overall coverage toward 80%. It is not shipped, for four reasons:
1. Forking path. The code first scored had an unregistered step that clamped the point into the new band. That
   variant fails the 10% point rule (money 20-60m +27%, rep 1-3h +14%). The clamp-free variant matches the
   pre-registration text, but it was only scored after the held-out results were known.
2. The tuning half ranked the candidate 28% worse than v3 (coverage 0.66). Selection and held-out disagree in sign.
   Earlier tuning gains reversed out of sample (experiments a, b); here a tuning loss reversed. Either way, one window
   is not enough evidence.
3. Censored definite misses rose from 6.4% to 11.2%: the narrower long bands end before the install more often.
4. On the newest rows (4 cycles, including the BN3 → BN11 switch) coverage fell from 0.82 to 0.65.
Calibration time about doubles. That is borderline for "about the same", but the cost is page CPU, not game RAM.

Learned: a feature-dependent band, a linear function of horizon and cycle phase per kind, takes most of v3's excess
width out of rep >3h and money >3h (IS −39% and −25%). It gives back width in short rep cells, where v3 over-covers
(0.90 → 0.79). That is the shape the owner's complaint asks for. But the band starts cold: the QR needs 60 outcomes per
kind and the conformal scores need honest history. That probably explains the tuning-half coverage of 0.66, and it
matters at every BitNode switch. RAM, income, rep rate and hacking level are not logged in `pred2.txt`. Logging them is
a prerequisite for the full version of (e).

### Confirmation pre-registered for the next run (frozen, no re-tuning)
- Candidate: exactly `W 600, features basic, pointShift off`, no point clamp (v3's point), refit every 25 outcomes,
  minimum 60 outcomes per kind, conformal window 400, shrink K 30, ACI gamma 0.1.
- Held-out: only predictions made after this snapshot's last prediction (2026-11-29 10:28 UTC); the replay still warms
  up on the full snapshot (rolling origin). Run it once at least 150 such outcomes have resolved.
- Accept if the standing rule holds on those rows, and censored definite misses do not rise by more than 2 points.
  If it holds: implement behind a new setting value (default unchanged) and open the PR then.
- Separately, the tuning-half retune of `DEFAULTS` (`gamma 0, dedup 1`), which won held-out on two snapshots in a row,
  still needs its own pre-registration on the same fresh rows.

---

## Run 2026-12-07 — owner queue item 1: retune of `DEFAULTS` (`gamma 0, dedup 1`)

Data: snapshot 2026-12-07 ~13:05 UTC (BN11; installs 2026-12-01 04:31, 12-03 18:24, 12-07 02:06 UTC since the Red Pill
install of 2026-11-29 10:07). `pred2.txt` tail (2 MB cap): 3,409 predictions (first 2026-11-21 13:36 UTC, last
2026-12-07 12:59 UTC), 2,182 resolved, 1,150 voided by an install; `install-log.txt` 183 lines. New since the 2026-11-29
run: 986 resolved outcomes, all made after 2026-11-29 10:28 UTC, in 4 install cycles. The queue's data condition
(>= 150) is met, so this run takes queue item 1. Logged `ctx` (PR #69) is not in any record of this snapshot.

### Pre-registration (written before the experiment ran)
- Hypothesis: on the 2026-11-27 and 2026-11-29 snapshots the backtest's own tuning half picked `gamma 0, dedup 1`
  (no ACI, cluster-robust band: one target's repeated predictions count as one) over shipped `DEFAULTS`, and it beat
  them held-out both times (IS −12.5%, −21.5%). If that is a real improvement and not snapshot noise, it holds on rows
  no run has scored.
- Candidate, frozen as it stands: `{ ...DEFAULTS, gamma: 0, dedup: 1 }` (tau stays 0.3, the 2026-11-29 pick; every
  other option as shipped). No tuning in this run. The 2026-11-27 pick (`tau 0.1`) is reported as a reference only and
  is not eligible.
- Held-out: resolved predictions made after 2026-11-29 10:28 UTC (986 rows, 4 install cycles). Replay is rolling origin
  over the whole snapshot (warm-up on 2026-11-21 → 11-29 rows, no look-ahead).
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block
  bootstrap over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage,
  censored definite misses, replay time. Secondary sensitivity (not used for the verdict): the same bootstrap with
  blocks = install cycle x UTC day, because 4 cycles give a coarse CI.
- Acceptance: the standing rule above, applied as written. Caveat stated in advance: with 4 cycles the cycle bootstrap
  can only exclude 0 if the candidate wins in essentially every cycle.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-07 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS [CI] | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made > 11-29 10:28) | 986 | 4 | 0.667 [0.36, 0.72] | 0.805 [0.55, 0.90] | 2.88 [1.98, 6.36] | 1.86 [1.38, 3.22] | 0.222 | 0.140 [0.07, 0.30] | −1.03 [−3.14, −0.56] |
| 11-29 run's held-out window (made ≥ 11-21 21:11) | 2,122 | 16 | 0.637 [0.53, 0.70] | 0.750 [0.65, 0.84] | 2.87 [2.19, 4.11] | 2.63 [1.98, 3.67] | 0.144 | 0.102 [0.05, 0.21] | −0.24 [−0.91, +0.45] |

Same window as the 2026-11-29 log (made ≥ 11-21 21:11; this snapshot starts 2026-11-21 13:36, so warm-up is shorter):
v3 coverage 0.721 → 0.750, interval score 2.97 → 2.63, median log error 0.089 → 0.102. On the new rows (BN11 after the
BN3 Red Pill install) shipped v3 is clearly better than v2 for the first time on a fresh window: interval score −36%,
paired CI excludes 0. Held-out v3 cells with n >= 30 outside 70-90%: rep >3h 0.696 (n 299; early 13% / late 17%),
money 1-3h 0.903 (n 62). Censored definite misses, held-out: v2 4.2%, v3 2.6%. Replay of 3,409 predictions: 1.1 s.
`node scripts/predictor-backtest.js` (its own grid, tuning = made before 2026-11-27 23:30 UTC) now picks
`pointMode median, gamma 0, track 0.02, dedup 1, batchAci` and that pick scores held-out IS 2.75 against 1.84 for
shipped `DEFAULTS` (`ens_conformal`): the tuning-half retune does not transfer on this snapshot.

### Result
No tuning (frozen config). The candidate's point is identical to v3's (median log error unchanged in every cell); only
the band changes.

| held-out (made > 11-29 10:28) | v3 | `gamma 0, dedup 1` | change |
|---|---|---|---|
| interval score | 1.855 | 2.512 | +35.4% (worse), paired CI [−0.072, +0.812] (4 cycles) |
| paired, per cycle (n 35 / 350 / 515 / 86) | — | — | −0.18 / +0.61 / +0.86 / −0.03 |
| sensitivity: cycle x day blocks (10) | — | — | paired CI [+0.334, +0.904] (excludes 0, wrong side) |
| coverage | 0.805 | 0.798 | slightly away from 80% |
| early / late | 0.070 / 0.125 | 0.020 / 0.182 | wider band (median width 1.38 → 2.11), more late misses |
| money >3h (n 310): coverage, IS | 0.858, 2.65 | 0.697, 3.40 | late 12% → 30% |
| level >3h (n 66): coverage, IS | 0.833, 1.89 | 0.697, 3.62 | late 17% → 30% |
| rep >3h (n 299): coverage, IS | 0.696, 1.15 | 0.890, 1.77 | coverage fixed, but at +53% IS |
| censored definite misses | 2.6% | 3.5% | worse |
| reference (not eligible) `tau 0.1` too | 1.855 | 2.447 | +31.9%, paired CI [+0.170, +0.778] |
| whole 11-29 held-out window (made ≥ 11-21 21:11), IS | 2.628 | 2.659 | +1.2%, paired CI [−0.709, +0.480] (16 cycles) |
| replay time | 1.14 s | 1.29 s | about the same |

Verdict: **rejected.** The held-out interval score is 35% worse, not 5% better. With cycle blocks the CI includes 0
(4 cycles), with cycle x day blocks it excludes 0 on the wrong side. Coverage does not move toward 80%. Point error is
unchanged, so only the main rule fails, and it fails clearly.

Learned: the two earlier "retune wins" were inside one BitNode (BN3, 11-21 → 11-29). Across the BN3 → BN11 switch the
per-edge ACI step is what keeps the band honest: without it the band is wider on average and still misses late in
money >3h and level >3h, the cells whose regime changed most. ACI (gamma 0.1) stays. Third snapshot in a row where the
backtest's tuning-half grid pick differs from the last one (11-27 tau 0.1; 11-29 tau 0.3; now median + track +
batchAci), so a grid pick from one tuning half is not evidence for a `DEFAULTS` change; F-002's "update `DEFAULTS` only
through the tuning split" needs a fresh-rows confirmation every time, as done here. Queue item 1 is closed (rejected).
Next run: queue item 2, the frozen (e) confirmation, on the same fresh rows (made after 2026-11-29 10:28 UTC). The
live alert in rep >3h (liveCoverage 0.46, last 50) sits in the newest cycle (install 2026-12-07 02:06 UTC); on the full
held-out window that cell is 0.70.

---

## Run 2026-12-09 — owner queue item 2: frozen confirmation of experiment (e)

Data: snapshot 2026-12-09 ~13:10 UTC (BN11, install #185 at 2026-12-08 18:31 UTC). `pred2.txt` tail (2 MB cap): 3,376
predictions (first 2026-11-23 10:16 UTC, last 2026-12-09 12:52 UTC), 2,058 resolved, 1,262 voided by an install, 56 open,
14 install cycles; `install-log.txt` 185 lines. New since the 2026-12-07 run: 192 resolved outcomes (resolved at or after
2026-12-07 13:05 UTC), 180 of them made after it, in 2 cycles. Data condition met (>= 150), so this run takes queue item 2.
1,899 records now carry logged `ctx` (PR #69; first record 2026-11-30 23:32 UTC).

### Pre-registration (written before the experiment ran)
- Candidate, frozen exactly as the 2026-11-29 entry states, no tuning: per kind, linear quantile regression of the honest
  residual r = ln(actual / v3 point) at levels 0.1 / 0.5 / 0.9 (Hunter-Lange MM, ridge 1e-3), features "basic" (bucket
  indicators, ln(v3 point in hours), ln(1 + hours since install)), fitted on the last 600 outcomes of the kind known
  before the prediction, refit every 25 new outcomes of the kind, at least 60 outcomes of the kind (else v3's band).
  Edges lo = point x exp(q10(x) + Q_{a_lo}(r - q10(x))), hi = point x exp(q90(x) + Q_{1-a_hi}(r - q90(x))), conformal
  quantiles over the last 400 honest scores of the kind x bucket, shrunk toward the kind by n / (n + 30), per-edge ACI
  gamma 0.1 per kind x bucket. Point = v3's point (pointShift off), no clamp.
- Reimplementation note: the 2026-11-29 code was not committed, so the candidate is rebuilt from the text above. Details
  the text does not fix, chosen now and frozen before scoring: v3's band until the kind has 30 honest QR scores; ACI
  levels start at 0.1 per edge, clamped to [0.01, 0.25] (v3's alphaMin/2, alphaMax/2), one step per resolved outcome
  whose band came from the QR layer; quantiles by linear interpolation, unweighted; lo > hi collapses to the midpoint.
  These only matter during warm-up (the snapshot starts 6 days before the held-out window).
- Held-out: resolved predictions made after 2026-11-29 10:28 UTC (1,178 rows, 5 install cycles). Replay is rolling origin
  over the whole snapshot (no look-ahead). The 180 rows made after 2026-12-07 13:05 UTC (never scored by any lab run) are
  reported separately, not used for the verdict.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block
  bootstrap over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage,
  censored definite misses, replay time. Sensitivity (not for the verdict): blocks = install cycle x UTC day.
- Acceptance (as frozen on 2026-11-29): the standing rule, and censored definite misses rise by no more than 2 points.
  Caveat stated in advance: 5 cycles, so the cycle bootstrap CI can only exclude 0 if the candidate wins in nearly every
  cycle.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-09 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS [CI] | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made > 11-29 10:28) | 1,178 | 5 | 0.688 [0.57, 0.72] | 0.771 [0.62, 0.88] | 2.61 [1.75, 4.66] | 1.90 [1.45, 2.79] | 0.143 | 0.093 [0.02, 0.28] | −0.71 [−1.92, −0.16] |
| new since the 12-07 run (made ≥ 12-07 13:05) | 180 | 2 | 0.778 [0.62, 0.94] | 0.883 [0.78, 0.99] | 1.29 [0.10, 2.42] | 1.37 [0.47, 2.23] | 0.029 | 0.015 [0.01, 0.15] | +0.08 [−0.19, +0.37] |
| whole snapshot | 2,053 | 14 | 0.656 [0.53, 0.72] | 0.695 [0.56, 0.81] | 2.66 [1.98, 3.88] | 2.42 [1.79, 3.53] | 0.119 | 0.071 [0.02, 0.19] | −0.24 [−0.76, +0.28] |

Same window as the 2026-12-07 log (made > 11-29 10:28, 192 more rows): v3 coverage 0.805 → 0.771, interval score
1.86 → 1.90, median log error 0.140 → 0.093; shipped v3 still beats v2 there with a paired CI that excludes 0. Held-out v3
cells with n >= 30 outside 70-90%: none (rep >3h 0.702, n 410, the lowest; money >3h 0.784, n 310). Censored definite
misses, held-out: v2 3.0%, v3 2.3%. Replay of 3,376 predictions: 1.3 s.
`node scripts/predictor-backtest.js` (tuning = made before 2026-12-01 12:28 UTC) picks `pointMode median, gamma 0,
dedup 1`; held-out IS 2.56 against 1.72 for shipped `DEFAULTS` (`ens_conformal`, coverage 0.772). Fourth snapshot in a
row with a different grid pick, and the second in a row where it loses held-out: `DEFAULTS` stay.

### Result
No tuning (frozen config). Point identical to v3's, so median log error is unchanged in every cell; only the band
changes. The QR layer supplied the band for 92.5% of held-out rows (45 fits over the snapshot).

| held-out (made > 11-29 10:28) | v3 | QR + conformal (frozen) | change |
|---|---|---|---|
| interval score | 1.903 | 2.195 | +15.3% (worse), paired CI [−0.304, +0.524] (5 cycles) |
| paired, per cycle (n 35 / 350 / 515 / 186 / 92) | — | — | −1.26 / +0.64 / +0.40 / −0.17 / −0.13 |
| sensitivity: cycle x day blocks (13) | — | — | paired CI [−0.126, +0.882] |
| coverage | 0.771 | 0.592 [0.56, 0.74] | away from 80% |
| early / late | 0.073 / 0.156 | 0.200 / 0.208 | band too narrow (median width 1.24 → 0.80) |
| rep >3h (n 410): coverage, IS | 0.702, 1.41 | 0.407, 1.96 | early 11% → 36% |
| money >3h (n 310): coverage, IS | 0.784, 2.78 | 0.545, 2.54 | −9% IS, but late 20% → 36% |
| money 1-3h (n 62): coverage, IS | 0.871, 2.64 | 0.806, 4.02 | +52% IS |
| rep 1-3h (n 114): coverage, IS | 0.842, 0.89 | 0.711, 1.03 | +17% IS |
| rep 20-60m (n 65): coverage, IS | 0.846, 0.49 | 0.831, 0.56 | +16% IS |
| level >3h (n 67): coverage, IS | 0.836, 1.87 | 0.821, 2.04 | +9% IS |
| censored definite misses | 2.3% | 5.0% | +2.7 points (frozen limit: +2) |
| new rows (made ≥ 12-07 13:05): coverage, IS | 0.883, 1.370 | 0.606, 1.219 | −11% IS (2 cycles), coverage 0.88 → 0.61, rep >3h early 58% |
| whole snapshot (14 cycles), IS | 2.422 | 2.892 | +19.4%, paired CI [+0.060, +1.012] (excludes 0, wrong side) |
| replay time | 1.32 s | +1.19 s on top of v3 | about double, as on 2026-11-29 |

Verdict: **rejected.** Every part of the frozen rule fails except point error (unchanged by construction): the interval
score is 15% worse instead of 5% better, coverage moves from 0.77 to 0.59, and censored definite misses rise 2.7 points.
On the whole snapshot the candidate is significantly worse. The 2026-11-29 held-out "win" (−23.5%) does not confirm on
fresh rows, which matches that entry's own warning (its tuning half had ranked the candidate 28% worse, coverage 0.66).
Caveat: the code was rebuilt from the pre-registration text (the 2026-11-29 code was never committed); the QR solver
was checked on synthetic data (in-sample 10/50/90% quantiles exact), and the warm-up details cannot reach the held-out
window, but a small difference from the 11-29 implementation cannot be ruled out.

Learned: a linear QR band per kind narrows exactly the cells where outcomes come in clusters. In rep >3h one target is
predicted dozens of times and all of those predictions resolve in one batch, so the honest conformal scores and the ACI
step arrive too late and all at once; the band was 0.41 covered, with 36% early. v3's wider kind x bucket band absorbs
this. Lesson for (e)-style ideas: a feature-dependent band needs cluster-aware scores (one target counts once) or it
inherits the clustering as under-coverage. Owner queue is now empty; next run takes backlog item (f), a local-linear-trend
/ change-point base model. Logged `ctx` (homeRam, netRam, income, repRate, hack) is now in 1,899 records, so a full-feature
(e) is testable later, but it needs its own pre-registration and the cluster fix above.

---

## Run 2026-12-11 — experiment (f): local-linear-trend member with change-point resets

Data: snapshot 2026-12-11 ~13:10 UTC (BN11, install #187 at 2026-12-11 ~09:05 UTC). `/api/ro/read` now caps a read at
5,000 lines (`tailLines` 1-5000), not 2 MB, so the `pred2.txt` tail holds 2,500 predictions (first 2026-11-27 14:43 UTC,
last 2026-12-11 12:59 UTC): 1,672 resolved, 804 voided by an install, 24 open, 10 install cycles; `install-log.txt` 186
lines. New since the 2026-12-09 run: 313 resolved outcomes (resolved at or after 2026-12-09 13:10 UTC), 259 of them made
after its last prediction (2026-12-09 12:52 UTC), in 3 cycles. Data condition met (>= 150). The owner queue is empty,
so this run takes backlog item (f). 2,224 of the 2,500 records carry logged `ctx`.

### Pre-registration (written before the experiment ran)
- Hypothesis: every base model extrapolates the current rate, so for one target the implied arrival time
  E_i = made_i + d_i drifts in a consistent direction across its repeated predictions (rep >3h: rates grow with favor
  and augs, so arrivals keep coming in earlier; money >3h: income ramps after each install). A local-linear-trend
  Kalman filter on that series estimates the drift b = dE/dt, and the arrival it implies, d* = D_now / (1 - b), is a
  base model the others lack. Offered to v3's prequential ensemble as one more member (raw `llt` and bias-corrected
  `llt~`, weighted by out-of-sample loss per cell like every other member), it lowers point error in the long cells
  and with it the interval score. Change points (RAM purchases, work switches, outliers) reset the slope so a regime
  change is not extrapolated.
- Series: for a prediction s, the earlier predictions of the same target (`tkey`) in the same install cycle (same
  `lastAug`) made within the last 12 h, plus s itself, each with the plain base-model median `preds.med` (logged, known
  at made time; not v3's point, so there is no feedback). Needs >= 3 points spanning >= 30 min, else no `llt` member
  for s (the ensemble then works as shipped).
- Filter (hours, time relative to s.made): state [L, b] (arrival level, drift). Start L = E_0, b = 0, P = diag((σD_0)^2,
  pb0^2). Step dt: L += b dt; Q = diag((qL D)^2 dt, qb^2 dt), D = the last observed remaining time E_i - made_i.
  Observation noise R_i = (σ D_i)^2. Frozen constants: σ = 0.15, qL = 0.05, pb0 = 0.5. At s: b clipped to [-3, 0.8];
  D_now = L - made_s must be > 0 (else no member); d* = D_now / (1 - b).
- Change point (when `cp` is on), checked at each new point i before the update: reset b = 0 and P_bb = pb0^2 when
  (a) both points carry `ctx` and homeRam or netRam grew by >= 25%, or the kind's rate (`repRate` for rep, `income` for
  money, both for level) changed by a factor outside [1/1.5, 1.5]; or (b) the standardized innovation exceeds 3.
- Implementation in the scratch copy of game/lib/predcal.js: `logPreds` adds `llt` after `med` and `v2` (so `med` and
  `dispersion` are unchanged) and `llt` joins `FIT_MODELS` (bias correction). Check before scoring: with no `llt`
  attached, the scratch copy reproduces shipped v3 exactly.
- Grid (tuning half only, 4 configs): qb in {0.02, 0.1} per sqrt(h) x cp in {off, on}; every v3 option = shipped
  `DEFAULTS`. Choose the lowest `objective()` of scripts/predictor-backtest.js (interval score + 10 x coverage distance
  beyond 0.02) on the tuning half. That one config is scored on the held-out half once, whatever its tuning rank
  against v3. Diagnostic only (not eligible): `llt` alone as the point, median log error per cell.
- Windows: tuning = predictions made before the snapshot's median `made` (2026-12-05 03:40 UTC; 905 resolved, 6 cycles);
  held-out = made at or after it (767 resolved, 5 cycles, 460 voided). Rolling-origin replay over the whole snapshot (no
  look-ahead; the series only uses predictions made before s, which need no outcome). The 259 rows made after
  2026-12-09 12:52 UTC (never scored by a lab run) are reported separately, not used for the verdict.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block
  bootstrap over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage,
  censored definite misses, replay time. Sensitivity (not for the verdict): blocks = install cycle x UTC day.
- Acceptance: the standing rule. The point changes here, so the 10% median-error limit per cell with n >= 30 binds.
  Caveat stated in advance: 5 held-out cycles, so the cycle CI can only exclude 0 if the candidate wins in nearly every
  cycle.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-11 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS [CI] | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made ≥ 12-05 03:40) | 767 | 5 | 0.687 [0.56, 0.78] | 0.767 [0.67, 0.84] | 2.13 [1.21, 3.23] | 1.91 [1.22, 2.64] | 0.088 | 0.040 [0.02, 0.21] | −0.22 [−0.90, +0.22] |
| new since the 12-09 run (made > 12-09 12:52) | 259 | 3 | 0.537 [0.28, 0.60] | 0.637 [0.46, 0.72] | 3.28 [2.49, 6.25] | 2.87 [2.70, 3.59] | 0.117 | 0.059 [0.02, 0.29] | −0.41 [−3.27, +1.11] |
| 12-09 run's held-out window (made > 11-29 10:28) | 1,491 | 7 | 0.671 [0.57, 0.71] | 0.757 [0.70, 0.78] | 2.73 [1.98, 4.45] | 2.13 [1.64, 2.97] | 0.153 | 0.104 [0.03, 0.24] | −0.60 [−1.57, −0.20] |
| whole snapshot | 1,651 | 10 | 0.684 [0.61, 0.72] | 0.769 [0.72, 0.80] | 2.66 [2.01, 4.02] | 2.12 [1.65, 2.90] | 0.137 | 0.075 [0.02, 0.19] | −0.54 [−1.34, −0.11] |

Same window as the 2026-12-09 log (made > 11-29 10:28, 313 more rows; this snapshot starts 2026-11-27, 4 days later, so
warm-up is shorter): v3 coverage 0.771 → 0.757, interval score 1.90 → 2.13, median log error 0.093 → 0.104. Shipped v3
still beats v2 there with a paired CI that excludes 0. The newest rows are the weak spot: coverage 0.64, driven by
money 1-3h (0.27, n 49, 71% late) and money >3h (0.41, n 37, 59% late); live liveCoverage agrees (money 1-3h 0.26,
money >3h 0.58). Held-out v3 cells with n >= 30 outside 70-90%: money 1-3h 0.387 (n 62, late 57%). Censored definite
misses, held-out: v2 0.4%, v3 4.1%. Replay of 2,500 predictions: 0.8 s.
`node scripts/predictor-backtest.js` (tuning = made before 2026-12-05 03:40 UTC) picks `halfLifeH 72, gamma 0` (no ACI,
72 h decay); held-out IS 1.846 against 1.914 for shipped `DEFAULTS` (−3.6%, coverage 0.786). Fifth snapshot in a row
with a different grid pick; not pre-registered, reported only.

### Result
Tuning half (objective; v3 2.399, coverage 0.770, IS 2.299): qb 0.02 cp off 2.255; qb 0.02 cp on 2.283; **qb 0.1 cp off
2.252**; qb 0.1 cp on 2.281. Chosen: `qb 0.1, cp off` (−6.1% objective, −2.0% IS on tuning). The change-point reset was
worse at both qb. The scratch copy with no `llt` attached reproduced v3 exactly (0 differing predictions). `llt` was
available for 2,044 of 2,500 predictions; the ensemble gave it a mean weight of 0.10 held-out.

| held-out (made ≥ 12-05 03:40) | v3 | v3 + `llt` member | change |
|---|---|---|---|
| interval score | 1.914 | 1.958 | +2.3% (worse), paired CI [+0.001, +0.102] (5 cycles; excludes 0, wrong side) |
| paired, per cycle (n 176 / 186 / 329 / 39 / 37) | — | — | +0.05 / +0.13 / +0.01 / −0.03 / +0.00 |
| sensitivity: cycle x day blocks (9) | — | — | paired CI [−0.056, +0.117] |
| coverage | 0.767 | 0.730 | away from 80% |
| early / late | 0.106 / 0.128 | 0.128 / 0.142 | more misses both sides |
| median log error, overall | 0.040 | 0.044 | +10% (cells below improve; the overall mix shifts) |
| rep >3h (n 292): coverage, IS, median err | 0.836, 0.885, 0.016 | 0.784, 0.974, 0.013 | IS +10%, err −19% |
| rep 1-3h (n 104) | 0.779, 1.41, 0.011 | 0.683, 1.53, 0.010 | IS +9%, err −9%, early 15% → 23% |
| rep 20-60m (n 51) | 0.824, 1.04, 0.012 | 0.765, 1.13, 0.010 | IS +9%, err −17% |
| money >3h (n 159) | 0.730, 2.22, 0.527 | 0.717, 2.29, 0.496 | IS +3%, err −6% |
| money 1-3h (n 62) | 0.387, 6.59, 1.138 | 0.419, 6.30, 1.042 | IS −4%, err −8% |
| rep <20m (n 31) | 0.839, 0.96, 0.038 | 0.806, 0.97, 0.038 | about the same |
| censored definite misses | 4.1% | 1.7% | better |
| new rows (made > 12-09 12:52), IS | 2.870 | 2.843 | −0.9%, paired CI [−0.033, +0.003] (3 cycles) |
| tuning half, IS | 2.299 | 2.252 | −2.0% (selection window) |
| replay time | 0.81 s | 0.79 s + series filter (~0.1 s) | about the same |

Verdict: **rejected.** The held-out interval score is 2.3% worse, not 5% better, and its cycle CI excludes 0 on the
wrong side. Coverage moves away from 80% (0.77 → 0.73). The point rule alone would pass: median log error gets worse in
no held-out cell with n >= 30 and improves in five of six (rep >3h −19%, rep 20-60m −17%, money 1-3h −8%, money >3h −6%).

Learned: the drift in a target's arrival series is real information for the point. `llt` alone beats the base median
in money >3h (median log error 0.81 vs 0.87) and money 1-3h (0.48 vs 1.53), and a 10% ensemble weight trims the point
error of every long cell. But in the rep cells, where v3's point error is already about 1%, the band is a stack of
honest residuals from a point that did not have the member; the sharper point shifts the residual distribution, the
early edge tightens, and early misses rise (rep 1-3h 15% → 23%). The band's ACI step catches up only after the misses.
The change-point reset (ctx RAM / rate jumps, 3-sigma innovations) never helped on tuning: with predictions every
~20 min, a 3-sigma outlier reset throws away the slope just when a ramp starts. Two follow-ups, each needing its own
pre-registration, not results: (1) money only: the `llt` member restricted to kind money, where the base models miss
late most (money 1-3h coverage 0.39 held-out, 0.26 live) and the band rule hurt least; (2) `llt` as a band feature
(skew the band toward the drift direction) rather than a point member. Next backlog item: (g) ensemble weights by
recent pinball loss with a forgetting factor.

---

## Run 2026-12-12 — experiment (g): ensemble weights by recent loss with a forgetting factor

Data: snapshot 2026-12-12 ~13:10 UTC (BN11, install #197 at 2026-12-12 09:19 UTC). `pred2.txt` tail (5,000-line cap):
2,453 predictions (first 2026-11-29 08:11 UTC, last 2026-12-12 12:53 UTC), 1,654 resolved, 793 voided by an install,
6 open, 19 install cycles; `install-log.txt` 196 lines (10 installs since the last run, most of them "stalled:
NeuroFlux" installs 1-3 h apart). New since the 2026-12-11 run: 156 resolved outcomes (resolved at or after 2026-12-11
13:10 UTC), 144 of them made after its last prediction (2026-12-11 12:59 UTC), in 9 cycles. Data condition met (>= 150).
The owner queue is empty; (f) was tried last run, so this run takes backlog item (g). 2,439 records carry logged `ctx`.

### Pre-registration (written before the experiment ran)
- Hypothesis: v3 weights each ensemble member by its mean prequential |log error| over the last 400 outcomes of the
  cell, all weighted equally (`halfLifeH 0`). In rep >3h (1,273 live outcomes) that window spans days and several
  regimes (BitNode switch, Daedalus, the current 1-3 h NeuroFlux install loop), so the weights follow the member that
  was best on average, not the one that is best now. Forgetting old losses lets the weights move to the member that
  fits the current regime, which lowers point error in the cells with regime churn and, through the honest residuals,
  the interval score. The band and the bias corrections are left exactly as shipped (the existing `halfLifeH` decays
  both band and members and lost on earlier tuning halves; this candidate decays only the member losses).
- Candidate (pure predcal.js change, scratch copy): new option `memberHalfLifeH` (0 = off = shipped). In `fitCell` the
  member loss becomes L_m = sum_i w_i |e_im| / sum_i w_i with w_i = 2^(-(now - made_i) / (memberHalfLifeH h)), over the
  same outcomes (same 400 window, same `minModelN` count rule). |e| is 2 x the pinball loss at level 0.5, so tau keeps
  its scale (`tau 0.3` unchanged). Everything else = shipped `DEFAULTS`. Check before scoring: with
  `memberHalfLifeH 0` the scratch copy reproduces shipped v3 exactly.
- Grid (tuning half only, 3 configs): `memberHalfLifeH` in {6, 24, 72} h. Choose the lowest `objective()` of
  scripts/predictor-backtest.js (interval score + 10 x coverage distance beyond 0.02) on the tuning half. That one
  config is scored on the held-out half once, whatever its tuning rank against v3.
- Windows: tuning = predictions made before the snapshot's median `made` (2026-12-06 10:45 UTC; 907 resolved, 5 cycles);
  held-out = made at or after it (747 resolved, 13 cycles, 474 voided). Rolling-origin replay over the whole snapshot (no
  look-ahead). The 144 rows made after 2026-12-11 12:59 UTC (never scored by a lab run) are reported separately, not
  used for the verdict.
- Metric: held-out interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block
  bootstrap over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage,
  censored definite misses, replay time. Sensitivity (not for the verdict): blocks = install cycle x UTC day.
- Acceptance: the standing rule. The point changes here, so the 10% median-error limit per cell with n >= 30 binds.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-12 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS [CI] | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| this run's held-out (made ≥ 12-06 10:45) | 747 | 13 | 0.645 [0.53, 0.69] | 0.739 [0.65, 0.76] | 2.98 [2.22, 5.43] | 2.73 [2.14, 4.96] | 0.131 | 0.113 [0.03, 0.40] | −0.25 [−1.15, +0.33] |
| new since the 12-11 run (made > 12-11 12:59) | 144 | 9 | 0.632 [0.46, 0.74] | 0.701 [0.49, 0.76] | 4.98 [3.68, 9.59] | 4.50 [2.76, 10.40] | 0.469 | 0.397 [0.33, 1.00] | −0.48 [−1.86, +2.05] |
| 12-11 run's held-out window (made ≥ 12-05 03:40) | 923 | 14 | 0.683 [0.57, 0.76] | 0.772 [0.69, 0.83] | 2.61 [1.85, 4.57] | 2.40 [1.74, 4.11] | 0.117 | 0.093 [0.03, 0.35] | −0.22 [−0.90, +0.21] |
| whole snapshot | 1,648 | 17 | 0.671 [0.58, 0.71] | 0.802 [0.69, 0.87] | 2.93 [2.22, 4.80] | 2.58 [1.84, 4.37] | 0.178 | 0.121 [0.05, 0.33] | −0.36 [−0.80, +0.01] |

Same window as the 2026-12-11 log (made ≥ 12-05 03:40, 156 more rows; this snapshot starts 2 days later): v3 coverage
0.767 → 0.772, interval score 1.91 → 2.40, median log error 0.040 → 0.093. The rise comes from the newest rows (IS 4.50,
median log error 0.40): the NeuroFlux install loop gives 1-3 h cycles, and money and rep targets made in one cycle
resolve against a reset economy in the next. Held-out v3 cells with n >= 30 outside 70-90%: money 1-3h 0.344 (n 64,
late 58%). Censored definite misses, held-out: v2 0.4%, v3 4.0% (all in level: 13.4% of 142 voided level predictions).
Replay of 2,453 predictions: 0.7 s.
`node scripts/predictor-backtest.js` (tuning = made before 2026-12-06 10:45 UTC) picks `halfLifeH 72` (everything else
as shipped); held-out IS 2.99 against 2.73 for shipped `DEFAULTS` (`ens_conformal`). Sixth snapshot in a row with a
different grid pick, and it loses held-out again: `DEFAULTS` stay. Reported only (not pre-registered): `ens_cycle`
held-out IS 2.59 (−5%), coverage 0.71; (d) was rejected on 2026-11-27.

### Result
Tuning half (objective; v3 2.808, coverage 0.855, IS 2.462): **H 6 h 2.577** (coverage 0.831, IS 2.464); H 24 h 2.771
(0.851, 2.458); H 72 h 2.758 (0.850, 2.456). Chosen: `memberHalfLifeH 6`. The win on tuning came entirely from the
coverage penalty (a narrower band, 0.855 → 0.831); the tuning interval score was flat (+0.1%). The scratch copy with
`memberHalfLifeH 0` reproduced v3 exactly (0 differing predictions).

| held-out (made ≥ 12-06 10:45) | v3 | v3 + member-loss forgetting (H 6 h) | change |
|---|---|---|---|
| interval score | 2.730 | 2.981 | +9.2% (worse), paired CI [+0.020, +0.393] (13 cycles; excludes 0, wrong side) |
| paired, per cycle (largest: n 186 / 329 / 39 / 49 / 44 / 41) | — | — | +0.17 / +0.36 / +1.00 / +0.02 / +0.03 / −0.10 |
| sensitivity: cycle x day blocks | — | — | paired CI [+0.083, +0.404] |
| coverage | 0.739 | 0.736 | slightly away from 80% |
| early / late | 0.129 / 0.133 | 0.130 / 0.134 | about the same |
| median log error, overall | 0.113 | 0.141 | +25% (mix shift; no cell with n >= 30 worse by more than 5%) |
| money >3h (n 102): coverage, IS, median err | 0.765, 4.09, 0.552 | 0.745, 5.23, 0.458 | err −17%, but IS +28%, late 18% → 22% |
| money 1-3h (n 64) | 0.344, 7.61, 1.253 | 0.375, 7.91, 1.208 | err −4%, IS +4% |
| money 20-60m (n 44) | 0.795, 4.20, 0.775 | 0.750, 4.72, 0.681 | err −12%, IS +12% |
| money <20m (n 49) | 0.796, 4.15, 0.536 | 0.776, 4.84, 0.537 | IS +17% |
| rep >3h (n 235) | 0.779, 1.18, 0.017 | 0.787, 1.17, 0.015 | IS −2%, err −12% |
| rep 1-3h (n 127) | 0.732, 1.93, 0.024 | 0.748, 1.92, 0.022 | about the same |
| rep 20-60m (n 69), rep <20m (n 36) | 0.768 / 0.833 | 0.768 / 0.833 | unchanged (IS within 1%) |
| censored definite misses | 4.0% | 12.0% | +8 points (level: 13.4% → 39.4% of 142) |
| new rows (made > 12-11 12:59), IS | 4.497 | 4.490 | −0.2%, paired CI [−0.226, +0.222] (9 cycles) |
| reference, not eligible: H 24 h / H 72 h held-out IS | 2.730 | 2.953 / 2.752 | +8.2% [+0.015, +0.360] / +0.8% [−0.012, +0.131] |
| replay time | 0.73 s | 0.79 s | about the same |

Verdict: **rejected.** The held-out interval score is 9% worse instead of 5% better, with a cycle CI that excludes 0 on
the wrong side; coverage does not move toward 80%; censored definite misses triple. The per-cell point rule alone would
pass (money point error improves in three of four money cells).

Learned: forgetting member losses makes the weights chase the member that was best in the last few hours. In money
that lowers point error but makes the point jump at each install, and the band (built from honest residuals of the old,
smoother point) is then too narrow for the new residuals, so the interval score rises even where the point improves.
In level, which has few resolved outcomes per cycle and most predictions voided by an install, fast forgetting leaves
the weights on the last few outcomes and the band ends before the install far more often. Slower forgetting (72 h)
converges to shipped v3. Equal weighting over the 400-outcome window is the better choice for this ensemble; the
ensemble weights are not where v3's error comes from. All seven backlog items have now been tried once; none passed the
standing rule. Where the error is: money 1-3h and >3h (late misses, point error 0.5-1.3 in log units, i.e. off by a
factor of 1.6-3.5), and the short NeuroFlux install cycles. Candidate next steps, each needing its own pre-registration:
(1) the money-only `llt` member from the 2026-12-11 run (the point gain there came with a smaller band penalty than here);
(2) for money, condition on the install schedule: an ETA that lands after the next expected install is mostly voided,
so the band could be cut at the expected install time and the prediction marked "after install" instead.

---

## Run 2026-12-14 — follow-up (f1): money-only local-linear-trend member, frozen

Data: snapshot 2026-12-14 ~13:10 UTC (BN11, install #202 at 2026-12-13 ~14:50 UTC, a 22 h cycle so far). `pred2.txt`
tail (5,000-line cap): 2,497 predictions (first 2026-12-02 02:10 UTC, last 2026-12-14 12:51 UTC), 1,603 resolved,
759 voided by an install, 135 open, 22 install cycles; `install-log.txt` 201 lines. New since the 2026-12-12 run:
213 resolved outcomes (resolved at or after 2026-12-12 13:10 UTC), 209 of them made after its last prediction
(2026-12-12 12:53 UTC), in 4 cycles. Data condition met (>= 150). The owner queue is empty and all seven backlog items
have been tried, with no owner pick yet among the follow-ups listed in PR #80. This run takes the first follow-up named
in the log: (1) of the 2026-12-12 entry, the `llt` member from experiment (f) restricted to kind money.

### Pre-registration (written before the experiment ran)
- Hypothesis: experiment (f) showed that the drift of a target's implied arrival time carries point information, and
  that the harm came from the rep cells (point error already ~1%, the sharper point moved the honest residuals and the
  early edge). Offering the `llt` member to money predictions only, where the base models miss late most, keeps the
  point gain (money 1-3h and >3h) without the rep band penalty, and lowers the interval score.
- Candidate: exactly experiment (f) as chosen on 2026-12-11 (`qb 0.1`, change points off, σ 0.15, qL 0.05, pb0 0.5,
  series = same `tkey`, same `lastAug`, made within the last 12 h, >= 3 points spanning >= 30 min, b clipped to
  [-3, 0.8], D_now > 0), with one change fixed in advance: the member is attached only when kind = money. Rep and level
  predictions get no `llt` and are therefore identical to shipped v3. Every other option = shipped `DEFAULTS`. No grid:
  nothing is tuned in this run. Check before scoring: with no `llt` attached the scratch copy reproduces shipped v3.
- Windows. Primary held-out (the verdict) = predictions made after 2026-12-11 12:59 UTC, the last prediction of the run
  that proposed this follow-up, so the idea was formed without these rows (358 resolved, 13 cycles, 165 money; money
  cells <20m 29, 20-60m 36, 1-3h 40, >3h 60). Secondary (reported, not for the verdict): the median split of this
  snapshot (made >= 2026-12-08 03:00 UTC; 821 resolved, 16 cycles), which overlaps the window the idea came from, and the
  tuning half (made before it). Rolling-origin replay over the whole snapshot (no look-ahead).
- Metric: interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket, coverage, censored
  definite misses, replay time. Sensitivity (not for the verdict): blocks = install cycle x UTC day.
- Acceptance: the standing rule on the primary held-out rows (all kinds, so the rep and level rows dilute any money
  gain), and censored definite misses do not rise by more than 2 points. Caveat stated in advance: only money rows can
  change, about 46% of the primary rows, so a 5% overall gain needs about 11% on money.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-14 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS [CI] | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| primary held-out (made > 12-11 12:59) | 358 | 13 | 0.659 [0.55, 0.75] | 0.771 [0.65, 0.82] | 4.45 [3.77, 6.24] | 3.63 [2.79, 6.29] | 0.425 | 0.395 [0.32, 0.56] | −0.83 [−1.37, +0.19] |
| new since the 12-12 run (made > 12-12 12:53) | 209 | 4 | 0.670 [0.58, 0.81] | 0.804 [0.67, 0.85] | 4.10 [3.70, 5.75] | 3.02 [2.60, 4.80] | 0.393 | 0.394 [0.09, 0.71] | −1.08 [−1.62, −0.93] |
| median split held-out (made ≥ 12-08 03:00) | 821 | 16 | 0.657 [0.59, 0.73] | 0.753 [0.69, 0.81] | 3.50 [2.87, 5.03] | 2.81 [2.27, 4.23] | 0.249 | 0.225 [0.07, 0.44] | −0.69 [−1.21, −0.22] |
| whole snapshot | 1,599 | 22 | 0.695 [0.63, 0.73] | 0.705 [0.59, 0.76] | 2.67 [2.15, 3.99] | 3.09 [2.32, 3.97] | 0.144 | 0.135 [0.04, 0.36] | +0.43 [−0.77, +1.28] |

Same window as the 2026-12-12 log's "new since the 12-11 run" (made > 12-11 12:59, now 358 rows instead of 144): v3
coverage 0.701 → 0.771, interval score 4.50 → 3.63, median log error 0.397 → 0.395. The tuning half (made before
12-08 03:00, 3 cycles) is the weak window of this snapshot: v3 coverage 0.654, IS 3.39 against v2's 1.81. Held-out
(median split) v3 cells with n >= 30 outside 70-90%: money 1-3h 0.622 (n 90, late 30%), money >3h 0.678 (n 152). On
the primary rows: rep 1-3h 0.689 (n 61). rep >3h is 0.269 there (n 26, early 46%, late 27%, over 5 cycles); live
liveCoverage has it at 0.30 in the current long cycle (install #202, 22 h, Sector-12 hacking contracts). Censored definite misses,
median-split held-out: v2 1.0%, v3 11.9%. Replay of 2,497 predictions: 0.7 s.
`node scripts/predictor-backtest.js` (tuning = made before 12-08 03:00) picks `pointMode median, gamma 0.03, dedup 1,
batchAci` (no `halfLifeH`); held-out IS 3.61 against 2.81 for shipped `DEFAULTS` (+29%). Seventh snapshot in a row with
a different grid pick, and it loses held-out again: `DEFAULTS` stay. Reported only.

### Result
No tuning (frozen). The scratch copy with no `llt` attached reproduced shipped v3 exactly (0 differing predictions of
2,497). `llt` was attached to 883 money predictions; the ensemble gave it a mean weight of 0.10 on primary money rows.

| primary held-out (made > 12-11 12:59) | v3 | v3 + money-only `llt` | change |
|---|---|---|---|
| interval score | 3.625 | 3.591 | −0.9%, paired CI [−0.077, −0.006] (13 cycles; excludes 0, far below 5%) |
| paired, per cycle (largest: n 141 / 44 / 43 / 41 / 37 / 28) | — | — | −0.04 / −0.01 / +0.01 / 0.00 / −0.02 / −0.01 |
| sensitivity: cycle x day blocks (14) | — | — | paired CI [−0.071, −0.007] |
| coverage | 0.771 | 0.777 | +0.006 toward 80% |
| early / late | 0.145 / 0.084 | 0.140 / 0.084 | slightly fewer early misses |
| median log error, overall | 0.395 | 0.437 | +11% (mix shift; no cell with n >= 30 worse by more than 4%) |
| money >3h (n 60): coverage, IS, median err | 0.800, 6.42, 1.212 | 0.800, 6.38, 1.177 | IS −0.7%, err −3% |
| money 1-3h (n 40) | 0.850, 4.00, 0.618 | 0.875, 3.92, 0.640 | IS −2%, err +4% |
| money 20-60m (n 36) | 0.778, 4.50, 0.780 | 0.778, 4.32, 0.770 | IS −4%, err −1% |
| money <20m (n 29, below the n >= 30 rule) | 0.793, 4.83, 0.488 | 0.828, 4.74, 0.576 | IS −2%, err +18% |
| rep and level cells | — | — | identical (no `llt` attached) |
| censored definite misses | 2.1% | 2.1% | unchanged |
| new rows (made > 12-12 12:53), IS | 3.022 | 2.996 | −0.9%, paired CI [−0.042, +0.052] (4 cycles) |
| median split held-out (made ≥ 12-08 03:00), IS | 2.808 | 2.783 | −0.9%, paired CI [−0.044, −0.009] (16 cycles) |
| tuning half (made < 12-08 03:00), IS | 3.393 | 3.338 | −1.6%, paired CI [−0.085, +0.007] (3 cycles) |
| replay time | 0.69 s | 0.66 s + series filter (~0.1 s) | about the same |

Verdict: **rejected.** The held-out interval score improves by 0.9%, not 5%. Its cycle CI excludes 0, and the sign is
the same in every window (−0.9% to −1.6%), so the gain is real but small. Coverage moves slightly toward 80%, censored
misses are unchanged, and the point rule holds on every cell with n >= 30. Only the size rule fails.

Learned: restricting `llt` to money removed the rep band penalty that sank (f) (rep rows are unchanged by design), but
the money gain is small: about −2% interval score on money rows, so at most −1% overall. Money error is not mostly
drift. On the primary rows, `llt` alone beats the base median in money <20m (median log error 0.80 vs 2.18) and
20-60m (0.61 vs 0.73), but loses in 1-3h (0.73 vs 0.39) and ties in >3h (1.03 vs 1.00). The ensemble already finds the
best short-horizon member, so a 10% weight changes little. Money >3h median log error is 1.2 (off by a factor of 3.3)
under every model: arrivals that far out are set by events (installs, RAM purchases, work switches), not by any trend
in the rate. No point-side candidate so far ((a), (f), (g), this one) has improved the held-out interval score by more
than 1%. The larger lever is the band's response to regime changes (live rep >3h 0.30 after the switch from the
NeuroFlux loop to a long cycle). Next, each
needing its own pre-registration: (2) of the 2026-12-12 entry (money ETAs that respect the install schedule), or a
regime-switch band reset keyed on cycle length.

---

## Run 2026-12-16 — follow-up (2): money band capped at the install schedule, frozen

Data: snapshot 2026-12-16 ~13:15 UTC (BN11). `pred2.txt` tail (5,000-line cap): 2,489 predictions (first 2026-12-04
17:25 UTC, last 2026-12-16 12:49 UTC), 1,512 resolved, 843 voided by an install, 134 open, 22 install cycles;
`install-log.txt` 202 lines. New since the 2026-12-14 run: 286 resolved outcomes (resolved at or after 2026-12-14
13:10 UTC); 249 resolved rows were made after its last prediction (2026-12-14 12:51 UTC), but in only 2 install
cycles. Data condition met (>= 150). The owner queue is empty and all seven backlog items have been tried, with no owner
pick among the follow-ups in PRs #80/#81. This run takes the next follow-up named in the log: (2) of the 2026-12-12
entry, money ETAs that respect the install schedule. (The 2026-12-15 run, if any, left no log entry.)

### Pre-registration (written before the experiment ran)
- Hypothesis: a money target can only resolve before the next install (after it, money resets and the prediction is
  voided). v3's money band ignores that: in money 1-3h and >3h its upper edge often lies past any plausible install,
  so the band is wider than the outcomes it can ever be scored on. Capping the upper edge of money bands at a high
  quantile of the time left in the current install cycle (estimated from earlier cycles only) removes that dead width
  and lowers the interval score. The cost shows up in voided predictions: a band that now ends before the install that
  voided it is a definite miss, so the censored-miss limit below binds.
- Candidate (a pure post-processing layer on v3's output; v3's own replay, ACI and honest residuals are untouched, so
  the point is unchanged): for a money prediction s with v3 band [lo, hi] and point d, take the last K = 30 install
  cycles completed before s.made (lengths from `install-log.txt` t values), keep those longer than s.sinceAug, and take
  R = the q = 0.9 quantile of (length − sinceAug) over them (linear interpolation). If at least 8 such cycles exist and
  R < hi: hi' = max(d, R). Otherwise the band is unchanged. Rep and level are unchanged. Constants K 30, q 0.9, min 8
  are fixed here from first principles (q = the band's 90% upper edge), not from data. No grid: nothing is tuned.
- Windows. Primary (the verdict): the median split of this snapshot, made >= 2026-12-11 04:05 UTC (later half). This
  overlaps windows earlier runs scored with other candidates, but no constant of this candidate was chosen on any data.
  Secondary: rows made after 2026-12-14 12:51 UTC (never scored by a lab run; only 2 cycles, so its cycle CI is not
  informative and the cycle x UTC day blocks are reported instead) and the earlier half. Rolling-origin replay over
  the whole snapshot (no look-ahead; the cap uses only installs before s.made).
- Metric: interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7); secondary: median |log error| per kind x bucket (unchanged by design),
  coverage, censored definite misses (overall and money), replay time. Sensitivity: blocks = install cycle x UTC day.
- Acceptance: the standing rule on the primary rows (all kinds; only money rows can change), and censored definite
  misses do not rise by more than 2 points overall. Caveat stated in advance: money is about 40% of resolved rows, so a
  5% overall gain needs about 12% on money.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-16 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS | v2 median log err | v3 median log err | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| primary: median split held-out (made ≥ 12-11 04:05) | 725 | 19 | 0.639 [0.58, 0.70] | 0.775 [0.66, 0.82] | 3.50 | 3.06 | 0.274 | 0.288 | −0.45 [−0.98, +0.11] |
| 12-14 run's primary window (made > 12-11 12:59) | 643 | 18 | 0.650 [0.59, 0.72] | 0.793 [0.68, 0.83] | 3.39 | 2.97 | 0.282 | 0.287 | −0.43 [−0.96, +0.16] |
| new since the 12-14 run (made > 12-14 12:51) | 249 | 2 | 0.627 [0.60, 0.63] | 0.851 [0.77, 0.86] | 1.88 | 1.44 | 0.102 | 0.058 | −0.44 [−1.97, −0.19] |
| earlier half (made < 12-11 04:05) | 737 | 4 | 0.729 [0.64, 0.84] | 0.646 [0.44, 0.76] | 1.78 | 2.53 | 0.071 | 0.028 | +0.68 [−0.28, +2.31] |
| whole snapshot | 1,462 | 22 | 0.686 [0.62, 0.76] | 0.710 [0.60, 0.79] | 2.61 | 2.79 | 0.134 | 0.124 | +0.12 [−0.58, +0.96] |

Same window as the 2026-12-14 log's primary (made > 12-11 12:59, now 643 rows instead of 358): v3 coverage 0.771 →
0.793, interval score 3.63 → 2.97, median log error 0.395 → 0.287. Held-out (median split) v3 cells with n >= 30
outside 70-90%: level >3h 0.509 (n 57, late 39%). On the newest rows level >3h is 0.385 (n 39, late 56%): the
hacking-level ETA keeps landing late in the current 31 h cycle. Censored definite misses, held-out: v2 6.0%, v3 1.8%.
Live (pred-calib liveCoverage, last 50, 2026-12-16 ~12:40 UTC): level >3h 0.54, level 1-3h 0.96, level 20-60m 0.94,
rep >3h 1.00, all flagged (the check-in attention line says the same); v3 has not fallen back to v2. Replay of 2,489
predictions: 0.6 s.
`node scripts/predictor-backtest.js` (tuning = made before 12-11 04:05) picks `gamma 0.1, dedup 1, tau 0.1`; held-out
IS 3.31 against 3.06 for shipped `DEFAULTS` (+8%). Eighth snapshot in a row with a different grid pick, and it loses
held-out again: `DEFAULTS` stay. Reported only: `median_conformal` held-out IS 2.95 (−3.6%), coverage 0.800.

### Result
No tuning (frozen). The cap applied to 328 of 1,001 money predictions in the snapshot (the rest had hi already inside
the cap, or fewer than 8 earlier cycles longer than the current one). It only ever bit in money >3h.

| primary (made ≥ 12-11 04:05) | v3 | v3 + install-schedule cap | change |
|---|---|---|---|
| interval score | 3.056 | 3.027 | −1.0%, paired CI [−0.061, −0.003] (15 cycles with resolved rows; excludes 0, far below 5%) |
| sensitivity: cycle x day blocks (18) | — | — | paired CI [−0.057, −0.007] |
| coverage | 0.775 | 0.775 | unchanged |
| median log error, every cell | — | — | unchanged (point untouched) |
| money >3h (n 118): coverage, IS | 0.788, 5.42 | 0.788, 5.24 | IS −3.4%, no new misses |
| other money cells, rep, level | — | — | identical |
| censored definite misses (all / money) | 1.8% / 2.1% | 1.8% / 2.1% | unchanged |
| new rows (made > 12-14 12:51), IS | 1.435 | 1.426 | −0.6%, cycle x day CI [−0.063, 0.000] (2 cycles) |
| 12-14 primary window (made > 12-11 12:59), IS | 2.967 | 2.934 | −1.1%, paired CI [−0.070, −0.004] |
| earlier half, IS / coverage | 2.530 / 0.646 | 2.437 / 0.626 | −3.7%, CI [−0.205, 0.000]; money >3h coverage 0.50 → 0.41 (late 45% → 54%) |
| replay time | 0.62 s | + 6 ms | about the same |

Verdict: **rejected.** The interval score improves by 1.0%, not 5%. The CI excludes 0 and the sign is the same in
every window, so the gain is real but small, as with the money-only `llt` member. Coverage does not move. Censored
misses are unchanged. The point rule holds by design.

Learned: the dead width above the next install is small in money >3h (IS −3.4%) and absent elsewhere. A q 0.9 cap
gives up coverage in the earlier half (money >3h 0.50 → 0.41): there the installs came later than the last 30 cycles
said, and the actuals landed past the cap. Cycle lengths in BN11 range from 1 h (NeuroFlux loop) to 31 h, so a
cycle-length quantile is a weak clock. Five point- or band-side money candidates have now each moved the held-out
interval score by 1% or less. The money cells are not where the next gain is. The cell that keeps failing in every
window and live is level >3h (the destroy-side ETA): coverage 0.39-0.54, 39-56% late. Candidate next step, needing
its own pre-registration: a level-specific band or point (hacking level grows with installs and aug multipliers, so the
rate extrapolation runs early); e.g. a member that fits ln(level) against ln(time since install) per cycle.

---

## Run 2026-12-18 — follow-up (3): level power-law member, frozen

Data: snapshot 2026-12-18 ~13:05 UTC (BN11, install #204 at 2026-12-17 13:41 UTC). `pred2.txt` tail (5,000-line cap):
2,508 predictions (first 2026-12-07 02:18 UTC, last 2026-12-18 13:02 UTC), 1,518 resolved, 834 voided by an install
(974 void records), 156 open; `install-log.txt` 203 lines. New since the 2026-12-16 run: 272 resolved outcomes
(resolved at or after 2026-12-16 13:15 UTC), 176 of them made after its last prediction (2026-12-16 12:49 UTC).
Data condition met (>= 150). The owner queue is empty, all seven backlog items have been tried, and no owner pick is
recorded on PRs #77-#83. This run takes the next follow-up named in the log: the level-specific member proposed at the
end of the 2026-12-16 entry.

### Pre-registration (written before the experiment ran)
- Hypothesis: hacking level within an install cycle grows like a power of the time since the install (the logged
  `ctx.hack` trajectories of the last three long cycles give ln-ln slopes of about 0.15-0.25 that drift down slowly).
  Every base model (s5, s15, s45, quad) extrapolates a rate, so level ETAs far out run early: level >3h is 32% late in
  the backtest held-out half and 0.60 live. A member that extrapolates the cycle's own power law lands later and closer,
  and lowers the interval score of the level cells.
- Candidate `pw` (pure, uses only data known at s.made): for a level prediction s with target T, take every logged
  prediction (any kind) with the same `lastAug`, made at or before s.made, with `ctx.hack` > 0 and
  sinceAug >= 5 min. Need >= 4 distinct sinceAug values spanning >= 30 min. Fit ordinary least squares
  ln(hack) = a + b ln(sinceAug). Use the member only if b > 0 and T > the current level L (s's own `ctx.hack`). Anchor
  at the current point: t* = sinceAug · exp((ln T − ln L) / b), member = t* − sinceAug (ms), dropped if not finite or
  <= 0. In the scratch copy of predcal.js, `pw` enters `logPreds` after `med` (like `v2`: it is not part of the base
  median or the dispersion) and joins the fitted models, so it gets the usual raw and bias-corrected (`pw~`) members
  and prequential weights. Money and rep predictions get no `pw` and stay identical to shipped v3. Every option =
  shipped `DEFAULTS`. Constants (5 min, 4 points, 30 min, OLS over the whole cycle, anchoring) are fixed here, not
  tuned. Check before scoring: with no `pw` attached the scratch copy reproduces shipped v3.
- Windows. Primary (the verdict): the backtest's median split, made >= 2026-12-13 14:26:49 UTC (699 resolved, 4 install
  cycles with resolved rows; level 93: >3h 63, 1-3h 17, 20-60m 8, <20m 5). No constant of the candidate was chosen on
  any data, but the idea came from the 2026-12-16 snapshot, which overlaps this window. Secondary (reported, not for the
  verdict): rows made after 2026-12-16 12:49 UTC (176, never scored by a lab run; level 15) and the earlier half (level
  23). Rolling-origin replay over the whole snapshot (no look-ahead).
- Metric: interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block bootstrap
  over install cycles (2,000 resamples, seed 7). With only 4 cycles that CI is coarse, so the cycle x UTC day blocks are
  reported too, and the verdict needs both to exclude 0. Secondary: median |log error| per kind x bucket, coverage,
  early/late, censored definite misses, replay time; the same on level rows only.
- Acceptance: the standing rule on the primary rows (all kinds), and censored definite misses do not rise by more than
  2 points. Caveat stated in advance: only level rows can change, 13% of the primary rows, so a 5% overall gain needs
  about 35-40% on level. A large level-only gain that misses the overall bar is reported as such, not accepted.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-18 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| primary: median split held-out (made ≥ 12-13 14:27) | 699 | 3 | 0.701 [0.66, 0.73] | 0.863 [0.85, 0.88] | 2.27 | 1.86 [1.11, 3.01] | 0.168 | 0.127 [0.03, 0.62] | −0.42 [−0.68, −0.21] |
| 12-16 run's primary window (made ≥ 12-11 04:05) | 997 | 16 | 0.679 [0.61, 0.71] | 0.818 [0.73, 0.85] | 3.03 | 2.58 [1.86, 4.32] | 0.211 | 0.188 [0.06, 0.52] | −0.45 [−0.85, −0.01] |
| new since the 12-16 run (made > 12-16 12:49) | 176 | 2 | 0.767 [0.73, 0.86] | 0.898 [0.86, 1.00] | 0.99 | 0.83 [0.14, 1.11] | 0.084 | 0.016 [0.01, 0.03] | −0.16 [−0.21, −0.03] |
| earlier half (made < 12-13 14:27) | 815 | 15 | 0.654 [0.56, 0.71] | 0.784 [0.69, 0.84] | 3.12 | 3.12 [2.46, 4.80] | 0.136 | 0.138 [0.07, 0.38] | 0.00 [−1.02, +0.45] |
| whole snapshot | 1,514 | 18 | 0.676 [0.63, 0.71] | 0.820 [0.76, 0.86] | 2.73 | 2.54 [1.93, 3.53] | 0.144 | 0.134 [0.06, 0.39] | −0.19 [−0.66, +0.18] |

"cycles" counts install cycles with resolved rows. The pre-registration's "4 install cycles" was the backtest's block
count, which includes the cycle that ended at 12-13 14:50 (its held-out rows were all voided); 3 have resolved rows.
Same window as the 2026-12-16 log's primary (made ≥ 12-11 04:05, now 997 rows instead of 725): v3 coverage 0.775 →
0.818, interval score 3.06 → 2.58, median log error 0.288 → 0.188. Held-out (median split) v3 cells with n >= 30
outside 70-90%: level >3h 0.556 (n 63, late 35%), rep 1-3h 1.00 (n 80), rep 20-60m 1.00 (n 41). Censored definite
misses, held-out: v2 14.6%, v3 2.7%. Replay of 2,508 predictions: 0.8 s.
`node scripts/predictor-backtest.js` (tuning = made before 12-13 14:27) picks `gamma 0.03, dedup 1, batchAci, tau 0.3`;
held-out IS 2.70 against 1.86 for shipped `DEFAULTS` (+46%). Ninth snapshot in a row with a different grid pick, and it
loses held-out again: `DEFAULTS` stay. Reported only.

### Result
No tuning (frozen). The scratch copy with no `pw` attached reproduced shipped v3 exactly (0 differing predictions of
2,508). `pw` was attached to 455 of 494 level predictions (34 had fewer than 4 points in the cycle, 5 spanned < 30
min). Fitted slopes b: median 0.21 (10-90%: 0.16-0.33). Deviation from the pre-registration: rep and money rows are
not exactly identical, because the root cell `all` pools level residuals and every cell's band shrinks toward it; the
effect is at most 0.001 interval score per cell (table). The ensemble gave `pw` + `pw~` a mean weight of 0.40 on
primary level rows.

| primary (made ≥ 12-13 14:27) | v3 | v3 + level `pw` member | change |
|---|---|---|---|
| interval score | 1.855 | 1.795 | −3.2%, paired CI [−0.100, −0.013] (3 cycles; excludes 0, below 5%) |
| sensitivity: cycle x day blocks (8) | — | — | paired CI [−0.132, −0.004] |
| coverage | 0.863 | 0.868 | +0.005, away from 80% |
| early / late | 0.069 / 0.069 | 0.062 / 0.070 | |
| median log error, overall | 0.127 | 0.125 | −2% |
| level rows (n 93): IS, coverage, median err | 2.496, 0.699, 0.302 | 2.051, 0.742, 0.239 | IS −17.8%, CI [−0.69, −0.11]; err −21% |
| level >3h (n 63): coverage, IS, median err | 0.556, 3.00, 0.503 | 0.619, 2.37, 0.323 | IS −21%, err −36%; early 9.5% → 1.6%, late 35% → 37% |
| level 1-3h / 20-60m / <20m (n 17 / 8 / 5) | IS 1.36 / 1.43 / 1.72 | 1.31 / 1.38 / 1.64 | −4% / −3% / −5%, coverage 1.00 throughout |
| money and rep cells | — | — | within 0.001 IS, median error unchanged |
| censored definite misses (all / level) | 2.7% / 2.3% | 2.7% / 2.3% | unchanged |
| new rows (made > 12-16 12:49), IS | 0.831 | 0.814 | −2.0%, cycle x day CI [−0.028, 0.000] (2 cycles); level (n 15) 1.185 → 0.996 |
| 12-16 primary window (made ≥ 12-11 04:05), IS | 2.580 | 2.539 | −1.6%, CI [−0.076, 0.000]; level (n 96) −16.7%, CI [−0.66, −0.09] |
| earlier half, IS | 3.120 | 3.120 | identical (the member had < 8 outcomes per cell, so no weight yet) |
| replay time | 0.77 s | 0.78 s + fit (~10 ms) | about the same |

Raw member accuracy on primary level rows with `pw` (median |log error|): level >3h (n 54) `pw` 0.175, base median
0.775, v3 point 0.503; all level (n 80) `pw` 0.162, base median 0.278. `pw` still runs early: median ln(actual / pw)
+0.15 (+0.12 on all level), consistent with the slope b drifting down within a cycle.

Verdict: **rejected** under the standing rule. Overall interval score improves 3.2%, not 5% (the CI excludes 0 in both
block schemes), and overall coverage moves slightly away from 80% (0.863 → 0.868). The point rule holds (no cell with
n >= 30 worse), censored misses are unchanged.

Learned: this is the first candidate with a large, CI-backed gain on the cell that keeps failing. On level rows the
interval score drops 17-18% in both overlapping windows, and level >3h median error drops by a third. The overall rule
cannot see it, because level is 13% of the rows and money/rep dominate the mean. The raw power law is about three times
as accurate as v3's level >3h point (0.175 vs 0.503), but the prequential ensemble gives it only 40% weight, because
its loss history starts empty in a cell with 400 older outcomes. Level >3h coverage stays low (0.62) because the band
is still fitted on residuals of the old rate-extrapolating point, and those are early-biased; that should heal as the
window fills with honest `pw`-era residuals. Next, each needing its own pre-registration and an owner call on (i):
(i) a kind-scoped acceptance rule for kind-specific candidates (the rule applied to that kind's rows, plus "no other
cell worse"), since the destroy ETA is decided by level rows alone; (ii) the same `pw` member frozen, re-scored on
rows made after this snapshot (2026-12-18 13:02 UTC) once >= 60 level rows resolve; (iii) `pw` with a declining slope
(fit on the last half of the cycle's points) to remove its +0.15 early bias.

---

## Run 2026-12-20 — follow-up (iii): level power-law member with a declining slope (late-half fit), frozen

Data: snapshot 2026-12-20 ~13:06 UTC (BN11, install #204 at 2026-12-17 13:41 UTC, +71h). `pred2.txt` tail (5,000-line
cap): 2,495 predictions (first 2026-12-08 18:02 UTC, last 2026-12-20 13:05 UTC), 1,610 resolved, 596 voided by an
install, 289 open; `install-log.txt` 203 lines. New since the 2026-12-18 run: 276 resolved outcomes (resolved at or
after 2026-12-18 13:05 UTC), 185 of them made after its last prediction (2026-12-18 13:02 UTC). Data condition met
(>= 150). Of the three follow-ups named in the 2026-12-18 entry: (i) needs an owner call (none recorded on PRs
#77-#84); (ii) needs >= 60 level rows made after 2026-12-18 13:02 UTC and has 0 (no level target has resolved since:
hacking level 543-544 for two days); so this run takes (iii).

### Pre-registration (written before the experiment ran)
- Hypothesis: the 2026-12-18 `pw` member ran early (median ln(actual / pw) +0.15) because the cycle's ln-ln slope b
  drifts down as the cycle ages, and an OLS over the whole cycle keeps the steeper early slope. A fit on the later part
  of the elapsed cycle removes most of that bias, so the level cells (above all level >3h, the destroy-side ETA) get a
  lower interval score and a less early point than with the frozen `pw`.
- Candidate `pwL` (pure, uses only data known at s.made): points as in the 2026-12-18 `pw` (every logged prediction of
  any kind with the same `lastAug`, made at or before s.made, `ctx.hack` > 0, sinceAug >= 5 min; one point per
  distinct made time). Late window: points with sinceAug >= sinceAug(s) / 2. If the late window has >= 4 points
  spanning >= 30 min, fit OLS ln(hack) = a + b ln(sinceAug) on it; else fall back to the whole-cycle fit of `pw`
  (>= 4 points spanning >= 30 min); else no member. Use only if b > 0 and T > L (s's own `ctx.hack`). Anchor at the
  current point: member = sinceAug · (exp((ln T − ln L) / b) − 1) ms, dropped if not finite or <= 0. It enters the
  scratch copy of predcal.js exactly as `pw` did: added to `logPreds` after `med` (not in the base median or the
  dispersion), member of the fitted models, so it gets raw and bias-corrected (`pwL~`) members and prequential
  weights. Money and rep predictions get no member. Every option = shipped `DEFAULTS`. Constants (half of elapsed
  time, 4 points, 30 min, fallback) are fixed here, not tuned. Check before scoring: with no member attached the
  scratch copy reproduces shipped v3.
- Reference (reported, not for the verdict): the frozen 2026-12-18 `pw` re-scored on this snapshot.
- Windows. Primary (the verdict): the backtest's median split, made >= 2026-12-15 03:54:57 UTC (762 resolved, 2 install
  cycles with resolved rows; level 67: >3h 45, 1-3h 12, 20-60m 6, <20m 4). The idea came from the 2026-12-18 snapshot,
  which overlaps this window (made 12-15 to 12-18); no constant was chosen on data. Secondary: rows made after
  2026-12-18 13:02 UTC (185, never scored by a lab run; no level rows, so only the shrinkage side effect shows there)
  and the earlier half (level 41). Rolling-origin replay over the whole snapshot (no look-ahead).
- Metric: interval score (log space, alpha 0.2), paired difference candidate − shipped v3 with a 95% block bootstrap
  (2,000 resamples, seed 7) over install cycles and over cycle x UTC day blocks; the verdict needs both to exclude 0
  (with 2 cycles the cycle bootstrap is coarse). Secondary: median |log error| per kind x bucket, coverage,
  early/late, censored definite misses, replay time; the same on level rows only.
- Acceptance: the standing rule on the primary rows (all kinds), and censored definite misses do not rise by more than
  2 points. Caveat stated in advance: level is 9% of the primary rows (about 15% of their interval score), so a 5%
  overall gain needs roughly a 33% gain on level. A level-only gain that misses the overall bar is reported as such
  (with the level-only numbers for the owner's call on (i)), not accepted.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-20 snapshot; 95% block-bootstrap CIs over install cycles)
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| primary: median split held-out (made ≥ 12-15 03:55) | 762 | 2 | 0.722 [0.71, 0.73] | 0.871 [0.87, 0.88] | 1.64 | 1.42 [1.21, 1.65] | 0.091 | 0.037 [0.03, 0.04] | −0.22 [−0.31, −0.12] |
| 12-18 run's primary window (made ≥ 12-13 14:27) | 975 | 3 | 0.709 [0.66, 0.73] | 0.870 [0.86, 0.88] | 2.08 | 1.81 [1.21, 3.20] | 0.140 | 0.112 [0.03, 0.67] | −0.28 [−0.48, −0.12] |
| new since the 12-18 run (made > 12-18 13:02) | 185 | 1 | 0.595 | 0.886 | 0.99 | 0.96 | 0.027 | 0.013 | −0.03 (1 cycle, no CI) |
| earlier half (made < 12-15 03:55) | 846 | 15 | 0.642 [0.55, 0.70] | 0.779 [0.69, 0.82] | 3.70 | 3.50 [3.10, 4.83] | 0.420 | 0.382 [0.23, 0.60] | −0.20 [−1.15, +0.31] |
| whole snapshot | 1,608 | 17 | 0.680 [0.62, 0.71] | 0.823 [0.76, 0.86] | 2.72 | 2.51 [1.84, 3.84] | 0.182 | 0.170 [0.06, 0.48] | −0.21 [−0.68, +0.15] |

Same window as the 2026-12-18 log's primary (made ≥ 12-13 14:27, now 975 rows instead of 699): v3 coverage 0.863 →
0.870, interval score 1.86 → 1.81, median log error 0.127 → 0.112. Held-out (median split) v3 cells with n >= 30
outside 70-90%: level >3h 0.444 (n 45, late 53%), money 1-3h 0.903 (n 31), rep >3h 0.948 (n 287), rep 1-3h 1.00 (n 82),
rep 20-60m 1.00 (n 36). Censored definite misses, held-out: v2 19.7%, v3 2.5%. Replay of 2,495 predictions: 0.8-1.0 s.
`node scripts/predictor-backtest.js` (tuning = made before 12-15 03:55) picks `pointMode median, halfLifeH 72, gamma
0.1, batchAci`; held-out IS 1.84 against 1.42 for shipped `DEFAULTS` (+30%). Tenth snapshot in a row with a different
grid pick, and it loses held-out again: `DEFAULTS` stay. Reported only.

### Result
No tuning (frozen). The scratch copy with no member attached reproduced shipped v3 exactly (0 differing predictions of
2,495). `pwL` was attached to 475 level predictions (452 from the late window, 23 from the whole-cycle fallback);
fitted slopes b: median 0.18 (10-90%: 0.11-0.30), against 0.20 (0.17-0.32) for the whole-cycle `pw`. Money and rep
cells move by at most 0.001 interval score (root-cell shrinkage, as on 2026-12-18).

| primary (made ≥ 12-15 03:55) | v3 | v3 + `pwL` (candidate) | change | reference: v3 + frozen `pw` |
|---|---|---|---|---|
| interval score | 1.420 | 1.408 | −0.8%, paired CI [−0.021, −0.004] (2 cycles); cycle x day (7) [−0.027, −0.000] | 1.356 (−4.5%; CIs [−0.126, −0.008] / [−0.155, −0.000]) |
| coverage | 0.871 | 0.870 | −0.001, toward 80% (negligible) | 0.875, away |
| early / late | 0.055 / 0.073 | 0.054 / 0.076 | | 0.054 / 0.071 |
| median log error, overall | 0.037 | 0.035 | | 0.035 |
| level rows (n 67): IS, coverage, median err | 2.849, 0.612, 0.271 | 2.711, 0.597, 0.200 | IS −4.8%, CI [−0.145, −0.113] (2 blocks) | 2.127, 0.657, 0.191 (IS −25%) |
| level >3h (n 45): coverage, IS, median err | 0.444, 3.55, 0.344 | 0.422, 3.37, 0.318 | IS −5%, late 53% → 58% | 0.511, 2.52, 0.255 (IS −29%) |
| money and rep cells | — | — | within 0.001 IS, median error unchanged | same |
| censored definite misses (all / level) | 2.5% / 0% | 2.5% / 0% | unchanged | unchanged |
| earlier half: IS, level censored misses | 3.499, 3.3% | 3.497, 4.9% | −0.1%; level censored misses +1.6 points | 3.496, 3.3% |
| new rows (made > 12-18 13:02, no level rows) | 0.956 | 0.956 | identical | identical |
| replay time | 0.97 s | 0.99 s | about the same | 0.99 s |

Raw member accuracy on primary level rows with a member (n 57, median |log error|): `pwL` 0.166, `pw` 0.161, base
median 0.215, v3 point 0.271. Median ln(actual / member): `pwL` +0.159, `pw` +0.155. Whole snapshot (n 88): `pwL`
0.190 / bias +0.107, `pw` 0.162 / +0.143.

Verdict: **rejected** under the standing rule (interval score −0.8%, far below 5%). The hypothesis failed on its own
terms: on the primary rows the late-half fit is not less early than the whole-cycle fit (bias +0.159 vs +0.155) and
it is less accurate. Over the whole snapshot it trims the bias (+0.14 → +0.11) but at the cost of more spread (median
error 0.16 → 0.19), because half a cycle's worth of nearly flat hacking level gives a noisy, often too-shallow slope
(10% quantile b 0.11), which sends the member far late. The ensemble then down-weights it, so the level gain shrinks
from the frozen `pw`'s −25% to −5%. The early bias of `pw` is not a slope-drift effect that a shorter window fixes.

Learned: the frozen 2026-12-18 `pw`, re-scored on this snapshot as a reference (not a confirmation: these rows overlap
the 12-18 window), again gives a large CI-backed level gain (level IS −25%, level >3h −29%, median error −30%) and
−4.5% overall, still below the 5% bar and with coverage moving away from 80% (0.871 → 0.875, because the rep cells are
over-covered and untouched). That is now two snapshots in which `pw` is the only candidate with a real gain on the cell
that fails live (level >3h, live 0.60). Under the overall rule a level-only member can hardly pass: level is 9% of the
rows. Next, in order: (ii) the frozen `pw` confirmation on rows made after 2026-12-18 13:02 UTC, once >= 60 level rows
resolve (0 so far; level has been flat at 543-544 since install #204); and the owner call on (i), a kind-scoped rule
for kind-specific candidates. The other untried lever is the over-covered rep cells (live 0.98-1.00, held-out
0.95-1.00, n 400+): ACI moves alpha by 0.1 x 0.1 per miss-free outcome but is clamped at alphaMax / 2 = 0.25 per edge,
so a rep band can never get narrower than the 25%-75% residual quantiles (live pred-calib: rep 1-3h and 20-60m
alpha [0.25, 0.25], rep >3h [0.25, 0.18], all at or near the clamp); a pre-registered test of a higher alphaMax
(rep cells only, or all) is the next band-side candidate.

---

## Run 2026-12-21 — follow-up (ii): frozen level power-law member `pw`, confirmation on fresh rows

Data: snapshot 2026-12-21 ~13:08 UTC (BN11, install #204 at 2026-12-17 13:41 UTC, +95h, no install since).
`pred2.txt` tail (5,000-line cap): 2,563 predictions (first 2026-12-09 01:10 UTC, last 2026-12-21 12:53 UTC), 1,815
resolved, 593 voided by an install, 155 open; `install-log.txt` 203 lines. New since the 2026-12-20 run: 281 resolved
outcomes (resolved at or after 2026-12-20 13:06 UTC), 74 of them made after its last prediction (2026-12-20 13:05 UTC).
Data condition met (>= 150). Follow-up (i) still needs an owner call (none recorded on PRs #75-#86). Follow-up (ii)
needed >= 60 level rows made after 2026-12-18 13:02 UTC and now has 157 (hacking level reached 548), so this run takes
(ii), as queued in the 2026-12-18 and 2026-12-20 entries.

### Pre-registration (written before the experiment ran)
- Hypothesis: the level power-law member `pw`, frozen exactly as defined in the 2026-12-18 entry, keeps its level gain
  on rows it has never been scored on, and lowers the interval score of the level cells (above all level >3h, live
  0.60) without hurting money or rep.
- Candidate: `pw` exactly as pre-registered on 2026-12-18 (same lastAug, made <= s.made, `ctx.hack` > 0, sinceAug >= 5
  min, one point per distinct made time, >= 4 points spanning >= 30 min, whole-cycle OLS ln(hack) on ln(sinceAug),
  b > 0 and T > L, anchored at the current point; enters `logPreds` after `med`, joins the fitted models, raw and
  bias-corrected members, prequential weights). Every option = shipped `DEFAULTS`. Nothing re-tuned. Check before
  scoring: the scratch copy with no member attached reproduces shipped v3.
- Window. Primary (the verdict): rows made after 2026-12-18 13:02 UTC (the 2026-12-18 snapshot's last prediction),
  404 resolved: level 157 (>3h 149, 1-3h 5, 20-60m 2, <20m 1), rep 184, money 63. Rolling-origin replay over the whole
  snapshot (no look-ahead; warm-up from 2026-12-09). Secondary: the backtest's median split (made >= 2026-12-15
  12:19 UTC) and the whole snapshot.
- Caveats stated in advance: all primary rows sit in ONE install cycle, so the install-cycle bootstrap has one block
  and cannot give a CI; the verdict uses cycle x UTC day blocks (2,000 resamples, seed 7; about 4 blocks), which is
  coarse. All 157 level rows predict ONE target (hacking 548), so the level result is effectively one event seen from
  157 prediction times, not 157 independent outcomes. A pass here is weak evidence on its own.
- Metric: interval score (log space, alpha 0.2), paired difference candidate − shipped v3, 95% block bootstrap as above.
  Secondary: median |log error| per kind x bucket, coverage, early/late, censored definite misses, replay time; the same
  on level rows only.
- Acceptance: the standing rule on the primary rows (all kinds), and censored definite misses do not rise by more than
  2 points. A level-only gain that misses the overall bar is reported as such (for the owner's call on (i)), not
  accepted.

### Baseline backtest (shipped v3 `DEFAULTS`, 2026-12-21 snapshot; 95% block-bootstrap CIs)
CIs resample install cycles where a window has >= 2 of them, else cycle x UTC day blocks (primary: 4 day blocks).
| window | n | cycles | v2 coverage [CI] | v3 coverage [CI] | v2 IS | v3 IS [CI] | v2 median log err | v3 median log err [CI] | paired v3 − v2 IS [CI] |
|---|---|---|---|---|---|---|---|---|---|
| primary (made > 12-18 13:02; day blocks) | 404 | 1 | 0.696 [0.62, 0.79] | 0.772 [0.67, 0.85] | 0.72 | 1.17 [0.65, 1.56] | 0.048 | 0.079 [0.01, 0.19] | +0.45 [+0.24, +0.60] |
| 12-20 run's primary (made ≥ 12-15 03:55) | 1,043 | 2 | 0.708 [0.70, 0.71] | 0.820 [0.80, 0.86] | 1.43 | 1.41 [1.32, 1.57] | 0.094 | 0.075 [0.05, 0.11] | −0.02 [−0.20, +0.07] |
| median split held-out (made ≥ 12-15 12:19) | 955 | 2 | 0.736 [0.70, 0.82] | 0.820 [0.80, 0.88] | 1.22 | 1.34 [1.32, 1.40] | 0.083 | 0.061 [0.02, 0.11] | +0.13 [+0.07, +0.27] |
| earlier half (made < 12-15 12:19) | 809 | 16 | 0.606 [0.51, 0.67] | 0.703 [0.56, 0.84] | 3.86 | 4.20 [2.96, 5.62] | 0.434 | 0.395 [0.18, 0.60] | +0.35 [−1.43, +1.99] |
| whole snapshot | 1,764 | 17 | 0.676 [0.61, 0.70] | 0.766 [0.62, 0.84] | 2.43 | 2.66 [1.71, 5.16] | 0.139 | 0.166 [0.07, 0.52] | +0.23 [−0.81, +1.56] |

Same window as the 2026-12-20 log's primary (made ≥ 12-15 03:55, now 1,043 rows instead of 762): v3 coverage 0.871 →
0.820, interval score 1.42 → 1.41, median log error 0.037 → 0.075. Primary v3 cells with n >= 30 outside 70-90%: money
>3h 0.558 (n 52, all late), rep 1-3h 0.944 (n 36); level >3h sits at 0.705 (n 149, late 30%). Censored definite misses:
no primary row was voided (no install since 12-17); median split v2 22.3%, v3 6.3%. Replay of 2,563 predictions: 1.1 s.
`node scripts/predictor-backtest.js` (tuning = made before 12-15 12:19) picks `pointMode median, halfLifeH 72, gamma
0.03, track 0.02, batchAci`; held-out IS 1.74 against 1.345 for shipped `DEFAULTS` (+29%). Eleventh snapshot in a row
with a different grid pick, and it loses held-out again: `DEFAULTS` stay. Reported only (`ens_cycle`, useCycle on, scores
1.268 held-out, −5.7%; experiment (d) covered that idea on 2026-11-27 and was rejected).

Shipped v3 is worse than v2's logged band on the fresh rows: paired IS +0.45 [+0.24, +0.60], and +0.13 [+0.07, +0.27] on
the median split. Almost all of it is level >3h: v2 point error 0.115 vs v3 0.327 (median split 0.142 vs 0.308), v2 band
width 0.47 vs v3 1.27 (log units), IS 0.65 vs 1.69, contributing +0.38 of the +0.45. v3 wins on money (median split IS
2.38 vs 2.98) and on short rep cells; it is wider than v2 on rep >3h (0.20 vs 0.04) where v2 covers only 49%.

### Result
No tuning (frozen). The scratch copy with no member attached reproduced shipped v3 exactly (0 differing predictions of
2,563). `pw` was attached to 480 of 508 level predictions (26 had fewer than 4 points, 2 spanned < 30 min). Fitted slopes
b: median 0.20 (10-90%: 0.17-0.32), as on 12-18. The ensemble gave `pw` + `pw~` a mean weight of 0.53 on primary level
rows.

| primary (made > 12-18 13:02) | v3 | v3 + frozen `pw` | change |
|---|---|---|---|
| interval score | 1.165 | 1.118 | −4.0%, paired CI cycle x day (4 blocks) [−0.144, +0.084]; cycle bootstrap impossible (1 cycle) |
| coverage | 0.772 | 0.723 | −0.049, away from 80% |
| early / late | 0.000 / 0.228 | 0.000 / 0.277 | more late misses |
| median log error, overall | 0.079 | 0.176 | worse (level rows dominate the median) |
| level rows (n 157): IS, coverage, median err | 1.655, 0.720, 0.315 | 1.528, 0.599, 0.323 | IS −7.7%, day-block CI [−0.321, +0.328] (3 blocks); coverage −12 points |
| level >3h (n 149): coverage, IS, median err | 0.705, 1.69, 0.327 | 0.577, 1.56, 0.330 | IS −7.6%, err +1% (rule holds), late 30% → 42% |
| money cells | — | — | identical |
| rep 1-3h (n 36): coverage, IS | 0.944, 0.050 | 0.917, 0.076 | IS +52% (tiny absolute), error unchanged; other rep cells within 0.001 |
| censored definite misses | none voided | none voided | — (median split: 6.3% → 6.3%) |
| new since the 12-20 run (made > 12-20 13:05, n 74) | 0.293 | 0.264 | −9.9%, day-block CI [−0.091, +0.023] (2 blocks); level n 14 |
| median split (made ≥ 12-15 12:19), IS / coverage | 1.345 / 0.820 | 1.305 / 0.781 | −3.0%; cycle CI [−0.041, −0.038] (2 blocks), day CI [−0.115, +0.035] |
| earlier half, IS | 4.203 | 4.200 | −0.1% |
| replay time | 1.15 s | 1.08 s | about the same |

Raw member accuracy on primary level rows (n 157, median |log error|): `pw` 0.453 (median ln(actual / pw) +0.448), base
median 0.131, v3 point 0.315, candidate point 0.323. The power law ran early by a factor of about 1.57: hacking level sat
at 543-544 for two days before reaching 548 (2026-12-20 17:21-17:53 UTC), so the cycle's whole-cycle slope promised
faster growth than happened.

Verdict: **rejected**; the confirmation failed. Overall interval score −4.0% (below 5%) with a CI that includes 0,
coverage moves away from 80% (0.772 → 0.723), and on the level rows it was built for, the raw member is 3.5 times as
far off as the plain base median. The point rule holds (level >3h +1%) and censored misses are unchanged. The 12-18 /
12-20 level gains (−17% to −25%) do not carry to fresh rows; the caveat stands that the primary level rows are one target
in one cycle.

Learned: three power-law runs, and the member's bias flips with the regime (12-18: early +0.15 on a cycle whose level
kept rising; now early +0.45 on a plateau). A single extrapolated growth curve cannot see plateaus, and level >3h ETAs in
BN11 are plateau-dominated. The stronger signal in this snapshot is in the baseline, not the candidate: on level >3h v2's
logged point is 2-3 times as accurate as v3's (0.115 vs 0.327 fresh; 0.142 vs 0.308 median split) and its band is a
third as wide, so v3 loses to v2 on interval score on recent rows (+0.45 fresh, +0.13 median split). v2 is already a v3
ensemble member; it is not being weighted up in level >3h, probably because its prequential loss carries older cycles
(441 outcomes in the cell, maxObs window). Next candidates, each frozen and pre-registered: (1) a kind-scoped re-test of
backlog (a) for level only: v2's point on level >3h with v3's conformal band refitted on residuals of that point
(11-16's (a) predates the BN11 regime and was scored on all kinds); (2) a shorter member-loss memory for level cells
only (experiment (g) used one forgetting factor for every kind); (3) the rep alphaMax test from the 2026-12-20 entry
(rep 1-3h and 20-60m still over-cover: 0.94-0.98 held-out, live 0.92-0.94). Follow-up (i), a kind-scoped acceptance
rule, still needs the owner's call; (1) and (2) would be judged under it if granted.
