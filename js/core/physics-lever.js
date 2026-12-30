/**
 * Mode 1 Pure Physics Solver: Lever & Torque (Class 1, 2, 3)
 * Zero DOM / Canvas / Three.js imports.
 * Full parity: multi-load sum, balanced opposite-side loads, uniform beam mass,
 * angled effort (20°..160°), pivot bearing friction, compound overrideLoadN,
 * and resolveSupportType ('knife-edge' | 'pinned-clevis').
 */

import {
  G_DEFAULT,
  DEG2RAD,
  clampNum,
  normalizeGravity,
  resolveSupportType
} from '../../share/realworld/physics-solvers.js?v=13';

export const PIVOT_RADIUS_M = 0.08;

export const LEVER_CLASS_PRESETS = Object.freeze({
  class1: { fulcrumX: 1.2, loadX: 0.4, effortX: 3.6, labelTh: 'อันดับ 1 (จุดหมุนกลาง)' },
  class2: { fulcrumX: 0.3, loadX: 1.3, effortX: 3.6, labelTh: 'อันดับ 2 (แรงต้านกลาง)' },
  class3: { fulcrumX: 0.3, loadX: 3.6, effortX: 1.4, labelTh: 'อันดับ 3 (แรงพยายามกลาง)' }
});

export function classifyLever(fulcrumX, loadX, effortX) {
  const f = Number(fulcrumX);
  const w = Number(loadX);
  const e = Number(effortX);
  if (f > Math.min(w, e) + 1e-6 && f < Math.max(w, e) - 1e-6) return 1;
  if (w > Math.min(f, e) + 1e-6 && w < Math.max(f, e) - 1e-6) return 2;
  if (e > Math.min(f, w) + 1e-6 && e < Math.max(f, w) - 1e-6) return 3;
  return 1;
}

export function solveLever(params = {}, overrideLoadN = null, overrideOutputDispM = null) {
  const g = normalizeGravity(params.g, G_DEFAULT);
  const lengthM = clampNum(params.lengthM, 2.0, 8.0, 4.0);
  const fulcrumX = clampNum(params.fulcrumX, 0.15, lengthM - 0.15, 1.2);
  let effortX = clampNum(params.effortX, 0.05, lengthM - 0.05, 3.6);
  if (Math.abs(effortX - fulcrumX) < 0.10) {
    effortX = fulcrumX > lengthM * 0.5 ? fulcrumX - 0.25 : fulcrumX + 0.25;
  }

  const beamMassKg = clampNum(params.beamMassKg, 0, 40, 0);
  const effortAngleDeg = clampNum(params.effortAngleDeg, 20, 160, 90);
  const muPivot = clampNum(params.muPivot ?? params.mu, 0, 0.50, 0);
  const liftHeightM = clampNum(overrideOutputDispM ?? params.liftHeightM ?? params.outputDisplacementM, 0.05, 1.20, 0.40);

  // Build loadItems from either multi-load array or single loadX/loadMassKg
  let rawLoads = [];
  if (Array.isArray(params.loads) && params.loads.length > 0) {
    rawLoads = params.loads.map((ld, idx) => ({
      id: ld.id || `load-${idx + 1}`,
      massKg: Math.max(0, Number(ld.massKg) || 0),
      x: clampNum(ld.x, 0, lengthM, 0.4)
    }));
  } else {
    rawLoads = [{
      id: 'load-1',
      massKg: clampNum(params.loadMassKg, 0, 200, 30),
      x: clampNum(params.loadX, 0, lengthM, 0.4)
    }];
  }

  // Scale loads when compound chain provides overrideLoadN
  const baseLoadSumN = rawLoads.reduce((s, ld) => s + ld.massKg * g, 0);
  const scaleLoad = (overrideLoadN !== null && Number.isFinite(Number(overrideLoadN)) && baseLoadSumN > 1e-9)
    ? (Number(overrideLoadN) / baseLoadSumN)
    : 1;

  let tauLoadsSigned = 0; // + = CCW
  let totalLoadN = 0;
  let weightedXSum = 0;
  const loadItems = rawLoads.map((ld) => {
    const forceN = ld.massKg * g * scaleLoad;
    const armSigned = ld.x - fulcrumX;
    const torqueNm = -armSigned * forceN; // downward weight: left side = +CCW, right side = -CW
    tauLoadsSigned += torqueNm;
    totalLoadN += forceN;
    weightedXSum += ld.x * forceN;
    return {
      ...ld,
      forceN,
      weightN: forceN,
      armSigned,
      armM: Math.abs(armSigned),
      torqueNm
    };
  });

  const effectiveLoadX = totalLoadN > 1e-9 ? weightedXSum / totalLoadN : clampNum(params.loadX, 0, lengthM, 0.4);
  const loadSigned = effectiveLoadX - fulcrumX;
  const effortSigned = effortX - fulcrumX;
  const cgX = lengthM * 0.5;
  const cgSigned = cgX - fulcrumX;

  const leverClass = classifyLever(fulcrumX, effectiveLoadX, effortX);
  const phi = effortAngleDeg * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);

  const dW = Math.max(0, Math.abs(loadSigned));
  const dE = Math.abs(effortSigned);
  const dEPerp = dE * Math.max(0.05, sinPhi);

  const beamN = beamMassKg * g;
  const tauBeamSigned = -cgSigned * beamN;
  const tauNetResist = tauLoadsSigned + tauBeamSigned;

  // Check balanced opposite-side loads (e.g., 10 kg @ 1 m and 10 kg @ 3 m with fulcrum @ 2 m)
  const isBalanced = Math.abs(tauNetResist) < 1e-5;

  // Effort direction: Class 1 pushes DOWN (-1), Class 2 & 3 pull UP (+1)
  const effortPushSignY = leverClass === 1 ? -1 : 1;
  const effortSign = effortSigned >= 0 ? 1 : -1;
  const tauPerUnitE = effortSign * effortPushSignY * dEPerp;

  const idealEffortN = (isBalanced || dEPerp < 1e-9)
    ? 0
    : Math.max(0, (-tauNetResist * Math.sign(tauPerUnitE || 1)) / dEPerp);

  let effortN = idealEffortN;
  let Rx = 0;
  let Ry = totalLoadN + beamN;
  let reactionN = Math.abs(Ry);
  let tauFrictionNm = 0;

  if (!isBalanced) {
    for (let i = 0; i < 28; i += 1) {
      const Ey = effortPushSignY * effortN * sinPhi;
      const Ex = -effortSign * effortN * cosPhi;
      Rx = -Ex;
      Ry = totalLoadN + beamN - Ey;
      reactionN = Math.hypot(Rx, Ry);
      tauFrictionNm = muPivot * reactionN * PIVOT_RADIUS_M;
      const nextE = dEPerp > 1e-9
        ? Math.max(0, ((-tauNetResist * Math.sign(tauPerUnitE || 1)) + tauFrictionNm) / dEPerp)
        : Infinity;
      if (!Number.isFinite(nextE) || Math.abs(nextE - effortN) < 1e-10) {
        effortN = nextE;
        break;
      }
      effortN = nextE;
    }
  }

  const EyFinal = effortPushSignY * effortN * sinPhi;
  const ExFinal = -effortSign * effortN * cosPhi;
  Rx = -ExFinal;
  Ry = totalLoadN + beamN - EyFinal;
  reactionN = Math.hypot(Rx, Ry);

  const supportType = resolveSupportType({ Rx, Ry }, { leverClass });
  const needsPinnedHinge = supportType === 'pinned-clevis';

  const ima = (isBalanced || dW < 1e-9) ? 0 : dEPerp / dW;
  const ama = (isBalanced || effortN < 1e-9 || !Number.isFinite(effortN)) ? 0 : totalLoadN / effortN;

  const thetaRad = (dW > 1e-9 && !isBalanced)
    ? clampNum(liftHeightM / dW, 0, 0.24, 0.14)
    : (params.angularStrokeRad ?? 0.18);
  const sW = isBalanced ? 0 : thetaRad * dW;
  const sE = isBalanced ? 0 : dEPerp * thetaRad;

  const workOutJ = isBalanced ? 0 : totalLoadN * sW;
  const workBeamJ = Math.abs(beamN * cgSigned * thetaRad);
  const isIdeal = beamMassKg === 0 && muPivot === 0;
  const workInJ = isBalanced ? 0 : (isIdeal ? workOutJ : effortN * sE);
  const workLossJ = isBalanced ? 0 : (isIdeal ? 0 : Math.max(0, workInJ - workOutJ));
  const efficiencyPct = (isBalanced || isIdeal)
    ? 100
    : (workInJ > 1e-9 ? clampNum((workOutJ / workInJ) * 100, 0, 100, 0) : 0);

  const tauLoadMag = Math.abs(tauLoadsSigned);
  const tauBeamMag = Math.abs(tauBeamSigned);
  const tauEffortMag = effortN * dEPerp;
  const tauCcwNm = (tauLoadsSigned > 0 ? tauLoadMag : 0) + (tauBeamSigned > 0 ? tauBeamMag : 0) + (tauPerUnitE > 0 ? tauEffortMag : 0);
  const tauCwNm = (tauLoadsSigned < 0 ? tauLoadMag : 0) + (tauBeamSigned < 0 ? tauBeamMag : 0) + (tauPerUnitE < 0 ? tauEffortMag : 0);

  return {
    type: 'lever',
    g,
    lengthM,
    fulcrumX,
    loadX: effectiveLoadX,
    effectiveLoadX,
    effortX,
    cgX,
    loadItems,
    loadSigned,
    effortSigned,
    cgSigned,
    leverClass,
    isBalanced,
    supportType,
    needsPinnedHinge,
    loadMassKg: baseLoadSumN / g,
    beamMassKg,
    loadN: totalLoadN,
    beamN,
    effortAngleDeg,
    effortPushSignY,
    muPivot,
    mu: muPivot,
    dW,
    dE,
    dEPerp,
    loadArmM: dW,
    effortArmM: dE,
    ima,
    ama: isIdeal ? ima : ama,
    effortN,
    idealEffortN,
    Rx,
    Ry,
    reactionN,
    tauFrictionNm,
    tauLoad: tauLoadsSigned,
    tauLoadsNm: tauLoadMag,
    tauBeam: tauBeamSigned,
    tauLoadMag,
    tauBeamMag,
    tauEffortMag,
    tauCcwNm,
    tauCwNm,
    liftHeightM: sW,
    thetaRad,
    sW,
    sE,
    sOut: sW,
    sIn: sE,
    workOutJ,
    workBeamJ,
    workInJ,
    workLossJ,
    efficiencyPct,
    formulaTex: isBalanced
      ? '\\Sigma\\tau_{\\mathrm{ccw}} = \\Sigma\\tau_{\\mathrm{cw}} \\implies F_E = 0'
      : `\\mathrm{IMA} = \\frac{d_E\\sin\\phi}{d_W} ${leverClass === 2 ? '> 1' : (leverClass === 3 ? '< 1' : '')}`
  };
}

export function evaluateLeverAt(progress = 0, params = {}) {
  const sol = solveLever(params);
  const p = clampNum(progress, 0, 1, 0);
  const loadSideSign = sol.loadSigned >= 0 ? 1 : -1;
  const maxTilt = sol.isBalanced ? 0 : Math.min(0.14, Math.max(0.08, sol.thetaRad * 0.65));
  const tiltRad = sol.isBalanced ? 0 : loadSideSign * (-maxTilt * 0.40 + p * maxTilt);
  return {
    solution: sol,
    progress: p,
    tiltRad,
    liftY: p * sol.sW,
    effortDispM: p * sol.sE,
    wInNow: sol.workInJ * p,
    wOutNow: sol.workOutJ * p,
    wLossNow: sol.workLossJ * p
  };
}

/**
 * Pure 3D rig coordinates & bounding boxes for Lever 3D scene and unit tests.
 * Elevated pivot (pivotY = +0.48) ensures brass load mass W clears the dark-steel base
 * rail (railTopY = -1.14) by >= 0.45 units across all tilt strokes (-1..+1).
 */
export function computeLeverRig3D(evalData) {
  const sol = evalData.solution;
  const benchY = -1.28;
  const railH = 0.14;
  const railTopY = benchY + railH; // -1.14
  const pedestalH = 1.62;
  const pivotY = railTopY + pedestalH; // +0.48
  const beamLenW = 4.4;
  const mapX = (xm) => ((xm / sol.lengthM) - 0.5) * beamLenW;
  const fxW = mapX(sol.fulcrumX);

  const cosT = Math.cos(evalData.tiltRad);
  const sinT = Math.sin(evalData.tiltRad);
  const beamPt = (xm, localY = 0) => {
    const dx = mapX(xm) - fxW;
    return [fxW + dx * cosT - localY * sinT, pivotY + dx * sinT + localY * cosT, 0];
  };

  const loadRodH = 0.24;
  const massScale = clampNum(0.95 + sol.loadMassKg * 0.009, 0.95, 1.32);
  const massH = 0.22 * massScale;
  const [lx, ly] = beamPt(sol.loadX, -0.065);
  const massTopY = ly - loadRodH;
  const massBotY = massTopY - massH;
  const massHalfW = 0.22 * massScale;

  const railBox = {
    name: 'lever-base-rail',
    minX: -2.8, maxX: 2.8,
    minY: benchY, maxY: railTopY,
    minZ: -0.45, maxZ: 0.45
  };
  const massBox = {
    name: 'lever-load-mass',
    minX: lx - massHalfW, maxX: lx + massHalfW,
    minY: massBotY, maxY: massTopY,
    minZ: -massHalfW, maxZ: massHalfW
  };

  const labelFPosAbove = [fxW, pivotY + 0.34, 0.28];
  const labelFPosBelow = [fxW, railTopY - 0.10, 0.46];
  const labelFPos = sol.Ry < -1e-4 ? labelFPosAbove : labelFPosBelow;

  return {
    benchY, railTopY, pedestalH, pivotY, beamLenW, fxW,
    beamPt,
    loadAttach: [lx, ly, 0],
    loadRodH,
    massScale,
    massTopY,
    massBotY,
    clearanceToRail: massBotY - railTopY,
    railBox,
    massBox,
    supportType: sol.supportType,
    labelFPos,
    labelFPosAbove,
    labelFPosBelow
  };
}

export function sampleLeverCurve(params = {}, steps = 40) {
  const lengthM = clampNum(params.lengthM, 2.0, 8.0, 4.0);
  const points = [];
  const xMin = 0.25;
  const xMax = lengthM - 0.25;
  const baseLoadX = Array.isArray(params.loads) && params.loads.length ? params.loads[0].x : params.loadX;
  for (let i = 0; i <= steps; i += 1) {
    const fx = xMin + (i / steps) * (xMax - xMin);
    if (Math.abs(fx - baseLoadX) < 0.16 || Math.abs(fx - params.effortX) < 0.16) continue;
    const s = solveLever({ ...params, fulcrumX: fx });
    if (Number.isFinite(s.effortN) && s.effortN > 0 && s.effortN < Math.max(100, s.loadN * 4)) {
      points.push({ x: fx, ima: s.ima, effortN: s.effortN, efficiencyPct: s.efficiencyPct });
    }
  }
  return { points, currentFulcrumX: clampNum(params.fulcrumX, 0.15, lengthM - 0.15, 1.2) };
}
