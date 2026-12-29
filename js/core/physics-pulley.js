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
    alpha[count - 1] = 1 / gamma;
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
    const R = clampNum(0.22 + (sol.outerRadiusM - 0.12) * 0.65, 0.24, 0.40);
    const r = clampNum(R * (sol.innerRadiusM / Math.max(0.05, sol.outerRadiusM)), 0.11, R - 0.045);
    const movR = clampNum((R + r) * 0.46, 0.16, 0.28);
    const topF = { id: 'wR', x: 0, y: 1.50, r: R, isFixed: true, z: 0.06 };
    const topS = { id: 'wr', x: 0, y: 1.50, r, isFixed: true, z: -0.06 };
    const mov = { id: 'wm', x: 0, y: 0.04 + rise * 0.6, r: movR, isFixed: false, z: 0 };
    const effY = Math.max(floorY + 0.42, 0.72 - pullTravel * 0.5);
    const tLeft = pickSideExternalTangent(topF, mov, -1);
    const tRight = pickSideExternalTangent(mov, topS, 1);
    const movWrap = {
      cx: 0, cy: mov.y, r: mov.r,
      aStart: normAngleInto(Math.atan2(tLeft.p2.y - mov.y, tLeft.p2.x - mov.x), Math.PI * 0.5, Math.PI * 1.5),
      aEnd: normAngleInto(Math.atan2(tRight.p1.y - mov.y, tRight.p1.x - mov.x), Math.PI * 1.5, Math.PI * 2.5),
      z: 0, block: 'lower', sheaveId: 'wm'
    };
    const aLeftTop = normAngleInto(Math.atan2(tLeft.p1.y - topF.y, tLeft.p1.x - topF.x), Math.PI * 0.5, Math.PI * 1.5);
    const topWrap = { cx: 0, cy: topF.y, r: R, aStart: aLeftTop, aEnd: 0, z: topF.z, block: 'upper', sheaveId: 'wR' };
    const aRightSmall = normAngleInto(Math.atan2(tRight.p2.y - topS.y, tRight.p2.x - topS.x), -Math.PI * 0.5, Math.PI * 0.5);
    const smallWrap = { cx: 0, cy: topS.y, r: r, aStart: aRightSmall, aEnd: Math.PI, z: topS.z, block: 'upper', sheaveId: 'wr' };
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [topF, topS, mov],
      ropeSegments: [
        { x1: tLeft.p1.x, y1: tLeft.p1.y, z1: topF.z, x2: tLeft.p2.x, y2: tLeft.p2.y, z2: mov.z, z: 0.03, role: 'load' },
        { x1: tRight.p1.x, y1: tRight.p1.y, z1: mov.z, x2: tRight.p2.x, y2: tRight.p2.y, z2: topS.z, z: -0.03, role: 'load' },
        { x1: R, y1: topF.y, z1: topF.z, x2: R, y2: effY, z2: topF.z, z: topF.z, role: 'effort' },
        { x1: -r, y1: topS.y, z1: topS.z, x2: -r, y2: effY + 0.10, z2: topS.z, z: topS.z, role: 'slack' }
      ],
      wraps: [topWrap, smallWrap, movWrap],
      loadAnchor: { x: 0, y: mov.y - mov.r - 0.16, z: 0 },
      loadCenter: { x: 0, y: mov.y - mov.r - 0.44, z: 0 },
      effortHandle: { x: R, y: effY, z: topF.z },
      effortDir: { x: 0, y: -1, z: 0 },
      rotationAngle: -rise / R,
      anchorsToBeam: [{ x: 0, y1: ceilY, y2: topF.y + R + 0.12, z: 0 }]
    };
  }

  // System 1 (IMA = 2^n): n movable pulleys + 1 fixed top redirect pulley so effort E pulls vertically downward.
  if (sol.subtype === 'system1') {
    const countP = Math.round(clampNum(sol.count, 1, 5, 3));
    const r = countP >= 5 ? 0.135 : (countP === 4 ? 0.155 : (countP === 3 ? 0.175 : 0.20));
    const hookDrop = r + 0.13;
    const maxTopRise = countP >= 5 ? 0.18 : (countP === 4 ? 0.24 : 0.30);
    const unitRise = (p * maxTopRise) / Math.pow(2, countP - 1);
    const yStep = countP >= 5 ? (hookDrop + r + 0.03) : (countP === 4 ? (hookDrop + r + 0.025) : (hookDrop + r + 0.025));
    const baseMovY = countP >= 5 ? -0.58 : (countP === 4 ? -0.48 : (countP === 3 ? -0.26 : -0.14));
    const xStart = -((countP + 1) * r) * 0.5;
    const pulleys = [];
    const ropeSegments = [];
    const wraps = [];
    const anchorsToBeam = [];

    for (let i = 0; i < countP; i += 1) {
      const px = xStart + i * r;
      const py = baseMovY + i * yStep + unitRise * Math.pow(2, i);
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
    const topRedirectY = Math.min(ceilY - r - 0.22, Math.max(lastMov.y + 0.38, 1.60));
    const fixedR = { id: 'fRedir', x: lastMov.x + 2 * r, y: topRedirectY, r, isFixed: true, block: 'upper', z: 0 };
    pulleys.push(fixedR);
    anchorsToBeam.push({ x: fixedR.x, y1: ceilY, y2: fixedR.y + r + 0.14, z: 0 });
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
    const r = countP >= 5 ? 0.135 : (countP === 4 ? 0.155 : (countP === 3 ? 0.175 : 0.19));
    const hookDrop = r + 0.14;
    const maxSpanDrop = countP >= 5 ? 0.24 : (countP === 4 ? 0.30 : 0.34);
    const unitLift = (p * maxSpanDrop) / Math.pow(2, countP - 1);
    const yStep = hookDrop + 0.06;
    const xStart = -((countP - 1) * r) * 0.5;
    const topY = 1.62;
    const pulleys = [];
    const ropeSegments = [];
    const wraps = [];
    const anchorsToBeam = [];

    for (let i = 0; i < countP; i += 1) {
      const px = xStart + i * r;
      const isF = i === 0;
      const py = isF ? topY : (topY - i * yStep - (Math.pow(2, i) - 1) * unitLift);
      pulleys.push({ id: `p${i}`, x: px, y: py, r, isFixed: isF, block: isF ? 'upper' : 'lower', z: 0 });
      if (isF) anchorsToBeam.push({ x: px, y1: ceilY, y2: py + r + 0.14, z: 0 });
      wraps.push({ cx: px, cy: py, r, aStart: Math.PI, aEnd: 0, z: 0, block: isF ? 'upper' : 'lower', sheaveId: `p${i}` });
    }

    const lowestAt1 = topY - (countP - 1) * yStep - ((Math.pow(2, countP - 1) - 1) / Math.pow(2, countP - 1)) * maxSpanDrop;
    const baseLoadBarY = Math.min(lowestAt1 - r - 0.18, Math.max(floorY + 0.72, -0.34));
    const loadBarY = baseLoadBarY + unitLift;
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
  // UNIFIED 1:1 Stepped Tandem Block geometry shared identically by 3D & 2D Diagram.
  // Exact sheave counts: upper = ceil(n/2), lower = floor(n/2), total = n.
  // Even n: becket anchored under UPPER block. Odd n: becket anchored atop LOWER block.
  const n = Math.round(clampNum(sol.count, 2, 6, 4));
  const upperCount = Math.ceil(n / 2);
  const lowerCount = Math.floor(n / 2);
  const isEven = (n % 2 === 0);

  const spec = {
    2: { rMin: 0.18, dr: 0.10, pad: 0.055, topClear: 0.18, gap0: 1.05, lift: 0.56 },
    3: { rMin: 0.145, dr: 0.070, pad: 0.055, topClear: 0.17, gap0: 0.90, lift: 0.46 },
    4: { rMin: 0.130, dr: 0.055, pad: 0.050, topClear: 0.16, gap0: 0.74, lift: 0.38 },
    5: { rMin: 0.105, dr: 0.044, pad: 0.044, topClear: 0.15, gap0: 0.56, lift: 0.30 },
    6: { rMin: 0.086, dr: 0.034, pad: 0.036, topClear: 0.14, gap0: 0.46, lift: 0.22 }
  }[n] || { rMin: 0.130, dr: 0.055, pad: 0.050, topClear: 0.16, gap0: 0.74, lift: 0.38 };

  const U = [];
  const L = [];
  for (let s = 0; s < n; s += 1) {
    const sr = spec.rMin + s * spec.dr;
    const isUpperStep = isEven ? (s % 2 === 1) : (s % 2 === 0);
    if (isUpperStep) {
      U.push({ id: `u${U.length}`, x: 0, y: 0, r: sr, isFixed: true, block: 'upper', step: s, z: 0 });
    } else {
      L.push({ id: `l${L.length}`, x: 0, y: 0, r: sr, isFixed: false, block: 'lower', step: s, z: 0 });
    }
  }

  // Stack upper block top (largest) -> bottom (smallest)
  U[U.length - 1].y = ceilY - spec.topClear - U[U.length - 1].r;
  for (let k = U.length - 2; k >= 0; k -= 1) {
    U[k].y = U[k + 1].y - (U[k + 1].r + U[k].r + spec.pad);
  }
  const upperTopY = U[U.length - 1].y + U[U.length - 1].r;
  const upperBotY = U[0].y - U[0].r;

  // Travel gap between blocks (strictly >= 0.24 at progress = 1)
  const gap = spec.gap0 - p * spec.lift;
  // Stack lower block top (smallest) -> bottom (largest)
  L[0].y = upperBotY - gap - L[0].r;
  for (let j = 1; j < L.length; j += 1) {
    L[j].y = L[j - 1].y - (L[j - 1].r + L[j].r + spec.pad);
  }
  const lowerTopY = L[0].y + L[0].r;
  const lowerBotY = L[L.length - 1].y - L[L.length - 1].r;

  // Traversal order S[0 .. n-1] strictly increasing radius
  const S = [];
  for (let s = 0; s < n; s += 1) {
    const isUpperStep = isEven ? (s % 2 === 1) : (s % 2 === 0);
    const idx = Math.floor(s / 2);
    S.push(isUpperStep ? U[idx] : L[idx]);
  }

  const becket = isEven
    ? { block: 'upper', x: 0, y: upperBotY - 0.065, z: 0 }
    : { block: 'lower', x: 0, y: lowerTopY + 0.065, z: 0 };

  const ropeSegments = [];
  const wraps = [];
  const firstT = computePointToCircleTangentWorld(becket, S[0], isEven ? 1 : -1);
  ropeSegments.push({
    x1: becket.x, y1: becket.y, z1: 0,
    x2: firstT.x, y2: firstT.y, z2: 0,
    z: 0, role: 'load'
  });

  let prevInAngle = firstT.angle;
  for (let k = 1; k < n; k += 1) {
    const prevS = S[k - 1];
    const currS = S[k];
    const wantSide = (prevS.block === 'lower' && currS.block === 'upper') ? -1 : 1;
    const tan = pickSideExternalTangent(prevS, currS, wantSide);
    const aOutPrev = Math.atan2(tan.p1.y - prevS.y, tan.p1.x - prevS.x);
    const aInCurr = Math.atan2(tan.p2.y - currS.y, tan.p2.x - currS.x);
    const w = prevS.block === 'upper'
      ? normUpperWrap(prevInAngle, aOutPrev)
      : normLowerWrap(prevInAngle, aOutPrev);
    wraps.push({ cx: prevS.x, cy: prevS.y, r: prevS.r, aStart: w.aStart, aEnd: w.aEnd, z: 0, block: prevS.block, sheaveId: prevS.id });
    ropeSegments.push({
      x1: tan.p1.x, y1: tan.p1.y, z1: 0,
      x2: tan.p2.x, y2: tan.p2.y, z2: 0,
      z: 0, role: 'load'
    });
    prevInAngle = aInCurr;
  }

  const lastU = S[n - 1];
  const wLast = normUpperWrap(prevInAngle, 0);
  wraps.push({ cx: lastU.x, cy: lastU.y, r: lastU.r, aStart: wLast.aStart, aEnd: wLast.aEnd, z: 0, block: 'upper', sheaveId: lastU.id });

  const effY = Math.max(lowerBotY + 0.04, upperBotY - 0.30 - p * Math.min(0.45, spec.lift * 1.15));
  ropeSegments.push({
    x1: lastU.x + lastU.r, y1: lastU.y, z1: 0,
    x2: lastU.x + lastU.r, y2: effY, z2: 0,
    z: 0, role: 'effort'
  });

  const pulleys = [...U, ...L];
  const upperStrap = { x: 0, yTop: ceilY, yBot: isEven ? becket.y : U[0].y };
  const lowerStrap = { x: 0, yTop: isEven ? L[0].y : becket.y, yBot: lowerBotY - 0.13 };
  const loadAnchor = { x: 0, y: lowerBotY - 0.13, z: 0 };
  const loadCenter = { x: 0, y: lowerBotY - 0.35, z: 0 };
  const effortHandle = { x: lastU.r, y: effY, z: 0 };
  const effortDir = { x: 0, y: -1, z: 0 };
  const rotationAngle = -rise / Math.max(0.1, lastU.r);

  const diagram2D = {
    ceilY,
    floorY,
    pulleys,
    ropeSegments,
    wraps,
    becket,
    upperStrap,
    lowerStrap,
    loadAnchor,
    loadCenter,
    effortHandle,
    effortDir,
    rotationAngle
  };

  return {
    sol, ceilY, floorY, gantryObstacles,
    pulleys,
    upperCount,
    lowerCount,
    becket,
    upperStrap,
    lowerStrap,
    blocks: {
      layout: 'tandem',
      sheaveWidth: 0.088,
      upper: { side: 'top', sheaves: U, hasBecket: isEven, topY: upperTopY, botY: upperBotY },
      lower: { side: 'bottom', sheaves: L, hasBecket: !isEven, topY: lowerTopY, botY: lowerBotY },
      becket
    },
    ropeSegments,
    wraps,
    loadAnchor,
    loadCenter,
    effortHandle,
    effortDir,
    rotationAngle,
    anchorsToBeam: [{ x: 0, y1: ceilY, y2: upperTopY + 0.10, z: 0 }],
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
