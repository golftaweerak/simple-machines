/**
 * 5 Live Analytical Charts Panel for Simple Machines 3D Lab
 * Pure Canvas 2D — ZERO roundRect() calls.
 */

import { sampleLeverCurve, solveLever } from '../core/physics-lever.js?v=50';
import { samplePulleyEfficiencyCurve } from '../core/physics-pulley.js?v=50';
import { sampleInclineWedgeCurve } from '../core/physics-incline-wedge.js?v=50';
import { sampleWheelScrewCurve } from '../core/physics-wheel-screw.js?v=50';
import { renderWorkBarsOnCanvas } from './mini-chart.js?v=50';
import { tokenizeCanvasMath, drawSmMathTokens } from '../core/math-render.js?v=50';
import { prepChartCanvas, getChartPalette, drawChartFrame, drawSeriesCurve } from '../../share/physics-charts-core.js?v=13';

export function renderLiveCharts(state = {}, isDark = true) {
  const pal = getChartPalette(isDark);

  const effMode = state.activeMode === 'charts' && state.chartsParamGroup ? state.chartsParamGroup : state.activeMode;
  // 1) Win • Wout • Wloss balance bar chart
  const p1 = prepChartCanvas('smChartWorkBalance', 260, 170);
  if (p1) renderWorkBarsOnCanvas(p1.ctx, p1.w, p1.h, { ...state, activeMode: effMode }, isDark);

  // 2) Lever effort E vs fulcrum position xF
  const p2 = prepChartCanvas('smChartLever', 260, 170);
  if (p2) {
    const s = sampleLeverCurve(state, 42);
    const cur = solveLever(state);
    const maxE = Math.max(100, ...s.points.map((pt) => pt.effortN)) * 1.14;
    const frame = drawChartFrame(p2.ctx, p2.w, p2.h, {
      xMin: 0, xMax: 4.0, yMin: 0, yMax: maxE,
      xLabel: '', yLabel: 'E (N)', pal
    });
    drawSmMathTokens(p2.ctx, tokenizeCanvasMath('ตำแหน่งจุดหมุน xF (m)'), frame.pad.l + frame.pw, p2.h - 8, pal.muted, 10, '600', 'Sarabun, Kanit, sans-serif', 'right', null);
    const pts = s.points.map((pt) => ({ x: pt.x, y: pt.effortN }));
    drawSeriesCurve(p2.ctx, frame, pts, {
      color: pal.f,
      markerPt: Number.isFinite(cur.effortN) && cur.effortN <= maxE ? { x: cur.fulcrumX, y: cur.effortN } : null
    });
  }

  // 3) Pulley IMA vs Efficiency bars
  const p3 = prepChartCanvas('smChartPulley', 260, 170);
  if (p3) {
    const { ctx, w, h } = p3;
    const s = samplePulleyEfficiencyCurve({
      loadMassKg: state.pulleyLoadMassKg, pulleyMassKg: state.pulleyMassKg, muAxle: state.pulleyMuAxle, g: state.g
    });
    const pad = { l: 44, r: 16, t: 24, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    // Horizontal gridlines & numeric Y ticks (0%, 50%, 100%)
    [0, 0.5, 1].forEach((frac) => {
      const gy = h - pad.b - frac * ph;
      ctx.strokeStyle = pal.grid || 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.font = '500 9.5px Sarabun, Kanit, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(frac * 100)}%`, pad.l - 5, gy);
    });
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, h - pad.b); ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();

    const slotW = pw / s.points.length;
    const bw = Math.max(18, slotW * 0.56);
    s.points.forEach((pt, i) => {
      const bx = pad.l + i * slotW + (slotW - bw) * 0.5;
      const bh = (pt.efficiencyPct / 100) * ph;
      ctx.fillStyle = pal.ep;
      ctx.fillRect(bx, h - pad.b - bh, bw, bh);
      ctx.fillStyle = pal.ink;
      ctx.font = '600 9.5px Sarabun, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${pt.efficiencyPct.toFixed(0)}%`, bx + bw * 0.5, h - pad.b - bh - 3);
      ctx.textBaseline = 'top';
      ctx.fillText(pt.label, bx + bw * 0.5, h - pad.b + 5);
    });
    ctx.fillStyle = pal.muted;
    ctx.font = '600 10px Sarabun, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('ประสิทธิภาพ η (%)', pad.l, 4);
  }

  // 4) Incline / Wedge efficiency vs angle
  const p4 = prepChartCanvas('smChartInclineWedge', 260, 170);
  if (p4) {
    const sub = state.activeMode === 'wedge' ? '3B' : '3A';
    const s = sampleInclineWedgeCurve(sub, state, 36);
    const xMin = s.points[0]?.x ?? 8;
    const xMax = s.points[s.points.length - 1]?.x ?? 60;
    const frame = drawChartFrame(p4.ctx, p4.w, p4.h, {
      xMin, xMax, yMin: 0, yMax: 105,
      xLabel: sub === '3B' ? 'มุมยอดลิ่ม α (°)' : 'มุมพื้นเอียง θ (°)',
      yLabel: 'η (%)', pal
    });
    const pts = s.points.map((pt) => ({ x: pt.x, y: pt.efficiencyPct }));
    const curPt = pts.reduce((best, pt) => Math.abs(pt.x - s.curX) < Math.abs(best.x - s.curX) ? pt : best, pts[0]);
    drawSeriesCurve(p4.ctx, frame, pts, { color: pal.es, markerPt: curPt });
  }

  // 5) Screw Jack self-locking threshold (η vs μ)
  const p5 = prepChartCanvas('smChartScrewLock', 260, 170);
  if (p5) {
    const s = sampleWheelScrewCurve(state, 36);
    const frame = drawChartFrame(p5.ctx, p5.w, p5.h, {
      xMin: 0, xMax: 0.45, yMin: 0, yMax: 105,
      xLabel: 'สัมประสิทธิ์ความเสียดทาน μ', yLabel: 'η (%)', pal
    });
    // 50% self-locking threshold dashed line
    const y50 = frame.toY(50);
    p5.ctx.save();
    p5.ctx.strokeStyle = pal.ep;
    p5.ctx.setLineDash([5, 4]);
    p5.ctx.lineWidth = 1.3;
    p5.ctx.beginPath();
    p5.ctx.moveTo(frame.pad.l, y50);
    p5.ctx.lineTo(p5.w - frame.pad.r, y50);
    p5.ctx.stroke();
    p5.ctx.restore();

    // Critical μ = tan(λ) vertical line
    if (s.critMu <= 0.45) {
      const xc = frame.toX(s.critMu);
      p5.ctx.save();
      p5.ctx.strokeStyle = pal.mg;
      p5.ctx.setLineDash([4, 3]);
      p5.ctx.beginPath();
      p5.ctx.moveTo(xc, frame.pad.t);
      p5.ctx.lineTo(xc, frame.pad.t + frame.ph);
      p5.ctx.stroke();
      p5.ctx.restore();
    }

    const pts = s.points.map((pt) => ({ x: pt.mu, y: pt.efficiencyPct }));
    const curPt = pts.reduce((best, pt) => Math.abs(pt.x - s.curMu) < Math.abs(best.x - s.curMu) ? pt : best, pts[0]);
    drawSeriesCurve(p5.ctx, frame, pts, { color: pal.n, markerPt: curPt });
  }
}
