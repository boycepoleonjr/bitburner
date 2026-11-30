# daemon-lite: hack before grow when not short of threads (2026-11-30)

Follow-up to `docs/specs/bootstrap-stall.md`. Owner approved the fix on 2026-11-30.

## Problem (live, BN11, 2026-11-30)
After the bootstrap bought FTPCrack.exe and rooted six more servers, daemon-lite had 229 worker threads. `starved` is
`all0 < 200`, so it flipped to the not-starved branch. For a target at 90% or more of max money and near minimum security the
plan is "hack 40%, grow 1.7x back". In the not-starved branch the loop launched weaken, then grow, then hack
(`launch(T,"weaken"); launch(T,"grow"); launch(T,"hack")`). Phantasy (6M of 6M, security 7 = min 7, hack chance 1.0), 229 threads,
nothing in flight:

| Step | Wanted | Launched | Free threads left |
|---|---|---|---|
| weaken | 18 | 18 | 211 |
| grow | 211 | 211 | 0 |
| hack | 17 | 0 | 0 |

Grow in flight kept every thread busy for its 85 s, so every later pass saw `cap 0`. Result: no hack thread ever ran, money
stayed at $11,390 for 26 minutes (hack level 215 -> 216, income zero), and the bootstrap could not afford the next ladder step.
The starved branch already launches hack before grow; the not-starved branch did not. The order is older than #71.

## Change (game/agent/daemon-lite.js, no imports, no Netscript-named identifiers)
- New pure `planTarget({starved, total, inf, sec, min, G, H})` returns the scaled `G`, `H`, `Wd` (the same arithmetic as before,
  moved out of the loop unchanged) and `launches`: `weaken`, then `hack`, then `grow`, in every mode.
- The loop applies `plan.launches` in order. When no hack is wanted (`H = 0`, e.g. the target is below 90% money) the hack
  request is empty and the launches are the same as before.
- Not changed: target ranking, the starved branch, thresholds, the purchase ladder, stuck-target handling (#71), XP spare.

## Why hack first is safe
A hack that steals 40% is regrown by the next passes: below 90% money only grow is wanted, and the in-flight accounting
(`H - inf.hack`, `G - inf.grow`) is per kind. With few spare threads grow takes longer, so hacks come less often, but income is
never zero. With plenty of threads (more than G + H + weaken) the three launches all fit and nothing changes.

## Tests (test/daemon-lite.js)
- The live numbers: old order launches weaken 18, grow 211, hack 0; the new order launches weaken 18, hack 17, grow 194, no
  thread lost.
- A grid of 2,880 inputs (starved or not, 1 to 5,000 threads, G, H, security gap, in flight or not): `G`, `H`, `Wd` equal the old
  formulas, the set of requests is equal, and the order is identical in starved mode.
- Hack always gets `min(H, threads left after weaken)`; H = 0 behaves as before; plenty of threads launches everything; the second
  pass subtracts in-flight threads; starved mode still weaken, hack, grow; `main()` applies the plan in order.

## Rollout / risk
Low: bootstrap only (`daemon-lite`), a launch-order change. After merge and the Railway deploy:
`bb push agent/daemon-lite.js`, restart daemon-lite (`kill agent/daemon-lite.js; run agent/daemon-lite.js`). Rollback: `bb push` the
previous file. Check afterwards: `data/daemon-lite-status.txt` shows a target at about 100% with `H > 0`, hack threads exist, player
money rises. Ledger F-012.
