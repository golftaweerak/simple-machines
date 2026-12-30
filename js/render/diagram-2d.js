/**
 * Procedural TikZ-Style 2D Diagram Renderer for Simple Machines 3D Lab (v16)
 * Covers all 8 subviews (1A..4B) with FBD vector separation, exact pulley rim
 * tangents, and Clean White 2x PNG export (printWhite: true -> #ffffff, 0 strokeText).
 * ZERO roundRect() calls anywhere.
 */

import { flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import {
  getTikzPalette,
  drawTikzHatchedSurface,
  drawTikzStealthArrow,
  drawTikzMassBlock,
  drawTikzDimensionLine,
  drawTikzAngleArc,
  drawTikzRightAngle,
  drawTikzFulcrum,
  drawTikzPulley,
  drawTikzTorqueArc,
  computeExternalTangent2D
} from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=36';
import { evaluateLeverAt } from '../core/physics-lever.js?v=36';
import { computePulleyRigGeometry } from '../core/physics-pulley.js?v=36';
import { evaluateInclineAt, evaluateWedgeAt } from '../core/physics-incline-wedge.js?v=36';
import { evaluateWheelAxleAt, evaluateScrewJackAt } from '../core/physics-wheel-screw.js?v=36';
import { solveCompoundChain, computeCompoundBenchLayout } from '../core/physics-compound.js?v=36';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEG2RAD = Math.PI / 180;

function pushLabel(queue, text, sx, sy, { tp, lPal, color, align = 'center', fontSize = 11.5, weight = '600', tier = 'primary', priority = 1 } = {}) {
  const noHalo = Boolean(tp.printWhite);
  queue.push({
    text, sx, sy, priority,
    opts: makeCanvasMathOpts({
      isDark: tp.isDark,
      color: color || (tier === 'secondary' ? tp.muted : tp.ink),
      haloColor: noHalo ? null : tp.halo,
      haloWidth: noHalo ? 0 : 3.2,
      noHalo,
      align,
      fontSize: tp.printWhite ? fontSize * 1.06 : fontSize,
      weight,
      palette: lPal
    })
  });
}

function flushQueue(ctx, queue, rect, tp, lPal, compact) {
  if (!queue.length) return;
  flushCleanLabels(ctx, queue, {
    minX: rect.x + 10, maxX: rect.x + rect.w - 10,
    minY: rect.y + 10, maxY: rect.y + rect.h - 10
  }, { isDark: tp.isDark, minGap: 6, dropSecondary: compact && !tp.printWhite, palette: lPal });
}

// =========================================================================
// 1A / 1B: LEVER & TORQUE DIAGRAM
// =========================================================================
function drawDiagramLever(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const ev = evaluateLeverAt(state.progress1 ?? 0.35, state);
  const sol = ev.solution;
  const q = [];

  const padX = Math.max(36, rect.w * 0.11);
  const beamLenPx = Math.max(160, rect.w - padX * 2);
  const x0 = rect.x + (rect.w - beamLenPx) * 0.5;
  const pivotY = rect.y + rect.h * 0.54;
  const mapX = (xm) => x0 + (xm / sol.lengthM) * beamLenPx;

  const fx = mapX(sol.fulcrumX);
  const tiltScreen = -ev.tiltRad; // canvas y is down
  const cosT = Math.cos(tiltScreen);
  const sinT = Math.sin(tiltScreen);
  const onBeam = (xm) => {
    const dx = mapX(xm) - fx;
    return { x: fx + dx * cosT, y: pivotY + dx * sinT };
  };

  // Fulcrum: Knife-Edge (Class 1, Ry > 0) OR Pinned Clevis Hinge (Class 2/3 or Ry <= 0)
  if (sol.supportType === 'pinned-clevis') {
    const baseY = pivotY + 30;
    ctx.save();
    ctx.fillStyle = tp.blockFill;
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(fx - 11, pivotY - 4);
    ctx.lineTo(fx - 14, baseY);
    ctx.lineTo(fx + 14, baseY);
    ctx.lineTo(fx + 11, pivotY - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx, pivotY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tp.ek;
    ctx.beginPath();
    ctx.arc(fx, pivotY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawTikzHatchedSurface(ctx, fx - 24, baseY, fx + 24, baseY, { side: 'below', depth: 9, spacing: 7, color: tp.ink, hatchColor: tp.hatch });
  } else {
    drawTikzFulcrum(ctx, fx, pivotY, {
      size: 26, color: tp.ink, fill: tp.blockFill, hatchColor: tp.hatch, lineWidth: 1.8
    });
  }

  // Graduated beam
  const pLeft = onBeam(0);
  const pRight = onBeam(sol.lengthM);
  ctx.save();
  ctx.translate(fx, pivotY);
  ctx.rotate(tiltScreen);
  ctx.fillStyle = tp.blockAltFill;
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.8;
  const leftOff = x0 - fx;
  ctx.fillRect(leftOff, -7, beamLenPx, 14);
  ctx.strokeRect(leftOff, -7, beamLenPx, 14);
  // Metric tick marks
  ctx.strokeStyle = tp.muted;
  ctx.lineWidth = 1;
  for (let m = 0; m <= 4; m += 1) {
    const tx = leftOff + (m / 4) * beamLenPx;
    ctx.beginPath();
    ctx.moveTo(tx, -7);
    ctx.lineTo(tx, 1);
    ctx.stroke();
  }
  ctx.restore();

  const wPt = onBeam(sol.loadX);
  const ePt = onBeam(sol.effortX);
  const cgPt = onBeam(sol.cgX);

  // Load mass block(s) suspended under every load point in sol.loadItems (supports extraLoads)
  const items = Array.isArray(sol.loadItems) && sol.loadItems.length > 0 ? sol.loadItems : [{ x: sol.loadX, massKg: sol.loadMassKg }];
  const blockH = 26;
  const blockW = 34;
  items.forEach((it, idx) => {
    const itPt = onBeam(it.x);
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(itPt.x, itPt.y + 6);
    ctx.lineTo(itPt.x, itPt.y + 28);
    ctx.stroke();
    drawTikzMassBlock(ctx, itPt.x, itPt.y + 28 + blockH * 0.5, blockW, blockH, {
      fill: tp.woodFill, stroke: tp.ink, lineWidth: 1.6, comDot: false
    });
    const wLbl = items.length > 1 ? `W_${idx + 1}` : 'W';
    pushLabel(q, wLbl, itPt.x, itPt.y + 28 + blockH * 0.5, { tp, lPal, color: tp.mg, fontSize: 11.5, weight: '700' });
  });

  // Effort force arrow E (hidden when balanced so F_E = 0 is visually honest)
  const phi = sol.effortAngleDeg * DEG2RAD;
  const exDir = -Math.sign(sol.effortSigned || 1) * Math.cos(phi);
  const eyDir = -sol.effortPushSignY * Math.sin(phi); // screen y-down
  const eLen = clamp(56, 46, Math.min(72, rect.h * 0.22));
  if (!sol.isBalanced) {
    drawTikzStealthArrow(ctx, ePt.x, ePt.y, ePt.x + exDir * eLen, ePt.y + eyDir * eLen, {
      color: tp.f, lineWidth: 2.3, originDot: true
    });
    pushLabel(q, `E = ${sol.effortN.toFixed(0)} N`, ePt.x + exDir * (eLen + 14), ePt.y + eyDir * (eLen + 10), {
      tp, lPal, color: tp.f, align: exDir < -0.2 ? 'right' : (exDir > 0.2 ? 'left' : 'center'), fontSize: 11, weight: '700'
    });
  }

  // Moment arcs around fulcrum
  if (state.showFBD || state.leverSub === '1B' || state.mode1SubView === '1B') {
    const loadDir = sol.tauLoad >= 0 ? 'ccw' : 'cw';
    const effDir = loadDir === 'ccw' ? 'cw' : 'ccw';
    drawTikzTorqueArc(ctx, fx, pivotY, 34, { dir: loadDir, color: tp.mg, lineWidth: 1.6, sweepRad: Math.PI * 0.55 });
    drawTikzTorqueArc(ctx, fx, pivotY, 44, { dir: effDir, color: tp.f, lineWidth: 1.6, sweepRad: Math.PI * 0.55 });
  }

  // FBD vectors: W arrow, R fulcrum reaction, optional W_beam
  if (state.showFBD) {
    drawTikzStealthArrow(ctx, wPt.x, wPt.y + 4, wPt.x, wPt.y + 78, { color: tp.mg, lineWidth: 2.1, originDot: true });
    const rLen = clamp(sol.reactionN / Math.max(100, sol.loadN) * 44, 34, 62);
    const rDirX = sol.reactionN > 1e-4 ? sol.Rx / sol.reactionN : 0;
    const rDirY = sol.reactionN > 1e-4 ? -sol.Ry / sol.reactionN : -1;
    drawTikzStealthArrow(ctx, fx, pivotY, fx + rDirX * rLen, pivotY + rDirY * rLen, { color: tp.n, lineWidth: 2.2, originDot: true });
    pushLabel(q, `R = ${sol.reactionN.toFixed(0)} N`, fx + rDirX * (rLen + 10), pivotY + rDirY * (rLen + 14), {
      tp, lPal, color: tp.n, fontSize: 10.5, weight: '700'
    });
    if (sol.beamMassKg > 0) {
      drawTikzStealthArrow(ctx, cgPt.x, cgPt.y + 4, cgPt.x, cgPt.y + 48, { color: tp.mg, lineWidth: 1.7, dashed: true, originDot: true });
      pushLabel(q, 'W_beam', cgPt.x, cgPt.y + 58, { tp, lPal, color: tp.mg, fontSize: 10 });
    }
  }

  // Dimension lines for d_W and d_E (lifted cleanly above bottom-right แท่งงาน card even in ?embed=1)
  const dimY = rect.y + rect.h * 0.66;
  drawTikzDimensionLine(ctx, Math.min(fx, wPt.x), dimY, Math.max(fx, wPt.x), dimY, { color: tp.p });
  pushLabel(q, `d_W = ${sol.dW.toFixed(2)} m`, (fx + wPt.x) * 0.5, dimY + 14, { tp, lPal, color: tp.p, fontSize: 10.5 });

  const dimYE = dimY + 24;
  drawTikzDimensionLine(ctx, Math.min(fx, ePt.x), dimYE, Math.max(fx, ePt.x), dimYE, { color: tp.ek });
  pushLabel(q, `d_E = ${sol.dE.toFixed(2)} m`, (fx + ePt.x) * 0.5, dimYE + 14, { tp, lPal, color: tp.ek, fontSize: 10.5 });

  if (!hideHeader) {
    pushLabel(q, `คานอันดับ ${sol.leverClass}  •  IMA = ${sol.ima.toFixed(2)}  •  η = ${sol.efficiencyPct.toFixed(1)}%`, rect.x + rect.w * 0.5, rect.y + 18, {
      tp, lPal, color: tp.accent, fontSize: compact ? 10.5 : 12, weight: '700'
    });
  }
  void pLeft; void pRight;
  flushQueue(ctx, q, rect, tp, lPal, compact);
}

// =========================================================================
// 2A / 2B: PULLEY SYSTEMS DIAGRAM
// =========================================================================
function drawDiagramPulley(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const rig = computePulleyRigGeometry({
    pulleyType: state.pulleyType,
    strandCount: state.strandCount,
    angleDeg: state.pulleyAngleDeg,
    loadMassKg: state.pulleyLoadMassKg,
    pulleyMassKg: state.pulleyMassKg,
    muAxle: state.pulleyMuAxle,
    g: state.g
  }, state.progress2 ?? 0.30);
  const sol = rig.sol;
  const dRig = rig.diagram2D || rig;
  const isTandem = Boolean(rig.diagram2D);
  const q = [];

  const isPulley2B = state.pulleySub === '2B' || state.mode2SubView === '2B';
  const ceilY = rect.y + Math.max(44, rect.h * 0.14);
  const cx = rect.x + rect.w * (isPulley2B ? 0.44 : 0.5);
  const spanW = Math.min(280, rect.w * 0.64);
  drawTikzHatchedSurface(ctx, cx - spanW * 0.5, ceilY, cx + spanW * 0.5, ceilY, {
    side: 'above', color: tp.ink, hatchColor: tp.hatch, depth: 10, spacing: 8
  });

  // Compute isotropic bounding box so circles stay perfectly round and fit all n=2..6 cleanly
  let minX = -0.35;
  let maxX = 0.35;
  let minY = dRig.loadCenter.y - 0.35;
  for (const p of dRig.pulleys) {
    minX = Math.min(minX, p.x - p.r);
    maxX = Math.max(maxX, p.x + p.r);
    minY = Math.min(minY, p.y - p.r);
  }
  minX = Math.min(minX, dRig.effortHandle.x - 0.15);
  maxX = Math.max(maxX, dRig.effortHandle.x + 0.30);
  minY = Math.min(minY, dRig.effortHandle.y - 0.35);

  const midX = (minX + maxX) * 0.5;
  const availW = Math.max(120, rect.w * (isPulley2B ? 0.62 : 0.78));
  const availH = Math.max(150, rect.h * 0.74);
  const scaleX = availW / Math.max(0.8, maxX - minX);
  const scaleY = availH / Math.max(1.2, dRig.ceilY - minY);
  const scale = clamp(Math.min(scaleX, scaleY), 38, 102);

  const toScr = (wx, wy) => ({
    x: cx + (wx - midX) * scale,
    y: ceilY + (dRig.ceilY - wy) * scale
  });

  // Draw unified Tandem Block straps (behind sheaves) for system2
  if (isTandem) {
    ctx.save();
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 2.0;
    if (dRig.upperStrap) {
      const t0 = toScr(dRig.upperStrap.x, dRig.upperStrap.yTop);
      const t1 = toScr(dRig.upperStrap.x, dRig.upperStrap.yBot);
      ctx.beginPath();
      ctx.moveTo(t0.x, t0.y);
      ctx.lineTo(t1.x, t1.y);
      ctx.stroke();
    }
    if (dRig.lowerStrap) {
      const b0 = toScr(dRig.lowerStrap.x, dRig.lowerStrap.yTop);
      const b1 = toScr(dRig.lowerStrap.x, dRig.lowerStrap.yBot);
      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw straight tangent rope segments
  ctx.save();
  ctx.strokeStyle = tp.ek;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  for (const seg of dRig.ropeSegments) {
    const a = toScr(seg.x1, seg.y1);
    const b = toScr(seg.x2, seg.y2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();

  // Draw pulleys (system2 uses stepped non-overlapping tandem sheaves with no stray brackets)
  for (const p of dRig.pulleys) {
    const sp = toScr(p.x, p.y);
    drawTikzPulley(ctx, sp.x, sp.y, p.r * scale, {
      color: tp.ink,
      fill: tp.woodFill,
      axleColor: tp.ink,
      lineWidth: 1.7,
      bracket: isTandem ? 'none' : ((p.isFixed || sol.subtype === 'system3') ? 'top' : 'bottom'),
      bracketLen: isTandem ? 0 : (p.isFixed ? Math.max(12, sp.y - ceilY) : p.r * scale + 12),
      spokeAngle: dRig.rotationAngle * (p.isFixed ? 1 : -1)
    });
  }

  // Draw exact circular rope wrap arcs on the outer sheave rim
  if (Array.isArray(dRig.wraps)) {
    ctx.save();
    ctx.strokeStyle = tp.ek;
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    for (const w of dRig.wraps) {
      const sc = toScr(w.cx, w.cy);
      const a0 = -w.aStart;
      const a1 = -w.aEnd;
      const ccw = w.aEnd > w.aStart;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, w.r * scale, a0, a1, ccw);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw visible Becket anchor ring for system2
  if (isTandem && dRig.becket) {
    const bp = toScr(dRig.becket.x, dRig.becket.y);
    ctx.save();
    ctx.fillStyle = tp.bg;
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(bp.x, bp.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Horizontal load bar for system3
  if (dRig.loadBar) {
    const b1 = toScr(dRig.loadBar.x1, dRig.loadBar.y);
    const b2 = toScr(dRig.loadBar.x2, dRig.loadBar.y);
    ctx.save();
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();
    ctx.restore();
  }

  // Load mass W
  const la = toScr(dRig.loadAnchor.x, dRig.loadAnchor.y);
  const lc = toScr(dRig.loadCenter.x, dRig.loadCenter.y);
  ctx.save();
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(la.x, la.y);
  ctx.lineTo(lc.x, lc.y - 6);
  ctx.stroke();
  ctx.restore();

  drawTikzMassBlock(ctx, lc.x, lc.y + 8, 52, 28, {
    fill: tp.woodFill, stroke: tp.ink, lineWidth: 1.6, comDot: false
  });
  pushLabel(q, 'W', lc.x, lc.y + 8, { tp, lPal, color: tp.mg, fontSize: 11.5, weight: '700' });

  // Effort arrow E collinear with effort rope direction
  const eh = toScr(dRig.effortHandle.x, dRig.effortHandle.y);
  const eDir = dRig.effortDir || { x: 0, y: sol.pullDir === 'up' ? 1 : -1 };
  const eLen = 40;
  const ex1 = eh.x + eDir.x * eLen;
  const ey1 = eh.y - eDir.y * eLen;
  drawTikzStealthArrow(ctx, eh.x, eh.y, ex1, ey1, { color: tp.f, lineWidth: 2.3, originDot: true });
  pushLabel(q, `E = ${sol.effortN.toFixed(0)} N`, ex1 + 10, (eh.y + ey1) * 0.5, {
    tp, lPal, color: tp.f, align: 'left', fontSize: 11, weight: '700'
  });

  if (state.showFBD) {
    drawTikzStealthArrow(ctx, lc.x, lc.y + 22, lc.x, lc.y + 62, { color: tp.mg, lineWidth: 2.1, originDot: true });
    pushLabel(q, `W = ${sol.loadN.toFixed(0)} N`, lc.x + 10, lc.y + 52, { tp, lPal, color: tp.mg, align: 'left', fontSize: 10.5, weight: '700' });
    if (sol.pulleyType !== 'fixed') {
      let minLeftX = lc.x - 20;
      for (const seg of dRig.ropeSegments) {
        if (seg.role === 'load') {
          minLeftX = Math.min(minLeftX, toScr(seg.x1, seg.y1).x, toScr(seg.x2, seg.y2).x);
        }
      }
      const mov = dRig.pulleys.find((p) => !p.isFixed);
      const mp = mov ? toScr(mov.x, mov.y) : { x: lc.x, y: lc.y - 40 };
      const tx = Math.max(rect.x + 44, minLeftX - 18);
      drawTikzStealthArrow(ctx, tx, mp.y + 18, tx, mp.y - 28, { color: tp.n, lineWidth: 2.0, originDot: true });
      pushLabel(q, `${sol.strandCount}T`, tx - 8, mp.y - 8, { tp, lPal, color: tp.n, align: 'right', fontSize: 11, weight: '700' });
    }
  } else {
    pushLabel(q, `W = ${sol.loadN.toFixed(0)} N`, lc.x, lc.y + 34, { tp, lPal, color: tp.mg, fontSize: 10.5, weight: '700' });
  }

  // Displacement comparison strip on right for 2B
  if (isPulley2B) {
    const rx = rect.x + rect.w - 64;
    const by = rect.y + rect.h * 0.78;
    const maxBar = Math.min(120, rect.h * 0.42);
    const dispRatio = Math.max(1, sol.ima || sol.strandCount);
    const wH = maxBar / dispRatio;
    drawTikzDimensionLine(ctx, rx - 24, by, rx - 24, by - wH, { color: tp.v });
    pushLabel(q, 's_W', rx - 24, by + 12, { tp, lPal, color: tp.v, fontSize: 10 });
    drawTikzDimensionLine(ctx, rx + 8, by, rx + 8, by - maxBar, { color: tp.f });
    pushLabel(q, `s_E=${dispRatio.toFixed(1)}s_W`, rx + 8, by + 12, { tp, lPal, color: tp.f, fontSize: 10 });
  }

  if (!hideHeader) {
    const pType = sol.pulleyType || sol.subtype;
    const title = pType === 'fixed'
      ? 'รอกเดี่ยวตายตัว'
      : pType === 'movable'
        ? 'รอกเดี่ยวเคลื่อนที่'
        : pType === 'weston'
          ? 'รอกต่างรัศมี (Weston)'
          : pType === 'system1'
            ? `รอกพวงระบบที่ 1 (${sol.count} ตัว)`
            : pType === 'system3'
              ? `รอกพวงระบบที่ 3 (${sol.count} ตัว)`
              : `รอกพวงระบบที่ 2 (${sol.strandCount} เส้น)`;
    pushLabel(q, `${title}  •  IMA = ${sol.ima.toFixed(sol.ima % 1 === 0 ? 0 : 2)}  •  η = ${sol.efficiencyPct.toFixed(1)}%`, cx, rect.y + 18, {
      tp, lPal, color: tp.accent, fontSize: compact ? 10.5 : 12, weight: '700'
    });
  }
  flushQueue(ctx, q, rect, tp, lPal, compact);
}

// =========================================================================
// 3A: INCLINED PLANE  |  3B: SPLITTING WEDGE
// =========================================================================
function drawDiagramInclineWedge(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const q = [];
  const isWedge = state.activeMode === 'wedge' || state.mode3SubView === '3B';

  if (!isWedge) {
    const ev = evaluateInclineAt(state.progress3 ?? 0.35, {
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
    const th = sol.thetaRad;
    const maxW = rect.w * 0.68;
    const maxH = rect.h * 0.50;
    const lenPx = Math.min(maxW / Math.max(0.3, Math.cos(th)), maxH / Math.max(0.25, Math.sin(th)));
    const bPx = lenPx * Math.cos(th);
    const hPx = lenPx * Math.sin(th);
    const xL = rect.x + (rect.w - bPx) * 0.5;
    const yBot = rect.y + rect.h * 0.76;
    const xR = xL + bPx;
    const yTop = yBot - hPx;

    // Ground & triangle wedge
    drawTikzHatchedSurface(ctx, xL - 22, yBot, xR + 22, yBot, { side: 'below', color: tp.ink, hatchColor: tp.hatch });
    ctx.save();
    ctx.fillStyle = tp.blockFill;
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(xL, yBot);
    ctx.lineTo(xR, yBot);
    ctx.lineTo(xR, yTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawTikzRightAngle(ctx, xR, yBot, -1, 0, 0, -1, 11, { color: tp.muted });
    drawTikzAngleArc(ctx, xL, yBot, 34, -th, 0, { color: tp.angle });
    pushLabel(q, `θ = ${sol.thetaDeg}°`, xL + 50, yBot - 14, { tp, lPal, color: tp.angle, fontSize: 10.5 });

    // Mass block on slope
    const sPx = 0.22 * lenPx + ev.progress * 0.56 * lenPx;
    const ux = Math.cos(th);
    const uy = -Math.sin(th);
    const nx = -Math.sin(th);
    const ny = -Math.cos(th);
    const bw = 38;
    const bh = 26;
    const cx = xL + sPx * ux + bh * 0.5 * nx;
    const cy = yBot + sPx * uy + bh * 0.5 * ny;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-th);
    drawTikzMassBlock(ctx, 0, 0, bw, bh, { fill: tp.woodFill, stroke: tp.ink, lineWidth: 1.7 });
    ctx.restore();

    // Effort E along true pull direction (parallel / horizontal / angled)
    const beta = (sol.pullAngleDeg || 0) * DEG2RAD;
    const eUx = sol.pullMode === 'horizontal'
      ? 1
      : (sol.pullMode === 'angled' ? Math.cos(th + beta) : ux);
    const eUy = sol.pullMode === 'horizontal'
      ? 0
      : (sol.pullMode === 'angled' ? -Math.sin(th + beta) : uy);
    const eStartX = sol.pullMode === 'horizontal' ? cx - bw * 0.5 * ux : cx + bw * 0.5 * ux;
    const eStartY = sol.pullMode === 'horizontal' ? cy - bw * 0.5 * uy : cy + bw * 0.5 * uy;
    drawTikzStealthArrow(ctx, eStartX, eStartY, eStartX + 54 * eUx, eStartY + 54 * eUy, {
      color: tp.f, lineWidth: 2.3, originDot: true
    });
    pushLabel(q, (!sol.selfLocking && Number.isFinite(sol.effortMoveN)) ? `E = ${sol.effortMoveN.toFixed(0)} N` : 'ล็อกตัวเชิงกล', eStartX + 66 * eUx, eStartY + 66 * eUy - 6, {
      tp, lPal, color: tp.f, fontSize: 11, weight: '700'
    });

    if (state.showFBD) {
      drawTikzStealthArrow(ctx, cx, cy, cx + 52 * nx, cy + 52 * ny, { color: tp.n, lineWidth: 2.1, originDot: true });
      pushLabel(q, 'N', cx + 62 * nx, cy + 62 * ny, { tp, lPal, color: tp.n, fontSize: 11, weight: '700' });
      drawTikzStealthArrow(ctx, cx, cy, cx, cy + 62, { color: tp.mg, lineWidth: 2.1 });
      pushLabel(q, 'mg', cx + 12, cy + 62, { tp, lPal, color: tp.mg, align: 'left', fontSize: 11, weight: '700' });
      if (sol.fk > 0.1) {
        const contactX = cx - bh * 0.5 * nx;
        const contactY = cy - bh * 0.5 * ny;
        drawTikzStealthArrow(ctx, contactX, contactY, contactX - 42 * ux, contactY - 42 * uy, { color: tp.f, lineWidth: 2.0, originDot: true });
        pushLabel(q, 'f_k', contactX - 48 * ux, contactY - 48 * uy + 10, { tp, lPal, color: tp.f, fontSize: 10.5 });
      }
    }

    drawTikzDimensionLine(ctx, xR + 18, yBot, xR + 18, yTop, { color: tp.p });
    pushLabel(q, `h=${sol.heightM.toFixed(2)}m`, xR + 24, (yBot + yTop) * 0.5, { tp, lPal, color: tp.p, align: 'left', fontSize: 10 });

    if (!hideHeader) {
      pushLabel(q, `พื้นเอียง ${sol.thetaDeg}°  •  IMA = ${sol.ima.toFixed(2)}  •  η = ${sol.efficiencyPct.toFixed(1)}%`, rect.x + rect.w * 0.5, rect.y + 18, {
        tp, lPal, color: tp.accent, fontSize: compact ? 10.5 : 12, weight: '700'
      });
    }
    flushQueue(ctx, q, rect, tp, lPal, compact);
    return;
  }

  // 3B: Splitting Wedge Diagram
  const ev = evaluateWedgeAt(state.progress3 ?? 0.35, state);
  const sol = ev.solution;
  const cx = rect.x + rect.w * 0.5;
  const floorY = rect.y + rect.h * 0.78;
  drawTikzHatchedSurface(ctx, cx - 150, floorY, cx + 150, floorY, { side: 'below', color: tp.ink, hatchColor: tp.hatch });

  const wedgeH = clamp(sol.lengthM * 165, 92, rect.h * 0.46);
  const halfW = clamp(sol.thicknessM * 165, 22, 54);
  const blockH = 80;
  const blockTopY = floorY - blockH;
  const tipY = blockTopY + 12 + ev.progress * Math.min(46, wedgeH * 0.48);
  const topY = tipY - wedgeH;
  // Flush contact: spread equals wedge half-width at block top contact height
  const contactFrac = clamp((tipY - blockTopY) / Math.max(1, wedgeH), 0, 1);
  const spread = halfW * contactFrac;

  // Split blocks
  drawTikzMassBlock(ctx, cx - spread - 37, floorY - blockH * 0.5, 74, blockH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
  drawTikzMassBlock(ctx, cx + spread + 37, floorY - blockH * 0.5, 74, blockH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });

  // Wedge triangle
  ctx.save();
  ctx.fillStyle = tp.blockAltFill;
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, topY);
  ctx.lineTo(cx + halfW, topY);
  ctx.lineTo(cx, tipY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Driving force E
  drawTikzStealthArrow(ctx, cx, topY - 48, cx, topY - 2, { color: tp.f, lineWidth: 2.5, originDot: true });
  pushLabel(q, Number.isFinite(sol.effortMoveN) ? `E = ${sol.effortMoveN.toFixed(0)} N` : 'ล็อกตัวเชิงกล', cx + 14, topY - 30, {
    tp, lPal, color: tp.f, align: 'left', fontSize: 11, weight: '700'
  });

  // Dimensions t and L
  drawTikzDimensionLine(ctx, cx - halfW, topY - 10, cx + halfW, topY - 10, { color: tp.p });
  pushLabel(q, `t=${sol.thicknessM.toFixed(2)}m`, cx, topY - 22, { tp, lPal, color: tp.p, fontSize: 9.8 });
  drawTikzDimensionLine(ctx, cx + halfW + 24, topY, cx + halfW + 24, tipY, { color: tp.ek });
  pushLabel(q, `L=${sol.lengthM.toFixed(2)}m`, cx + halfW + 30, (topY + tipY) * 0.5, { tp, lPal, color: tp.ek, align: 'left', fontSize: 9.8 });

  if (state.showFBD) {
    const faceMidY = (topY + tipY) * 0.5 + 8;
    const faceHalfX = halfW * 0.5;
    const nUx = Math.cos(sol.betaRad);
    const nUy = Math.sin(sol.betaRad);
    drawTikzStealthArrow(ctx, cx - faceHalfX, faceMidY, cx - faceHalfX - 42 * nUx, faceMidY + 42 * nUy, { color: tp.n, lineWidth: 2.0, originDot: true });
    drawTikzStealthArrow(ctx, cx + faceHalfX, faceMidY, cx + faceHalfX + 42 * nUx, faceMidY + 42 * nUy, { color: tp.n, lineWidth: 2.0, originDot: true });
    pushLabel(q, 'N_face', cx - faceHalfX - 50 * nUx, faceMidY + 42 * nUy, { tp, lPal, color: tp.n, align: 'right', fontSize: 10 });
    pushLabel(q, 'N_face', cx + faceHalfX + 50 * nUx, faceMidY + 42 * nUy, { tp, lPal, color: tp.n, align: 'left', fontSize: 10 });

    drawTikzStealthArrow(ctx, cx - spread - 82, floorY - 40, cx - spread - 48, floorY - 40, { color: tp.mg, lineWidth: 2.0 });
    drawTikzStealthArrow(ctx, cx + spread + 82, floorY - 40, cx + spread + 48, floorY - 40, { color: tp.mg, lineWidth: 2.0 });
    pushLabel(q, 'W', cx - spread - 92, floorY - 40, { tp, lPal, color: tp.mg, align: 'right', fontSize: 10.5 });
    pushLabel(q, 'W', cx + spread + 92, floorY - 40, { tp, lPal, color: tp.mg, align: 'left', fontSize: 10.5 });
  }

  if (!hideHeader) {
    pushLabel(q, `ลิ่มผ่าแยก  •  IMA = ${sol.ima.toFixed(2)}  •  ${sol.isSelfLocking ? 'ล็อกตัวเอง' : 'เด้งกลับได้'}`, cx, rect.y + 18, {
      tp, lPal, color: tp.accent, fontSize: compact ? 10.5 : 12, weight: '700'
    });
  }
  flushQueue(ctx, q, rect, tp, lPal, compact);
}

// =========================================================================
// 4A: WHEEL & AXLE  |  4B: ACME SCREW JACK
// =========================================================================
function drawDiagramWheelScrew(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const q = [];
  const isScrew = state.activeMode === 'screw' || state.mode4SubView === '4B';
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.48;

  if (!isScrew) {
    const ev = evaluateWheelAxleAt(state.progress4 ?? 0.35, state);
    const sol = ev.solution;
    const Rpx = clamp(Math.min(rect.w, rect.h) * 0.28 * (sol.wheelRadiusM / 0.60), 54, 108);
    const rpx = clamp(Rpx * (sol.axleRadiusM / sol.wheelRadiusM), 16, Rpx * 0.62);

    // Outer wheel + inner axle
    drawTikzPulley(ctx, cx, cy, Rpx, {
      color: tp.ink, fill: 'rgba(2, 132, 199, 0.14)', axleColor: tp.ink, groove: false, spokeAngle: ev.angleRad, lineWidth: 2.0
    });
    drawTikzPulley(ctx, cx, cy, rpx, {
      color: tp.ink, fill: tp.woodFill, axleColor: tp.ink, groove: false, spokeAngle: ev.angleRad, lineWidth: 1.8
    });

    // Rim-tangent ropes (load on left axle rim, effort on right wheel rim)
    const loadY = cy + Rpx * 0.85 - ev.progress * 26;
    const effY = cy + Rpx * 0.60 + ev.progress * 26;
    ctx.strokeStyle = tp.ek;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx - rpx, cy); ctx.lineTo(cx - rpx, loadY);
    ctx.moveTo(cx + Rpx, cy); ctx.lineTo(cx + Rpx, effY);
    ctx.stroke();

    drawTikzMassBlock(ctx, cx - rpx, loadY + 14, 34, 24, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
    pushLabel(q, 'W', cx - rpx, loadY + 14, { tp, lPal, color: tp.mg, fontSize: 11, weight: '700' });

    drawTikzStealthArrow(ctx, cx + Rpx, effY, cx + Rpx, effY + 42, { color: tp.f, lineWidth: 2.3, originDot: true });
    pushLabel(q, `E = ${sol.effortN.toFixed(0)} N`, cx + Rpx + 12, effY + 34, { tp, lPal, color: tp.f, align: 'left', fontSize: 11, weight: '700' });

    // Radii dimension lines
    drawTikzStealthArrow(ctx, cx, cy, cx + Rpx * 0.72, cy - Rpx * 0.69, { color: tp.p, lineWidth: 1.5 });
    pushLabel(q, `R=${sol.wheelRadiusM.toFixed(2)}m`, cx + Rpx * 0.56, cy - Rpx * 0.58 - 10, { tp, lPal, color: tp.p, fontSize: 10 });
    drawTikzStealthArrow(ctx, cx, cy, cx - rpx, cy, { color: tp.v, lineWidth: 1.5 });
    pushLabel(q, `r=${sol.axleRadiusM.toFixed(2)}m`, cx - rpx * 0.5, cy - 12, { tp, lPal, color: tp.v, fontSize: 10 });

    if (state.showFBD) {
      drawTikzStealthArrow(ctx, cx - rpx, loadY + 26, cx - rpx, loadY + 62, { color: tp.mg, lineWidth: 2.0, originDot: true });
      drawTikzStealthArrow(ctx, cx - rpx, loadY - 2, cx - rpx, loadY - 34, { color: tp.n, lineWidth: 2.0, originDot: true });
      pushLabel(q, 'T', cx - rpx - 12, loadY - 18, { tp, lPal, color: tp.n, align: 'right', fontSize: 10.5 });
      drawTikzTorqueArc(ctx, cx, cy, rpx + 18, { dir: 'cw', color: tp.f, lineWidth: 1.6 });
    }

    if (!hideHeader) {
      pushLabel(q, `ล้อและเพลา  •  IMA = ${sol.ima.toFixed(2)}  •  η = ${sol.efficiencyPct.toFixed(1)}%`, cx, rect.y + 18, {
        tp, lPal, color: tp.accent, fontSize: compact ? 10.5 : 12, weight: '700'
      });
    }
    flushQueue(ctx, q, rect, tp, lPal, compact);
    return;
  }

  // 4B: Acme Screw Jack Diagram (with helix triangle inset)
  const ev = evaluateScrewJackAt(state.progress4 ?? 0.35, state);
  const sol = ev.solution;
  const floorY = rect.y + rect.h * 0.80;
  drawTikzHatchedSurface(ctx, cx - 130, floorY, cx + 130, floorY, { side: 'below', color: tp.ink, hatchColor: tp.hatch });

  // Jack housing trapezoid
  ctx.save();
  ctx.fillStyle = tp.blockFill;
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - 46, floorY);
  ctx.lineTo(cx + 46, floorY);
  ctx.lineTo(cx + 28, floorY - 52);
  ctx.lineTo(cx - 28, floorY - 52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Threaded shaft
  const shaftTop = floorY - 126 - ev.progress * 26;
  ctx.fillStyle = tp.blockAltFill;
  ctx.fillRect(cx - 16, shaftTop, 32, floorY - 52 - shaftTop);
  ctx.strokeRect(cx - 16, shaftTop, 32, floorY - 52 - shaftTop);
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.4;
  for (let y = shaftTop + 8; y < floorY - 54; y += 11) {
    ctx.beginPath();
    ctx.moveTo(cx - 16, y + 3);
    ctx.lineTo(cx + 16, y - 3);
    ctx.stroke();
  }
  ctx.restore();

  // Handle crank arm R & top load W
  const armW = clamp(sol.handleRadiusM * 190, 62, 128);
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, shaftTop + 6);
  ctx.lineTo(cx + armW, shaftTop + 6);
  ctx.stroke();
  drawTikzMassBlock(ctx, cx, shaftTop - 16, 84, 28, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
  pushLabel(q, `W = ${(sol.loadN / 1000).toFixed(2)} kN`, cx, shaftTop - 16, { tp, lPal, color: tp.mg, fontSize: 10.2, weight: '700' });

  // Textbook tangential rotation symbol (⊗ into screen) at crank knob
  const knobX = cx + armW;
  const knobY = shaftTop + 6;
  ctx.save();
  ctx.strokeStyle = tp.f;
  ctx.fillStyle = tp.bg;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(knobX, knobY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(knobX - 5.5, knobY - 5.5);
  ctx.lineTo(knobX + 5.5, knobY + 5.5);
  ctx.moveTo(knobX + 5.5, knobY - 5.5);
  ctx.lineTo(knobX - 5.5, knobY + 5.5);
  ctx.stroke();
  drawTikzTorqueArc(ctx, knobX, knobY, 15, { dir: 'cw', color: tp.f, lineWidth: 1.3 });
  ctx.restore();
  pushLabel(q, `E = ${sol.effortMoveN.toFixed(1)} N (⊗ ตั้งฉากเข้าหน้าจอ)`, knobX + 14, knobY - 22, { tp, lPal, color: tp.f, align: 'left', fontSize: 10.0, weight: '700' });
  drawTikzDimensionLine(ctx, cx, shaftTop + 34, cx + armW, shaftTop + 34, { color: tp.p });
  pushLabel(q, `R = ${sol.handleRadiusM.toFixed(2)} m`, cx + armW * 0.5, shaftTop + 47, { tp, lPal, color: tp.p, fontSize: 10 });

  if (state.showFBD) {
    drawTikzStealthArrow(ctx, cx, shaftTop - 30, cx, shaftTop - 58, { color: tp.n, lineWidth: 2.0, originDot: true });
    pushLabel(q, 'N', cx - 10, shaftTop - 52, { tp, lPal, color: tp.n, align: 'right', fontSize: 10.5, weight: '700' });
    drawTikzTorqueArc(ctx, cx, shaftTop + 6, 22, { dir: 'ccw', color: tp.f, lineWidth: 1.7 });
  }

  // Unwrapped thread triangle inset (bottom-left)
  if (!compact) {
    const tx = rect.x + 26;
    const ty = floorY - 12;
    const tw = 86;
    const th = clamp(tw * Math.tan(sol.lambdaDeg * DEG2RAD) * 1.8, 18, 48);
    ctx.strokeStyle = tp.muted;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tx, ty); ctx.lineTo(tx + tw, ty); ctx.lineTo(tx + tw, ty - th); ctx.closePath();
    ctx.stroke();
    pushLabel(q, `λ=${sol.lambdaDeg.toFixed(1)}°`, tx + 34, ty - 10, { tp, lPal, color: tp.angle, fontSize: 9.5 });
    pushLabel(q, `p=${sol.pitchMm}mm`, tx + tw + 6, ty - th * 0.5, { tp, lPal, color: tp.p, align: 'left', fontSize: 9.5 });
  }

  if (!hideHeader) {
    const status = sol.isSelfLocking ? 'ล็อกตัวเอง (φs ≥ λ)' : 'ไหลรูดได้ (φs < λ)';
    pushLabel(q, `สกรูแม่แรง  •  IMA = ${sol.ima.toFixed(0)}  •  ${status}`, cx, rect.y + 18, {
      tp, lPal, color: sol.isSelfLocking ? tp.ep : tp.mg, fontSize: compact ? 10.5 : 12, weight: '700'
    });
  }
  void computeExternalTangent2D;
  flushQueue(ctx, q, rect, tp, lPal, compact);
}

function drawDiagramSandbox(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const stages = state.sandboxStages || [];
  const chainRes = solveCompoundChain({
    loadN: state.sandboxLoadN ?? 1200,
    stages,
    outputDisplacementM: state.sandboxDispM ?? 0.5,
    g: state.g
  });
  const layout = computeCompoundBenchLayout(stages, chainRes, state.sandboxProgress ?? 0.35);
  const q = [];

  const scX = Math.min(1, (rect.w - 48) / Math.max(260, layout.totalWidth));
  const scY = Math.min(1, (rect.h - 44) / 360);
  const sc = Math.min(scX, scY);
  const offX = rect.x + (rect.w - layout.totalWidth * scX) * 0.5;
  const offY = rect.y + (rect.h - 330 * scY) * 0.5 - 46 * scY;
  const sx = (x) => offX + x * scX;
  const sy = (y) => offY + y * scY;

  // Overhead gantry beam & hatched floor
  const ceilY = sy(layout.ceilY);
  const floorY = sy(layout.floorY);
  drawTikzHatchedSurface(ctx, rect.x + 20, ceilY, rect.x + rect.w - 20, ceilY, { side: 'above', depth: 8, spacing: 8, color: tp.ink, hatchColor: tp.hatch });
  drawTikzHatchedSurface(ctx, rect.x + 20, floorY, rect.x + rect.w - 20, floorY, { side: 'below', depth: 9, spacing: 8, color: tp.ink, hatchColor: tp.hatch });

  // Guide pulleys
  for (const gp of layout.guidePulleys) {
    drawTikzPulley(ctx, sx(gp.x), sy(gp.y), Math.max(6, gp.r * sc), { color: tp.ink, fill: tp.woodFill, bracket: 'top', bracketLen: Math.max(6, sy(gp.y) - ceilY) });
  }

  // Stage mechanical symbols
  for (const st of layout.stages) {
    const cx = sx(st.sx);
    const type = st.stage.type;
    if (type === 'wheel') {
      const wy = sy(st.geom.standY);
      const sbProg = state.sandboxProgress ?? 0.35;
      drawTikzPulley(ctx, cx, wy, st.geom.R * sc, { color: tp.ink, fill: tp.blockAltFill, groove: false, spokeAngle: -sbProg * Math.PI * 2 });
      drawTikzPulley(ctx, cx, wy, st.geom.rPx * sc, { color: tp.ink, fill: tp.woodFill, groove: false, spokeAngle: -sbProg * Math.PI * 2 });
      // Effort rope hanging vertically tangent from left rim of large wheel
      if (st.geom.effortStart) {
        ctx.save();
        ctx.strokeStyle = tp.ek;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(sx(st.geom.effortStart.x), sy(st.geom.effortStart.y));
        ctx.lineTo(sx(st.inAnchor.x), sy(st.inAnchor.y));
        ctx.stroke();
        ctx.restore();
      }
    } else if (type === 'pulley') {
      const botY = sy(st.geom.lowerBotY ?? st.geom.botY);
      // Upper & lower tandem block straps
      ctx.save();
      ctx.strokeStyle = tp.ink;
      ctx.lineWidth = 2.0;
      if (st.geom.upperStrap) {
        ctx.beginPath();
        ctx.moveTo(sx(st.geom.upperStrap.x), sy(st.geom.upperStrap.yTop));
        ctx.lineTo(sx(st.geom.upperStrap.x), sy(st.geom.upperStrap.yBot));
        ctx.stroke();
      }
      if (st.geom.lowerStrap) {
        ctx.beginPath();
        ctx.moveTo(sx(st.geom.lowerStrap.x), sy(st.geom.lowerStrap.yTop));
        ctx.lineTo(sx(st.geom.lowerStrap.x), sy(st.geom.lowerStrap.yBot));
        ctx.stroke();
      }
      ctx.restore();
      // Exact external tangent rope segments
      ctx.save();
      ctx.strokeStyle = tp.ek;
      ctx.lineWidth = 1.9;
      for (const strand of (st.geom.internalStrands || [])) {
        ctx.beginPath();
        ctx.moveTo(sx(strand.p1.x), sy(strand.p1.y));
        ctx.lineTo(sx(strand.p2.x), sy(strand.p2.y));
        ctx.stroke();
      }
      ctx.restore();
      // Upper fixed & lower movable stepped tandem sheaves
      for (const sh of (st.geom.topSheaves || [])) {
        drawTikzPulley(ctx, sx(sh.x), sy(sh.y), Math.max(5, sh.r * sc), { color: tp.ink, fill: tp.woodFill, bracket: 'none' });
      }
      for (const sh of (st.geom.botSheaves || [])) {
        drawTikzPulley(ctx, sx(sh.x), sy(sh.y), Math.max(5, sh.r * sc), { color: tp.ink, fill: tp.woodFill, bracket: 'none' });
      }
      // Circular rope wrap arcs on each sheave
      ctx.save();
      ctx.strokeStyle = tp.ek;
      ctx.lineWidth = 2.0;
      for (const w of (st.geom.wraps || [])) {
        ctx.beginPath();
        ctx.arc(sx(w.cx), sy(w.cy), Math.max(5, w.r * sc), w.startAngle, w.endAngle, false);
        ctx.stroke();
      }
      ctx.restore();
      if (st.geom.becket) {
        ctx.save();
        ctx.fillStyle = tp.bg;
        ctx.strokeStyle = tp.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx(st.geom.becket.x), sy(st.geom.becket.y), 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (state.showFBD) {
        const upLen = Math.max(24, 34 * scY);
        drawTikzStealthArrow(ctx, cx - 18 * sc, botY - 8 * sc, cx - 18 * sc, botY - 8 * sc - upLen, { color: tp.n, lineWidth: 2.0, originDot: true });
        pushLabel(q, `${st.geom.strands}T`, cx - 28 * sc, botY - 12 * sc - upLen * 0.5, { tp, lPal, color: tp.n, align: 'right', fontSize: 9.2, weight: '700' });
      }
    } else if (type === 'lever') {
      drawTikzFulcrum(ctx, cx, sy(st.geom.pivotY), { size: 18 * sc, color: tp.ink, fill: tp.blockFill, hatchColor: tp.hatch });
      ctx.strokeStyle = tp.ink; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(sx(st.inAnchor.x), sy(st.inAnchor.y)); ctx.lineTo(sx(st.outAnchor.x), sy(st.outAnchor.y)); ctx.stroke();
    } else if (type === 'inclined') {
      ctx.fillStyle = tp.blockFill; ctx.strokeStyle = tp.ink; ctx.lineWidth = 1.6;
      const x0 = sx(st.geom.x0); const y0 = sy(st.geom.y0);
      const x1 = sx(st.geom.x0 + st.geom.rampLen * Math.cos(st.geom.th));
      const y1 = sy(st.geom.y0 - st.geom.rampLen * Math.sin(st.geom.th));
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Animated load crate sliding along ramp
      ctx.save();
      ctx.translate(sx(st.inAnchor.x), sy(st.inAnchor.y));
      ctx.rotate(-st.geom.th);
      drawTikzMassBlock(ctx, 0, 0, 26 * sc, 18 * sc, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
      ctx.restore();
    } else if (type === 'wedge') {
      const hw = (st.geom.halfW || 22) * sc;
      const topY = sy(st.geom.wedgeTopY ?? (layout.floorY - 92));
      const tipY = sy(st.geom.wedgeTipY ?? (layout.floorY - 18));
      const spPx = (st.geom.spreadPx || 0) * sc;
      const bW = 24 * sc;
      const bH = 52 * sc;
      drawTikzMassBlock(ctx, cx - spPx - bW * 0.5, floorY - bH * 0.5, bW, bH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
      drawTikzMassBlock(ctx, cx + spPx + bW * 0.5, floorY - bH * 0.5, bW, bH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
      ctx.fillStyle = tp.blockAltFill; ctx.strokeStyle = tp.ink; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx - hw, topY); ctx.lineTo(cx + hw, topY); ctx.lineTo(cx, tipY); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      // screw: animated shaft lift matching outAnchor.y
      const sTop = sy(st.outAnchor.y);
      drawTikzMassBlock(ctx, cx, floorY - 16 * sc, 42 * sc, 32 * sc, { fill: tp.blockFill, stroke: tp.ink, comDot: false });
      ctx.save();
      ctx.fillStyle = tp.blockAltFill;
      ctx.strokeStyle = tp.ink;
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - 10 * sc, sTop, 20 * sc, Math.max(12, floorY - 32 * sc - sTop));
      ctx.strokeRect(cx - 10 * sc, sTop, 20 * sc, Math.max(12, floorY - 32 * sc - sTop));
      ctx.restore();
    }
    pushLabel(q, `${st.labelText} (IMA ${st.res.ima.toFixed(1)})`, cx, ceilY - 16, { tp, lPal, color: tp.ink, fontSize: compact ? 8.8 : 10.2, weight: '600' });
  }

  // Connections between stages: exact taut external tangents + guide pulley groove wrap arc (ZERO mid-air kinks!)
  for (const conn of layout.connections) {
    ctx.save();
    ctx.strokeStyle = conn.connected ? tp.ek : tp.mg;
    ctx.lineWidth = conn.connected ? 2.0 : 1.7;
    if (!conn.connected) ctx.setLineDash([5, 4]);
    if (Array.isArray(conn.segments) && conn.segments.length > 0) {
      for (const seg of conn.segments) {
        ctx.beginPath();
        ctx.moveTo(sx(seg.p1.x), sy(seg.p1.y));
        ctx.lineTo(sx(seg.p2.x), sy(seg.p2.y));
        ctx.stroke();
      }
      if (conn.connected && conn.wrapArc) {
        const wa = conn.wrapArc;
        ctx.beginPath();
        const steps = 12;
        let sweep = wa.endAngle - wa.startAngle;
        while (sweep < -Math.PI) sweep += Math.PI * 2;
        while (sweep > Math.PI) sweep -= Math.PI * 2;
        for (let k = 0; k <= steps; k += 1) {
          const ang = wa.startAngle + (sweep * k) / steps;
          const ax = sx(wa.cx + wa.r * Math.cos(ang));
          const ay = sy(wa.cy + wa.r * Math.sin(ang));
          if (k === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      conn.routePts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(sx(pt.x), sy(pt.y));
        else ctx.lineTo(sx(pt.x), sy(pt.y));
      });
      ctx.stroke();
    }
    ctx.restore();
    if (!conn.connected) {
      pushLabel(q, 'ข้อต่อหลุด', sx((conn.outAnchor.x + conn.target.x) * 0.5), sy(layout.ceilY + 46), { tp, lPal, color: tp.mg, fontSize: 9.8, weight: '700' });
    } else if (state.showFBD && Number.isFinite(conn.forceN) && conn.midForcePos && conn.midForceDir) {
      const sub = ['₁', '₂', '₃', '₄'][conn.index] || String(conn.index + 1);
      const fx0 = sx(conn.midForcePos.x);
      const fy0 = sy(conn.midForcePos.y);
      const vLen = 30;
      const fx1 = fx0 + conn.midForceDir.x * vLen;
      const fy1 = fy0 + conn.midForceDir.y * vLen;
      drawTikzStealthArrow(ctx, fx0, fy0, fx1, fy1, { color: tp.n, lineWidth: 2.1, originDot: true });
      pushLabel(q, `F${sub} = ${conn.forceN.toFixed(0)} N`, (fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5 + 18, { tp, lPal, color: tp.n, fontSize: 9.2, weight: '700' });
    }
  }

  // Input E arrow & Output load W block (mounted on ramp carriage when last stage is inclined!)
  const first = layout.stages[0];
  if (first) {
    const eX0 = sx(first.inAnchor.x);
    const eY0 = sy(first.inAnchor.y);
    let eDx = 0;
    let eDy = 38;
    if (first.stage.type === 'inclined') {
      const th1 = first.geom.th || 0.46;
      eDx = Math.cos(th1) * 38;
      eDy = -Math.sin(th1) * 38;
    }
    drawTikzStealthArrow(ctx, eX0, eY0, eX0 + eDx, eY0 + eDy, { color: tp.f, lineWidth: 2.3, originDot: true });
    pushLabel(q, `E=${Number.isFinite(chainRes.effortTotalN) ? chainRes.effortTotalN.toFixed(0) : '∞'}N`, eX0 + eDx - 10, eY0 + eDy - 6, { tp, lPal, color: tp.f, align: 'right', fontSize: 10, weight: '700' });
  }
  const lx = sx(layout.loadBox.x);
  const ly = sy(layout.loadBox.y);
  const boxW = Math.max(36, 48 * sc);
  const boxH = Math.max(24, 30 * sc);
  const last = layout.stages[layout.stages.length - 1];
  const mountMode = layout.loadBox.mountMode || (layout.loadBox.onRamp ? 'on-ramp' : 'hanging');
  if (mountMode === 'on-ramp') {
    pushLabel(q, 'W', lx, ly, { tp, lPal, color: tp.mg, fontSize: 11, weight: '700' });
  } else if (mountMode === 'on-screw-cap') {
    // Sit flush atop screw shaft with NO hanging sling piercing the threaded shaft
    const capTopY = last ? sy(last.outAnchor.y) : ly + boxH * 0.5;
    drawTikzMassBlock(ctx, lx, capTopY - boxH * 0.5, boxW, boxH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
    pushLabel(q, 'W', lx, capTopY - boxH * 0.5, { tp, lPal, color: tp.mg, fontSize: 11, weight: '700' });
  } else if (mountMode === 'wedge-split') {
    // Positioned cleanly to the right of right wood block bR with a short horizontal contact strut
    const bRightX = last ? sx(last.sx + (last.geom.spreadPx || 0) + 24) : lx - boxW * 0.5 - 12;
    const wCenterX = Math.max(lx, bRightX + boxW * 0.5 + 14);
    ctx.save();
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(bRightX, ly);
    ctx.lineTo(wCenterX - boxW * 0.5, ly);
    ctx.stroke();
    ctx.restore();
    drawTikzMassBlock(ctx, wCenterX, ly, boxW, boxH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
    pushLabel(q, 'W', wCenterX, ly, { tp, lPal, color: tp.mg, fontSize: 11, weight: '700' });
  } else {
    if (last) {
      ctx.save();
      ctx.strokeStyle = tp.ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sx(last.outAnchor.x), sy(last.outAnchor.y));
      ctx.lineTo(lx, ly - boxH * 0.5);
      ctx.stroke();
      ctx.restore();
    }
    drawTikzMassBlock(ctx, lx, ly, boxW, boxH, { fill: tp.woodFill, stroke: tp.ink, comDot: false });
    pushLabel(q, 'W', lx, ly, { tp, lPal, color: tp.mg, fontSize: 11, weight: '700' });
  }
  if (state.showFBD) {
    drawTikzStealthArrow(ctx, lx, ly + 15, lx, ly + 48, { color: tp.mg, lineWidth: 2.1, originDot: true });
    pushLabel(q, `${chainRes.loadN.toFixed(0)} N`, lx + 8, ly + 40, { tp, lPal, color: tp.mg, align: 'left', fontSize: 9.8 });
  }

  if (!hideHeader) {
    pushLabel(q, `Sandbox เครื่องกลประกอบ  •  IMA รวม = ${chainRes.imaTotal.toFixed(2)}  •  η รวม = ${chainRes.efficiencyTotalPct.toFixed(1)}%`, rect.x + rect.w * 0.5, rect.y + 18, {
      tp, lPal, color: tp.accent, fontSize: compact ? 10 : 11.5, weight: '700'
    });
  }
  flushQueue(ctx, q, rect, tp, lPal, compact);
}

export function renderModeDiagram2D(ctx, rect, state = {}, { isDark = true, transparentBg = false, printWhite = false, hideHeader = false, compact = false } = {}) {
  const tp = getTikzPalette(isDark, { transparentBg, printWhite });
  const lPal = getCleanLabelColors(tp.isDark);
  const effHideHeader = printWhite ? true : hideHeader;

  ctx.save();
  if (printWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else if (!transparentBg) {
    ctx.fillStyle = tp.bg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  const mode = state.activeMode || 'lever';
  if (mode === 'lever' || mode === 'mode1') drawDiagramLever(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else if (mode === 'pulley' || mode === 'mode2') drawDiagramPulley(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else if (mode === 'inclined' || mode === 'wedge' || mode === 'mode3') drawDiagramInclineWedge(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else if (mode === 'wheel' || mode === 'screw' || mode === 'mode4') drawDiagramWheelScrew(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else drawDiagramSandbox(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  ctx.restore();
}
