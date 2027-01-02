/**
 * Mode 2 Renderer: Pulley Systems (All 6 Subtypes)
 * ZERO roundRect() calls.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=13';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=13';
import { makeCanvasMathOpts } from '../core/math-render.js?v=49';
import { computePulleyRigGeometry } from '../core/physics-pulley.js?v=49';
import { renderPulleyLab3D } from './pbr-lab-engine.js?v=49';

export function renderMode2Pulley(ctx, rect, state, cam, { isDark = true, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const rig = computePulleyRigGeometry({
    subtype: state.pulleyType,
    count: state.strandCount,
    angleDeg: state.pulleyAngleDeg,
    loadMassKg: state.pulleyLoadMassKg,
    pulleyMassKg: state.pulleyMassKg,
    mu: state.pulleyMuAxle,
    g: state.g
  }, state.progress2 ?? 0.30);
  const sol = rig.sol;

  const res3d = renderPulleyLab3D(ctx, rect, rig, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };

  drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
  const q = [];
  for (const fl of res3d.fbdLabels) {
    q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11.5, weight: '700', palette: pal }) });
  }
  if (!state.showFBD && res3d.anchors.load) {
    q.push({ text: `W = ${sol.loadN.toFixed(0)} N`, sx: res3d.anchors.load.sx, sy: res3d.anchors.load.sy + 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: tPal.mg, fontSize: 10.5, palette: pal }) });
  }
  flushCleanLabels(ctx, q, { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 30, maxY: rect.y + rect.h - 12 }, { isDark, dropSecondary: compact, palette: pal });

  const isNarrow = compact || rect.w < 430;
  const labelMap = {
    fixed: 'ตายตัว', movable: 'เคลื่อนที่', system1: `ระบบ 1 (n=${sol.count})`,
    system2: `รอกพวง ${sol.count} เส้น`, system3: `ระบบ 3 (n=${sol.count})`, weston: 'Weston'
  };
  const label = labelMap[sol.subtype] || sol.subtype;
  const tele = isNarrow
    ? `${label} • E=${sol.effortN.toFixed(0)} N • η=${sol.efficiencyPct.toFixed(0)}%`
    : `${label}  •  IMA = ${sol.ima.toFixed(2)}  •  E = ${sol.effortN.toFixed(1)} N  •  η = ${sol.efficiencyPct.toFixed(1)}%`;
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: tPal.ek, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));
  return { fellBack: false };
}
