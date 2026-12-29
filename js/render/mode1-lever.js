/**
 * Mode 1 Renderer: Lever & Torque (Knife-Edge Class 1 / Pinned Clevis Hinge Class 2 & 3)
 * ZERO roundRect() calls.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=27';
import { evaluateLeverAt } from '../core/physics-lever.js?v=27';
import { renderLeverLab3D } from './pbr-lab-engine.js?v=27';

export function renderMode1Lever(ctx, rect, state, cam, { isDark = true, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const ev = evaluateLeverAt(state.progress1 ?? 0.35, state);
  const sol = ev.solution;

  const res3d = renderLeverLab3D(ctx, rect, ev, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };

  drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
  const q = [];
  for (const fl of res3d.fbdLabels) {
    q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11.5, weight: '700', palette: pal }) });
  }
  if (res3d.anchors.fulcrum) {
    const supLabel = sol.supportType === 'pinned-clevis' ? `บานพับ F (${sol.fulcrumX.toFixed(1)} m)` : `F (${sol.fulcrumX.toFixed(1)} m)`;
    const fAlign = res3d.anchors.fulcrumAlign || 'center';
    const isRightEdge = sol.fulcrumX > sol.lengthM - 0.85;
    let fOffX = 0;
    let fOffY = res3d.anchors.fulcrumAbove ? -6 : 8;
    let effAlign = fAlign;
    if (state.showFBD) {
      // Shift fulcrum label laterally clear of the vertical purple reaction vector R shaft (Classes 1, 2, 3)
      effAlign = isRightEdge ? 'right' : 'left';
      fOffX = isRightEdge ? -20 : 20;
      fOffY = res3d.anchors.fulcrumAbove ? -12 : 14;
    }
    q.push({ text: supLabel, sx: res3d.anchors.fulcrum.sx + fOffX, sy: res3d.anchors.fulcrum.sy + fOffY, priority: 2, opts: makeCanvasMathOpts({ isDark, align: effAlign, color: tPal.ink, fontSize: 10.5, weight: '600', palette: pal }) });
  }
  flushCleanLabels(ctx, q, { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 30, maxY: rect.y + rect.h - 12 }, { isDark, dropSecondary: compact, palette: pal });

  const isNarrow = compact || rect.w < 430;
  const tele = isNarrow
    ? `อันดับ ${sol.leverClass} • IMA=${sol.ima.toFixed(2)} • η=${sol.efficiencyPct.toFixed(0)}%`
    : `คานอันดับ ${sol.leverClass} (${sol.supportType === 'pinned-clevis' ? 'สลักบานพับเพลา' : 'คมมีด'})  •  IMA = ${sol.ima.toFixed(2)}  •  E = ${sol.effortN.toFixed(1)} N  •  η = ${sol.efficiencyPct.toFixed(1)}%`;
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: tPal.ek, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));
  return { fellBack: false };
}
