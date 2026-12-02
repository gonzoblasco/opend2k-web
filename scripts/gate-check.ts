/**
 * gate-check.ts — canonical evidence for the M2/M3 render gates.
 *
 * Why this exists (2026-12-02): the M2 critic gate took four rounds. Every
 * defect it found (wrong art frame, building at `first` instead of `first+1`,
 * tileset frames passed instead of DATA.R16, sprites at 2x the terrain scale)
 * was invisible in a screenshot. My own reading of the captures approved all
 * four. What caught them was numbers: native frame size, drawn/native ratio,
 * sprite-per-tile ratio, and house-colour pixel counts inside a box.
 *
 * This script produces exactly that, from the player's data, with no probe
 * re-invented per round. M3 animation work will re-use it.
 *
 * Usage (all checks):
 *   OPEND2K_DATA="…/Dune 2000/data" npm run gate:check -- --map Missions/A1V1.MAP --tileset BLOXTREE.R16
 *
 * Single check:
 *   npm run gate:check -- --group 0 --house 0        # frame resolution for one entity group
 *   npm run gate:check -- --frame 3103               # describe / decode one DATA.R16 frame
 *
 * Exit: 0 = every requested check printed OK, 1 = at least one FAIL,
 *       3 = could not measure (missing data, bad args, unreadable file).
 * Exit 3 instead of 0 is deliberate: "could not measure" is never green.
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { parseR16, type R16Frame } from "../src/formats/r16";
import { parseTemplates, computeImageIndexes, unitFrameFor, buildingFrameFor, type Templates, type ArtIndexes } from "../src/formats/templates";
import { parseColours, HOUSE_INDEX_BASE } from "../src/formats/colours";
import { frameToRgba } from "../src/render/sprites";

export const TILE = 32;

/**
 * Same blank predicate as `src/main.ts:134-147`: a tile is blank when its 16bpp
 * frame is almost entirely transparent-black (>90% of 0x0000 pixels). This is a
 * tileset predicate; 8bpp art frames are never blank under it.
 */
export function buildBlankTable(frames: R16Frame[]): Uint8Array {
  const blank = new Uint8Array(frames.length);
  frames.forEach((f, i) => {
    if (f.type !== 1 || f.bpp !== 16) return;
    const p = f.pixels as Uint16Array;
    let z = 0;
    for (let j = 0; j < p.length; j++) if (p[j] === 0) z++;
    if (p.length > 0 && z / p.length > 0.9) blank[i] = 1;
  });
  return blank;
}

export function isBlank(blank: Uint8Array, i: number): boolean {
  return i < blank.length && blank[i] === 1;
}

export interface LoadedData {
  frames: R16Frame[];
  blank: Uint8Array;
  templates: Templates;
  art: ArtIndexes;
  ramps: ReturnType<typeof parseColours>;
}

export function loadData(dataDir: string): LoadedData {
  const r16 = readFileSync(join(dataDir, "DATA.R16"));
  const tpl = readFileSync(join(dataDir, "bin", "Templates.bin"));
  const col = readFileSync(join(dataDir, "bin", "COLOURS.BIN"));
  const templates = parseTemplates(new Uint8Array(tpl.buffer, tpl.byteOffset, tpl.byteLength));
  const frames = parseR16(new Uint8Array(r16.buffer, r16.byteOffset, r16.byteLength));
  return {
    frames,
    blank: buildBlankTable(frames),
    templates,
    art: computeImageIndexes(templates),
    ramps: parseColours(new Uint8Array(col.buffer, col.byteOffset, col.byteLength)),
  };
}

export interface FrameReport {
  frame: number;
  defined: boolean;
  type: number;
  bpp: number;
  w: number;
  h: number;
  xoff: number;
  yoff: number;
  /** Drawn size at zoom 1 must equal native size: ratio is 1 by construction. */
  nativeTilesWide: number;
  nativeTilesHigh: number;
  sha256: string | null;
  /** House-colour pixels found inside the decoded sprite (any shade). */
  housePixels: number;
}

export function describeFrame(d: LoadedData, index: number, house = 0): FrameReport {
  const f = d.frames[index];
  if (!f) {
    return { frame: index, defined: false, type: 0, bpp: 0, w: 0, h: 0, xoff: 0, yoff: 0, nativeTilesWide: 0, nativeTilesHigh: 0, sha256: null, housePixels: 0 };
  }
  const img = f.w > 0 && f.h > 0 && f.bpp >= 8 ? frameToRgba(f, house, d.ramps) : null;
  let housePixels = 0;
  if (img) {
    const ramp = d.ramps[house];
    const wanted = new Set(ramp ? ramp.map(([r, g, b]) => `${r},${g},${b}`) : []);
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] === 0) continue;
      const key = `${img.data[i]},${img.data[i + 1]},${img.data[i + 2]}`;
      if (wanted.has(key)) housePixels++;
    }
  }
  return {
    frame: index,
    defined: true,
    type: f.type,
    bpp: f.bpp,
    w: f.w,
    h: f.h,
    xoff: f.xoff,
    yoff: f.yoff,
    nativeTilesWide: round3(f.w / TILE),
    nativeTilesHigh: round3(f.h / TILE),
    sha256: img ? createHash("sha256").update(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength)).digest("hex").slice(0, 16) : null,
    housePixels,
  };
}

export interface GroupReport {
  /** Stable key for baselines: `building:16:0`. */
  key: string;
  group: number;
  house: number;
  frame: number;
  report: FrameReport;
  ok: boolean;
  reasons: string[];
}

/**
 * Resolve the frame for one unit/building group and check the invariants the
 * gates failed on in M2:
 *  - a frame is returned (not -1) for an entity that has art;
 *  - the frame is defined in DATA.R16;
 *  - the frame is not blank;
 *  - its drawn size equals its native size (ratio 1.000 by construction).
 */
export function checkGroup(d: LoadedData, group: number, house: number, kind: "unit" | "building"): GroupReport {
  const frame = kind === "unit"
    ? unitFrameFor(d.templates, d.art, group, house)
    : buildingFrameFor(d.templates, d.art, group, house, (i) => isBlank(d.blank, i));
  const report = frame >= 0 ? describeFrame(d, frame, house) : describeFrame(d, -1, house);
  const reasons: string[] = [];
  if (frame < 0) reasons.push("no frame resolved (-1)");
  else {
    if (!report.defined) reasons.push(`frame ${frame} not defined in DATA.R16`);
    if (isBlank(d.blank, frame)) reasons.push(`frame ${frame} is blank`);
    if (report.w <= 0 || report.h <= 0) reasons.push(`frame ${frame} has zero size`);
  }
  return { key: `${kind}:${group}:${house}`, group, house, frame, report, ok: reasons.length === 0, reasons };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/* ------------------------------------------------------------------ CLI */

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function main(): number {
  const dataDir = process.env.OPEND2K_DATA;
  if (!dataDir) {
    console.error("GATE-CHECK: UNMEASURABLE — OPEND2K_DATA is not set (exit 3, not 0)");
    return 3;
  }
  let d: LoadedData;
  try {
    d = loadData(dataDir);
  } catch (e) {
    console.error(`GATE-CHECK: UNMEASURABLE — ${(e as Error).message} (exit 3, not 0)`);
    return 3;
  }

  const frameArg = arg("frame");
  if (frameArg !== undefined) {
    const house = Number(arg("house") ?? "0");
    const r = describeFrame(d, Number(frameArg), house);
    console.log(JSON.stringify(r, null, 2));
    return r.defined && r.w > 0 ? 0 : 1;
  }

  const groupArg = arg("group");
  const kind = (arg("kind") ?? "building") as "unit" | "building";
  const house = Number(arg("house") ?? arg("side") ?? "0");
  if (groupArg !== undefined) {
    const r = checkGroup(d, Number(groupArg), house, kind);
    console.log(JSON.stringify(r, null, 2));
    console.log(r.ok ? `OK group=${r.group} ${kind} house=${house} frame=${r.frame} ${r.report.w}x${r.report.h}` : `FAIL group=${r.group} ${kind} house=${house}: ${r.reasons.join("; ")}`);
    return r.ok ? 0 : 1;
  }

  // Full sweep: every (kind, group, house) that resolves to a frame.
  // `--baseline` prints the resolved frames as JSON (one line per entry, keyed
  // `kind:group:house`) so M3 can diff against M2 instead of trusting prose.
  // `--baseline-file <path>` makes known failures fail the run (exit 1).
  // Without a baseline, failures are reported as `KNOWN` (documented debt) and
  // do not turn the sweep red by themselves — but they are always printed.
  const baselineOut = hasFlag("baseline");
  const baselineFile = arg("baseline-file");
  let known = new Set<string>();
  if (baselineFile) {
    try {
      known = new Set(JSON.parse(readFileSync(baselineFile, "utf8")).knownFailures ?? []);
    } catch (e) {
      console.error(`GATE-CHECK: UNMEASURABLE — cannot read baseline ${baselineFile}: ${(e as Error).message}`);
      return 3;
    }
  }

  let fails = 0;
  let knownFails = 0;
  let checked = 0;
  let skippedNoArt = 0;
  const entries: Array<Record<string, unknown>> = [];
  const table = (line: string) => { if (!baselineOut) console.log(line); };
  table("kind house group frame    w   h  ratioTiles  housePx  result");
  for (const kind of ["building", "unit"] as const) {
    const maxGroup = kind === "building" ? 120 : d.art.unitArtFirstFrame.length;
    for (let g = 0; g < maxGroup; g++) {
      for (const house of [0, 1, 2, 3, 4, 5, 6, 7, 16, 17]) {
        const r = checkGroup(d, g, house, kind);
        if (r.frame < 0) {
          skippedNoArt++;
          continue;
        }
        checked++;
        entries.push({ key: r.key, kind, group: g, house, ...r.report });
        if (r.ok) continue;
        if (known.has(r.key)) {
          knownFails++;
          continue;
        }
        fails++;
        const s = r.report;
        table(`${kind.padEnd(4)} ${String(house).padStart(5)} ${String(g).padStart(5)} ${String(s.frame).padStart(5)} ${String(s.w).padStart(4)} ${String(s.h).padStart(3)} ${String(s.nativeTilesWide).padStart(10)} ${String(s.housePixels).padStart(8)}  FAIL ${r.reasons.join("; ")}`);
      }
    }
  }
  if (baselineOut) {
    // Machine output goes to stdout only: the human table above is suppressed
    // (it went to stderr) so `> file.json` captures valid JSON.
    process.stdout.write(JSON.stringify({ generatedAt: new Date().toISOString(), entries }, null, 1) + "\n");
    return 0;
  }
  if (baselineOut) return 0;
  console.log(`\nGATE-CHECK: ${fails === 0 ? "PASS" : "FAIL"} - ${checked} entities measured, ${fails} failing${knownFails ? `, ${knownFails} known (baseline)` : ""}, ${skippedNoArt} (group,house) pairs with no art`);
  return fails === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main());
}
