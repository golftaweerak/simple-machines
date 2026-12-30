/**
 * Compound Machine Builder (Sandbox) — Pure Physics & Layout Engine
 * Zero DOM / Canvas / Three.js imports.
 * Restores all 6 simple machine types, 6 compound presets, backward force propagation,
 * snap-joint disconnect handling, topologically invariant bench layout, and 4 checklist missions.
 */

import { G_DEFAULT, clampNum, normalizeGravity, computeExternalTangent2D } from '../../share/realworld/physics-solvers.js?v=10';
import { solveLever } from './physics-lever.js?v=36';
import { solvePulley } from './physics-pulley.js?v=36';
import { solveInclinedPlane, solveWedge } from './physics-incline-wedge.js?v=36';
import { solveWheelAxle, solveScrewJack } from './physics-wheel-screw.js?v=36';

export const MACHINE_TYPES = Object.freeze([
  { id: 'lever', nameTh: 'คานและโมเมนต์', shortTh: 'คาน', nameEn: 'Lever & Torque' },
  { id: 'pulley', nameTh: 'ระบบรอก', shortTh: 'รอก', nameEn: 'Pulley Systems' },
  { id: 'inclined', nameTh: 'พื้นเอียง', shortTh: 'พื้นเอียง', nameEn: 'Inclined Plane' },
  { id: 'wheel', nameTh: 'ล้อและเพลา', shortTh: 'ล้อและเพลา', nameEn: 'Wheel & Axle' },
  { id: 'wedge', nameTh: 'ลิ่ม', shortTh: 'ลิ่ม', nameEn: 'Wedge' },
  { id: 'screw', nameTh: 'สกรูแม่แรง', shortTh: 'สกรู', nameEn: 'Screw Jack' }
]);

export function createDefaultParams(type, g = G_DEFAULT) {
  switch (type) {
    case 'lever':
      return { lengthM: 4.0, fulcrumX: 1.2, loadX: 0.4, effortX: 3.6, effortAngleDeg: 90, loads: [{ id: 'load-1', massKg: 30, x: 0.4 }], beamMassKg: 0, muPivot: 0, mu: 0, g };
    case 'pulley':
      return { subtype: 'system2', count: 4, angleDeg: 0, pulleyMassKg: 0, mu: 0, outerRadiusM: 0.24, innerRadiusM: 0.18, loadN: 400, outputDisplacementM: 0.5, g };
    case 'inclined':
      return { heightM: 1.5, baseM: 3.0, pullMode: 'parallel', pullAngleDeg: 0, muS: 0, muK: 0, loadN: 400, outputDisplacementM: 1.5, g };
    case 'wheel':
      return { wheelRadiusM: 0.6, axleRadiusM: 0.15, mu: 0, loadN: 400, outputDisplacementM: 0.6, g };
    case 'wedge':
      return { lengthM: 0.6, thicknessM: 0.15, wedgeLengthM: 0.6, wedgeThicknessM: 0.15, mu: 0, muS: 0, muK: 0, loadN: 400, outputDisplacementM: 0.15, g };
    case 'screw':
      return { handleRadiusM: 0.35, pitchM: 0.02, pitchMm: 20, meanRadiusMm: 22, mu: 0.15, muS: 0.15, muK: 0.15, loadN: 400, outputDisplacementM: 0.02, g };
    default:
      return createDefaultParams('lever', g);
  }
}

export const COMPOUND_PRESETS = [
  {
    id: 'crane',
    nameTh: 'เครนสนาม (ล้อเพลา + รอกพวง 4 เส้น)',
    descriptionTh: 'หมุนกว้านล้อและเพลาเพื่อดึงเชือกผ่านรอกพวง 4 เส้น ยกตู้สินค้าหนัก',
    loadN: 1200,
    outputDisplacementM: 0.5,
    stages: [
      { id: 'st-1', type: 'wheel', connectedToNext: true, params: { wheelRadiusM: 0.5, axleRadiusM: 0.125, mu: 0.05 } },
      { id: 'st-2', type: 'pulley', connectedToNext: true, params: { subtype: 'system2', count: 4, pulleyMassKg: 2, mu: 0.04 } }
    ]
  },
  {
    id: 'double-pulley',
    nameTh: 'รอกคู่ขนส่ง (คาน + รอกพวงระบบ 1)',
    descriptionTh: 'โยกคานอันดับ 1 ส่งแรงไปดึงรอกพวงระบบที่ 1 จำนวน 2 ตัว',
    loadN: 800,
    outputDisplacementM: 0.4,
    stages: [
      { id: 'st-1', type: 'lever', connectedToNext: true, params: { lengthM: 4.0, fulcrumX: 1.0, effortX: 3.4, loadX: 0.2, effortAngleDeg: 90, beamMassKg: 0, mu: 0.04, loads: [{ id: 'a', massKg: 20, x: 0.2 }] } },
      { id: 'st-2', type: 'pulley', connectedToNext: true, params: { subtype: 'system1', count: 2, pulleyMassKg: 1.5, mu: 0.04 } }
    ]
  },
  {
    id: 'pulley-lever',
    nameTh: 'รอกดึงคานยกของ (รอกพวง + คาน)',
    descriptionTh: 'ดึงเชือกรอกพวง 2 เส้นเพื่อช่วยออกแรงกดปลายคานอันดับ 1',
    loadN: 900,
    outputDisplacementM: 0.45,
    stages: [
      { id: 'st-1', type: 'pulley', connectedToNext: true, params: { subtype: 'system2', count: 2, pulleyMassKg: 0, mu: 0.03 } },
      { id: 'st-2', type: 'lever', connectedToNext: true, params: { lengthM: 4.0, fulcrumX: 1.0, effortX: 3.4, loadX: 0.2, effortAngleDeg: 90, beamMassKg: 0, mu: 0.02, loads: [{ id: 'a', massKg: 20, x: 0.2 }] } }
    ]
  },
  {
    id: 'ramp-winch',
    nameTh: 'กว้านลากขึ้นทางลาด (ล้อเพลา + พื้นเอียง)',
    descriptionTh: 'หมุนล้อและเพลาดึงมวลขึ้นพื้นเอียงฝืด',
    loadN: 900,
    outputDisplacementM: 0.5,
    stages: [
      { id: 'st-1', type: 'wheel', connectedToNext: true, params: { wheelRadiusM: 0.6, axleRadiusM: 0.15, mu: 0.05 } },
      { id: 'st-2', type: 'inclined', connectedToNext: true, params: { heightM: 1.5, baseM: 3.0, pullMode: 'parallel', muS: 0.25, muK: 0.18 } }
    ]
  },
  {
    id: 'lever-jack',
    nameTh: 'แม่แรงโยกเกลียว (คาน + สกรูแม่แรง)',
    descriptionTh: 'ใช้คานผ่อนแรงหมุนด้ามสกรูแม่แรงที่ล็อกตัวเองได้',
    loadN: 2400,
    outputDisplacementM: 0.04,
    stages: [
      { id: 'st-1', type: 'lever', connectedToNext: true, params: { lengthM: 4.0, fulcrumX: 1.0, effortX: 3.4, loadX: 0.2, effortAngleDeg: 90, beamMassKg: 0, mu: 0.03, loads: [{ id: 'a', massKg: 10, x: 0.2 }] } },
      { id: 'st-2', type: 'screw', connectedToNext: true, params: { handleRadiusM: 0.35, pitchM: 0.015, pitchMm: 15, meanRadiusMm: 22, mu: 0.16, muS: 0.18, muK: 0.16 } }
    ]
  },
  {
    id: 'factory-chain',
    nameTh: 'สายการผลิต 3 ขั้น (ล้อเพลา + รอกพวง + พื้นเอียง)',
    descriptionTh: 'ต่อเครื่องกล 3 ขั้นส่งแรงต่อเนื่องตั้งแต่กว้าน รอก และทางลาด',
    loadN: 1600,
    outputDisplacementM: 0.4,
    stages: [
      { id: 'st-1', type: 'wheel', connectedToNext: true, params: { wheelRadiusM: 0.5, axleRadiusM: 0.125, mu: 0.04 } },
      { id: 'st-2', type: 'pulley', connectedToNext: true, params: { subtype: 'system2', count: 3, pulleyMassKg: 1.0, mu: 0.04 } },
      { id: 'st-3', type: 'inclined', connectedToNext: true, params: { heightM: 1.5, baseM: 3.0, pullMode: 'parallel', muS: 0.20, muK: 0.14 } }
    ]
  }
];

export function solveStage(stage, loadN = 400, outputDisplacementM = 0.5, g = G_DEFAULT) {
  const type = stage?.type || 'lever';
  const params = { ...(stage?.params || {}), g: stage?.params?.g ?? g };
  if (type === 'lever') return solveLever(params, loadN, outputDisplacementM);
  if (type === 'pulley') return solvePulley(params, loadN, outputDisplacementM);
  if (type === 'inclined') return solveInclinedPlane(params, loadN, outputDisplacementM);
  if (type === 'wheel') return solveWheelAxle(params, loadN, outputDisplacementM);
  if (type === 'wedge') return solveWedge(params, loadN, outputDisplacementM);
  if (type === 'screw') return solveScrewJack(params, loadN, outputDisplacementM);
  return solveLever(params, loadN, outputDisplacementM);
}

/**
 * Backward force propagation through 1..N compound stages.
 * Stage[N-1] lifts the external loadN by outputDisplacementM;
 * each stage[i] pulls the required effort of stage[i+1].
 */
export function solveCompoundChain({ loadN = 1000, stages = [], outputDisplacementM = 0.5, g = G_DEFAULT } = {}) {
  const effG = normalizeGravity(g, G_DEFAULT);
  const safeStages = Array.isArray(stages) && stages.length > 0
    ? stages
    : COMPOUND_PRESETS[0].stages;

  let disconnectedIndex = -1;
  for (let i = 0; i < safeStages.length - 1; i += 1) {
    if (safeStages[i].connectedToNext === false) {
      disconnectedIndex = i;
      break;
    }
  }
  const allConnected = disconnectedIndex === -1;

  const n = safeStages.length;
  const stageResults = new Array(n);
  let curLoadN = Math.max(0, Number(loadN) || 0);
  let curDispM = Math.max(0.01, Number(outputDisplacementM) || 0.5);
  let selfLockingAny = false;
  let workLossTotalJ = 0;
  let imaTotal = 1;
  let effProd = 1;

  for (let i = n - 1; i >= 0; i -= 1) {
    const res = solveStage(safeStages[i], curLoadN, curDispM, effG);
    stageResults[i] = res;
    if (res.selfLocking) selfLockingAny = true;
    imaTotal *= Math.max(0, res.ima);
    effProd *= Math.max(0, res.efficiencyPct / 100);
    if (Number.isFinite(res.workLossJ)) workLossTotalJ += res.workLossJ;
    else workLossTotalJ = Infinity;

    curLoadN = res.effortN;
    curDispM = res.sE;
  }

  const workOutTotalJ = Math.max(0, Number(loadN) || 0) * Math.max(0.01, Number(outputDisplacementM) || 0.5);
  const effortTotalN = (selfLockingAny && !Number.isFinite(curLoadN)) ? Infinity : curLoadN;
  const sInTotal = curDispM;
  const sOutTotal = Math.max(0.01, Number(outputDisplacementM) || 0.5);

  let workInTotalJ = Infinity;
  if (Number.isFinite(effortTotalN) && Number.isFinite(workLossTotalJ)) {
    workInTotalJ = workOutTotalJ + workLossTotalJ;
  }
  const efficiencyTotalPct = Number.isFinite(workInTotalJ) && workInTotalJ > 1e-9
    ? clampNum((workOutTotalJ / workInTotalJ) * 100, 0, 100, 0)
    : (selfLockingAny ? 0 : effProd * 100);
  const amaTotal = (Number.isFinite(effortTotalN) && effortTotalN > 1e-9)
    ? (Number(loadN) / effortTotalN)
    : 0;

  return {
    g: effG,
    loadN: Number(loadN),
    outputDisplacementM: sOutTotal,
    stageResults,
    allConnected,
    disconnectedIndex,
    selfLockingAny,
    imaTotal,
    amaTotal,
    effortTotalN,
    sInTotal,
    sOutTotal,
    workOutTotalJ,
    workInTotalJ,
    workLossTotalJ,
    efficiencyTotalPct,
    formulaTex: `\\mathrm{IMA}_{\\text{รวม}} = \\prod IMA_i = ${imaTotal.toFixed(2)},\\; \\eta_{\\text{รวม}} = \\prod \\eta_i = ${efficiencyTotalPct.toFixed(1)}\\%`
  };
}

/**
 * Exact tangent point on circle `circ` from external point `pt` (zero mid-air kinks).
 * Picks the upper/outer tangent when `upperSide === true` (for ceiling guide pulleys).
 */
function computePointToCircleTangent(pt, circ, upperSide = true) {
  const dx = circ.x - pt.x;
  const dy = circ.y - pt.y;
  const d = Math.hypot(dx, dy);
  if (d <= circ.r + 1e-4) {
    return { x: circ.x, y: circ.y - circ.r };
  }
  const base = Math.atan2(dy, dx);
  const alpha = Math.acos(clampNum(circ.r / d, -1, 1, 0));
  const cA = { x: circ.x - circ.r * Math.cos(base + alpha), y: circ.y - circ.r * Math.sin(base + alpha) };
  const cB = { x: circ.x - circ.r * Math.cos(base - alpha), y: circ.y - circ.r * Math.sin(base - alpha) };
  return upperSide ? (cA.y <= cB.y ? cA : cB) : (cA.y >= cB.y ? cA : cB);
}

/**
 * Pick external tangent between two circles whose point on `c2` (or `c1`) sits highest (smaller y).
 */
function pickUpperExternalTangent(c1, c2) {
  if (c1.r <= 1e-4 && c2.r <= 1e-4) {
    return { p1: { x: c1.x, y: c1.y }, p2: { x: c2.x, y: c2.y } };
  }
  if (c1.r <= 1e-4) {
    return { p1: { x: c1.x, y: c1.y }, p2: computePointToCircleTangent(c1, c2, true) };
  }
  if (c2.r <= 1e-4) {
    return { p1: computePointToCircleTangent(c2, c1, true), p2: { x: c2.x, y: c2.y } };
  }
  const tPos = computeExternalTangent2D(c1, c2, 1);
  const tNeg = computeExternalTangent2D(c1, c2, -1);
  const scorePos = (tPos?.p1?.y ?? 1e9) + (tPos?.p2?.y ?? 1e9);
  const scoreNeg = (tNeg?.p1?.y ?? 1e9) + (tNeg?.p2?.y ?? 1e9);
  return scorePos <= scoreNeg ? tPos : tNeg;
}

/**
 * Topologically invariant multi-stage layout for Compound Bench (2D TikZ + 3D PBR).
 * Guarantees:
 *   - ZERO mid-air rope kinks (every inter-stage bend sits on a guide pulley groove via exact tangents)
 *   - Wheel effort E hangs vertically from the left rim of the large wheel (x = sx - R)
 *   - Pulley load W hangs from the bottom axle hook of the movable pulley block (never pierced by cable)
 *   - Pulley strand count matches actual IMA / count
 */
export function computeCompoundBenchLayout(stages = [], chainRes = {}, progress = 0) {
  const safeStages = Array.isArray(stages) && stages.length > 0 ? stages : COMPOUND_PRESETS[0].stages;
  const p = clampNum(progress, 0, 1, 0);
  const spacing = 220;
  const floorY = 390;
  const ceilY = 120;
  const ceilBeamH = 18;
  const startX = 140;

  const layoutStages = [];
  const guidePulleys = [];
  const connections = [];

  for (let i = 0; i < safeStages.length; i += 1) {
    const st = safeStages[i];
    const res = chainRes.stageResults?.[i] || solveStage(st, 400, 0.5);
    const sx = startX + i * spacing;
    const labelText = `${i + 1}. ${(MACHINE_TYPES.find((t) => t.id === st.type)?.shortTh) || st.type}`;
    const labelBox = {
      left: sx - 58, right: sx + 58,
      top: ceilY - ceilBeamH - 36,
      bottom: ceilY - ceilBeamH - 12
    };

    const inAnchor = { x: sx - 44, y: ceilY + 128 - p * 18 };
    const outAnchor = { x: sx + 44, y: ceilY + 128 - p * 18 };
    let inCircle = { x: inAnchor.x, y: inAnchor.y, r: 0 };
    let outCircle = { x: outAnchor.x, y: outAnchor.y, r: 0 };
    const geom = {};

    if (st.type === 'wheel') {
      const rScale = clampNum((st.params?.wheelRadiusM || 0.5) * 68, 28, 56);
      const axR = clampNum((st.params?.axleRadiusM || 0.15) * 68, 12, rScale * 0.55);
      const standY = floorY - 126;
      geom.R = rScale;
      geom.rPx = axR;
      geom.standY = standY;
      // Effort rope hangs vertically tangent from left rim of large wheel
      geom.effortStart = { x: sx - rScale, y: standY };
      inAnchor.x = sx - rScale;
      inAnchor.y = standY + 56 + p * 24;
      inCircle = { x: sx, y: standY, r: rScale };
      // Output rope winds tangentially off axle drum
      outCircle = { x: sx, y: standY, r: axR };
      outAnchor.x = sx + axR;
      outAnchor.y = standY;
    } else if (st.type === 'pulley') {
      const strands = Math.max(2, Math.min(8, Math.round(
        (res.subtype === 'system1' || res.subtype === 'system3')
          ? res.ima
          : (res.strandCount || res.count || res.ima || 2)
      )));
      geom.strands = strands;
      // Stepped Tandem Block (y-down screen coords, identical concept to system2)
      const upperCount = Math.ceil(strands / 2);
      const lowerCount = Math.floor(strands / 2);
      const isEven = (strands % 2 === 0);
      const tandemSpec = {
        2: { rMin: 15, dr: 6, pad: 5, gap0: 76, lift: 36 },
        3: { rMin: 12, dr: 5, pad: 5, gap0: 66, lift: 30 },
        4: { rMin: 10.5, dr: 3.8, pad: 4.5, gap0: 54, lift: 24 },
        5: { rMin: 8.8, dr: 3.0, pad: 4.0, gap0: 44, lift: 20 },
        6: { rMin: 7.5, dr: 2.5, pad: 3.6, gap0: 36, lift: 16 },
        7: { rMin: 6.5, dr: 2.1, pad: 3.2, gap0: 30, lift: 14 },
        8: { rMin: 5.8, dr: 1.8, pad: 3.0, gap0: 26, lift: 12 }
      }[strands] || { rMin: 10.5, dr: 3.8, pad: 4.5, gap0: 54, lift: 24 };

      const U = [];
      const L = [];
      for (let s = 0; s < strands; s += 1) {
        const sr = tandemSpec.rMin + s * tandemSpec.dr;
        const isUpperStep = isEven ? (s % 2 === 1) : (s % 2 === 0);
        if (isUpperStep) {
          U.push({ id: `u${U.length}`, x: sx, y: 0, r: sr, z: 0, block: 'upper', isFixed: true });
        } else {
          L.push({ id: `l${L.length}`, x: sx, y: 0, r: sr, z: 0, block: 'lower', isFixed: false });
        }
      }
      // Stack upper block top (largest) -> bottom (smallest) in y-down coords
      U[U.length - 1].y = ceilY + 20 + U[U.length - 1].r;
      for (let k = U.length - 2; k >= 0; k -= 1) {
        U[k].y = U[k + 1].y + (U[k + 1].r + U[k].r + tandemSpec.pad);
      }
      const upperTopY = U[U.length - 1].y - U[U.length - 1].r;
      const upperBotY = U[0].y + U[0].r;

      const gap = tandemSpec.gap0 - p * tandemSpec.lift;
      // Stack lower block top (smallest) -> bottom (largest) in y-down coords
      L[0].y = upperBotY + gap + L[0].r;
      for (let j = 1; j < L.length; j += 1) {
        L[j].y = L[j - 1].y + (L[j - 1].r + L[j].r + tandemSpec.pad);
      }
      const lowerTopY = L[0].y - L[0].r;
      const lowerBotY = L[L.length - 1].y + L[L.length - 1].r;

      const S = [];
      for (let s = 0; s < strands; s += 1) {
        const isUpperStep = isEven ? (s % 2 === 1) : (s % 2 === 0);
        const idx = Math.floor(s / 2);
        S.push(isUpperStep ? U[idx] : L[idx]);
      }

      const becket = isEven
        ? { block: 'upper', x: sx, y: upperBotY + 6 }
        : { block: 'lower', x: sx, y: lowerTopY - 6 };

      const pickSideExtYDown = (c1, c2, wantSide) => {
        const tPos = computeExternalTangent2D(c1, c2, 1);
        const tNeg = computeExternalTangent2D(c1, c2, -1);
        const posOk = (tPos.p1.x - sx) * wantSide >= 0 && (tPos.p2.x - sx) * wantSide >= 0;
        const negOk = (tNeg.p1.x - sx) * wantSide >= 0 && (tNeg.p2.x - sx) * wantSide >= 0;
        if (posOk && !negOk) return tPos;
        if (negOk && !posOk) return tNeg;
        return ((tPos.p1.x + tPos.p2.x) * 0.5 - sx) * wantSide >= ((tNeg.p1.x + tNeg.p2.x) * 0.5 - sx) * wantSide ? tPos : tNeg;
      };
      const normInto = (a, lo, hi) => {
        let out = a;
        while (out < lo) out += Math.PI * 2;
        while (out > hi) out -= Math.PI * 2;
        return out;
      };
      // In y-down screen coords: top of circle is -pi/2, bottom is +pi/2
      const normTopWrap = (aIn, aOut) => {
        const sA = normInto(aIn, -Math.PI * 1.5, -Math.PI * 0.5);
        let eA = normInto(aOut, -Math.PI * 0.5, Math.PI * 0.5);
        while (eA <= sA) eA += Math.PI * 2;
        return { startAngle: sA, endAngle: eA };
      };
      const normBotWrap = (aIn, aOut) => {
        const sA = normInto(aIn, -Math.PI * 0.5, Math.PI * 0.5);
        let eA = normInto(aOut, Math.PI * 0.5, Math.PI * 1.5);
        while (eA <= sA) eA += Math.PI * 2;
        return { startAngle: sA, endAngle: eA };
      };

      const internalStrands = [];
      const wraps = [];
      const ptFirst = computePointToCircleTangent(becket, S[0], false);
      // Tangent from becket to S[0] on left or right side
      const dxB = becket.x - S[0].x;
      const dyB = becket.y - S[0].y;
      const dB = Math.hypot(dxB, dyB);
      const angB = Math.atan2(dyB, dxB);
      const betaB = dB > S[0].r + 1e-4 ? Math.acos(clampNum(S[0].r / dB, -1, 1, 0)) : 0;
      const a1B = angB + betaB;
      const a2B = angB - betaB;
      const wantFirstSide = isEven ? 1 : -1;
      const firstA = (Math.cos(a1B) * wantFirstSide >= Math.cos(a2B) * wantFirstSide) ? a1B : a2B;
      const firstPt = { x: S[0].x + S[0].r * Math.cos(firstA), y: S[0].y + S[0].r * Math.sin(firstA) };
      void ptFirst;
      internalStrands.push({ p1: { x: becket.x, y: becket.y }, p2: firstPt, z: 0 });

      let prevIn = firstA;
      for (let k = 1; k < strands; k += 1) {
        const prevS = S[k - 1];
        const currS = S[k];
        const wantSide = (prevS.block === 'lower' && currS.block === 'upper') ? -1 : 1;
        const tan = pickSideExtYDown(prevS, currS, wantSide);
        const aOutPrev = Math.atan2(tan.p1.y - prevS.y, tan.p1.x - prevS.x);
        const aInCurr = Math.atan2(tan.p2.y - currS.y, tan.p2.x - currS.x);
        const w = prevS.block === 'upper' ? normTopWrap(prevIn, aOutPrev) : normBotWrap(prevIn, aOutPrev);
        wraps.push({ cx: prevS.x, cy: prevS.y, r: prevS.r, startAngle: w.startAngle, endAngle: w.endAngle, block: prevS.block });
        internalStrands.push({ p1: tan.p1, p2: tan.p2, z: 0 });
        prevIn = aInCurr;
      }
      const lastS = S[strands - 1];
      const wLast = lastS.block === 'upper' ? normTopWrap(prevIn, 0) : normBotWrap(prevIn, Math.PI);
      wraps.push({ cx: lastS.x, cy: lastS.y, r: lastS.r, startAngle: wLast.startAngle, endAngle: wLast.endAngle, block: lastS.block });

      geom.sheaveR = L[L.length - 1].r;
      geom.topY = U[U.length - 1].y;
      geom.botY = L[L.length - 1].y;
      geom.upperTopY = upperTopY;
      geom.upperBotY = upperBotY;
      geom.lowerTopY = lowerTopY;
      geom.lowerBotY = lowerBotY;
      geom.upperCount = upperCount;
      geom.lowerCount = lowerCount;
      geom.becket = becket;
      geom.upperStrap = { x: sx, yTop: ceilY, yBot: isEven ? becket.y : U[0].y };
      geom.lowerStrap = { x: sx, yTop: isEven ? L[0].y : becket.y, yBot: lowerBotY + 12 };
      geom.topSheaves = U;
      geom.botSheaves = L;
      geom.internalStrands = internalStrands;
      geom.wraps = wraps;

      // Incoming rope wraps tangentially onto largest upper fixed sheave
      inCircle = { x: U[U.length - 1].x, y: U[U.length - 1].y, r: U[U.length - 1].r };
      inAnchor.x = inCircle.x - inCircle.r;
      inAnchor.y = inCircle.y;
      // Output hook sits strictly BELOW the movable pulley block (zero cable through wheel!)
      outAnchor.x = sx;
      outAnchor.y = lowerBotY + 12;
      outCircle = { x: outAnchor.x, y: outAnchor.y, r: 0 };
    } else if (st.type === 'inclined') {
      const th = (res.thetaRad ?? Math.atan2(1.5, 3.0));
      geom.th = th;
      geom.x0 = sx - 64;
      geom.y0 = floorY - 8;
      geom.rampLen = 128;
      const topX = geom.x0 + geom.rampLen * Math.cos(th);
      const topY = geom.y0 - geom.rampLen * Math.sin(th);
      inAnchor.x = geom.x0 + (22 + p * 72) * Math.cos(th);
      inAnchor.y = geom.y0 - (22 + p * 72) * Math.sin(th) - 18;
      outAnchor.x = topX;
      outAnchor.y = topY - 14;
      inCircle = { x: inAnchor.x, y: inAnchor.y, r: 0 };
      outCircle = { x: outAnchor.x, y: outAnchor.y, r: 0 };
    } else if (st.type === 'lever') {
      const pivotY = floorY - 124;
      geom.pivotY = pivotY;
      inAnchor.x = sx - 62;
      inAnchor.y = pivotY + (p - 0.5) * 18;
      outAnchor.x = sx + 62;
      outAnchor.y = pivotY - (p - 0.5) * 18;
      inCircle = { x: inAnchor.x, y: inAnchor.y, r: 0 };
      outCircle = { x: outAnchor.x, y: outAnchor.y, r: 0 };
    } else if (st.type === 'wedge') {
      geom.halfW = clampNum((st.params?.thicknessM || 0.16) * 110, 14, 34);
      geom.wedgeH = 74;
      geom.wedgeTipY = floorY - 28 + p * 22;
      geom.wedgeTopY = geom.wedgeTipY - geom.wedgeH;
      const blockTopY = floorY - 52;
      const contactT = clampNum((geom.wedgeTipY - blockTopY) / geom.wedgeH, 0, 1);
      geom.spreadPx = geom.halfW * contactT;
      inAnchor.x = sx;
      inAnchor.y = geom.wedgeTopY;
      outAnchor.x = sx + geom.spreadPx + 24;
      outAnchor.y = floorY - 26;
      inCircle = { x: inAnchor.x, y: inAnchor.y, r: 0 };
      outCircle = { x: outAnchor.x, y: outAnchor.y, r: 0 };
    } else {
      // screw
      geom.driveR = clampNum((st.params?.handleRadiusM || 0.35) * 76, 18, 42);
      inAnchor.x = sx + geom.driveR;
      inAnchor.y = floorY - 82;
      outAnchor.x = sx;
      outAnchor.y = floorY - 120 - p * 30;
      inCircle = { x: inAnchor.x, y: inAnchor.y, r: 0 };
      outCircle = { x: outAnchor.x, y: outAnchor.y, r: 0 };
    }

    layoutStages.push({ index: i, stage: st, res, sx, labelText, labelBox, inAnchor, outAnchor, inCircle, outCircle, geom });
  }

  for (let i = 0; i < layoutStages.length - 1; i += 1) {
    const a = layoutStages[i];
    const b = layoutStages[i + 1];
    const connected = a.stage.connectedToNext !== false;
    const midX = (a.outCircle.x + b.inCircle.x) * 0.5;
    const guideY = ceilY + 26;
    const gp = { x: midX, y: guideY, r: 12, kind: 'ceiling-guide' };
    guidePulleys.push(gp);

    // Exact circle-to-circle / point-to-circle taut external tangents — ZERO mid-air kinks!
    const t1 = pickUpperExternalTangent(a.outCircle, gp);
    const t2 = pickUpperExternalTangent(gp, b.inCircle);

    const startAngle = Math.atan2(t1.p2.y - gp.y, t1.p2.x - gp.x);
    const endAngle = Math.atan2(t2.p1.y - gp.y, t2.p1.x - gp.x);

    // Sample arc points over top of guide pulley for routePts continuity
    let sweep = endAngle - startAngle;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    const arcPts = [];
    for (let k = 0; k <= 6; k += 1) {
      const ang = startAngle + (sweep * k) / 6;
      arcPts.push({ x: gp.x + gp.r * Math.cos(ang), y: gp.y + gp.r * Math.sin(ang) });
    }

    const seg1 = { p1: t1.p1, p2: t1.p2 };
    const seg2 = { p1: t2.p1, p2: t2.p2 };
    const seg1Len = Math.hypot(seg1.p2.x - seg1.p1.x, seg1.p2.y - seg1.p1.y);
    const seg2Len = Math.hypot(seg2.p2.x - seg2.p1.x, seg2.p2.y - seg2.p1.y);
    // Midpoint & unit tension direction vector (pointing back toward driving stage a)
    const refSeg = seg2Len >= seg1Len * 0.55 ? seg2 : seg1;
    const rdx = refSeg.p1.x - refSeg.p2.x;
    const rdy = refSeg.p1.y - refSeg.p2.y;
    const rLen = Math.max(1e-6, Math.hypot(rdx, rdy));
    const midForcePos = { x: (refSeg.p1.x + refSeg.p2.x) * 0.5, y: (refSeg.p1.y + refSeg.p2.y) * 0.5 };
    const midForceDir = { x: rdx / rLen, y: rdy / rLen };

    connections.push({
      index: i,
      connected,
      forceN: b.res.effortN,
      outAnchor: t1.p1,
      target: t2.p2,
      guidePulley: gp,
      segments: [seg1, seg2],
      wrapArc: { cx: gp.x, cy: gp.y, r: gp.r, startAngle, endAngle },
      routePts: [t1.p1, ...arcPts, t2.p2],
      midForcePos,
      midForceDir
    });
  }

  const last = layoutStages[layoutStages.length - 1];
  const hookY = last.outAnchor.y;
  const loadBox = last.stage.type === 'inclined'
    ? {
        x: last.inAnchor.x,
        y: last.inAnchor.y,
        w: 44,
        h: 28,
        hookY: last.inAnchor.y - 14,
        mountMode: 'on-ramp',
        onRamp: true
      }
    : last.stage.type === 'screw'
    ? {
        x: last.outAnchor.x,
        y: last.outAnchor.y - 20,
        w: 50,
        h: 32,
        hookY: last.outAnchor.y,
        mountMode: 'on-screw-cap',
        onRamp: false
      }
    : last.stage.type === 'wedge'
    ? {
        x: last.sx + (last.geom.spreadPx || 0) + 48,
        y: floorY - 26,
        w: 46,
        h: 32,
        hookY: floorY - 26,
        mountMode: 'wedge-split',
        onRamp: false
      }
    : {
        x: last.outAnchor.x,
        y: last.stage.type === 'pulley'
          ? hookY + 26
          : (hookY + 26 <= floorY - 24
            ? (floorY - 24) - p * ((floorY - 24) - (hookY + 26))
            : floorY - 56 - p * 48),
        w: 50,
        h: 32,
        hookY,
        mountMode: 'hanging',
        onRamp: false
      };

  return {
    stages: layoutStages,
    guidePulleys,
    connections,
    loadBox,
    ceilY,
    ceilBeamH,
    floorY,
    totalWidth: startX * 2 + Math.max(0, safeStages.length - 1) * spacing
  };
}

// Compact URL serialization for Quiz-Bridge round-trip: e.g. "wheel:1|pulley:1"
export function serializeSandboxStages(stages = []) {
  return (Array.isArray(stages) ? stages : [])
    .slice(0, 4)
    .map((s) => `${s.type}:${s.connectedToNext === false ? 0 : 1}`)
    .join('|');
}

export function parseSandboxStages(str = '', g = G_DEFAULT) {
  if (!str || typeof str !== 'string') return null;
  const parts = str.split('|').filter(Boolean).slice(0, 4);
  if (!parts.length) return null;
  const valid = new Set(MACHINE_TYPES.map((m) => m.id));
  const out = [];
  parts.forEach((tok, idx) => {
    const [type, conn] = tok.split(':');
    if (!valid.has(type)) return;
    out.push({
      id: `st-${idx + 1}`,
      type,
      connectedToNext: conn !== '0',
      params: createDefaultParams(type, g)
    });
  });
  return out.length ? out : null;
}

export const SANDBOX_CHECKLIST_MISSIONS = [
  {
    id: 'sb-m1',
    titleTh: 'ภารกิจ 1: ต่อเชื่อมเครื่องกลครบ 2 ขั้น',
    goalTh: 'เชื่อมต่อชุดเครื่องกลอย่างน้อย 2 ขั้นโดยไม่มีข้อต่อหลุด และได้ IMA รวม ≥ 6',
    check(state, res) {
      const stages = state.sandboxStages || [];
      return [
        { label: 'มีเครื่องกลอย่างน้อย 2 ขั้น', met: stages.length >= 2, detail: `${stages.length} ขั้น` },
        { label: 'ข้อต่อเชื่อมต่อครบทุกขั้น', met: Boolean(res.allConnected), detail: res.allConnected ? 'ครบ' : 'หลุด' },
        { label: 'IMA รวม ≥ 6.0', met: res.imaTotal >= 6.0 - 1e-4, detail: `${res.imaTotal.toFixed(2)}` }
      ];
    }
  },
  {
    id: 'sb-m2',
    titleTh: 'ภารกิจ 2: สายพานประสิทธิภาพสูง',
    goalTh: 'ต่อเชื่อมครบและคุมประสิทธิภาพรวม η ≥ 75%',
    check(state, res) {
      return [
        { label: 'เชื่อมต่อครบทุกขั้น', met: Boolean(res.allConnected), detail: res.allConnected ? 'ครบ' : 'หลุด' },
        { label: 'ประสิทธิภาพรวม η ≥ 75%', met: res.efficiencyTotalPct >= 75, detail: `${res.efficiencyTotalPct.toFixed(1)}%` }
      ];
    }
  },
  {
    id: 'sb-m3',
    titleTh: 'ภารกิจ 3: ขยายแรงยก 3 ขั้น',
    goalTh: 'ต่อเครื่องกลครบ 3 ขั้นโดยได้ IMA รวม ≥ 12',
    check(state, res) {
      const stages = state.sandboxStages || [];
      return [
        { label: 'มีเครื่องกล 3 ขั้นขึ้นไป', met: stages.length >= 3, detail: `${stages.length} ขั้น` },
        { label: 'IMA รวม ≥ 12.0', met: res.imaTotal >= 12.0 - 1e-4, detail: `${res.imaTotal.toFixed(2)}` }
      ];
    }
  },
  {
    id: 'sb-m4',
    titleTh: 'ภารกิจ 4: ชุดแม่แรงล็อกตัวเอง',
    goalTh: 'ใช้สกรูแม่แรงในชุดประกอบที่ล็อกตัวเองได้เมื่อปล่อยมือ',
    check(state, res) {
      const hasScrew = (state.sandboxStages || []).some((s) => s.type === 'screw');
      return [
        { label: 'มีสกรูแม่แรงอยู่ในชุด', met: hasScrew, detail: hasScrew ? 'มี' : 'ไม่มี' },
        { label: 'ระบบล็อกตัวเองได้', met: Boolean(res.selfLockingAny), detail: res.selfLockingAny ? 'ล็อกได้' : 'ไหลรูด' }
      ];
    }
  }
];

export function evaluateChecklistMission(mission, state, chainRes) {
  const items = mission.check(state, chainRes);
  return {
    mission,
    items,
    passedAll: items.length > 0 && items.every((i) => i.met)
  };
}

export function getChecklistOptionLabels() {
  return SANDBOX_CHECKLIST_MISSIONS.map((m) => ({
    id: m.id,
    label: m.titleTh
  }));
}
