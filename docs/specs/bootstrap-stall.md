# Bootstrap stall (daemon-lite)

## Problem
BN3 -> BN11 (2026-11-29 10:37Z): after 13.7 h hack was 190 (~2.5 levels/h), money $15k, home 32GB, income ~$15k/h, stage
"saving for BruteSSH.exe ($500k)". daemon-lite-status: cap 11, busy 48 threads (all 59 threads < 200 = "starved"), one target
sigma-cosmetics at 5% of max money, plan G=53 H=1 Wd=5.

## Cause (not confirmed)
In the starved branch a target under 5% of max money is only grown, never hacked, and growth needs far more threads than 59 once
the target is near empty; with a single target the threads keep being spent on a grow that does not finish. BN11 money/growth
multipliers may make it worse (unverified: check `getBitNodeMultipliers` / the target's growth before concluding). Nothing in
the loop ever gave up on such a target, and spare XP weaken was capped at 25% of threads.

## Change (game/agent/daemon-lite.js, no imports, no Netscript-named identifiers)
1. `trackStuck`: a ranked target under 10% of max money for > 1 h is "stuck" (timers kept in memory, cleared on recovery).
2. `orderStarved`: only while starved (< 200 threads in total), stuck targets go last in the fill order, so already funded targets
   get the threads first (the existing starved logic then hacks them). If every target is stuck, behaviour is unchanged.
3. `spareXp`: starved with a stuck target ("escaping"): all threads left over after the fill go to XP weaken (was 25%).
   Hack XP is the way out: higher level unlocks more servers.
4. `stallFlags`: every 5 min a sample {hack, money}; flags (in `flags` of /data/daemon-lite-status.txt): hack gained < 5 levels in
   the last 3 h (needs a >= 3 h old sample, so none for 3 h after a start), or next ladder purchase > 6 h away at the last hour's
   gross income (sum of rises; needs >= 30 min of samples).
5. `__checkin` (game/agent/checkin-lib.txt) adds the status `flags` to `attention` while the bootstrap status is fresh.

## Not changed
Non-starved behaviour, purchase ladder, thresholds of the existing grow/hack plan.

## Tests (test/daemon-lite.js)
trackStuck (boundaries, recovery, empty/NaN), orderStarved (starved/not/none stuck/all stuck), spareXp (normal/escaping/zero cap/over
share), stallFlags (stall, healthy, short history, no samples, purchase far/near/affordable/no income/no goal/short data/spending),
checkin-lib wiring, daemon-lite import-free.

## Rollout / risk
Low: in-game only, starved bootstrap only. After merge the owner runs `bb push agent/daemon-lite.js agent/checkin-lib.txt` and
restarts daemon-lite (`kill agent/daemon-lite.js; run agent/daemon-lite.js`). Stuck timers and samples reset on restart.
Rollback: `bb push` the previous file. Open question: if the BN11 multipliers are the real cause, the flags will keep firing
and the owner decides (e.g. earlier home-RAM/server purchases).
