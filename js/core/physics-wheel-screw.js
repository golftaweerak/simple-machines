/**
 * Mode 4 Pure Physics Solver: 4A Wheel & Axle & 4B Acme Screw Jack
 * Zero DOM / Canvas / Three.js imports.
 * Accepts both v2 params (pitchMm, wheelLoadMassKg) and legacy shorthand (pitchM, loadN, mu).
 */

import { G_DEFAULT, RAD2DEG, clampNum, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=12';

export function solveWheelAxle(params = {}, overrideLoadN = null, overrideOutputDispM = null) {
  const g = normalizeGravity(params.g, G_DEFAULT);
  const wheelRadiusM = clampNum(params.wheelRadiusM, 0.20, 1.40, 0.60);
  const maxAxle = Math.max(0.06, wheelRadiusM - 0.04);
  const axleRadiusM = clampNum(params.axleRadiusM, 0.05, maxAxle, Math.min(0.15, maxAxle));
  const muAxle = clampNum(params.wheelMuAxle ?? params.muAxle ?? params.mu, 0, 0.45, 0.05);

  const loadN = overrideLoadN !== null && Number.isFinite(Number(overrideLoadN))
    ? Math.max(0, Number(overrideLoadN))
    : (params.loadN !== undefined ? Math.max(0, Number(params.loadN)) : clampNum(params.wheelLoadMassKg ?? params.loadMassKg, 1, 200, 40) * g);
  const sW = clampNum(overrideOutputDispM ?? params.outputDisplacementM ?? params.liftHeightM, 0.05, 2.0, 0.50);

  const ima = wheelRadiusM / axleRadiusM;
  const rBearing = axleRadiusM * 0.35;
  const isIdeal = muAxle === 0;
  const denom = Math.max(1e-4, wheelRadiusM - muAxle * rBearing);
  const effortN = isIdeal ? loadN / ima : loadN * (axleRadiusM + muAxle * rBearing) / denom;
  const ama = isIdeal ? ima : (effortN > 1e-9 ? loadN / effortN : 0);

  const sE = sW * ima;
  const turnRad = sW / axleRadiusM;
  const workOutJ = loadN * sW;
  const workInJ = isIdeal ? workOutJ : effortN * sE;
  const workLossJ = isIdeal ? 0 : Math.max(0, workInJ - workOutJ);
  const efficiencyPct = isIdeal ? 100 : (workInJ > 1e-9 ? clampNum((workOutJ / workInJ) * 100, 0, 100, 0) : 0);

  return {
    type: 'wheel',
    g,
    wheelRadiusM,
    axleRadiusM,
    loadMassKg: loadN / g,
    loadN,
    muAxle,
    mu: muAxle,
    ima,
    ama,
    effortN,
    sW,
    sE,
    sOut: sW,
    sIn: sE,
    turnRad,
    workOutJ,
    workInJ,
    workLossJ,
    efficiencyPct,
    formulaTex: '\\mathrm{IMA} = \\frac{R}{r},\\; E\\cdot R = W\\cdot r + \\tau_f'
  };
}

export function evaluateWheelAxleAt(progress = 0, params = {}) {
  const sol = solveWheelAxle(params);
  const p = clampNum(progress, 0, 1, 0);
  return {
    solution: sol,
    progress: p,
    angleRad: p * sol.turnRad,
    liftY: p * sol.sW,
    wInNow: sol.workInJ * p,
    wOutNow: sol.workOutJ * p,
    wLossNow: sol.workLossJ * p
  };
}

export function solveScrewJack(params = {}, overrideLoadN = null, overrideOutputDispM = null) {
  const g = normalizeGravity(params.g, G_DEFAULT);
  const handleRadiusM = clampNum(params.handleRadiusM, 0.10, 1.00, 0.35);
  const pitchM = params.pitchM !== undefined
    ? clampNum(params.pitchM, 0.004, 0.10, 0.012)
    : clampNum(params.pitchMm, 4, 100, 12) / 1000;
  const pitchMm = pitchM * 1000;
  const meanRadiusMm = clampNum(params.meanRadiusMm, 12, 50, 22);
  const meanRadiusM = meanRadiusMm / 1000;

  const effMuK = clampNum(params.screwMuK ?? params.muK ?? params.mu, 0, 0.50, 0.15);
  const effMuS = Math.max(effMuK, clampNum(params.screwMuS ?? params.muS ?? params.mu, 0, 0.60, effMuK));
  const turns = clampNum(params.turns, 0.5, 4, 1);

  const loadN = overrideLoadN !== null && Number.isFinite(Number(overrideLoadN))
    ? Math.max(0, Number(overrideLoadN))
    : (params.loadN !== undefined ? Math.max(0, Number(params.loadN)) : clampNum(params.screwLoadMassKg ?? params.loadMassKg, 10, 800, 200) * g);

  const ima = (2 * Math.PI * handleRadiusM) / pitchM;
  const lambdaRad = Math.atan(pitchM / (2 * Math.PI * meanRadiusM));
  const phiSRad = Math.atan(effMuS);
  const phiKRad = Math.atan(effMuK);

  const isIdeal = effMuK === 0;
  const torqueRaiseNm = loadN * meanRadiusM * Math.tan(lambdaRad + phiKRad);
  const torqueStartNm = loadN * meanRadiusM * Math.tan(lambdaRad + phiSRad);
  const effortMoveN = torqueRaiseNm / handleRadiusM;
  const effortStartN = torqueStartNm / handleRadiusM;

  const isSelfLocking = phiSRad >= lambdaRad;
  const torqueLowerNm = loadN * meanRadiusM * Math.tan(phiSRad - lambdaRad);

  const sW = overrideOutputDispM !== null && Number.isFinite(Number(overrideOutputDispM))
    ? Math.max(0.004, Number(overrideOutputDispM))
    : pitchM * turns;
  const sE = sW * ima;

  const workOutJ = loadN * sW;
  const workInJ = isIdeal ? workOutJ : effortMoveN * sE;
  const workLossJ = isIdeal ? 0 : Math.max(0, workInJ - workOutJ);

  const efficiencyPct = isIdeal
    ? 100
    : clampNum((Math.tan(lambdaRad) / Math.max(1e-9, Math.tan(lambdaRad + phiKRad))) * 100, 0, 100, 0);
  const ama = isIdeal ? ima : (effortMoveN > 1e-9 ? loadN / effortMoveN : 0);

  return {
    type: 'screw',
    g,
    handleRadiusM,
    pitchMm,
    pitchM,
    meanRadiusMm,
    meanRadiusM,
    loadMassKg: loadN / g,
    loadN,
    muS: effMuS,
    muK: effMuK,
    mu: effMuK,
    turns,
    ima,
    ama,
    lambdaDeg: lambdaRad * RAD2DEG,
    phiSDeg: phiSRad * RAD2DEG,
    phiKDeg: phiKRad * RAD2DEG,
    torqueRaiseNm,
    torqueStartNm,
    torqueLowerNm,
    effortMoveN,
    effortStartN,
    effortN: effortMoveN,
    isSelfLocking,
    selfLocking: isSelfLocking,
    sW,
    sE,
    sOut: sW,
    sIn: sE,
    workOutJ,
    workInJ,
    workLossJ,
    efficiencyPct,
    formulaTex: '\\mathrm{IMA} = \\frac{2\\pi R}{p},\\; \\eta = \\frac{\\tan\\lambda}{\\tan(\\lambda + \\phi_k)}'
  };
}

export const solveScrew = solveScrewJack;

export function evaluateScrewJackAt(progress = 0, params = {}) {
  const sol = solveScrewJack(params);
  const p = clampNum(progress, 0, 1, 0);
  return {
    solution: sol,
    progress: p,
    angleRad: p * Math.PI * 2 * sol.turns,
    liftM: p * sol.sW,
    wInNow: sol.workInJ * p,
    wOutNow: sol.workOutJ * p,
    wLossNow: sol.workLossJ * p
  };
}

export function sampleWheelScrewCurve(params = {}, steps = 36) {
  const points = [];
  const pitchM = params.pitchM !== undefined
    ? clampNum(params.pitchM, 0.004, 0.10, 0.012)
    : clampNum(params.pitchMm, 4, 100, 12) / 1000;
  const meanRadiusM = clampNum(params.meanRadiusMm, 12, 50, 22) / 1000;
  const tanLambda = pitchM / (2 * Math.PI * meanRadiusM);
  for (let i = 0; i <= steps; i += 1) {
    const mu = (i / steps) * 0.45;
    const s = solveScrewJack({ ...params, screwMuS: mu, screwMuK: mu, mu: undefined });
    points.push({ mu, efficiencyPct: s.efficiencyPct, isSelfLocking: s.isSelfLocking });
  }
  return {
    points,
    critMu: tanLambda,
    curMu: clampNum(params.screwMuK ?? params.muK ?? params.mu, 0, 0.45, 0.15)
  };
}
