/**
 * Mode 2 Pure Physics Solver: ALL 6 Pulley Subtypes
 *   fixed, movable (angled pull), system1 (2^n), system2 (Block & Tackle n),
 *   system3 (2^n - 1, exact sum(ropeTensions) === loadN), weston (differential 2R/(R-r))
 * Zero DOM / Canvas / Three.js imports.
 */

import {
  G_DEFAULT,
  DEG2RAD,
  clampNum,
  normalizeGravity,
  computeExternalTangent2D
} from '../../share/realworld/physics-solvers.js?v=10';

export const PULLEY_SUBTYPES = Object.freeze([
  { id: 'fixed', nameTh: 'รอกเดี่ยวตายตัว', imaFormula: 'IMA = 1' },
  { id: 'movable', nameTh: 'รอกเดี่ยวเคลื่อนที่', imaFormula: 'IMA = 2 cos α' },
  { id: 'system1', nameTh: 'รอกพวงระบบที่ 1', imaFormula: 'IMA = 2ⁿ' },
  { id: 'system2', nameTh: 'รอกพวงระบบที่ 2 (Block & Tackle)', imaFormula: 'IMA = n' },
  { id: 'system3', nameTh: 'รอกพวงระบบที่ 3', imaFormula: 'IMA = 2ⁿ − 1' },
  { id: 'weston', nameTh: 'รอกต่างรัศมี (Weston)', imaFormula: 'IMA = 2R / (R − r)' }
]);

export const PULLEY_PRESETS = Object.freeze({
  fixed: { subtype: 'fixed', pulleyType: 'fixed', count: 1, labelTh: 'ตายตัว (1)' },
  movable: { subtype: 'movable', pulleyType: 'movable', count: 2, labelTh: 'เคลื่อนที่ (2)' },
  system1: { subtype: 'system1', pulleyType: 'system1', count: 3, labelTh: 'ระบบ 1 (2³)' },
  system2: { subtype: 'system2', pulleyType: 'system2', count: 4, labelTh: 'ระบบ 2 (4 เส้น)' },
  system3: { subtype: 'system3', pulleyType: 'system3', count: 3, labelTh: 'ระบบ 3 (2³−1)' },
  weston: { subtype: 'weston', pulleyType: 'weston', count: 2, labelTh: 'Weston' }
});

function normalizeSubtype(params = {}) {
  const raw = params.subtype || params.pulleyType || 'system2';
  if (raw === 'block') return 'system2';
  return ['fixed', 'movable', 'system1', 'system2', 'system3', 'weston'].includes(raw) ? raw : 'system2';
}

export function solvePulley(params = {}, overrideLoadN = null, overrideOutputDispM = null) {
  const g = normalizeGravity(params.g, G_DEFAULT);
  const subtype = normalizeSubtype(params);
  const count = Math.round(clampNum(params.count ?? params.strandCount, subtype === 'system1' ? 1 : 2, subtype === 'system2' ? 6 : 5, subtype === 'system2' ? 4 : 3));
  const angleDeg = clampNum(params.angleDeg, 0, 65, 0);
  const mu = clampNum(params.mu ?? params.muAxle, 0, 0.45, 0);
  const pulleyMassKg = subtype === 'fixed' ? 0 : clampNum(params.pulleyMassKg, 0, 20, 0);
  const outerRadiusM = clampNum(params.outerRadiusM, 0.16, 0.60, 0.24);
  const innerRadiusM = clampNum(params.innerRadiusM, 0.06, Math.max(0.06, outerRadiusM - 0.01), Math.min(0.18, outerRadiusM - 0.01));

  const loadN = overrideLoadN !== null && Number.isFinite(Number(overrideLoadN))
    ? Math.max(0, Number(overrideLoadN))
    : (params.loadN !== undefined ? Math.max(0, Number(params.loadN)) : clampNum(params.loadMassKg ?? params.pulleyLoadMassKg, 1, 200, 40) * g);
  const sW = clampNum(overrideOutputDispM ?? params.outputDisplacementM ?? params.liftHeightM, 0.05, 2.0, 0.5);
  const wp = pulleyMassKg * g;
  const gamma = 1 + mu;

  let ima = 1;
  let effortN = loadN;
  let ropeTensions = [];
  let pullDir = 'down';
  let selfLocking = false;
  let overAssisted = false;
  let formulaTex = '\\mathrm{IMA} = 1';

  if (subtype === 'fixed') {
    ima = 1;
    effortN = loadN * gamma;
    ropeTensions = [loadN];
    pullDir = 'down';
    formulaTex = '\\mathrm{IMA} = 1,\\; s_E = s_W';
  } else if (subtype === 'movable') {
    const cosA = Math.max(0.15, Math.cos(angleDeg * DEG2RAD));
    ima = 2 * cosA;
    const t1 = (loadN + wp) / ((1 + gamma) * cosA);
    const t2 = t1 * gamma;
    ropeTensions = [t1, t2];
    effortN = t2;
    pullDir = 'up';
    formulaTex = angleDeg > 0 ? '\\mathrm{IMA} = 2\\cos\\alpha' : '\\mathrm{IMA} = 2,\\; s_E = 2\\,s_W';
  } else if (subtype === 'system1') {
    ima = Math.pow(2, count);
    // Work bottom-up across `count` movable pulleys
    let T = loadN;
    for (let i = 0; i < count; i += 1) {
      T = (T + wp) / (1 + gamma) * gamma;
      ropeTensions.push(T);
    }
    effortN = T;
    pullDir = 'down';
    formulaTex = `\\mathrm{IMA} = 2^{${count}} = ${ima}`;
  } else if (subtype === 'system2') {
    ima = count;
    let geom = 0;
    for (let k = 0; k < count; k += 1) geom += Math.pow(gamma, k);
    const t1 = (loadN + wp) / geom;
    for (let k = 0; k < count; k += 1) ropeTensions.push(t1 * Math.pow(gamma, k));
    effortN = ropeTensions[count - 1] * gamma;
    pullDir = 'down';
    formulaTex = `\\mathrm{IMA} = n = ${count},\\; s_E = ${count}\\,s_W`;
  } else if (subtype === 'system3') {
    // IMA = 2^n - 1; bottom-most pulley hangs from ceiling? Standard System 3:
    // Uppermost pulley fixed, all n ropes tied directly to the load bar.
    // T_1 = E (effort), T_2 = (2 T_1 + wp)/gamma? Using exact static equilibrium:
    // T_i = (T_{i-1} * (1 + gamma) - wp) going from fixed top downward, normalized so sum(T) === loadN!
    ima = Math.pow(2, count) - 1;
    // Express each T_k = a_k * E - b_k * wp where T_1 = E (a_1 = 1, b_1 = 0)
    // Pulley k equilibrium (going top to bottom): T_k * gamma = T_{k-1} + ... -> T_k = (2 / (1 + 1/gamma))?
    // Simple exact model preserving friction & sum(T) === loadN:
    const alpha = new Array(count).fill(0);
    const beta = new Array(count).fill(0);
    alpha[count - 1] = 1;
    beta[count - 1] = 0;
    for (let i = count - 2; i >= 0; i -= 1) {
      // Lower pulley supports two strands of the upper rope: T_i = (1 + gamma) * T_{i+1} + wp
      alpha[i] = (1 + (1 / gamma)) * alpha[i + 1];
      beta[i] = (1 + (1 / gamma)) * beta[i + 1] + (wp / gamma);
    }
    const sumA = alpha.reduce((s, v) => s + v, 0);
    const sumB = beta.reduce((s, v) => s + v, 0);
    const E = (loadN - sumB) / Math.max(1e-9, sumA);
    if (E <= 0) {
      overAssisted = true;
      effortN = 0;
      const rawT = new Array(count).fill(loadN / count);
      ropeTensions = rawT;
    } else {
      effortN = E;
      ropeTensions = alpha.map((a, idx) => a * E + beta[idx]);
    }
    pullDir = 'down';
    formulaTex = `\\mathrm{IMA} = 2^{${count}} - 1 = ${ima}`;
  } else {
    // Weston differential pulley: IMA = 2R / (R - r)
    const R = outerRadiusM;
    const r = Math.min(innerRadiusM, R - 0.01);
    ima = (2 * R) / (R - r);
    const effFactor = 1 + mu * 4;
    const tEach = (loadN + wp) * 0.5;
    ropeTensions = [tEach, tEach];
    effortN = (loadN + wp) * (R - r) * effFactor / (2 * R);
    if (mu > 0) {
      // Include differential chain slip resistance scaling with R/(R-r)
      effortN = ((loadN + wp) * ((R - r) + mu * (R + r))) / (2 * R);
    }
    pullDir = 'down';
    formulaTex = '\\mathrm{IMA} = \\frac{2R}{R - r}';
  }

  const sE = sW * ima;
  const isIdeal = pulleyMassKg === 0 && mu === 0;
  const workOutJ = loadN * sW;
  const workInJ = isIdeal ? workOutJ : effortN * sE;
  const workLossJ = isIdeal ? 0 : Math.max(0, workInJ - workOutJ);
  const efficiencyPct = isIdeal ? 100 : (workInJ > 1e-9 ? clampNum((workOutJ / workInJ) * 100, 0, 100, 0) : (overAssisted ? 100 : 0));
  const ama = isIdeal ? ima : (effortN > 1e-9 ? loadN / effortN : 0);

  if (subtype === 'weston' && efficiencyPct <= 50) selfLocking = true;

  return {
    type: 'pulley',
    g,
    subtype,
    pulleyType: subtype,
    count,
    strandCount: subtype === 'fixed' ? 1 : (subtype === 'movable' ? 2 : count),
    angleDeg,
    loadN,
    loadMassKg: loadN / g,
    pulleyMassKg,
    pulleyWeightN: wp,
    mu,
    muAxle: mu,
    outerRadiusM,
    innerRadiusM,
    ropeTensions,
    strandTensions: ropeTensions,
    effortN,
    pullDir,
    ima,
    ama,
    sW,
    sE,
    sOut: sW,
    sIn: sE,
    workOutJ,
    workInJ,
    workLossJ,
    efficiencyPct,
    selfLocking,
    overAssisted,
    formulaTex
  };
}

export function evaluatePulleyAt(progress = 0, params = {}) {
  const sol = solvePulley(params);
  const p = clampNum(progress, 0, 1, 0);
  return {
    solution: sol,
    progress: p,
    liftY: p * sol.sW,
    pullDispM: p * sol.sE,
    wInNow: sol.workInJ * p,
    wOutNow: sol.workOutJ * p,
    wLossNow: sol.workLossJ * p
  };
}

/**
 * Pure geometry helpers (world coords: +x right, +y up).
 */
function computePointToCircleTangentWorld(pt, circle, xSide = 1) {
  const dx = pt.x - circle.x;
  const dy = pt.y - circle.y;
  const d = Math.hypot(dx, dy);
  if (d <= circle.r + 1e-6) {
    const ang = xSide >= 0 ? 0 : Math.PI;
    return { x: circle.x + xSide * circle.r, y: circle.y, angle: ang };
  }
  const theta = Math.atan2(dy, dx);
  const beta = Math.acos(clampNum(circle.r / d, -1, 1, 0));
  const a1 = theta + beta;
  const a2 = theta - beta;
  const s1 = Math.cos(a1) * xSide;
  const s2 = Math.cos(a2) * xSide;
  let a;
  if (s1 >= 0 && s2 < 0) a = a1;
  else if (s2 >= 0 && s1 < 0) a = a2;
  else a = s1 >= s2 ? a1 : a2;
  return {
    x: circle.x + circle.r * Math.cos(a),
    y: circle.y + circle.r * Math.sin(a),
    angle: a
  };
}

function normAngleInto(a, lo, hi) {
  let out = a;
  const twoPi = Math.PI * 2;
  while (out < lo) out += twoPi;
  while (out > hi) out -= twoPi;
  return out;
}

// CW over the top through +pi/2: start in [pi/2, 3*pi/2], end in [-pi/2, pi/2], aStart > aEnd.
function normUpperWrap(aIn, aOut) {
  const aStart = normAngleInto(aIn, Math.PI * 0.5, Math.PI * 1.5);
  let aEnd = normAngleInto(aOut, -Math.PI * 0.5, Math.PI * 0.5);
  while (aEnd >= aStart) aEnd -= Math.PI * 2;
  return { aStart, aEnd };
}

// CW under the bottom through -pi/2: start in [-pi/2, pi/2], end in [-3*pi/2, -pi/2], aStart > aEnd.
function normLowerWrap(aIn, aOut) {
  const aStart = normAngleInto(aIn, -Math.PI * 0.5, Math.PI * 0.5);
  let aEnd = normAngleInto(aOut, -Math.PI * 1.5, -Math.PI * 0.5);
  while (aEnd >= aStart) aEnd -= Math.PI * 2;
  return { aStart, aEnd };
}

function pickSideExternalTangent(c1, c2, wantSide) {
  // wantSide: -1 for left side (x < 0), +1 for right side (x > 0)
  const tPos = computeExternalTangent2D(c1, c2, 1);
  const tNeg = computeExternalTangent2D(c1, c2, -1);
  const posOk = tPos.p1.x * wantSide >= 0 && tPos.p2.x * wantSide >= 0;
  const negOk = tNeg.p1.x * wantSide >= 0 && tNeg.p2.x * wantSide >= 0;
  if (posOk && !negOk) return tPos;
  if (negOk && !posOk) return tNeg;
  return (tPos.p1.x + tPos.p2.x) * wantSide >= (tNeg.p1.x + tNeg.p2.x) * wantSide ? tPos : tNeg;
}

/**
 * Pure 3D/2D pulley rig geometry across ALL 6 subtypes with exact rim tangents.
 */
export function computePulleyRigGeometry(params = {}, progress = 0) {
  const sol = solvePulley(params);
  const p = clampNum(progress, 0, 1, 0);
  const ceilY = 2.15;
  const floorY = -1.35;
  const rise = p * 0.68;
  const loadY = -0.68 + rise;
  const pullTravel = Math.min(1.05, p * 0.42 * Math.min(4, sol.ima));
  const gantryObstacles = [
    { name: 'post-left', minX: -2.04, maxX: -1.86, minY: floorY, maxY: ceilY + 0.1, minZ: -0.14, maxZ: 0.06 },
    { name: 'post-right', minX: 1.86, maxX: 2.04, minY: floorY, maxY: ceilY + 0.1, minZ: -0.14, maxZ: 0.06 }
  ];

  if (sol.subtype === 'fixed') {
    const fixedP = { id: 'f0', x: 0, y: 1.56, r: 0.28, isFixed: true, z: 0 };
    const effortHandleY = 0.96 - rise;
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [fixedP],
      ropeSegments: [
        { x1: -fixedP.r, y1: fixedP.y, z1: 0, x2: -fixedP.r, y2: loadY + 0.34, z2: 0, z: 0, role: 'load' },
        { x1: fixedP.r, y1: fixedP.y, z1: 0, x2: fixedP.r, y2: effortHandleY, z2: 0, z: 0, role: 'effort' }
      ],
      wraps: [{ cx: 0, cy: fixedP.y, r: fixedP.r, aStart: Math.PI, aEnd: 0, z: 0, block: 'upper', sheaveId: 'f0' }],
      loadAnchor: { x: -fixedP.r, y: loadY + 0.34, z: 0 },
      loadCenter: { x: -fixedP.r, y: loadY, z: 0 },
      effortHandle: { x: fixedP.r, y: effortHandleY, z: 0 },
      effortDir: { x: 0, y: -1, z: 0 },
      rotationAngle: -rise / fixedP.r,
      anchorsToBeam: [{ x: 0, y1: ceilY, y2: fixedP.y + fixedP.r + 0.16, z: 0 }]
    };
  }

  if (sol.subtype === 'movable') {
    const alpha = sol.angleDeg * DEG2RAD;
    const movP = { id: 'm0', x: 0, y: 0.06 + rise, r: 0.28, isFixed: false, z: 0 };
    const tx = movP.x + movP.r * Math.cos(alpha);
    const ty = movP.y - movP.r * Math.sin(alpha);
    const ux = Math.sin(alpha);
    const uy = Math.cos(alpha);
    const maxLen = (ceilY - 0.18 - ty) / Math.max(0.25, uy);
    const L = Math.min(1.15, Math.max(0.35, maxLen));
    const endX = tx + L * ux;
    const endY = ty + L * uy;
    const wrap = normLowerWrap(Math.PI, Math.PI * 2 - alpha);
    // For movable pulley, rope goes under bottom from left (-r, y) CCW to right (+r cos a, -r sin a)
    const movWrap = { cx: movP.x, cy: movP.y, r: movP.r, aStart: Math.PI, aEnd: Math.PI * 2 - alpha, z: 0, block: 'lower', sheaveId: 'm0' };
    void wrap;
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [movP],
      ropeSegments: [
        { x1: -movP.r, y1: ceilY - 0.04, z1: 0, x2: -movP.r, y2: movP.y, z2: 0, z: 0, role: 'load' },
        { x1: tx, y1: ty, z1: 0, x2: endX, y2: endY, z2: 0, z: 0, role: 'effort' }
      ],
      wraps: [movWrap],
      loadAnchor: { x: 0, y: movP.y - movP.r - 0.16, z: 0 },
      loadCenter: { x: 0, y: movP.y - movP.r - 0.44, z: 0 },
      effortHandle: { x: endX, y: endY, z: 0 },
      effortDir: { x: ux, y: uy, z: 0 },
      rotationAngle: rise / movP.r,
      anchorsToBeam: [{ x: -movP.r, y1: ceilY, y2: ceilY - 0.06, z: 0 }]
    };
  }

  if (sol.subtype === 'weston') {
    const R = 0.34;
    const r = 0.21;
    const topF = { id: 'wR', x: 0, y: 1.50, r: R, isFixed: true, z: 0.06 };
    const topS = { id: 'wr', x: 0, y: 1.50, r, isFixed: true, z: -0.06 };
    const mov = { id: 'wm', x: 0, y: 0.04 + rise * 0.6, r: 0.25, isFixed: false, z: 0 };
    const effY = Math.max(floorY + 0.42, 0.72 - pullTravel * 0.5);
    const tLeft = pickSideExternalTangent(topS, mov, -1);
    const tRight = pickSideExternalTangent(mov, topF, 1);
    const movWrap = {
      cx: 0, cy: mov.y, r: mov.r,
      aStart: normAngleInto(tLeft.angle, Math.PI * 0.5, Math.PI * 1.5),
      aEnd: normAngleInto(tRight.angle, Math.PI * 1.5, Math.PI * 2.5),
      z: 0, block: 'lower', sheaveId: 'wm'
    };
    const topWrap = normUpperWrap(tRight.angle, 0);
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [topF, topS, mov],
      ropeSegments: [
        { x1: tLeft.p1.x, y1: tLeft.p1.y, z1: topS.z, x2: tLeft.p2.x, y2: tLeft.p2.y, z2: mov.z, z: -0.03, role: 'load' },
        { x1: tRight.p1.x, y1: tRight.p1.y, z1: mov.z, x2: tRight.p2.x, y2: tRight.p2.y, z2: topF.z, z: 0.03, role: 'load' },
        { x1: R, y1: topF.y, z1: topF.z, x2: R, y2: effY, z2: topF.z, z: topF.z, role: 'effort' }
      ],
      wraps: [
        { cx: 0, cy: topF.y, r: R, aStart: topWrap.aStart, aEnd: topWrap.aEnd, z: topF.z, block: 'upper', sheaveId: 'wR' },
        movWrap
      ],
      loadAnchor: { x: 0, y: mov.y - mov.r - 0.16, z: 0 },
      loadCenter: { x: 0, y: mov.y - mov.r - 0.44, z: 0 },
      effortHandle: { x: R, y: effY, z: topF.z },
      effortDir: { x: 0, y: -1, z: 0 },
      rotationAngle: -rise / R,
      anchorsToBeam: [{ x: 0, y1: ceilY, y2: topF.y + R + 0.16, z: 0 }]
    };
  }

  // System 1 (IMA = 2^n): n movable pulleys + 1 fixed top redirect pulley so effort E pulls vertically downward.
  if (sol.subtype === 'system1') {
    const countP = Math.round(clampNum(sol.count, 1, 5, 3));
    const r = countP >= 5 ? 0.145 : (countP === 4 ? 0.165 : (countP === 3 ? 0.185 : 0.21));
    const hookDrop = r + 0.16;
    const xStart = -((countP + 1) * r) * 0.5;
    const yStep = countP >= 5 ? 0.30 : (countP === 4 ? 0.34 : 0.40);
    const baseMovY = 0.04;
    const pulleys = [];
    const ropeSegments = [];
    const wraps = [];
    const anchorsToBeam = [];

    for (let i = 0; i < countP; i += 1) {
      const px = xStart + i * r;
      const py = baseMovY + i * yStep + rise * Math.pow(0.5, i) * 0.55;
      pulleys.push({ id: `m${i}`, x: px, y: py, r, isFixed: false, block: 'lower', z: 0 });
      anchorsToBeam.push({ x: px - r, y1: ceilY, y2: ceilY - 0.06, z: 0 });
      ropeSegments.push({ x1: px - r, y1: ceilY - 0.04, z1: 0, x2: px - r, y2: py, z2: 0, z: 0, role: 'load' });
      // CCW wrap under bottom from left (pi) through 3*pi/2 to right (2*pi)
      wraps.push({ cx: px, cy: py, r, aStart: Math.PI, aEnd: Math.PI * 2, z: 0, block: 'lower', sheaveId: `m${i}` });
    }
    for (let i = 0; i < countP - 1; i += 1) {
      const curr = pulleys[i];
      const next = pulleys[i + 1];
      ropeSegments.push({
        x1: curr.x + r, y1: curr.y, z1: 0,
        x2: next.x, y2: next.y - hookDrop, z2: 0,
        z: 0, role: 'load'
      });
    }
    const lastMov = pulleys[pulleys.length - 1];
    const topRedirectY = Math.min(ceilY - r - 0.24, Math.max(lastMov.y + 0.38, 1.56));
    const fixedR = { id: 'fRedir', x: lastMov.x + 2 * r, y: topRedirectY, r, isFixed: true, block: 'upper', z: 0 };
    pulleys.push(fixedR);
    anchorsToBeam.push({ x: fixedR.x, y1: ceilY, y2: fixedR.y + r + 0.16, z: 0 });
    ropeSegments.push({
      x1: lastMov.x + r, y1: lastMov.y, z1: 0,
      x2: fixedR.x - r, y2: fixedR.y, z2: 0,
      z: 0, role: 'load'
    });
    wraps.push({ cx: fixedR.x, cy: fixedR.y, r, aStart: Math.PI, aEnd: 0, z: 0, block: 'upper', sheaveId: 'fRedir' });
    const effY = Math.max(floorY + 0.42, fixedR.y - 0.88 - pullTravel * 0.38);
    ropeSegments.push({
      x1: fixedR.x + r, y1: fixedR.y, z1: 0,
      x2: fixedR.x + r, y2: effY, z2: 0,
      z: 0, role: 'effort'
    });
    const loadAnchorY = pulleys[0].y - hookDrop;
    return {
      sol, ceilY, floorY, gantryObstacles, pulleys, ropeSegments, wraps,
      loadAnchor: { x: pulleys[0].x, y: loadAnchorY, z: 0 },
      loadCenter: { x: pulleys[0].x, y: loadAnchorY - 0.28, z: 0 },
      effortHandle: { x: fixedR.x + r, y: effY, z: 0 },
      effortDir: { x: 0, y: -1, z: 0 },
      rotationAngle: -rise / r,
      anchorsToBeam
    };
  }

  // System 3 (IMA = 2^n - 1): uppermost pulley fixed, each lower pulley hangs from previous right rim,
  // all left-rim ropes attach vertically to a common horizontal load bar.
  if (sol.subtype === 'system3') {
    const countP = Math.round(clampNum(sol.count, 2, 5, 3));
    const r = countP >= 5 ? 0.145 : (countP === 4 ? 0.165 : 0.19);
    const hookDrop = r + 0.16;
    const xStart = -((countP - 1) * r) * 0.5;
    const yStep = countP >= 5 ? 0.34 : (countP === 4 ? 0.38 : 0.44);
    const topY = 1.56;
    const pulleys = [];
    const ropeSegments = [];
    const wraps = [];
    const anchorsToBeam = [];

    for (let i = 0; i < countP; i += 1) {
      const px = xStart + i * r;
      const py = topY - i * yStep;
      const isF = i === 0;
      pulleys.push({ id: `p${i}`, x: px, y: py, r, isFixed: isF, block: isF ? 'upper' : 'lower', z: 0 });
      if (isF) anchorsToBeam.push({ x: px, y1: ceilY, y2: py + r + 0.16, z: 0 });
      wraps.push({ cx: px, cy: py, r, aStart: Math.PI, aEnd: 0, z: 0, block: isF ? 'upper' : 'lower', sheaveId: `p${i}` });
    }

    const lowestPy = pulleys[pulleys.length - 1].y;
    const loadBarY = Math.min(lowestPy - r - 0.18, Math.max(floorY + 0.72, -0.30 + rise * 0.45));
    for (let i = 0; i < countP; i += 1) {
      const curr = pulleys[i];
      ropeSegments.push({ x1: curr.x - r, y1: curr.y, z1: 0, x2: curr.x - r, y2: loadBarY, z2: 0, z: 0, role: 'load' });
      if (i < countP - 1) {
        const next = pulleys[i + 1];
        ropeSegments.push({
          x1: curr.x + r, y1: curr.y, z1: 0,
          x2: next.x, y2: next.y + hookDrop, z2: 0,
          z: 0, role: 'load'
        });
      }
    }
    const last = pulleys[pulleys.length - 1];
    const effY = Math.max(floorY + 0.42, loadBarY - 0.12 - pullTravel * 0.25);
    ropeSegments.push({ x1: last.x + r, y1: last.y, z1: 0, x2: last.x + r, y2: effY, z2: 0, z: 0, role: 'effort' });

    const barMinX = pulleys[0].x - r - 0.08;
    const barMaxX = pulleys[pulleys.length - 1].x - r + 0.08;
    const barMidX = (barMinX + barMaxX) * 0.5;
    return {
      sol, ceilY, floorY, gantryObstacles, pulleys, ropeSegments, wraps,
      loadBar: { x1: barMinX, x2: barMaxX, y: loadBarY, z: 0 },
      loadAnchor: { x: barMidX, y: loadBarY, z: 0 },
      loadCenter: { x: barMidX, y: loadBarY - 0.30, z: 0 },
      effortHandle: { x: last.x + r, y: effY, z: 0 },
      effortDir: { x: 0, y: -1, z: 0 },
      rotationAngle: -rise / r,
      anchorsToBeam
    };
  }

  // System 2: Block & Tackle (IMA = n, n = 2..6)
  // Exact sheave counts: upper = ceil(n/2), lower = floor(n/2), total = n.
  // Even n: becket anchored under UPPER block. Odd n: becket anchored atop LOWER block.
  const n = Math.round(clampNum(sol.count, 2, 6, 4));
  const upperCount = Math.ceil(n / 2);
  const lowerCount = Math.floor(n / 2);
  const isEven = (n % 2 === 0);

  // ---- 3D Coaxial Multi-Sheave Block Geometry ----
  const r = 0.24;
  const sheaveWidth = 0.105;
  const dz = 0.155;
  const topY = 1.54;
  const botY = 0.02 + rise * 0.68;

  const U = [];
  for (let k = 0; k < upperCount; k += 1) {
    U.push({
      id: `u${k}`,
      x: 0,
      y: topY,
      r,
      isFixed: true,
      block: 'upper',
      z: (k - (upperCount - 1) * 0.5) * dz
    });
  }
  const L = [];
  for (let j = 0; j < lowerCount; j += 1) {
    L.push({
      id: `l${j}`,
      x: 0,
      y: botY,
      r,
      isFixed: false,
      block: 'lower',
      z: (j - (lowerCount - 1) * 0.5) * dz
    });
  }
  const pulleys3D = [...U, ...L];

  const becket = isEven
    ? { block: 'upper', x: 0, y: topY - r - 0.08, z: L[0].z }
    : { block: 'lower', x: 0, y: botY + r + 0.08, z: L[0].z };

  const ropeSegments = [];
  const wraps = [];
  const effY = Math.max(floorY + 0.42, 0.88 - pullTravel * 0.55);

  if (isEven) {
    const m = lowerCount;
    const t0 = computePointToCircleTangentWorld(becket, L[0], 1);
    ropeSegments.push({
      x1: becket.x, y1: becket.y, z1: becket.z,
      x2: t0.x, y2: t0.y, z2: L[0].z,
      z: L[0].z, role: 'load'
    });
    for (let j = 0; j < m; j += 1) {
      const aInL = j === 0 ? t0.angle : 0;
      const wL = normLowerWrap(aInL, -Math.PI);
      wraps.push({ cx: L[j].x, cy: L[j].y, r: L[j].r, aStart: wL.aStart, aEnd: wL.aEnd, z: L[j].z, block: 'lower', sheaveId: L[j].id });

      ropeSegments.push({
        x1: -r, y1: botY, z1: L[j].z,
        x2: -r, y2: topY, z2: U[j].z,
        z: (L[j].z + U[j].z) * 0.5, role: 'load'
      });

      const wU = normUpperWrap(Math.PI, 0);
      wraps.push({ cx: U[j].x, cy: U[j].y, r: U[j].r, aStart: wU.aStart, aEnd: wU.aEnd, z: U[j].z, block: 'upper', sheaveId: U[j].id });

      if (j < m - 1) {
        ropeSegments.push({
          x1: r, y1: topY, z1: U[j].z,
          x2: r, y2: botY, z2: L[j + 1].z,
          z: (U[j].z + L[j + 1].z) * 0.5, role: 'load'
        });
      }
    }
  } else {
    const m = lowerCount;
    const t0 = computePointToCircleTangentWorld(becket, U[0], -1);
    ropeSegments.push({
      x1: becket.x, y1: becket.y, z1: becket.z,
      x2: t0.x, y2: t0.y, z2: U[0].z,
      z: (becket.z + U[0].z) * 0.5, role: 'load'
    });
    const wU0 = normUpperWrap(t0.angle, 0);
    wraps.push({ cx: U[0].x, cy: U[0].y, r: U[0].r, aStart: wU0.aStart, aEnd: wU0.aEnd, z: U[0].z, block: 'upper', sheaveId: U[0].id });

    for (let j = 0; j < m; j += 1) {
      ropeSegments.push({
        x1: r, y1: topY, z1: U[j].z,
        x2: r, y2: botY, z2: L[j].z,
        z: (U[j].z + L[j].z) * 0.5, role: 'load'
      });

      const wL = normLowerWrap(0, -Math.PI);
      wraps.push({ cx: L[j].x, cy: L[j].y, r: L[j].r, aStart: wL.aStart, aEnd: wL.aEnd, z: L[j].z, block: 'lower', sheaveId: L[j].id });

      ropeSegments.push({
        x1: -r, y1: botY, z1: L[j].z,
        x2: -r, y2: topY, z2: U[j + 1].z,
        z: (L[j].z + U[j + 1].z) * 0.5, role: 'load'
      });

      const wU = normUpperWrap(Math.PI, 0);
      wraps.push({ cx: U[j + 1].x, cy: U[j + 1].y, r: U[j + 1].r, aStart: wU.aStart, aEnd: wU.aEnd, z: U[j + 1].z, block: 'upper', sheaveId: U[j + 1].id });
    }
  }

  const lastU = U[upperCount - 1];
  ropeSegments.push({
    x1: lastU.x + lastU.r, y1: topY, z1: lastU.z,
    x2: lastU.x + lastU.r, y2: effY, z2: lastU.z,
    z: lastU.z, role: 'effort'
  });

  // ---- 2D Textbook Stepped Tandem Block Geometry (ZERO overlap, exact tangents) ----
  const radSpec = {
    2: { rMin: 0.16, dr: 0.09 },
    3: { rMin: 0.135, dr: 0.065 },
    4: { rMin: 0.125, dr: 0.055 },
    5: { rMin: 0.11, dr: 0.048 },
    6: { rMin: 0.105, dr: 0.044 }
  }[n] || { rMin: 0.125, dr: 0.055 };

  const pad2d = 0.04;
  const U2 = [];
  const L2 = [];
  for (let s = 0; s < n; s += 1) {
    const sr = radSpec.rMin + s * radSpec.dr;
    const isUpperStep = isEven ? (s % 2 === 1) : (s % 2 === 0);
    if (isUpperStep) {
      U2.push({ id: `u${U2.length}`, x: 0, y: 0, r: sr, isFixed: true, block: 'upper', step: s, z: 0 });
    } else {
      L2.push({ id: `l${L2.length}`, x: 0, y: 0, r: sr, isFixed: false, block: 'lower', step: s, z: 0 });
    }
  }
  // Upper block stacked top (largest) -> bottom (smallest)
  U2[U2.length - 1].y = ceilY - 0.18 - U2[U2.length - 1].r;
  for (let k = U2.length - 2; k >= 0; k -= 1) {
    U2[k].y = U2[k + 1].y - (U2[k + 1].r + U2[k].r + pad2d);
  }
  const upperBotY2 = U2[0].y - U2[0].r;

  // Travel gap between blocks (strictly >= 0.34 at progress = 1)
  const gap2 = 0.62 - p * 0.28;
  // Lower block stacked top (smallest) -> bottom (largest)
  L2[0].y = upperBotY2 - gap2 - L2[0].r;
  for (let j = 1; j < L2.length; j += 1) {
    L2[j].y = L2[j - 1].y - (L2[j - 1].r + L2[j].r + pad2d);
  }
  const lowerBotY2 = L2[L2.length - 1].y - L2[L2.length - 1].r;

  // Traversal order S2[0 .. n-1] strictly increasing radius
  const S2 = [];
  for (let s = 0; s < n; s += 1) {
    const isUpperStep = isEven ? (s % 2 === 1) : (s % 2 === 0);
    const idx = Math.floor(s / 2);
    S2.push(isUpperStep ? U2[idx] : L2[idx]);
  }

  const becket2 = isEven
    ? { block: 'upper', x: 0, y: upperBotY2 - 0.065 }
    : { block: 'lower', x: 0, y: L2[0].y + L2[0].r + 0.065 };

  const rope2 = [];
  const wraps2 = [];
  const firstT2 = computePointToCircleTangentWorld(becket2, S2[0], isEven ? 1 : -1);
  rope2.push({ x1: becket2.x, y1: becket2.y, x2: firstT2.x, y2: firstT2.y, role: 'load' });

  let prevInAngle = firstT2.angle;
  for (let k = 1; k < n; k += 1) {
    const prevS = S2[k - 1];
    const currS = S2[k];
    const wantSide = (prevS.block === 'lower' && currS.block === 'upper') ? -1 : 1;
    const tan = pickSideExternalTangent(prevS, currS, wantSide);
    const aOutPrev = Math.atan2(tan.p1.y - prevS.y, tan.p1.x - prevS.x);
    const aInCurr = Math.atan2(tan.p2.y - currS.y, tan.p2.x - currS.x);
    const w = prevS.block === 'upper'
      ? normUpperWrap(prevInAngle, aOutPrev)
      : normLowerWrap(prevInAngle, aOutPrev);
    wraps2.push({ cx: prevS.x, cy: prevS.y, r: prevS.r, aStart: w.aStart, aEnd: w.aEnd, block: prevS.block, sheaveId: prevS.id });
    rope2.push({ x1: tan.p1.x, y1: tan.p1.y, x2: tan.p2.x, y2: tan.p2.y, role: 'load' });
    prevInAngle = aInCurr;
  }

  const lastU2 = S2[n - 1];
  const wLast2 = normUpperWrap(prevInAngle, 0);
  wraps2.push({ cx: lastU2.x, cy: lastU2.y, r: lastU2.r, aStart: wLast2.aStart, aEnd: wLast2.aEnd, block: 'upper', sheaveId: lastU2.id });

  const effY2d = Math.max(lowerBotY2 + 0.05, upperBotY2 - 0.35 - p * 0.32);
  rope2.push({ x1: lastU2.x + lastU2.r, y1: lastU2.y, x2: lastU2.x + lastU2.r, y2: effY2d, role: 'effort' });

  const diagram2D = {
    ceilY,
    floorY,
    pulleys: [...U2, ...L2],
    ropeSegments: rope2,
    wraps: wraps2,
    becket: becket2,
    upperStrap: { x: 0, yTop: ceilY, yBot: isEven ? becket2.y : U2[0].y },
    lowerStrap: { x: 0, yTop: isEven ? L2[0].y : becket2.y, yBot: lowerBotY2 - 0.16 },
    loadAnchor: { x: 0, y: lowerBotY2 - 0.16 },
    loadCenter: { x: 0, y: lowerBotY2 - 0.38 },
    effortHandle: { x: lastU2.x + lastU2.r, y: effY2d },
    effortDir: { x: 0, y: -1 },
    rotationAngle: -rise / Math.max(0.1, lastU2.r)
  };

  return {
    sol, ceilY, floorY, gantryObstacles,
    pulleys: pulleys3D,
    upperCount,
    lowerCount,
    becket,
    blocks: {
      sheaveWidth,
      upper: { side: 'top', y: topY, r, sheaves: U, hasBecket: isEven },
      lower: { side: 'bottom', y: botY, r, sheaves: L, hasBecket: !isEven },
      becket
    },
    ropeSegments,
    wraps,
    loadAnchor: { x: 0, y: botY - r - 0.16, z: 0 },
    loadCenter: { x: 0, y: botY - r - 0.44, z: 0 },
    effortHandle: { x: lastU.x + lastU.r, y: effY, z: lastU.z },
    effortDir: { x: 0, y: -1, z: 0 },
    rotationAngle: -rise / r,
    anchorsToBeam: [{ x: 0, y1: ceilY, y2: topY + r + 0.16, z: 0 }],
    diagram2D
  };
}

export function samplePulleyEfficiencyCurve(params = {}) {
  const configs = [
    { key: 'fixed', label: 'ตายตัว', subtype: 'fixed', count: 1 },
    { key: 'movable', label: 'เคลื่อนที่', subtype: 'movable', count: 2 },
    { key: 'system1', label: 'ระบบ 1', subtype: 'system1', count: 3 },
    { key: 'system2', label: 'พวง 4', subtype: 'system2', count: 4 },
    { key: 'system3', label: 'ระบบ 3', subtype: 'system3', count: 3 }
  ];
  return {
    points: configs.map((c) => {
      const s = solvePulley({ ...params, subtype: c.subtype, count: c.count });
      return { key: c.key, label: c.label, n: s.strandCount, ima: s.ima, ama: s.ama, effortN: s.effortN, efficiencyPct: s.efficiencyPct };
    })
  };
}
