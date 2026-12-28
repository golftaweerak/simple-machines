/**
 * Live Expandable Mini-Chart Card (#smMiniChartCard)
 * Shows live Win • Wout • Wloss bar comparison + IMA / AMA / η (%)
 * Pure Canvas 2D — ZERO roundRect() calls.
 */

import { solveLever, sampleLeverCurve } from '../core/physics-lever.js?v=22';
import { solvePulley, samplePulleyEfficiencyCurve } from '../core/physics-pulley.js?v=22';
import { solveInclinedPlane, solveWedge, sampleInclineWedgeCurve } from '../core/physics-incline-wedge.js?v=22';
import { solveWheelAxle, solveScrewJack, sampleWheelScrewCurve } from '../core/physics-wheel-screw.js?v=22';
import { solveCompoundChain } from '../core/physics-compound.js?v=22';
import { tokenizeCanvasMath, drawSmMathTokens } from '../core/math-render.js?v=22';
import { prepChartCanvas, getChartPalette } from '../../share/physics-charts-core.js?v=10';

const PULLEY_SUBTYPE_TH = {
  fixed: 'รอกเดี่ยวตายตัว',
  movable: 'รอกเดี่ยวเคลื่อนที่',
  system1: 'รอกพวงระบบที่ 1',
  system2: 'รอกพวงระบบที่ 2',
  system3: 'รอกพวงระบบที่ 3',
  weston: 'รอกต่างรัศมี Weston'
};

export function computeWorkSnapshot(state = {}) {
  const mode = state.activeMode || 'lever';
  let sol;
  let title = 'สมดุลงาน: คาน';

  if (mode === 'sandbox') {
    const c = solveCompoundChain({ loadN: state.sandboxLoadN ?? 1200, stages: state.sandboxStages, outputDisplacementM: state.sandboxDispM ?? 0.5, g: state.g });
    return {
      title: `Sandbox (${(state.sandboxStages || []).length} ขั้น)`,
      wIn: Number.isFinite(c.workInTotalJ) ? c.workInTotalJ : 0,
      wOut: Number.isFinite(c.workOutTotalJ) ? c.workOutTotalJ : 0,
      wLoss: Number.isFinite(c.workLossTotalJ) ? c.workLossTotalJ : 0,
      ima: c.imaTotal,
      ama: c.amaTotal,
      eff: c.efficiencyTotalPct
    };
  }
  if (mode === 'lever' || mode === 'mode1') {
    sol = solveLever(state);
    title = `คานอันดับ ${sol.leverClass}`;
  } else if (mode === 'pulley' || mode === 'mode2') {
    sol = solvePulley({
      subtype: state.pulleyType,
      count: state.strandCount,
      angleDeg: state.pulleyAngleDeg,
      loadMassKg: state.pulleyLoadMassKg,
      pulleyMassKg: state.pulleyMassKg,
      mu: state.pulleyMuAxle,
      g: state.g
    });
    title = PULLEY_SUBTYPE_TH[sol.subtype] || 'ระบบรอก';
  } else if (mode === 'inclined' || (mode === 'mode3' && state.mode3SubView !== '3B')) {
    sol = solveInclinedPlane({
      loadMassKg: state.inclineMassKg,
      inclineDeg: state.inclineDeg,
      rampLengthM: state.rampLengthM,
      pullMode: state.inclinePullMode,
      pullAngleDeg: state.inclinePullAngleDeg,
      muS: state.inclineMuS,
      muK: state.inclineMuK,
      g: state.g
    });
    title = 'พื้นเอียง';
  } else if (mode === 'wedge' || mode === 'mode3') {
    sol = solveWedge(state);
    title = 'ลิ่มผ่าแยก';
  } else if (mode === 'screw' || (mode === 'mode4' && state.mode4SubView === '4B')) {
    sol = solveScrewJack(state);
    title = sol.isSelfLocking ? 'สกรู (ล็อกตัวเอง)' : 'สกรู (ไหลรูดได้)';
  } else {
    sol = solveWheelAxle(state);
    title = 'ล้อและเพลา';
  }

  return {
    title,
    wIn: Number.isFinite(sol.workInJ) ? sol.workInJ : 0,
    wOut: Number.isFinite(sol.workOutJ) ? sol.workOutJ : 0,
    wLoss: Number.isFinite(sol.workLossJ) ? sol.workLossJ : 0,
    ima: sol.ima,
    ama: sol.ama,
    eff: sol.efficiencyPct
  };
}

export function renderWorkBarsOnCanvas(ctx, w, h, state = {}, isDark = true) {
  const c = getChartPalette(isDark);
  const snap = computeWorkSnapshot(state);

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const compact = w < 300 || h < 160;
  const padL = compact ? 12 : 20;
  const padR = compact ? 12 : 20;
  const padT = compact ? 30 : 36;
  const padB = compact ? 24 : 28;
  const pw = Math.max(80, w - padL - padR);
  const ph = Math.max(40, h - padT - padB);

  ctx.fillStyle = c.muted;
  ctx.font = `600 ${compact ? 9.5 : 11}px Sarabun, Kanit, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`IMA ${snap.ima.toFixed(2)} • AMA ${snap.ama.toFixed(2)} • η ${snap.eff.toFixed(1)}%`, padL, 5);

  const bars = [
    { label: 'Win', val: snap.wIn, color: c.es },
    { label: 'Wout', val: snap.wOut, color: c.ep },
    { label: 'Wloss', val: snap.wLoss, color: c.eth }
  ];
  const ref = Math.max(1, snap.wIn);
  const maxVal = ref * 1.24;
  const slotW = pw / bars.length;
  const barW = Math.max(20, slotW * 0.56);

  // 100% dashed Win baseline drawn first so bar value labels stay crisp on top
  const refY = padT + ph - (ref / maxVal) * ph;
  ctx.save();
  ctx.strokeStyle = c.ref;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padL, refY);
  ctx.lineTo(w - padR, refY);
  ctx.stroke();
  ctx.restore();

  bars.forEach((b, i) => {
    const bx = padL + i * slotW + (slotW - barW) * 0.5;
    const bh = Math.max(0, Math.min(1, b.val / maxVal)) * ph;
    ctx.fillStyle = isDark ? 'rgba(30,41,59,0.7)' : 'rgba(203,213,225,0.5)';
    ctx.fillRect(bx, padT, barW, ph);
    ctx.fillStyle = b.color;
    ctx.fillRect(bx, padT + ph - bh, barW, bh);

    drawSmMathTokens(ctx, tokenizeCanvasMath(b.label), bx + barW * 0.5, padT + ph + 11, c.ink, compact ? 10 : 11.5, '600', 'Sarabun, Kanit, sans-serif', 'center', null);
    ctx.fillStyle = b.color;
    ctx.font = `700 ${compact ? 9 : 10.5}px Sarabun, Kanit, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const labelY = Math.max(padT + 10, padT + ph - bh - 5);
    ctx.fillText(`${b.val.toFixed(0)} J`, bx + barW * 0.5, labelY);
  });
}

function drawDot(ctx, x, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderMiniCurve(ctx, w, h, state, isDark) {
  const c = getChartPalette(isDark);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const pad = { l: 28, r: 10, t: 22, b: 20 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  ctx.strokeStyle = c.axis;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, h - pad.b);
  ctx.stroke();

  const drawTitle = (t) => {
    ctx.fillStyle = c.muted;
    ctx.font = '600 9.5px Sarabun, Kanit, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(t, 8, 4);
  };

  const mode = state.activeMode || 'lever';

  if (mode === 'lever' || mode === 'mode1') {
    const s = sampleLeverCurve(state, 36);
    const cur = solveLever(state);
    drawTitle('คาน: แรงพยายาม E เทียบ xF');
    const maxE = Math.max(20, ...s.points.map((p) => p.effortN)) * 1.15;
    ctx.strokeStyle = c.f;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.points.forEach((p, i) => {
      const px = pad.l + (p.x / 4.0) * pw;
      const py = h - pad.b - Math.min(1, p.effortN / maxE) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    if (Number.isFinite(cur.effortN)) {
      drawDot(ctx, pad.l + (cur.fulcrumX / 4.0) * pw, h - pad.b - Math.min(1, cur.effortN / maxE) * ph, c.es);
    }
    return;
  }

  if (mode === 'pulley' || mode === 'mode2') {
    const s = samplePulleyEfficiencyCurve({
      loadMassKg: state.pulleyLoadMassKg, pulleyMassKg: state.pulleyMassKg, muAxle: state.pulleyMuAxle, g: state.g
    });
    drawTitle('รอก: ประสิทธิภาพ η (%) ตามระบบ');
    const slotW = pw / s.points.length;
    const bw = Math.max(10, slotW * 0.56);
    s.points.forEach((p, i) => {
      const bx = pad.l + i * slotW + (slotW - bw) * 0.5;
      const bh = Math.max(0, Math.min(1, p.efficiencyPct / 100)) * ph;
      const isCur = p.subtype === state.pulleyType && (p.count == null || p.count === state.strandCount);
      ctx.fillStyle = isCur ? c.es : c.ep;
      ctx.fillRect(bx, h - pad.b - bh, bw, bh);
    });
    return;
  }

  if (mode === 'inclined' || (mode === 'mode3' && state.mode3SubView !== '3B')) {
    const s = sampleInclineWedgeCurve('3A', state, 30);
    drawTitle('พื้นเอียง: η (%) เทียบมุม θ');
    const xMin = s.points[0]?.x ?? 8;
    const xMax = s.points[s.points.length - 1]?.x ?? 60;
    ctx.strokeStyle = c.es;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.points.forEach((p, i) => {
      const px = pad.l + ((p.x - xMin) / Math.max(1, xMax - xMin)) * pw;
      const py = h - pad.b - (p.efficiencyPct / 100) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const curPt = s.points.reduce((b, p) => Math.abs(p.x - s.curX) < Math.abs(b.x - s.curX) ? p : b, s.points[0]);
    if (curPt) drawDot(ctx, pad.l + ((curPt.x - xMin) / Math.max(1, xMax - xMin)) * pw, h - pad.b - (curPt.efficiencyPct / 100) * ph, c.f);
    return;
  }

  if (mode === 'wedge' || mode === 'mode3') {
    const s = sampleInclineWedgeCurve('3B', state, 30);
    drawTitle('ลิ่ม: η (%) เทียบมุมยอด α');
    const xMin = s.points[0]?.x ?? 6;
    const xMax = s.points[s.points.length - 1]?.x ?? 50;
    ctx.strokeStyle = c.es;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.points.forEach((p, i) => {
      const px = pad.l + ((p.x - xMin) / Math.max(1, xMax - xMin)) * pw;
      const py = h - pad.b - (p.efficiencyPct / 100) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const curPt = s.points.reduce((b, p) => Math.abs(p.x - s.curX) < Math.abs(b.x - s.curX) ? p : b, s.points[0]);
    if (curPt) drawDot(ctx, pad.l + ((curPt.x - xMin) / Math.max(1, xMax - xMin)) * pw, h - pad.b - (curPt.efficiencyPct / 100) * ph, c.f);
    return;
  }

  if (mode === 'wheel' || (mode === 'mode4' && state.mode4SubView !== '4B')) {
    drawTitle('ล้อและเพลา: η (%) เทียบ μ');
    const pts = [];
    for (let i = 0; i <= 24; i += 1) {
      const mu = (i / 24) * 0.40;
      const sol = solveWheelAxle({ ...state, wheelMuAxle: mu });
      pts.push({ mu, eff: sol.efficiencyPct });
    }
    ctx.strokeStyle = c.ep;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = pad.l + (p.mu / 0.40) * pw;
      const py = h - pad.b - Math.max(0, Math.min(1, p.eff / 100)) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const curSol = solveWheelAxle(state);
    const curMu = Math.max(0, Math.min(0.40, Number(state.wheelMuAxle ?? 0.05)));
    drawDot(ctx, pad.l + (curMu / 0.40) * pw, h - pad.b - Math.max(0, Math.min(1, curSol.efficiencyPct / 100)) * ph, c.f);
    return;
  }

  if (mode === 'sandbox') {
    const chain = solveCompoundChain({ loadN: state.sandboxLoadN ?? 1200, stages: state.sandboxStages, outputDisplacementM: state.sandboxDispM ?? 0.5, g: state.g });
    drawTitle('Sandbox: ประสิทธิภาพรายขั้น (%)');
    const list = chain.stageResults || [];
    if (list.length === 0) return;
    const slotW = pw / list.length;
    const bw = Math.max(18, slotW * 0.52);
    list.forEach((st, i) => {
      const bx = pad.l + i * slotW + (slotW - bw) * 0.5;
      const bh = Math.max(0, Math.min(1, (st.efficiencyPct || 0) / 100)) * ph;
      ctx.fillStyle = c.es;
      ctx.fillRect(bx, h - pad.b - bh, bw, bh);
      ctx.fillStyle = c.ink;
      ctx.font = '600 9px Sarabun, Kanit, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`ขั้น ${i + 1}`, bx + bw * 0.5, h - pad.b + 4);
    });
    return;
  }

  // 'screw' | 'mode4' 4B
  const s = sampleWheelScrewCurve(state, 32);
  drawTitle('สกรู: η (%) เทียบ μ');
  const y50 = h - pad.b - 0.5 * ph;
  ctx.save();
  ctx.strokeStyle = c.ep;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(pad.l, y50);
  ctx.lineTo(w - pad.r, y50);
  ctx.stroke();
  if (s.critMu <= 0.45) {
    const xc = pad.l + (s.critMu / 0.45) * pw;
    ctx.strokeStyle = c.mg;
    ctx.beginPath();
    ctx.moveTo(xc, pad.t);
    ctx.lineTo(xc, h - pad.b);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = c.n;
  ctx.lineWidth = 2;
  ctx.beginPath();
  s.points.forEach((p, i) => {
    const px = pad.l + (p.mu / 0.45) * pw;
    const py = h - pad.b - (p.efficiencyPct / 100) * ph;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  const curPt = s.points.reduce((b, p) => Math.abs(p.mu - s.curMu) < Math.abs(b.mu - s.curMu) ? p : b, s.points[0]);
  if (curPt) drawDot(ctx, pad.l + (curPt.mu / 0.45) * pw, h - pad.b - (curPt.efficiencyPct / 100) * ph, c.f);
}

export function renderMiniChart(canvas, state = {}, { view = 'bars', isDark = true } = {}) {
  const prep = prepChartCanvas(canvas, 40, 40);
  if (!prep) return;
  if (view === 'curve') renderMiniCurve(prep.ctx, prep.w, prep.h, state, isDark);
  else renderWorkBarsOnCanvas(prep.ctx, prep.w, prep.h, state, isDark);
}
