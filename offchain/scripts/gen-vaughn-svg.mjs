import opentype from "opentype.js";
import { readFileSync, writeFileSync } from "node:fs";
const OTF = "/Users/macbook/Workspace/Companies/AWE/awe-platform/apps/web/public/fonts/general-sans-semibold.otf";
const font = opentype.parse(readFileSync(OTF).buffer);
const p = font.getPath("Vaughn", 0, 0, 1000);
const bb = p.getBoundingBox();
// Normalise: shift so the glyph box starts at (0,0) — buildLetterFrames assumes
// a viewBox anchored at the origin (it applies translate(0 H) scale(s,-s)).
const dx = -bb.x1, dy = -bb.y1;
for (const c of p.commands) {
  if (c.x !== undefined) { c.x += dx; c.y += dy; }
  if (c.x1 !== undefined) { c.x1 += dx; c.y1 += dy; }
  if (c.x2 !== undefined) { c.x2 += dx; c.y2 += dy; }
}
const d = p.toPathData(2);
const w = bb.x2 - bb.x1, h = bb.y2 - bb.y1;
writeFileSync("scripts/vaughn-path.json", JSON.stringify({ d, viewBox: `0 0 ${w.toFixed(2)} ${h.toFixed(2)}`, w, h }));
console.log("OK viewBox: 0 0", w.toFixed(1), h.toFixed(1), "| dlen", d.length);
