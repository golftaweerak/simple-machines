/**
 * Mode 3 Pure Physics Solver: 3A Inclined Plane (parallel / horizontal / angled) & 3B Splitting Wedge
 * Zero DOM / Canvas / Three.js imports.
 * Uses solveCoulombFriction enforcing μs >= μk at all times.
 */

import {
  G_DEFAULT,
  DEG2RAD,
  RAD2DEG,
  clampNum,
  normalizeGravity,
  solveCoulombFriction
} from '../../share/realworld/physics-solvers.js?v=13';

export function solveInclinedPlane(params = {}, overrideLoadN = null, overrideOutputDispM = null) {
  const g = normalizeGravity(params.g, G_DEFAULT);
  const pullMode = ['parallel', 'horizontal', 'angled'].includes(params.pullMode) ? params.pullMode : 'parallel';
  const pullAngleDeg = clampNum(params.pullAngleDeg, 0, 60, 0);

  // Support either (heightM, baseM) OR (inclineDeg, rampLengthM)
  let thetaDeg;
  let rampLengthM;
  let heightM;
  let baseM;
  if (params.heightM !== undefined && params.baseM !== undefined) {
    heightM = Math.max(0.2, Number(params.heightM));
    baseM = Math.max(0.2, Number(params.baseM));
    rampLengthM = Math.hypot(heightM, baseM);
    thetaDeg = Math.atan2(heightM, baseM) * RAD2DEG;
  } else {
    thetaDeg = clampNum(params.inclineDeg, 8, 60, 30);
    rampLengthM = clampNum(params.rampLengthM, 1.5, 6.0, 4.0);
    heightM = rampLengthM * Math.sin(thetaDeg * DEG2RAD);
    baseM = rampLengthM * Math.cos(thetaDeg * DEG2RAD);
  }

  const effMuK = clampNum(params.muK ?? params.mu, 0, 0.90, 0.20);
  const effMuS = Math.max(effMuK, clampNum(params.muS ?? params.mu, 0, 0.95, effMuK));

  const thetaRad = thetaDeg * DEG2RAD;
  const sinT = Math.sin(thetaRad);
  const cosT = Math.cos(thetaRad);
  const loadN = overrideLoadN !== null && Number.isFinite(Number(overrideLoadN))
    ? Math.max(0, Number(overrideLoadN))
    : (params.loadN !== undefined ? Math.max(0, Number(params.loadN)) : clampNum(params.loadMassKg ?? params.inclineMassKg, 1, 200, 40) * g);

  const sW = clampNum(overrideOutputDispM ?? params.outputDisplacementM, 0.05, 6.0, heightM);
  const wParallel = loadN * sinT;

  let ima = rampLengthM / Math.max(1e-6, heightM);
  let sE = sW * ima;
  let normalN = loadN * cosT;
  let fk = effMuK * normalN;
  let fsMax = effMuS * normalN;
  let effortStartN = wParallel + fsMax;
  let effortMoveN = wParallel + fk;
  let selfLocking = false;

  if (pullMode === 'horizontal') {
    // E pushes horizontally: E(cosT - mu*sinT) = W(sinT + mu*cosT)
    ima = baseM / Math.max(1e-6, heightM);
    sE = sW * ima;
    const denomK = cosT - effMuK * sinT;
    const denomS = cosT - effMuS * sinT;
    if (denomK <= 1e-6) {
      selfLocking = true;
      effortMoveN = Infinity;
      effortStartN = Infinity;
      normalN = Infinity;
      fk = Infinity;
    } else {
      effortMoveN = (loadN * (sinT + effMuK * cosT)) / denomK;
      effortStartN = denomS <= 1e-6 ? Infinity : (loadN * (sinT + effMuS * cosT)) / denomS;
      normalN = loadN * cosT + effortMoveN * sinT;
      fk = effMuK * normalN;
    }
  } else if (pullMode === 'angled') {
    const beta = pullAngleDeg * DEG2RAD;
    const cosB = Math.cos(beta);
    const sinB = Math.sin(beta);
    const denomK = cosB + effMuK * sinB;
    const denomS = cosB + effMuS * sinB;
    effortMoveN = Math.max(0, (loadN * (sinT + effMuK * cosT)) / Math.max(1e-6, denomK));
    effortStartN = Math.max(0, (loadN * (sinT + effMuS * cosT)) / Math.max(1e-6, denomS));
    normalN = Math.max(0, loadN * cosT - effortMoveN * sinB);
    fk = effMuK * normalN;
    ima = rampLengthM / Math.max(1e-6, heightM * Math.max(0.15, cosB));
    sE = (sW * rampLengthM) / Math.max(1e-6, heightM);
  }

  const releaseFric = solveCoulombFriction({
    fParallel: -wParallel,
    normalN: loadN * cosT,
    muS: effMuS,
    muK: effMuK,
    vParallel: 0
  });
  const willSlideDown = releaseFric.regime === 'slipping';
  const criticalAngleDeg = Math.atan(effMuS) * RAD2DEG;

  const isIdeal = effMuK === 0 && pullMode !== 'angled';
  const workOutJ = loadN * sW;
  let workInJ = Infinity;
  let workLossJ = Infinity;
  let efficiencyPct = 0;
  if (!selfLocking && Number.isFinite(effortMoveN)) {
    const effDisp = pullMode === 'angled' ? sE * Math.cos(pullAngleDeg * DEG2RAD) : sE;
    workInJ = isIdeal ? workOutJ : effortMoveN * effDisp;
    workLossJ = isIdeal ? 0 : Math.max(0, workInJ - workOutJ);
    efficiencyPct = isIdeal ? 100 : (workInJ > 1e-9 ? clampNum((workOutJ / workInJ) * 100, 0, 100, 0) : 0);
  }
  const ama = (selfLocking || !Number.isFinite(effortMoveN) || effortMoveN < 1e-9) ? 0 : loadN / effortMoveN;

  return {
    type: 'inclined',
    g,
    pullMode,
    pullAngleDeg,
    loadN,
    loadMassKg: loadN / g,
    thetaDeg,
    thetaRad,
    rampLengthM,
    slopeLengthM: rampLengthM,
    heightM,
    baseM,
    muS: effMuS,
    muK: effMuK,
    normalN,
    wParallel,
    fsMax,
    fk,
    effortStartN,
    effortMoveN,
    effortN: effortMoveN,
    willSlideDown,
    willSlideBack: willSlideDown,
    selfLocking,
    criticalAngleDeg,
    ima,
    ama: isIdeal ? ima : ama,
    sW,
    sE,
    sOut: sW,
    sIn: sE,
    workOutJ,
    workInJ,
    workLossJ,
    efficiencyPct,
    formulaTex: pullMode === 'horizontal'
      ? '\\mathrm{IMA} = \\frac{b}{h}'
      : '\\mathrm{IMA} = \\frac{L}{h} = \\frac{1}{\\sin\\theta},\\; E = mg(\\sin\\theta + \\mu_k\\cos\\theta)'
  };
}

export function evaluateInclineAt(progress = 0, params = {}) {
  const sol = solveInclinedPlane(params);
  const p = clampNum(progress, 0, 1, 0);
  return {
    solution: sol,
    progress: p,
    sM: p * sol.rampLengthM,
    hM: p * sol.heightM,
    wInNow: Number.isFinite(sol.workInJ) ? sol.workInJ * p : Infinity,
    wOutNow: sol.workOutJ * p,
    wLossNow: Number.isFinite(sol.workLossJ) ? sol.workLossJ * p : Infinity
  };
}

export function solveWedge(params = {}, overrideLoadN = null, overrideOutputDispM = null) {
  const g = normalizeGravity(params.g, G_DEFAULT);
  const lengthM = clampNum(params.wedgeLengthM ?? params.lengthM, 0.25, 1.40, 0.60);
  const thicknessM = clampNum(params.wedgeThicknessM ?? params.thicknessM, 0.08, 0.60, 0.16);
  const effMuK = clampNum(params.wedgeMuK ?? params.muK ?? params.mu, 0, 0.65, 0.15);
  const effMuS = Math.max(effMuK, clampNum(params.wedgeMuS ?? params.muS ?? params.mu, 0, 0.75, effMuK));

  const sideLoadN = overrideLoadN !== null && Number.isFinite(Number(overrideLoadN))
    ? Math.max(0, Number(overrideLoadN))
    : (params.loadN !== undefined ? Math.max(0, Number(params.loadN)) : clampNum(params.wedgeLoadMassKg ?? params.loadMassKg, 5, 200, 40) * g);

  const halfThick = thicknessM * 0.5;
  const betaRad = Math.atan2(halfThick, lengthM);
  const apexAngleDeg = 2 * betaRad * RAD2DEG;
  const slantLengthM = Math.hypot(lengthM, halfThick);
  const phiSRad = Math.atan(effMuS);
  const phiKRad = Math.atan(effMuK);

  const ima = lengthM / thicknessM;
  const sW = clampNum(overrideOutputDispM ?? params.outputDisplacementM, 0.02, 1.0, thicknessM);
  const sE = sW * ima;

  // Classic two-sided wedge formula: E = W * (t/L + 2 mu) matches exact low-angle conservation Win = Wout + Wloss
  const effortMoveN = sideLoadN * ((thicknessM / lengthM) + 2 * effMuK);
  const effortStartN = sideLoadN * ((thicknessM / lengthM) + 2 * effMuS);
  const denomK = Math.cos(betaRad) - effMuK * Math.sin(betaRad);
  const isJammed = denomK <= 0.02;
  const normalFaceN = isJammed ? Infinity : sideLoadN / denomK;
  const fkFaceN = isJammed ? Infinity : effMuK * normalFaceN;
  const isSelfLocking = effMuS >= Math.tan(betaRad);

  const isIdeal = effMuK === 0;
  const workOutJ = sideLoadN * sW;
  const workInJ = isIdeal ? workOutJ : effortMoveN * sE;
  const workLossJ = isIdeal ? 0 : Math.max(0, workInJ - workOutJ);
  const efficiencyPct = isIdeal ? 100 : (workInJ > 1e-9 ? clampNum((workOutJ / workInJ) * 100, 0, 100, 0) : 0);
  const ama = isIdeal ? ima : (effortMoveN > 1e-9 ? sideLoadN / effortMoveN : 0);

  return {
    type: 'wedge',
    g,
    loadN: sideLoadN,
    sideLoadN,
    loadMassKg: sideLoadN / g,
    lengthM,
    thicknessM,
    slantLengthM,
    betaRad,
    apexAngleDeg,
    muS: effMuS,
    muK: effMuK,
    mu: effMuK,
    phiSDeg: phiSRad * RAD2DEG,
    phiKDeg: phiKRad * RAD2DEG,
    normalFaceN,
    fkFaceN,
    effortStartN,
    effortMoveN,
    effortN: effortMoveN,
    isSelfLocking,
    selfLocking: isSelfLocking,
    isJammed,
    ima,
    ama,
    sE,
    sW,
    sIn: sE,
    sOut: sW,
    workOutJ,
    workInJ,
    workLossJ,
    efficiencyPct,
    formulaTex: '\\mathrm{IMA} = \\frac{L}{t} = \\frac{1}{2\\tan(\\alpha/2)},\\; E = W\\left(\\frac{t}{L} + 2\\mu_k\\right)'
  };
}

export function evaluateWedgeAt(progress = 0, params = {}) {
  const sol = solveWedge(params);
  const p = clampNum(progress, 0, 1, 0);
  return {
    solution: sol,
    progress: p,
    driveM: p * sol.lengthM,
    splitHalfM: p * (sol.thicknessM * 0.5),
    wInNow: sol.workInJ * p,
    wOutNow: sol.workOutJ * p,
    wLossNow: sol.workLossJ * p
  };
}

export function sampleInclineWedgeCurve(sub = '3A', params = {}, steps = 36) {
  const points = [];
  if (sub === '3B' || sub === 'wedge') {
    for (let i = 0; i <= steps; i += 1) {
      const t = 0.08 + (i / steps) * (0.48 - 0.08);
      const s = solveWedge({ ...params, wedgeThicknessM: t });
      if (Number.isFinite(s.efficiencyPct)) points.push({ x: s.apexAngleDeg, ima: s.ima, efficiencyPct: s.efficiencyPct });
    }
    return { points, curX: solveWedge(params).apexAngleDeg };
  }
  for (let i = 0; i <= steps; i += 1) {
    const deg = 8 + (i / steps) * (60 - 8);
    const s = solveInclinedPlane({ ...params, inclineDeg: deg, heightM: undefined, baseM: undefined });
    points.push({ x: deg, ima: s.ima, efficiencyPct: s.efficiencyPct });
  }
  return { points, curX: solveInclinedPlane(params).thetaDeg };
}
