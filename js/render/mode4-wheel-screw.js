/**
 * Mode 4 Renderer: 4A Wheel & Axle & 4B Acme Screw Jack
 * ZERO roundRect() calls.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=13';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=13';
import { makeCanvasMathOpts } from '../core/math-render.js?v=42';
import { evaluateWheelAxleAt, evaluateScrewJackAt } from '../core/physics-wheel-screw.js?v=42';
import { renderWheelScrewLab3D } from './pbr-lab-engine.js?v=42';

export function renderMode4WheelScrew(ctx, rect, state, cam, { isDark = true, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const isScrew = state.activeMode === 'screw' || state.mode4SubView === '4B';
  const ev = isScrew
    ? evaluateScrewJackAt(state.progress4 ?? 0.35, state)
    : evaluateWheelAxleAt(state.progress4 ?? 0.35, state);
  const sol = ev.solution;

  const res3d = renderWheelScrewLab3D(ctx, rect, ev, state, cam, isDark, isScrew);
  if (!res3d.rendered) return { fellBack: true };

  drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
  const q = [];
  for (const fl of res3d.fbdLabels) {
    q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11.5, weight: '700', palette: pal }) });
  }
  flushCleanLabels(ctx, q, { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 30, maxY: rect.y + rect.h - 12 }, { isDark, dropSecondary: compact, palette: pal });

  const isNarrow = compact || rect.w < 430;
  let tele = '';
  if (isScrew) {
    tele = isNarrow
      ? `สกรู • ${sol.isSelfLocking ? 'ล็อกตัวเอง' : 'ไหลรูดได้'} • η=${sol.efficiencyPct.toFixed(0)}%`
      : `สกรูแม่แรง  •  IMA = ${sol.ima.toFixed(0)}  •  λ=${sol.lambdaDeg.toFixed(1)}°, φs=${sol.phiSDeg.toFixed(1)}°  •  ${sol.isSelfLocking ? 'ล็อกตัวเอง' : 'ไหลรูดได้'}  •  η = ${sol.efficiencyPct.toFixed(1)}%`;
  } else {
    tele = isNarrow
      ? `ล้อเพลา • IMA=${sol.ima.toFixed(2)} • η=${sol.efficiencyPct.toFixed(0)}%`
      : `ล้อและเพลา  •  IMA = ${sol.ima.toFixed(2)}  •  E = ${sol.effortN.toFixed(1)} N  •  η = ${sol.efficiencyPct.toFixed(1)}%`;
  }
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: tPal.ek, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));
  return { fellBack: false };
}
