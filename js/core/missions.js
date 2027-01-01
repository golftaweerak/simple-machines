/**
 * 8 Auto-Checked Missions covering all 6 simple machines + Compound Sandbox
 * Pure JS — Zero DOM imports; passes identically under both g = 9.8 and g = 10.
 */

import { solveLever } from './physics-lever.js?v=45';
import { solvePulley } from './physics-pulley.js?v=45';
import { solveInclinedPlane, solveWedge } from './physics-incline-wedge.js?v=45';
import { solveWheelAxle, solveScrewJack } from './physics-wheel-screw.js?v=45';
import { COMPOUND_PRESETS, solveCompoundChain } from './physics-compound.js?v=45';

export const GLOSSARY_TERMS = {
  IMA: {
    title: 'การได้เปรียบเชิงกลอุดมคติ (IMA)',
    formulaLatex: '\\mathrm{IMA} = \\frac{s_E}{s_W}',
    body: 'อัตราส่วนระยะทางการเคลื่อนที่ของแรงพยายามต่อระยะทางของแรงต้านเป็นค่าทางเรขาคณิตที่ไม่คิดแรงเสียดทานและมวลตัวเครื่องกล'
  },
  AMA: {
    title: 'การได้เปรียบเชิงกลจริง (AMA)',
    formulaLatex: '\\mathrm{AMA} = \\frac{W}{E}',
    body: 'อัตราส่วนแรงต้านต่อแรงพยายามที่ต้องออกจริง เมื่อมีแรงเสียดทานหรือน้ำหนักตัวเครื่องกลมาถ่วง ค่า AMA จะน้อยกว่า IMA เสมอ'
  },
  Efficiency: {
    title: 'ประสิทธิภาพ (η)',
    formulaLatex: '\\eta = \\frac{W_{\\mathrm{out}}}{W_{\\mathrm{in}}}\\times 100\\% = \\frac{\\mathrm{AMA}}{\\mathrm{IMA}}\\times 100\\%',
    body: 'ร้อยละของงานที่ได้จริงเทียบกับงานที่ป้อนเข้าไป ในเครื่องกลจริงมีค่าน้อยกว่า 100% เสมอเพราะสูญเสียงานไปกับแรงเสียดทาน'
  },
  Torque: {
    title: 'โมเมนต์ของแรง',
    formulaLatex: 'M = F\\cdot d,\\; \\Sigma\\tau_{\\mathrm{ccw}} = \\Sigma\\tau_{\\mathrm{cw}}',
    body: 'ผลของแรงที่ทำให้วัตถุหมุนรอบจุดหมุน คำนวณจากผลคูณของแรงกับระยะตั้งฉากจากจุดหมุนถึงแนวแรง คานสมดุลเมื่อผลรวมโมเมนต์ทวนเข็มเท่ากับโมเมนต์ตามเข็ม'
  },
  Pitch: {
    title: 'ระยะเกลียวสกรู (p)',
    formulaLatex: '\\mathrm{IMA} = \\frac{2\\pi R}{p},\\; \\phi_s \\ge \\lambda',
    body: 'ระยะทางตามแกนสกรูที่เกลียวเคลื่อนที่ได้เมื่อหมุนแขนจับครบ 1 รอบ ยิ่งระยะเกลียว p แคบลง ค่า IMA ยิ่งสูงขึ้น และเมื่อมุมเสียดทาน φs ≥ มุมลาดเกลียว λ สกรูจะล็อกตัวเองได้'
  },
  CompoundMachine: {
    title: 'เครื่องกลประกอบ (Compound Machine)',
    formulaLatex: '\\mathrm{IMA}_{\\text{รวม}} = \\prod \\mathrm{IMA}_i,\\; \\eta_{\\text{รวม}} = \\prod \\eta_i',
    body: 'การนำเครื่องกลอย่างง่ายตั้งแต่ 2 ชนิดขึ้นไปมาต่อส่งกำลังต่อเนื่องกัน ค่าการได้เปรียบเชิงกลอุดมคติรวมและประสิทธิภาพรวมจะเท่ากับผลคูณของทุกขั้น'
  }
};

export function canUnlockMissionSolve({ attempts = 0, hintViewed = false } = {}) {
  return Number(attempts) >= 1 || Boolean(hintViewed);
}

export const LAB_MISSIONS = [
  {
    id: 'm1-lever-class1', titleTh: 'ภารกิจ 1: คานอันดับ 1 ผ่อนแรง 3.2 เท่า',
    goalTh: 'จัดคานอันดับ 1 ได้ $\\mathrm{IMA} \\ge 3.2$ และ $\\eta = 100\\%$',
    hintTh: 'ตั้ง $x_F = 1.0, x_W = 0.2, x_E = 3.6$ และ $\\mu = 0, m_{\\text{beam}} = 0$',
    solveExplanationTh: 'แขนแรงพยายาม dE = 2.6 m มากกว่าแขนแรงต้าน dW = 0.8 m จึงได้ IMA = 2.6/0.8 = 3.25 เท่า และเมื่อไม่คิดมวลคานกับความฝืดจะได้ η = 100%',
    startPatch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 2.0, loadX: 0.4, effortX: 3.6, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, extraLoads: [] },
    solvePatch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 1.0, loadX: 0.2, effortX: 3.6, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, extraLoads: [] }
  },
  {
    id: 'm2-lever-class3', titleTh: 'ภารกิจ 2: คานอันดับ 3 (สลักบานพับ)',
    goalTh: 'จัดคานอันดับ 3 ให้เห็นจุดหมุนสลักบานพับและ $\\mathrm{IMA} \\le 0.50$',
    hintTh: 'ตั้ง $x_F = 0.3, x_E = 1.4, x_W = 3.6$',
    solveExplanationTh: 'คานอันดับ 3 มีแรงพยายามอยู่ระหว่างจุดหมุนกับแรงต้าน ทำให้แขนแรงพยายามสั้นกว่าแขนแรงต้าน (IMA = 1.1/3.3 ≈ 0.33) จึงไม่ผ่อนแรงแต่ได้ระยะและความเร็วปลายคานมากขึ้น',
    startPatch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 1.2, loadX: 0.4, effortX: 3.6, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, extraLoads: [] },
    solvePatch: { activeMode: 'lever', leverSub: '1A', fulcrumX: 0.3, effortX: 1.4, loadX: 3.6, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, extraLoads: [] }
  },
  {
    id: 'm3-pulley-block4', titleTh: 'ภารกิจ 3: รอกพวง 4 เส้นประสิทธิภาพสูง',
    goalTh: 'เลือกรอกพวงระบบ 2 ($n=4$) โดย $\\eta \\ge 75\\%$',
    hintTh: 'ลดมวลรอกเคลื่อนที่และความฝืดเพลา',
    solveExplanationTh: 'รอกพวงระบบ 2 ที่มีเชือกรับน้ำหนัก n = 4 เส้น ให้ IMA = 4 เมื่อลดน้ำหนักตัวรอกเคลื่อนที่และความฝืดเพลาลง งานสูญเสียจะลดลงจนประสิทธิภาพสูงเกิน 75%',
    startPatch: { activeMode: 'pulley', pulleySub: '2A', pulleyType: 'system2', strandCount: 4, pulleyMassKg: 10, pulleyMuAxle: 0.22 },
    solvePatch: { activeMode: 'pulley', pulleySub: '2A', pulleyType: 'system2', strandCount: 4, pulleyMassKg: 2, pulleyMuAxle: 0.04 }
  },
  {
    id: 'm4-incline-hold', titleTh: 'ภารกิจ 4: พื้นเอียงไม่ไหลย้อนกลับ',
    goalTh: 'ปรับมุม $\\theta$ และ $\\mu_s$ จน $\\tan\\theta \\le \\mu_s$',
    hintTh: 'เช่น $\\theta = 18^\\circ, \\mu_s = 0.45$',
    solveExplanationTh: 'ที่มุม 18° ค่า tan(18°) ≈ 0.325 น้อยกว่าสัมประสิทธิ์ความเสียดทานสถิต μs = 0.45 แรงเสียดทานสถิตสูงสุดจึงต้าน mg sinθ ได้พอ ทำให้วัตถุไม่ไหลย้อนกลับ',
    startPatch: { activeMode: 'inclined', inclineDeg: 35, inclineMuS: 0.30, inclineMuK: 0.20 },
    solvePatch: { activeMode: 'inclined', inclineDeg: 18, inclineMuS: 0.45, inclineMuK: 0.30 }
  },
  {
    id: 'm5-wheel-ima4', titleTh: 'ภารกิจ 5: ล้อและเพลา 4 เท่า',
    goalTh: 'ปรับ $R, r$ ให้ได้ $\\mathrm{IMA} \\ge 4.0$ และ $\\eta \\ge 90\\%$',
    hintTh: 'ตั้ง $R = 0.72, r = 0.18, \\mu \\le 0.05$',
    solveExplanationTh: 'ล้อและเพลามีค่า IMA = R/r = 0.72/0.18 = 4.0 เท่า และความฝืดเพลาต่ำ μ = 0.03 ทำให้สูญเสียงานน้อยมาก ประสิทธิภาพจึงสูงเกิน 90%',
    startPatch: { activeMode: 'wheel', wheelRadiusM: 0.50, axleRadiusM: 0.25, wheelMuAxle: 0.18 },
    solvePatch: { activeMode: 'wheel', wheelRadiusM: 0.72, axleRadiusM: 0.18, wheelMuAxle: 0.03 }
  },
  {
    id: 'm6-wedge-split', titleTh: 'ภารกิจ 6: ลิ่มผ่าแยกขยายแรง 4 เท่า',
    goalTh: 'ออกแบบลิ่มให้ $\\mathrm{IMA} \\ge 4.0$ และล็อกตัวเองได้',
    hintTh: 'ตั้ง $L = 0.80, t = 0.16, \\mu_s \\ge 0.20$',
    solveExplanationTh: 'ลิ่มที่มีความยาว L = 0.80 m และความหนาฐาน t = 0.16 m ให้ IMA = L/t = 5.0 เท่า และมุมเสียดทานมากกว่าครึ่งหนึ่งของมุมลิ่มจึงล็อกตัวเองไม่เด้งกลับได้',
    startPatch: { activeMode: 'wedge', wedgeLengthM: 0.50, wedgeThicknessM: 0.26, wedgeMuS: 0.10, wedgeMuK: 0.08 },
    solvePatch: { activeMode: 'wedge', wedgeLengthM: 0.80, wedgeThicknessM: 0.16, wedgeMuS: 0.25, wedgeMuK: 0.15 }
  },
  {
    id: 'm7-screw-lock', titleTh: 'ภารกิจ 7: สกรูแม่แรงล็อกตัวเอง',
    goalTh: 'ให้ $\\phi_s \\ge \\lambda$ และ $\\mathrm{IMA} \\ge 150$',
    hintTh: 'ลดระยะเกลียว $p \\le 12\\,\\text{mm}$ และตั้ง $\\mu_s \\ge 0.18$',
    solveExplanationTh: 'เมื่อ p = 10 mm และ R = 0.40 m จะได้ IMA = 2πR/p ≈ 251 และมุมลาดเกลียว λ เล็กกว่ามุมเสียดทานสถิต φs จึงล็อกตัวเองรับน้ำหนักได้โดยไม่ไหลรูด',
    startPatch: { activeMode: 'screw', handleRadiusM: 0.25, pitchMm: 28, meanRadiusMm: 22, screwMuS: 0.08, screwMuK: 0.06 },
    solvePatch: { activeMode: 'screw', handleRadiusM: 0.40, pitchMm: 10, meanRadiusMm: 22, screwMuS: 0.22, screwMuK: 0.16 }
  },
  {
    id: 'm8-sandbox-chain', titleTh: 'ภารกิจ 8: Sandbox เครนสนาม',
    goalTh: 'ต่อเชื่อมชุดประกอบครบและได้ $\\mathrm{IMA}_{\\text{รวม}} \\ge 10$',
    hintTh: 'เลือกชุดเครนสนาม (ล้อเพลา + รอกพวง 4 เส้น)',
    solveExplanationTh: 'การต่ออนุกรมล้อและเพลากับรอกพวง 4 เส้นที่เชื่อมต่อครบทุกขั้นทำให้ค่าการได้เปรียบเชิงกลอุดมคติรวมเท่ากับผลคูณของทุกขั้น เกิน 10 เท่า',
    startPatch: { activeMode: 'sandbox', sandboxSub: 'SB1', sandboxLoadN: 1200, sandboxStages: [{ ...structuredClone(COMPOUND_PRESETS[0].stages[0]), connectedToNext: false }, structuredClone(COMPOUND_PRESETS[0].stages[1])] },
    solvePatch: { activeMode: 'sandbox', sandboxSub: 'SB1', sandboxLoadN: 1200, sandboxStages: structuredClone(COMPOUND_PRESETS[0].stages) }
  }
];

export function evaluateMission(missionId, state = {}) {
  const m = LAB_MISSIONS.find((x) => x.id === missionId);
  if (!m) return null;
  let checks = [];

  if (missionId === 'm1-lever-class1') {
    const s = solveLever(state);
    checks = [
      { label: 'คานอันดับ 1', pass: state.activeMode === 'lever' && s.leverClass === 1 },
      { label: '$\\mathrm{IMA} \\ge 3.2$', pass: s.ima >= 3.2 - 1e-6 },
      { label: '$\\eta = 100\\%$', pass: s.efficiencyPct >= 99.9 }
    ];
  } else if (missionId === 'm2-lever-class3') {
    const s = solveLever(state);
    checks = [
      { label: 'คานอันดับ 3 (สลักบานพับ)', pass: state.activeMode === 'lever' && s.leverClass === 3 && s.supportType === 'pinned-clevis' },
      { label: '$\\mathrm{IMA} \\le 0.50$', pass: s.ima <= 0.50 + 1e-6 }
    ];
  } else if (missionId === 'm3-pulley-block4') {
    const s = solvePulley({ subtype: state.pulleyType, count: state.strandCount, loadMassKg: state.pulleyLoadMassKg, pulleyMassKg: state.pulleyMassKg, mu: state.pulleyMuAxle, g: state.g });
    checks = [
      { label: 'รอกพวง 4 เส้น', pass: state.activeMode === 'pulley' && s.subtype === 'system2' && s.count === 4 },
      { label: '$\\eta \\ge 75\\%$', pass: s.efficiencyPct >= 75 }
    ];
  } else if (missionId === 'm4-incline-hold') {
    const s = solveInclinedPlane({ loadMassKg: state.inclineMassKg, inclineDeg: state.inclineDeg, rampLengthM: state.rampLengthM, muS: state.inclineMuS, muK: state.inclineMuK, g: state.g });
    checks = [
      { label: '$\\tan\\theta \\le \\mu_s$', pass: state.activeMode === 'inclined' && !s.willSlideBack },
      { label: '$\\mu_s \\ge \\mu_k$', pass: s.muS >= s.muK }
    ];
  } else if (missionId === 'm5-wheel-ima4') {
    const s = solveWheelAxle(state);
    checks = [
      { label: '$\\mathrm{IMA} \\ge 4.0$', pass: state.activeMode === 'wheel' && s.ima >= 4.0 - 1e-6 },
      { label: '$\\eta \\ge 90\\%$', pass: s.efficiencyPct >= 90 }
    ];
  } else if (missionId === 'm6-wedge-split') {
    const s = solveWedge(state);
    checks = [
      { label: '$\\mathrm{IMA} \\ge 4.0$', pass: state.activeMode === 'wedge' && s.ima >= 4.0 - 1e-6 },
      { label: 'ล็อกตัวเองได้', pass: s.isSelfLocking }
    ];
  } else if (missionId === 'm7-screw-lock') {
    const s = solveScrewJack(state);
    checks = [
      { label: 'ล็อกตัวเองได้ ($\\phi_s \\ge \\lambda$)', pass: state.activeMode === 'screw' && s.isSelfLocking },
      { label: '$\\mathrm{IMA} \\ge 150$', pass: s.ima >= 150 }
    ];
  } else if (missionId === 'm8-sandbox-chain') {
    const c = solveCompoundChain({ loadN: state.sandboxLoadN ?? 1200, stages: state.sandboxStages, outputDisplacementM: state.sandboxDispM ?? 0.5, g: state.g });
    checks = [
      { label: 'ต่อเชื่อมครบทุกขั้น', pass: state.activeMode === 'sandbox' && c.allConnected },
      { label: '$\\mathrm{IMA}_{\\text{รวม}} \\ge 10$', pass: c.imaTotal >= 10 - 1e-4 }
    ];
  }

  return { mission: m, checks, completed: checks.length > 0 && checks.every((c) => c.pass) };
}
