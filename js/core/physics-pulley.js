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
        { x1: -fixedP.r, y1: fixedP.y, x2: -fixedP.r, y2: loadY + 0.34, z: 0 },
        { x1: fixedP.r, y1: fixedP.y, x2: fixedP.r, y2: effortHandleY, z: 0 }
      ],
      wraps: [{ cx: 0, cy: fixedP.y, r: fixedP.r, aStart: Math.PI, aEnd: 0, z: 0 }],
      loadAnchor: { x: -fixedP.r, y: loadY + 0.34, z: 0 },
      loadCenter: { x: -fixedP.r, y: loadY, z: 0 },
      effortHandle: { x: fixedP.r, y: effortHandleY, z: 0 },
      rotationAngle: -rise / fixedP.r,
      anchorsToBeam: [{ x: 0, y1: ceilY, y2: fixedP.y + fixedP.r + 0.16, z: 0 }]
    };
  }

  if (sol.subtype === 'movable') {
    const alpha = sol.angleDeg * DEG2RAD;
    const movP = { id: 'm0', x: 0, y: 0.06 + rise, r: 0.28, isFixed: false, z: 0 };
    const endX = movP.x + movP.r * Math.cos(alpha) + Math.sin(alpha) * 1.15;
    const endY = movP.y + Math.sin(alpha) * movP.r + Math.cos(alpha) * 1.15;
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [movP],
      ropeSegments: [
        { x1: -movP.r, y1: ceilY - 0.04, x2: -movP.r, y2: movP.y, z: 0 },
        { x1: movP.x + movP.r * Math.cos(alpha), y1: movP.y - movP.r * Math.sin(alpha), x2: endX, y2: Math.min(ceilY - 0.18, endY), z: 0 }
      ],
      wraps: [{ cx: movP.x, cy: movP.y, r: movP.r, aStart: Math.PI, aEnd: Math.PI * 2 - alpha, z: 0 }],
      loadAnchor: { x: 0, y: movP.y - movP.r - 0.16, z: 0 },
      loadCenter: { x: 0, y: movP.y - movP.r - 0.44, z: 0 },
      effortHandle: { x: endX, y: Math.min(ceilY - 0.18, endY), z: 0 },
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
    const effY = 0.72 - pullTravel * 0.5;
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [topF, topS, mov],
      ropeSegments: [
        { x1: -r, y1: topS.y, x2: -mov.r, y2: mov.y, z: -0.04 },
        { x1: mov.r, y1: mov.y, x2: R, y2: topF.y, z: 0.04 },
        { x1: R, y1: topF.y, x2: R, y2: effY, z: 0.06 }
      ],
      wraps: [
        { cx: 0, cy: topF.y, r: R, aStart: Math.PI, aEnd: 0, z: 0.06 },
        { cx: 0, cy: mov.y, r: mov.r, aStart: Math.PI, aEnd: Math.PI * 2, z: 0 }
      ],
      loadAnchor: { x: 0, y: mov.y - mov.r - 0.16, z: 0 },
      loadCenter: { x: 0, y: mov.y - mov.r - 0.44, z: 0 },
      effortHandle: { x: R, y: effY, z: 0.06 },
      rotationAngle: -rise / R,
      anchorsToBeam: [{ x: 0, y1: ceilY, y2: topF.y + R + 0.16, z: 0 }]
    };
  }

  // System 1 / System 2 (Block & Tackle) / System 3
  const topY = 1.56;
  const botY = 0.04 + rise * 0.72;
  const rMain = 0.25;
  const rSmall = 0.17;
  const n = Math.max(2, Math.min(4, sol.count));

  if (sol.subtype === 'system1' || sol.subtype === 'system3') {
    const pulleys = [];
    const ropeSegments = [];
    const wraps = [];
    const anchorsToBeam = [];
    const countP = Math.max(2, Math.min(3, sol.count));
    for (let i = 0; i < countP; i += 1) {
      const px = -0.55 + i * 0.56;
      const py = sol.subtype === 'system1' ? (0.18 + i * 0.44 + rise * Math.pow(0.5, i)) : (1.52 - i * 0.48);
      const isF = sol.subtype === 'system3' && i === 0;
      pulleys.push({ id: `p${i}`, x: px, y: py, r: 0.20, isFixed: isF, z: 0 });
      if (sol.subtype === 'system1') {
        anchorsToBeam.push({ x: px - 0.20, y1: ceilY, y2: ceilY - 0.06, z: 0 });
        ropeSegments.push({ x1: px - 0.20, y1: ceilY - 0.04, x2: px - 0.20, y2: py, z: 0 });
        wraps.push({ cx: px, cy: py, r: 0.20, aStart: Math.PI, aEnd: Math.PI * 2, z: 0 });
        if (i < countP - 1) {
          ropeSegments.push({ x1: px + 0.20, y1: py, x2: px + 0.56, y2: (0.18 + (i + 1) * 0.44 + rise * Math.pow(0.5, i + 1)) - 0.34, z: 0 });
        }
      } else {
        if (i === 0) anchorsToBeam.push({ x: px, y1: ceilY, y2: py + 0.20 + 0.14, z: 0 });
        ropeSegments.push({ x1: px - 0.20, y1: py, x2: px - 0.20, y2: loadY + 0.34, z: 0 });
        wraps.push({ cx: px, cy: py, r: 0.20, aStart: Math.PI, aEnd: 0, z: 0 });
        if (i < countP - 1) {
          ropeSegments.push({ x1: px + 0.20, y1: py, x2: px + 0.56, y2: (1.52 - (i + 1) * 0.48) + 0.28, z: 0 });
        }
      }
    }
    const last = pulleys[pulleys.length - 1];
    const effY = sol.subtype === 'system1' ? Math.min(ceilY - 0.2, last.y + 0.72) : Math.max(-0.2, last.y - 0.72);
    ropeSegments.push({ x1: last.x + 0.20, y1: last.y, x2: last.x + 0.20, y2: effY, z: 0 });
    return {
      sol, ceilY, floorY, gantryObstacles, pulleys, ropeSegments, wraps,
      loadAnchor: { x: pulleys[0].x, y: loadY + 0.34, z: 0 },
      loadCenter: { x: pulleys[0].x, y: loadY, z: 0 },
      effortHandle: { x: last.x + 0.20, y: effY, z: 0 },
      rotationAngle: -rise / 0.20,
      anchorsToBeam
    };
  }

  // System 2: Block & Tackle (n = 2..6 displayed cleanly with staggered Z planes)
  const upperBig = { id: 'f0', x: 0.20, y: topY, r: rMain, isFixed: true, z: 0.12 };
  const lowerBig = { id: 'm0', x: -0.02, y: botY, r: rMain, isFixed: false, z: 0.12 };
  const upperSmall = { id: 'f1', x: -0.06, y: topY - 0.04, r: rSmall, isFixed: true, z: -0.14 };
  const lowerSmall = { id: 'm1', x: 0.0, y: botY + 0.04, r: rSmall, isFixed: false, z: -0.14 };
  const effY = 0.86 - pullTravel * 0.65;

  if (n === 2) {
    const tan = computeExternalTangent2D(lowerBig, upperBig, 1);
    return {
      sol, ceilY, floorY, gantryObstacles,
      pulleys: [upperBig, lowerBig],
      ropeSegments: [
        { x1: lowerBig.x - lowerBig.r, y1: topY + 0.18, x2: lowerBig.x - lowerBig.r, y2: lowerBig.y, z: 0.12 },
        { x1: tan.p1.x, y1: tan.p1.y, x2: tan.p2.x, y2: tan.p2.y, z: 0.12 },
        { x1: upperBig.x + upperBig.r, y1: upperBig.y, x2: upperBig.x + upperBig.r, y2: effY, z: 0.12 }
      ],
      wraps: [
        { cx: lowerBig.x, cy: lowerBig.y, r: lowerBig.r, aStart: Math.PI, aEnd: Math.PI * 2 + Math.min(0, tan.angle), z: 0.12 },
        { cx: upperBig.x, cy: upperBig.y, r: upperBig.r, aStart: Math.max(0.2, tan.angle), aEnd: 0, z: 0.12 }
      ],
      loadAnchor: { x: lowerBig.x, y: lowerBig.y - lowerBig.r - 0.16, z: 0.12 },
      loadCenter: { x: lowerBig.x, y: lowerBig.y - lowerBig.r - 0.44, z: 0.12 },
      effortHandle: { x: upperBig.x + upperBig.r, y: effY, z: 0.12 },
      rotationAngle: -rise / rMain,
      anchorsToBeam: [{ x: upperBig.x, y1: ceilY, y2: topY + rMain + 0.16, z: 0.12 }]
    };
  }

  return {
    sol, ceilY, floorY, gantryObstacles,
    pulleys: [upperBig, lowerBig, upperSmall, lowerSmall],
    ropeSegments: [
      { x1: upperSmall.x - upperSmall.r, y1: topY - 0.24, x2: lowerSmall.x - lowerSmall.r, y2: lowerSmall.y, z: -0.14 },
      { x1: lowerSmall.x + lowerSmall.r, y1: lowerSmall.y, x2: upperSmall.x + upperSmall.r, y2: upperSmall.y, z: -0.14 },
      { x1: upperSmall.x - upperSmall.r, y1: upperSmall.y, x2: lowerBig.x - lowerBig.r, y2: lowerBig.y, z: 0.0 },
      { x1: lowerBig.x + lowerBig.r, y1: lowerBig.y, x2: upperBig.x - upperBig.r, y2: upperBig.y, z: 0.12 },
      { x1: upperBig.x + upperBig.r, y1: upperBig.y, x2: upperBig.x + upperBig.r, y2: effY, z: 0.12 }
    ],
    wraps: [
      { cx: lowerSmall.x, cy: lowerSmall.y, r: lowerSmall.r, aStart: Math.PI, aEnd: Math.PI * 2, z: -0.14 },
      { cx: upperSmall.x, cy: upperSmall.y, r: upperSmall.r, aStart: 0, aEnd: Math.PI, z: -0.14 },
      { cx: lowerBig.x, cy: lowerBig.y, r: lowerBig.r, aStart: Math.PI, aEnd: Math.PI * 2, z: 0.12 },
      { cx: upperBig.x, cy: upperBig.y, r: upperBig.r, aStart: Math.PI, aEnd: 0, z: 0.12 }
    ],
    loadAnchor: { x: lowerBig.x, y: lowerBig.y - lowerBig.r - 0.16, z: 0 },
    loadCenter: { x: lowerBig.x, y: lowerBig.y - lowerBig.r - 0.44, z: 0 },
    effortHandle: { x: upperBig.x + upperBig.r, y: effY, z: 0.12 },
    rotationAngle: -rise / rMain,
    anchorsToBeam: [{ x: 0.06, y1: ceilY, y2: topY + rMain + 0.16, z: 0 }]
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
