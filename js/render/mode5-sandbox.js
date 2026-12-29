/**
 * Mode 5 Renderer: Compound Machine Builder (Sandbox 3D + Telemetry)
 * ZERO roundRect() calls.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=27';
import { solveCompoundChain, computeCompoundBenchLayout } from '../core/physics-compound.js?v=27';
import { renderSandboxLab3D } from './pbr-lab-engine.js?v=27';

export function renderMode5Sandbox(ctx, rect, state, cam, { isDark = true, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const stages = state.sandboxStages || [];
  const chainRes = solveCompoundChain({
    loadN: state.sandboxLoadN ?? 1200,
    stages,
    outputDisplacementM: state.sandboxDispM ?? 0.5,
    g: state.g
  });
  const layout = computeCompoundBenchLayout(stages, chainRes, state.sandboxProgress ?? 0.35);

  const res3d = renderSandboxLab3D(ctx, rect, layout, chainRes, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };

  drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
  const q = [];
  for (const fl of res3d.fbdLabels) {
    q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11.5, weight: '700', palette: pal }) });
  }
  for (const sl of (res3d.anchors.stageLabels || [])) {
    if (!sl.pt) continue;
    q.push({ text: sl.text, sx: sl.pt.sx, sy: sl.pt.sy - 6, priority: 2, opts: makeCanvasMathOpts({ isDark, tier: 'secondary', fontSize: 10.5, weight: '600', palette: pal }) });
  }
  flushCleanLabels(ctx, q, { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 30, maxY: rect.y + rect.h - 12 }, { isDark, dropSecondary: compact, palette: pal });

  const isNarrow = compact || rect.w < 430;
  const effStr = !chainRes.allConnected ? 'ข้อต่อหลุด' : (Number.isFinite(chainRes.effortTotalN) ? `${chainRes.effortTotalN.toFixed(1)} N` : 'ล็อก');
  const tele = isNarrow
    ? `Sandbox • IMA=${chainRes.imaTotal.toFixed(1)} • η=${chainRes.efficiencyTotalPct.toFixed(0)}%`
    : `Sandbox (${stages.length} ขั้น)  •  IMA รวม = ${chainRes.imaTotal.toFixed(2)}  •  E = ${effStr}  •  η รวม = ${chainRes.efficiencyTotalPct.toFixed(1)}%`;
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: tPal.ek, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));
  return { fellBack: false };
}
