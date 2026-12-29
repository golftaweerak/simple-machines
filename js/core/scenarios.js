/**
 * Bridge Schema, 10 Quick Scenarios & Dynamic Mechanism Summaries
 * Supports ALL 6 single machines (lever, pulley, inclined, wheel, wedge, screw) + Sandbox!
 */

import { solveLever } from './physics-lever.js?v=27';
import { solvePulley } from './physics-pulley.js?v=27';
import { solveInclinedPlane, solveWedge } from './physics-incline-wedge.js?v=27';
import { solveWheelAxle, solveScrewJack } from './physics-wheel-screw.js?v=27';
import { COMPOUND_PRESETS, solveCompoundChain } from './physics-compound.js?v=27';

export const SM_BRIDGE_SCHEMA = {
  defaultSub: '1A',
  validModes: ['lever', 'pulley', 'inclined', 'wheel', 'wedge', 'screw', 'sandbox', 'charts'],
  subMap: {
    '1A': { mode: 'lever', subKey: 'leverSub' },
    '1B': { mode: 'lever', subKey: 'leverSub' },
    '2A': { mode: 'pulley', subKey: 'pulleySub' },
    '2B': { mode: 'pulley', subKey: 'pulleySub' },
    '3A': { mode: 'inclined', subKey: 'inclineSub' },
    '3B': { mode: 'wedge', subKey: 'wedgeSub' },
    '4A': { mode: 'wheel', subKey: 'wheelSub' },
    '4B': { mode: 'screw', subKey: 'screwSub' },
    'SB1': { mode: 'sandbox', subKey: 'sandboxSub' },
    'SB2': { mode: 'sandbox', subKey: 'sandboxSub' }
  },
  fields: [
    // Lever (1A / 1B)
    { key: 'fx', stateKey: 'fulcrumX', type: 'number', min: 0.15, max: 3.85, subs: ['1A', '1B'] },
    { key: 'wx', stateKey: 'loadX', type: 'number', min: 0.1, max: 3.9, subs: ['1A', '1B'] },
    { key: 'ex', stateKey: 'effortX', type: 'number', min: 0.1, max: 3.9, subs: ['1A', '1B'] },
    { key: 'lm', stateKey: 'loadMassKg', type: 'number', min: 1, max: 100, subs: ['1A', '1B'] },
    { key: 'bm', stateKey: 'beamMassKg', type: 'number', min: 0, max: 40, subs: ['1A', '1B'] },
    { key: 'phi', stateKey: 'effortAngleDeg', type: 'number', min: 20, max: 160, subs: ['1A', '1B'] },
    { key: 'mu', stateKey: 'muPivot', type: 'number', min: 0, max: 0.5, subs: ['1A', '1B'] },
    // Pulley (2A / 2B)
    { key: 'pt', stateKey: 'pulleyType', type: 'enum', allowed: ['fixed', 'movable', 'system1', 'system2', 'system3', 'weston'], subs: ['2A', '2B'] },
    { key: 'n', stateKey: 'strandCount', type: 'number', min: 2, max: 6, subs: ['2A', '2B'] },
    { key: 'pm', stateKey: 'pulleyLoadMassKg', type: 'number', min: 2, max: 120, subs: ['2A', '2B'] },
    { key: 'mp', stateKey: 'pulleyMassKg', type: 'number', min: 0, max: 15, subs: ['2A', '2B'] },
    { key: 'mu', stateKey: 'pulleyMuAxle', type: 'number', min: 0, max: 0.4, subs: ['2A', '2B'] },
    // Inclined Plane (3A)
    { key: 'th', stateKey: 'inclineDeg', type: 'number', min: 8, max: 60, subs: ['3A'] },
    { key: 'rl', stateKey: 'rampLengthM', type: 'number', min: 1.5, max: 6.0, subs: ['3A'] },
    { key: 'm', stateKey: 'inclineMassKg', type: 'number', min: 2, max: 120, subs: ['3A'] },
    { key: 'pmode', stateKey: 'inclinePullMode', type: 'enum', allowed: ['parallel', 'horizontal', 'angled'], subs: ['3A'] },
    { key: 'mus', stateKey: 'inclineMuS', type: 'number', min: 0, max: 0.95, subs: ['3A'] },
    { key: 'muk', stateKey: 'inclineMuK', type: 'number', min: 0, max: 0.85, subs: ['3A'] },
    // Wedge (3B)
    { key: 'wl', stateKey: 'wedgeLengthM', type: 'number', min: 0.25, max: 1.2, subs: ['3B'] },
    { key: 'wt', stateKey: 'wedgeThicknessM', type: 'number', min: 0.08, max: 0.5, subs: ['3B'] },
    { key: 'wm', stateKey: 'wedgeLoadMassKg', type: 'number', min: 5, max: 120, subs: ['3B'] },
    { key: 'mus', stateKey: 'wedgeMuS', type: 'number', min: 0, max: 0.7, subs: ['3B'] },
    { key: 'muk', stateKey: 'wedgeMuK', type: 'number', min: 0, max: 0.6, subs: ['3B'] },
    // Wheel & Axle (4A)
    { key: 'wr', stateKey: 'wheelRadiusM', type: 'number', min: 0.25, max: 1.0, subs: ['4A'] },
    { key: 'ar', stateKey: 'axleRadiusM', type: 'number', min: 0.06, max: 0.9, subs: ['4A'] },
    { key: 'm', stateKey: 'wheelLoadMassKg', type: 'number', min: 2, max: 120, subs: ['4A'] },
    { key: 'mu', stateKey: 'wheelMuAxle', type: 'number', min: 0, max: 0.45, subs: ['4A'] },
    // Screw Jack (4B)
    { key: 'R', stateKey: 'handleRadiusM', type: 'number', min: 0.15, max: 0.8, subs: ['4B'] },
    { key: 'p', stateKey: 'pitchMm', type: 'number', min: 4, max: 60, subs: ['4B'] },
    { key: 'rm', stateKey: 'meanRadiusMm', type: 'number', min: 12, max: 50, subs: ['4B'] },
    { key: 'm', stateKey: 'screwLoadMassKg', type: 'number', min: 20, max: 500, subs: ['4B'] },
    { key: 'mus', stateKey: 'screwMuS', type: 'number', min: 0, max: 0.55, subs: ['4B'] },
    { key: 'muk', stateKey: 'screwMuK', type: 'number', min: 0, max: 0.45, subs: ['4B'] },
    // Sandbox Compound (SB1 / SB2)
    { key: 'sbLoad', stateKey: 'sandboxLoadN', type: 'number', min: 100, max: 5000, subs: ['SB1', 'SB2'] },
    { key: 'sbDisp', stateKey: 'sandboxDispM', type: 'number', min: 0.05, max: 2.0, subs: ['SB1', 'SB2'] },
    { key: 'sbStages', stateKey: 'sandboxStagesSerialized', type: 'string', maxLen: 200, subs: ['SB1', 'SB2'] }
  ]
};

export function getActiveParamSubview(state = {}) {
  const m = state.activeMode || 'lever';
  if (m === 'lever') return state.leverSub || '1A';
  if (m === 'pulley') return state.pulleySub || '2A';
  if (m === 'inclined') return '3A';
  if (m === 'wedge') return '3B';
  if (m === 'wheel') return '4A';
  if (m === 'screw') return '4B';
  if (m === 'sandbox') return state.sandboxSub || 'SB1';
  return '1A';
}

export const QUICK_SCENARIOS = [
  { id: 'lever-c1', titleTh: '1. คานอันดับ 1 (คมมีด)', descTh: 'จุดหมุนกลาง $\\mathrm{IMA} = 3$', patch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 1.2, loadX: 0.4, effortX: 3.6, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90 } },
  { id: 'lever-c2', titleTh: '2. คานอันดับ 2 (บานพับสลักเพลา)', descTh: 'แรงต้านกลาง ใช้ขายึดสลักเพลา', patch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 0.3, loadX: 1.3, effortX: 3.6, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90 } },
  { id: 'lever-c3', titleTh: '3. คานอันดับ 3 (บานพับสลักเพลา)', descTh: 'แรงพยายามกลาง $\\mathrm{IMA} < 1$ ได้ระยะทาง', patch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 0.3, loadX: 3.6, effortX: 1.4, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90 } },
  { id: 'pulley-sys3', titleTh: '4. รอกพวงระบบ 3 ($2^n - 1$)', descTh: 'รอก 3 ตัวได้ $\\mathrm{IMA} = 7$', patch: { activeMode: 'pulley', pulleySub: '2A', pulleyType: 'system3', strandCount: 3, pulleyMassKg: 1.5, pulleyMuAxle: 0.04 } },
  { id: 'pulley-weston', titleTh: '5. รอกต่างรัศมี (Weston)', descTh: '$\\mathrm{IMA} = 2R/(R-r)$ ทดแรงสูง', patch: { activeMode: 'pulley', pulleySub: '2A', pulleyType: 'weston', pulleyMassKg: 0, pulleyMuAxle: 0.04 } },
  { id: 'incline-horiz', titleTh: '6. พื้นเอียงดันแนวราบ', descTh: '$\\mathrm{IMA} = b/h$ มีขีดล็อกตัวเอง', patch: { activeMode: 'inclined', inclinePullMode: 'horizontal', inclineDeg: 25, inclineMuS: 0.30, inclineMuK: 0.20 } },
  { id: 'wedge-split', titleTh: '7. ลิ่มผ่าไม้หน้าแคบ', descTh: 'แรงดันตั้งฉากผิวเอียงสองข้าง', patch: { activeMode: 'wedge', wedgeLengthM: 0.8, wedgeThicknessM: 0.16, wedgeMuS: 0.25, wedgeMuK: 0.15 } },
  { id: 'screw-lock', titleTh: '8. สกรูแม่แรงล็อกตัวเอง', descTh: '$\\phi_s \\ge \\lambda$ ($\\eta < 50\\%$)', patch: { activeMode: 'screw', handleRadiusM: 0.40, pitchMm: 10, meanRadiusMm: 22, screwMuS: 0.22, screwMuK: 0.16 } },
  { id: 'sb-crane', titleTh: '9. Sandbox: เครนสนาม', descTh: 'ล้อเพลา + รอกพวง 4 เส้น', patch: { activeMode: 'sandbox', sandboxSub: 'SB1', sandboxPresetId: 'crane', sandboxLoadN: 1200, sandboxStages: structuredClone(COMPOUND_PRESETS[0].stages) } },
  { id: 'sb-factory', titleTh: '10. Sandbox: สายการผลิต 3 ขั้น', descTh: 'ล้อเพลา + รอกพวง + พื้นเอียง', patch: { activeMode: 'sandbox', sandboxSub: 'SB1', sandboxPresetId: 'factory-chain', sandboxLoadN: 1600, sandboxStages: structuredClone(COMPOUND_PRESETS[5].stages) } }
];

export function computeDynamicMechanismSummary(state = {}) {
  const m = state.activeMode || 'lever';

  if (m === 'lever') {
    const s = solveLever(state);
    const sup = s.supportType === 'pinned-clevis' ? 'สลักบานพับเพลา' : 'คมมีด';
    return {
      titleTh: `คานอันดับ ${s.leverClass} (${sup})`,
      formulaTex: s.formulaTex,
      bodyTex: `$\\mathrm{IMA} = ${s.ima.toFixed(2)}$ • $E = ${s.effortN.toFixed(1)}\\,\\text{N}$ • $R_y = ${s.Ry.toFixed(0)}\\,\\text{N}$`,
      bodyTh: `IMA = ${s.ima.toFixed(2)}, E = ${s.effortN.toFixed(1)} N, Ry = ${s.Ry.toFixed(0)} N`
    };
  }
  if (m === 'pulley') {
    const s = solvePulley({ subtype: state.pulleyType, count: state.strandCount, loadMassKg: state.pulleyLoadMassKg, pulleyMassKg: state.pulleyMassKg, mu: state.pulleyMuAxle, angleDeg: state.pulleyAngleDeg, g: state.g });
    const pNames = {
      fixed: 'รอกเดี่ยวตายตัว',
      movable: 'รอกเดี่ยวเคลื่อนที่',
      system1: 'รอกพวงระบบที่ 1',
      system2: 'รอกพวงระบบที่ 2',
      system3: 'รอกพวงระบบที่ 3',
      weston: 'รอกต่างรัศมี Weston'
    };
    return {
      titleTh: pNames[s.subtype] || 'ระบบรอก',
      formulaTex: s.formulaTex,
      bodyTex: `$\\mathrm{IMA} = ${s.ima.toFixed(2)}$ • $E = ${s.effortN.toFixed(1)}\\,\\text{N}$ • $\\eta = ${s.efficiencyPct.toFixed(1)}\\%$`,
      bodyTh: `IMA = ${s.ima.toFixed(2)}, E = ${s.effortN.toFixed(1)} N, η = ${s.efficiencyPct.toFixed(1)}%`
    };
  }
  if (m === 'inclined') {
    const s = solveInclinedPlane({ loadMassKg: state.inclineMassKg, inclineDeg: state.inclineDeg, rampLengthM: state.rampLengthM, pullMode: state.inclinePullMode, pullAngleDeg: state.inclinePullAngleDeg, muS: state.inclineMuS, muK: state.inclineMuK, g: state.g });
    return {
      titleTh: s.selfLocking ? 'พื้นเอียง (ล็อกตัวเอง)' : (s.willSlideBack ? 'พื้นเอียง (ปล่อยไหลกลับ)' : 'พื้นเอียง (หยุดนิ่งได้)'),
      formulaTex: s.formulaTex,
      bodyTex: `$\\mathrm{IMA} = ${s.ima.toFixed(2)}$ • $E = ${Number.isFinite(s.effortMoveN) ? s.effortMoveN.toFixed(1) : '∞'}\\,\\text{N}$ • $\\eta = ${s.efficiencyPct.toFixed(1)}\\%$`,
      bodyTh: `IMA = ${s.ima.toFixed(2)}, η = ${s.efficiencyPct.toFixed(1)}%`
    };
  }
  if (m === 'wheel') {
    const s = solveWheelAxle(state);
    return {
      titleTh: 'ล้อและเพลา',
      formulaTex: s.formulaTex,
      bodyTex: `$\\mathrm{IMA} = ${s.ima.toFixed(2)}$ • $E = ${s.effortN.toFixed(1)}\\,\\text{N}$ • $\\eta = ${s.efficiencyPct.toFixed(1)}\\%$`,
      bodyTh: `IMA = ${s.ima.toFixed(2)}, E = ${s.effortN.toFixed(1)} N`
    };
  }
  if (m === 'wedge') {
    const s = solveWedge(state);
    return {
      titleTh: s.isSelfLocking ? 'ลิ่มผ่าแยก (ล็อกตัวเอง)' : 'ลิ่มผ่าแยก',
      formulaTex: s.formulaTex,
      bodyTex: `$\\mathrm{IMA} = ${s.ima.toFixed(2)}$ • $E = ${s.effortMoveN.toFixed(0)}\\,\\text{N}$ • $\\eta = ${s.efficiencyPct.toFixed(1)}\\%$`,
      bodyTh: `IMA = ${s.ima.toFixed(2)}, η = ${s.efficiencyPct.toFixed(1)}%`
    };
  }
  if (m === 'screw') {
    const s = solveScrewJack(state);
    return {
      titleTh: s.isSelfLocking ? 'สกรูแม่แรง (ล็อกตัวเอง)' : 'สกรูแม่แรง (ไหลรูดได้)',
      formulaTex: s.formulaTex,
      bodyTex: `$\\lambda = ${s.lambdaDeg.toFixed(1)}^\\circ,\\; \\phi_s = ${s.phiSDeg.toFixed(1)}^\\circ$ • $\\eta = ${s.efficiencyPct.toFixed(1)}\\%$`,
      bodyTh: `λ = ${s.lambdaDeg.toFixed(1)}°, φs = ${s.phiSDeg.toFixed(1)}°, η = ${s.efficiencyPct.toFixed(1)}%`
    };
  }

  const c = solveCompoundChain({ loadN: state.sandboxLoadN, stages: state.sandboxStages, outputDisplacementM: state.sandboxDispM, g: state.g });
  return {
    titleTh: `Sandbox เครื่องกลประกอบ (${(state.sandboxStages || []).length} ขั้น)`,
    formulaTex: c.formulaTex,
    bodyTex: c.allConnected
      ? `$\\mathrm{IMA}_{\\text{รวม}} = ${c.imaTotal.toFixed(2)}$ • $E = ${Number.isFinite(c.effortTotalN) ? c.effortTotalN.toFixed(1) : '∞'}\\,\\text{N}$ • $\\eta = ${c.efficiencyTotalPct.toFixed(1)}\\%$`
      : 'มีข้อต่อหลุด — กดเชื่อมต่อข้อต่อในแผงด้านซ้าย',
    bodyTh: `IMA รวม = ${c.imaTotal.toFixed(2)}, η รวม = ${c.efficiencyTotalPct.toFixed(1)}%`
  };
}
