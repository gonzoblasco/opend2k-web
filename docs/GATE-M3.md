# M3 — how to verify before the gate asks

Written 2026-12-02, after the M2 Critic gate took **four rounds**. Every defect it
found was invisible in a screenshot: a tank drawn with the soldier's frame, the
Construction Yard missing (buildings drawn at `first` instead of `first+1`),
`drawScene` receiving the tileset frames instead of `DATA.R16` (no building at
all), and sprites drawn at twice the terrain scale.

My own reading of the captures approved all four. What caught them was numbers.

> **Rule, learned the hard way:** when the criterion is "it looks right", do not
> look. Measure a number derived from the expected art and compare it to a
> measured reference (native frame size, 32-px tile, house-colour pixel count).

---

## The one command

```sh
export OPEND2K_DATA="…/Dune 2000/data"
npm run gate:check -- --baseline-file gate/baseline-m2.json
```

Exit `0` = every resolved frame is defined, non-blank and has a real size (the 20
pairs listed in `gate/baseline-m2.json` are documented debt). Exit `1` = a
regression. Exit `3` = **could not measure** (missing data) — never treat it as a
pass.

Useful modes:

| Command | What it gives |
|---|---|
| `npm run gate:check -- --group 5 --kind building` | one entity: frame, native size, sprite/tile ratio, house pixels |
| `npm run gate:check -- --frame 3103 --house 0` | one DATA.R16 frame described + decoded (sha256 of the RGBA) |
| `npm run gate:check -- --baseline > /tmp/m3.json` | JSON of every resolved frame — diff M3 against M2 |
| `npm run gate:check -- --baseline-file gate/baseline-m2.json` | regression gate (green today) |

## What to measure per M3 feature

### Animations (walk / attack / build)

The M2 defect (F1) was **cumulative offsets vs index tables**:
`unit: index += animFrames[art] * dirFrames[art]`, `building: index += dirs*2+1`.
A wrong base draws *a* sprite, so the gate must pin:

1. `unitArtAnimationFrames[art]` and `unitArtDirectionFrames[art]` for the art you
   touch are ≥ 1 (a 0 frame count silently collapses the base for every later art).
2. The first frame of the animation is `unitArtFirstFrame[art] + anim*dirs + dir`;
   assert it is defined and non-blank **for every (anim, dir) you draw**, not just
   frame 0.
3. The animation actually advances: hash two states N ticks apart and expect them
   to differ *only* if the tick is documented to change (see ADR-0002 — a hash
   change is a version bump, not a free pass).
4. `directionFrames[dir]` is read from the template, not hard-coded to 8.

### `.MIS` house assignment

Today `house = side & 7` ("M3 debt #2"). When `.MIS` lands, the gate must assert
the house of at least one campaign building **equals the `.MIS` value**, from the
parsed file — not from the side. Otherwise "the building is coloured" passes with
the wrong colour, exactly like the 2x scale passed visually in M2.

### Spice layer

`splitLayers` computes it; the renderer ignores it. The gate: pick a map with
spice, count pixels of the spice palette range inside the viewport and require
`> 0` **and** an exact tile count equal to the number of `special > 0` cells on
screen. A layer that is computed and never drawn must not pass.

### Camera clamp vs centring (F6)

`main.ts` clamps **after** centring; on a map smaller than the viewport the
initial camera snaps to the edge. The gate: load a map whose pixel size is below
640×480, and assert the centred camera equals `max(0, min(clamp, centred))` —
i.e. that the clamp wins, not that the building happens to be visible.

---

## Baseline discipline

`gate/baseline-m2.json#knownFailures` (20 entries) is the debt list: building
groups 16 and 17 resolve `first+1` to a **type-0 (zero-size)** frame in DATA.R16
for every house. They must either get a fallback that lands on a real frame or be
declared "no art for this group" — **the list may shrink, never grow**. Add one
entry and you have hidden a bug behind a baseline; the M2 lesson is that the
baseline is the gate's memory, not its excuse.

Regenerate the baseline **only** with a commit message that says what changed and
why. Never to make a red run green.

---

## Where the evidence goes

The Critic gate (`agents/kanam-critic/docs/GATE-RUNBOOK.md`) requires commands,
not prose: `npm run gate:check -- --baseline-file …` + the raw exit code, plus
`tsc`, `vitest` and the hash parity check. Paste them; an unverified claim of
"measured" is the same failure as an unverified screenshot.
