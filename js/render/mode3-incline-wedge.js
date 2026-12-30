/**
 * Mode 3 Renderer: 3A Inclined Plane & 3B Splitting Wedge
 * ZERO roundRect() calls.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=35';
import { evaluateInclineAt, evaluateWedgeAt } from '../core/physics-incline-wedge.js?v=35';
import { renderInclineWedgeLab3D } from './pbr-lab-engine.js?v=35';

export function renderMode3InclineWedge(ctx, rect, state, cam, { isDark = true, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const isWedge = state.activeMode === 'wedge' || state.mode3SubView === '3B';
  const ev = isWedge
    ? evaluateWedgeAt(state.progress3 ?? 0.35, state)
    : evaluateInclineAt(state.progress3 ?? 0.35, {
        loadMassKg: state.inclineMassKg,
        inclineDeg: state.inclineDeg,
        rampLengthM: state.rampLengthM,
        pullMode: state.inclinePullMode,
        pullAngleDeg: state.inclinePullAngleDeg,
        muS: state.inclineMuS,
        muK: state.inclineMuK,
        g: state.g
      });
  const sol = ev.solution;

  const res3d = renderInclineWedgeLab3D(ctx, rect, ev, state, cam, isDark, isWedge);
  if (!res3d.rendered) return { fellBack: true };

  drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
  const q = [];
  for (const fl of res3d.fbdLabels) {
    q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11.5, weight: '700', palette: pal }) });
  }
  flushCleanLabels(ctx, q, { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 30, maxY: rect.y + rect.h - 12 }, { isDark, dropSecondary: compact, palette: pal });

  const isNarrow = compact || rect.w < 430;
  let tele = '';
  if (isWedge) {
    tele = isNarrow
      ? `ลิ่ม • IMA=${sol.ima.toFixed(2)} • η=${sol.efficiencyPct.toFixed(0)}%`
      : `ลิ่มผ่าแยก  •  IMA = ${sol.ima.toFixed(2)}  •  E = ${Number.isFinite(sol.effortMoveN) ? sol.effortMoveN.toFixed(0) + ' N' : 'ล็อกตัวเชิงกล'}  •  ${sol.isSelfLocking ? 'ล็อกตัวเอง' : 'เด้งกลับได้'}  •  η = ${sol.efficiencyPct.toFixed(1)}%`;
  } else {
    const locked = Boolean(sol.selfLocking || !Number.isFinite(sol.effortMoveN));
    tele = locked
      ? (isNarrow ? `θ=${sol.thetaDeg}° • ล็อกตัวเชิงกล` : `พื้นเอียง ${sol.thetaDeg}°  •  ล็อกตัวเชิงกล (ดันไม่ขึ้นด้วยมุมแรงนี้)`)
      : (isNarrow
        ? `θ=${sol.thetaDeg}° • E=${sol.effortMoveN.toFixed(0)} N • η=${sol.efficiencyPct.toFixed(0)}%`
        : `พื้นเอียง ${sol.thetaDeg}°  •  IMA = ${sol.ima.toFixed(2)}  •  E_move = ${sol.effortMoveN.toFixed(1)} N  •  ${sol.willSlideBack ? 'ปล่อยแล้วไหลกลับ' : 'ไม่ไหลกลับ'}  •  η = ${sol.efficiencyPct.toFixed(1)}%`);
  }
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: tPal.ek, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));
  return { fellBack: false };
}
