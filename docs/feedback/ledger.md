# Feedback ledger

The ledger of findings for the hosted Bitburner run. The loop it belongs to is in `docs/specs/feedback-loop.md`; the hourly
supervisor routine reads this file first (`docs/feedback/routine-prompt.md`). `test/feedback-ledger.js` checks the format.

## Entry format

One fenced `yaml` block per entry. Every field is one line, `key: value`. Free-text values are double-quoted JSON strings
(escape `"` as `\"`); `id`, `found`, `severity`, `detector` and `status` are bare tokens. No nesting, no lists, no multi-line
values. Do not put any other `yaml` block in this file: the test treats each one as an entry.

```text
id: F-NNN                      # unique, never reused
title: "short name"
found: YYYY-MM-DD
severity: HIGH | MED | LOW
evidence: "file:line or API field, with the observed value"
root_cause: "why it happens"
signal: "what should have flagged it earlier (a measurable condition)"
detector: none | flag | test  # none = nothing detects it yet; flag = a live attention flag; test = a CI test
recorded_in: "where the signal is written (a data/ file, check-in attention, CI check)"
consumer: "who reads it and what they do with it"
proposed_fix: "file + change (NOT applied by the ledger)"
owner_decision: "what the owner must decide, or none"
status: open | in-progress | closed | wontfix
```

Rules (details in the spec): a HIGH entry that is open must name a real signal; an entry is not `closed` while `detector` is
`none`; fixes are never applied by the routine unless `owner_decision` records an approval.

## Entries

```yaml
id: F-001
title: "RAM manager sends all spare RAM to share while hacking level is the bottleneck"
found: 2026-11-02
severity: HIGH
evidence: "data/ram-status.txt alloc {money:0, share:74.97M GB, xp:0} with hackNeed:true; game/lib/ramplan.js:37 (share = w * usable) runs before the xp branch at :45; hack level 5750 -> 5759 in 7.6 h against 6000 needed (about 50 min per level)"
root_cause: "In phase late the strategy weight is 1, so allocate() gives share 100% of usable RAM whenever faction work is active. Nothing left to buy needs rep (aug-plan: nothing left to buy, NeuroFlux held), so xp gets 0."
signal: "ram-status hackNeed=true AND alloc.xp=0 AND alloc.share>90% of usable for more than 1 h, or the hack-level slope from telemetry-ring is below what the pred2 ETA assumes"
detector: test
recorded_in: "data/ram-status.txt reasons (new line) and a check-in attention flag; routine computes the hack-level slope from data/telemetry-ring.txt"
consumer: "hourly supervisor routine (reports; read-only); owner decides the change"
proposed_fix: "Applied in #34: game/lib/ramplan.js allocate() takes repNeeded (from the aug plan) and gives share 0 while hack level is the bottleneck and no step needs rep; strategy.late left unchanged."
owner_decision: "Approved 2026-11-02: fix allocate(), do not change strategy.late. Merged in #34 with test/ramplan-xp-priority.js; live (GET /api/drift: 0 files differ). Live signal not yet observed (the game is in BN2 early phase): the routine re-checks it at the next late phase."
status: closed
```

```yaml
id: F-002
title: "Predictor 80% band covers far less than 80% of live outcomes"
found: 2026-11-02
severity: HIGH
evidence: "GET /api/report: 1732 scored, 55% in 80% band (2026-11-02); 2026-11-14 snapshot of data/pred2.txt: 2532 resolved, 54% in band (block-bootstrap CI 47-61%), PIT histogram U-shaped (46% of outcomes in the outer two deciles), 1885 predictions voided by installs of which 20.7% (held-out) had a band ending before the install; game/agent/predictor.txt policy q80 per kind applied to every bucket; offline telemetry backtest median |log err| 0.00-0.03 on long horizons vs live 0.03-0.9 (docs/specs/predictor-v3.md D1-D5)"
root_cause: "q80 is one value per metric kind, sized from about 93k easy synthetic-target backtest samples (1.7k live) and applied to every horizon bucket, so long-horizon bands are far too tight; v2's backtest-chosen point is also worse than the plain median of its own models on live rep targets (rep >3h median log error 0.288 vs 0.038); about 70% of squared error comes from within-run regime breaks (work switch, home RAM purchase, daemon resize)."
signal: "live band coverage of the active predictor version outside 70-90% over the last predictor.alertWindow (50) resolved predictions, per kind and horizon bucket with at least predictor.alertMinN (30)"
detector: flag
recorded_in: "data/pred-calib.txt liveCoverage (cells + alerts) and v3 snapshot; check-in attention 'predictor <version> 80% band coverage outside 70-90% in <cells>' and 'predictor v3 calibration <missing|stale|invalid>: answering with v2'; report().live3 (v3 vs v2 shadow coverage on the same outcomes)"
consumer: "check-in attention -> escalation routine and Discord; hourly supervisor routine reads liveCoverage; owner flips predictor.version"
proposed_fix: "Implemented in PR #52 (feat/predictor-v3): game/lib/predcal.js online prequential ensemble + per-edge adaptive conformal bands with hierarchical shrinkage, tuned with scripts/predictor-backtest.js on the first half of the live log; behind setting predictor.version (default v2). Held-out (2026-10-21 to 2026-11-14): coverage 52.8% -> 72.9% (CI 65-82%), interval score 4.29 -> 3.18, median log error 0.204 -> 0.114, rep buckets -46% to -72%; level >3h and money >3h point error not improved (8 and 28 install cycles)."
owner_decision: "Pending: merge PR #52, set predictor.version=v3 before bb push of lib/predcal.js agent/predictor.txt agent/checkin-lib.txt lib/settings-schema.js agent/PLAYBOOK.txt, verify live3 after 24 h. Close when live v3 coverage holds 70-90% in the major buckets."
status: in-progress
```

```yaml
id: F-003
title: "node.order tail: BN12 never maxes, BN15 and the all-targets-met case are not handled, no early warning before node.order runs out"
found: 2026-11-02
severity: MED
evidence: "game/lib/nodectl.js:35-36 (first available of node.order, else recommendation); game/lib/augplan.js:19 DEFAULT_BN_ORDER has 12 before 6,7,8,13,14; :20 SF_MAX(12)=Infinity; :286 bnAvailable requires n <= 14; nodectl.js:63 reports 'autoSelect off' when nextBn is null because every Source-File is maxed; GET /api/settings node.order=[5,10] with SF5 already 3"
root_cause: "BN5 is dead in node.order. After SF10 reaches 3 the list falls through to the default order, where BN12 repeats forever and starves BN6, 7, 8, 13 and 14. BN15 is rejected. The dead-end message names the wrong cause. The recommendation text for BN2 is stale (the gang module shipped)."
signal: "attention flag 'node.order running low (N left: ...)' once node.order has 2 or fewer destroys left (autoSelect on); attention flag 'every BitNode target is met' and aug-plan node.source=all-targets-met when nothing is left to select; a node.order that contains a maxed BitNode is simply skipped"
detector: test
recorded_in: "check-in attention (autopilot flags, game/agent/autopilot.js nodeOrderStep), data/aug-plan.txt node.source, CI test/node-targets.js"
consumer: "supervisor routine and owner (attention); CI"
proposed_fix: "Applied in this change (docs/specs/node-targets.md): setting node.targets (BitNode -> target SF level; default 3 for every node, 0 for BN12, so BN12 is never auto-picked and DEFAULT_BN_ORDER keeps its order); BN15 selectable (range 1..15, SF_MAX 3 verified at v3.0.1); 'every BitNode target is met' state with its own text and flag instead of 'autoSelect off'; early warning 'node.order running low' (2 or fewer destroys left). The BN2 reason text in recommendNextBn is still stale (cosmetic, not changed to keep the golden outputs byte-identical). Readiness specs for the nodes the bot cannot play: docs/specs/node-readiness.md, bn8-readiness.md, bn9-readiness.md."
owner_decision: "Approved 2026-11-02: BN5 removed from node.order; BN12 left as is; BN15 out of scope (superseded by the 2026-11-14 request 'handle it'). Open: after merge, deploy, bb push and an autopilot restart the owner confirms the rollout and decides which readiness spec to build first (default: BN8), and whether BN8/9/13/14/15 get default target 0 until their modules exist."
status: in-progress
```

```yaml
id: F-004
title: "Dependabot PR #27 would undo the checkout pin in claude-code-review.yml"
found: 2026-11-02
severity: MED
evidence: ".github/workflows/claude-code-review.yml:41 comment: held at checkout v4.4.0 because v6+ persists the token through includeIf.gitdir; PR #27 moves it to v7.0.1 (the file is synced from conventions v1.3.0, so it should also be edited upstream); the PR's test check last ran 2026-10-26, before the 2026-11-02 update"
root_cause: "Dependabot groups all workflow files and ignores the intentional pin. The pin is only a comment, so nothing fails when it is removed."
signal: "any open or merged diff that changes the checkout ref in claude-code-review.yml away from the pinned SHA"
detector: test
recorded_in: "CI test (new) that greps claude-code-review.yml for the pinned SHA; open Dependabot PR age in the routine report"
consumer: "CI (red check blocks the PR); supervisor routine lists stale Dependabot PRs"
proposed_fix: "Applied: the checkout bumps were split out in #33 and claude-code-review.yml keeps its SHA pin; test/workflow-checkout-pin.js fails CI if any actions/checkout in that file is not a full-SHA pin with a version comment below v5."
owner_decision: "Approved 2026-11-02: keep open until a CI test pins the checkout. test/workflow-checkout-pin.js is that test, so the entry is closed."
status: closed
```

```yaml
id: F-005
title: "Silent-skip workflow paths and CI Node 22 against Dockerfile Node 26"
found: 2026-11-02
severity: MED
evidence: ".github/workflows/claude.yml:40 'Skip (no Claude secret configured)' only writes a notice and the job ends green; claude-code-review.yml:20-22 skips drafts, forks and bot authors (PR #27 claude-review check = skipped); .github/workflows/ci.yml:26 node-version 22 against Dockerfile:6 FROM node:26-bookworm-slim"
root_cause: "Skips are deliberate but unrecorded, and production runs a Node major that CI never tests."
signal: "a required or expected job concluding skipped, or a Dockerfile Node major different from the CI node-version"
detector: test
recorded_in: "CI test (new) comparing the Dockerfile FROM major with ci.yml node-version; skipped-job count in the routine report"
consumer: "CI (red on mismatch); supervisor routine"
proposed_fix: "Applied: ci.yml runs the parse check and npm test on Node 22 and Node 26 inside the single required job test, and test/ci-node-versions.js fails CI if the Dockerfile's Node major is not tested; claude.yml now fails (::error:: and exit 1) when neither Claude secret is set, and test/workflow-fail-loud.js pins that. The deliberate skips in claude-code-review.yml (drafts, forks, bot authors) are unchanged."
owner_decision: "Approved 2026-11-02: test Node 26 in CI, do not pin the Dockerfile back to 22. Approved 2026-11-14 (Aside, Boyce approved): claude.yml fails loudly when no Claude secret is set."
status: closed
```

```yaml
id: F-006
title: "Monitor workflow runs every 6-10 hours, not every 30 minutes"
found: 2026-11-02
severity: MED
evidence: ".github/workflows/monitor.yml:9 cron '7,37 * * * *'; the last six scheduled runs started 2026-11-01 18:32, 22:22, 11-02 01:47, 09:22, 19:44, 11-03 02:13 (gaps up to 10 h)"
root_cause: "GitHub throttles scheduled workflows; the monitor issues are not a reliable alarm."
signal: "time since the last successful Monitor run above 90 minutes"
detector: none
recorded_in: "supervisor routine report (Monitor last-run age); optionally a check-in attention flag from the container"
consumer: "owner (knows Monitor is best-effort); routine treats the container check-in as the primary alarm"
proposed_fix: "Have the container (server/checkin.js) raise the incident and attention flags itself and treat Monitor as a backup. No schedule change can fix GitHub's throttling."
owner_decision: "Approved 2026-11-02: accept the Monitor workflow as best-effort. The container check-in is the primary alarm; the supervisor routine reports the Monitor last-run age."
status: wontfix
```

```yaml
id: F-007
title: "data/telemetry.txt grows without bound (67 MB)"
found: 2026-11-02
severity: LOW
evidence: "ns.read length of data/telemetry.txt = 67446704 bytes (AGENTS.md and game/lib/data-sources.js:24 say about 19-20 MB); no rotation in game/agent/telemetry.js; the predictor re-parses it at every check-in (game/agent/predictor.txt resolve())"
root_cause: "Append-only history for the predictor with no retention."
signal: "telemetry.txt above 100 MB, or check-in duration rising"
detector: test
recorded_in: "data/ram-status or check-in warn line with the file size"
consumer: "supervisor routine; owner approves rotation"
proposed_fix: "Applied: game/lib/telemetry-ring.js trimTelemetry plus agent/telemetry.js trim telemetry.txt to ui.telemetryRetentionDays (default 7, 0 = keep all) at start and once a day, and log a [telemetry] line to data/events.txt. Takes effect after bb push and a restart of telemetry.js. The routine still reports the file size."
owner_decision: "Approved 2026-11-02: keep 7 days of telemetry history. Live 2026-11-13: #44 pushed, telemetry.js restarted, data/telemetry.txt 86 MB -> 12.8 MB, events.txt line [telemetry] trimmed 55878 records older than 7 days (9585 kept). telemetry.js RAM 7.1 -> 8.4 GB. Consequence: the predictor backtest sees about a week of history (see docs/specs/settings.md ui.telemetryRetentionDays)."
status: closed
```

```yaml
id: F-008
title: "Log noise and visibility gaps (stale gang status, duplicate start lines, backup age)"
found: 2026-11-02
severity: LOW
evidence: "data/gang-status.txt t=1792675271164 (11 days old, enabled:true); data/events.txt '04:46:30 [daemon] started' with daemon uptime 143 h; 98 cityBlocked audit lines; in-browser backup lands about every 90 min (game/agent/checkin-lib.txt:13 gates on 60 min, check-ins run every 45); server backup age is not exposed by any GET endpoint (server/index.js:171-173)"
root_cause: "Idle modules leave their last status behind; start attempts log even when the process is already running; backup age is only visible on disk."
signal: "gang-status older than 24 h while gang.js is not running; a 'started' line for a script that is already running; backup age above 2 h"
detector: none
recorded_in: "/healthz field lastBackupAgeMin (new) and the routine report"
consumer: "supervisor routine"
proposed_fix: "gang.js writes a final {disabled} status on exit; dedupe the start log; add lastBackupAgeMin to /healthz in server/index.js."
owner_decision: "none"
status: open
```

```yaml
id: F-009
title: "AGENTS.txt in the game differs from the deployed repo copy (permanent drift flag)"
found: 2026-11-02
severity: LOW
evidence: "GET /api/drift: differ [AGENTS.txt], 85 files checked, sha 25e5fdd; the same attention item sits in every check-in report"
root_cause: "The mirror is only refreshed by bb push; nobody has pushed AGENTS.txt since the repo copy changed."
signal: "drift attention item present for more than 24 h"
detector: flag
recorded_in: "check-in attention (server/drift.js) and GET /api/drift"
consumer: "supervisor routine; whoever runs bb push"
proposed_fix: "Done: the in-game files were pushed after the merges (bb push); GET /api/drift on 2026-11-14 reported checked 89, differ [], sha dc9344f, attention null. The drift flag (server/drift.js) stays as the detector and will raise the item again if the game and the deployed repo differ."
owner_decision: "Approved 2026-11-14 (Aside, Boyce approved): close F-009 now that the drift flag is clear."
status: closed
```

```yaml
id: F-010
title: "Supervisor routine's read-only rule is enforced by prompt text only"
found: 2026-11-03
severity: MED
evidence: "server/index.js (before this change): the single Bearer BB_TOKEN reached every route; POST /api/eval, /api/js, /api/write and POST /api/settings run with the token the proxy injects for the routine; the read-only rule was only in docs/feedback/routine-prompt.md (reviewer note on #32)"
root_cause: "The bb server had one token class, so nothing but the prompt stopped the routine from writing."
signal: "a request carrying the read-only token that reaches a mutating route or an rpc op other than read or a fixed query"
detector: test
recorded_in: "test/readonly-api.js (CI); the server answers 403 'read-only token: route not allowed'"
consumer: "CI; the supervisor routine once it sends the read-only token"
proposed_fix: "Applied in this change: server/readonly.js adds a read-only token (generated into /data/state/readonly-token, or BB_READONLY_TOKEN) restricted to GET status, drift, report, settings, plan, dashboard plus POST /api/ro/read (data/*.txt) and /api/ro/query (fixed snippets). See docs/specs/readonly-api.md. Still to do: update docs/feedback/routine-prompt.md to send the read-only token to the ro routes, and store the token in the routine's environment."
owner_decision: "Approved 2026-11-02: enforce read-only server-side. Live 2026-11-13: token set as Railway variable BB_READONLY_TOKEN and stored in the owner Vault (never printed); the supervisor routine runs in the bitburner-ro cloud environment whose proxy injects only that token; verified 200 on the allowed routes and 403 on eval, write and settings POST. docs/feedback/routine-prompt.md is now the v8 text."
status: closed
```

```yaml
id: F-011
title: "node.autoSelect silently leaves node.order for the planner's default order (BN9, BN12)"
found: 2026-11-13
severity: MED
evidence: "game/lib/nodectl.js pickNextBn: with no available node.order entry it returns recommendNextBn() = firstAvailable(DEFAULT_BN_ORDER); with node.order=[10,2,3,11] and SF_MAX(12)=Infinity the bot would auto-select BN9 x3 and then BN12 forever (BN6/7/8/13/14 never come); BN9 and BN8 cannot be played unattended"
root_cause: "The fallback to the recommendation was unconditional, and the owner's list was only a preference, not a limit."
signal: "aug-plan node.source = order-exhausted (dashboard BitNode view), and the attention flag 'node.order exhausted' when w0r1d_d43m0n is ready"
detector: test
recorded_in: "data/aug-plan.txt node block, check-in attention, test/node-fallback.js (CI)"
consumer: "owner (picks the next BitNode); CI"
proposed_fix: "Applied in this change: setting node.fallback (recommend|stop, default recommend); stop = never auto-pick outside node.order, flag the owner instead. See docs/specs/node-fallback.md. Follow-up: BN12/BN15 handling, SF_MAX, DEFAULT_BN_ORDER."
owner_decision: "Live 2026-11-13: #49 deployed, lib files pushed, autopilot restarted (RAM 76.35 unchanged), node.fallback=stop set (settings rev 7), node.order set to [2,3,11,6,7] (rev 8). Follow-up (BN12/BN15, per-node targets, early warning, BN8/BN9 readiness specs) is in progress under F-003."
status: closed
```

```yaml
id: F-012
title: "daemon-lite grows with every thread and never hacks once it has 200 or more threads"
found: 2026-11-30
severity: HIGH
evidence: "BN11 2026-11-30 17:15-17:41Z: 229 threads, phantasy 6M of 6M at min security, ps shows grow.js 211 and weaken.js 18 and no hack.js, player money $11,390.17 unchanged for 26 min, hack 215 to 216, stage saving for singRam; game/agent/daemon-lite.js launched weaken, grow, hack in that order when not starved (all0 >= 200)"
root_cause: "Not-starved branch launched grow before hack; the full-size grow (1.7x regrow) took every free thread, so hack got 0 and the target stayed full while income was zero. The starved branch already launched hack first."
signal: "daemon-lite-status dbg shows a target at 90% or more of max money with H greater than 0 while no workers/hack.js threads run, or player money flat for 30 min in a farming stage"
detector: test
recorded_in: "test/daemon-lite.js (live numbers and a 2,880-case grid against the old formulas); data/daemon-lite-status.txt dbg.targets for the live check; the stall flags from #71 need 3 h of history"
consumer: "CI; supervisor routine (reads daemon-lite-status and money slope during bootstrap)"
proposed_fix: "Applied in #72 (merged as 8e52e64): game/agent/daemon-lite.js planTarget launches weaken, hack, grow in every mode (docs/specs/daemon-lite-hack-first.md). Rolled out 2026-11-30: bb push agent/daemon-lite.js and a daemon-lite restart at 19:42Z, drift 0 at 8e52e64. Live evidence: money $11.9k before, $1.48M after 10 min (singRam bought at 19:48), $5.76M after 25 min; script income $4.8k/s; the stall flag cleared; stage moved from singRam to homeRam ($10.1m). Hack level stayed 219 (hack XP comes only from weaken and grow threads at this size), which is expected."
owner_decision: "Approved 2026-11-30 (Aside, Boyce approved): open the fix PR, roll it out, close F-012 with the live evidence. No one-off nudge was made to the live game."
status: closed
```
