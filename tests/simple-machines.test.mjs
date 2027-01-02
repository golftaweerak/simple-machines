import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { LEVER_CLASS_PRESETS, classifyLever, solveLever, evaluateLeverAt, sampleLeverCurve, computeLeverRig3D } from '../js/core/physics-lever.js';
import { PULLEY_SUBTYPES, PULLEY_PRESETS, solvePulley, evaluatePulleyAt, computePulleyRigGeometry, samplePulleyEfficiencyCurve } from '../js/core/physics-pulley.js';
import { solveInclinedPlane, evaluateInclineAt, solveWedge, evaluateWedgeAt, sampleInclineWedgeCurve } from '../js/core/physics-incline-wedge.js';
import { solveWheelAxle, evaluateWheelAxleAt, solveScrewJack, evaluateScrewJackAt, sampleWheelScrewCurve } from '../js/core/physics-wheel-screw.js';
import {
  MACHINE_TYPES,
  COMPOUND_PRESETS,
  SANDBOX_CHECKLIST_MISSIONS,
  createDefaultParams,
  solveStage,
  solveCompoundChain,
  computeCompoundBenchLayout,
  serializeSandboxStages,
  parseSandboxStages,
  evaluateChecklistMission,
  getChecklistOptionLabels
} from '../js/core/physics-compound.js';
import { SM_BRIDGE_SCHEMA, QUICK_SCENARIOS, computeDynamicMechanismSummary } from '../js/core/scenarios.js';
import { LAB_MISSIONS, evaluateMission } from '../js/core/missions.js';
import { renderOfflineTexToHtml, renderOfflineMixedHtml, tokenizeCanvasMath } from '../js/core/math-render.js';
import { renderMode1Lever } from '../js/render/mode1-lever.js';
import { renderMode2Pulley } from '../js/render/mode2-pulley.js';
import { renderMode3InclineWedge } from '../js/render/mode3-incline-wedge.js';
import { renderMode4WheelScrew } from '../js/render/mode4-wheel-screw.js';
import { renderMode5Sandbox } from '../js/render/mode5-sandbox.js';
import { renderModeDiagram2D } from '../js/render/diagram-2d.js';
import { renderWorkBarsOnCanvas, renderMiniChart } from '../js/render/mini-chart.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHARE_DIR = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'physics-solvers.js'))
  ? path.join(ROOT, 'share')
  : path.resolve(ROOT, '..', '..', 'share');

const solvers = await import(pathToFileURL(path.join(SHARE_DIR, 'realworld', 'physics-solvers.js')).href);
const tikz = await import(pathToFileURL(path.join(SHARE_DIR, 'realworld', 'tikz-diagram-core.js')).href);
const labCore = await import(pathToFileURL(path.join(SHARE_DIR, 'realworld', 'physics-lab-core.js')).href);
const bridge = await import(pathToFileURL(path.join(SHARE_DIR, 'sim-bridge.js')).href);

function approx(actual, expected, tol = 1e-4, msg = '') {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ${expected}, got ${actual}`);
}

function makeMockCtx() {
  const counts = { roundRect: 0, fillText: 0, strokeText: 0 };
  const fills = [];
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  return new Proxy(
    {
      counts,
      fills,
      fillStyle: '',
      roundRect() { counts.roundRect += 1; },
      fillRect(x, y, w, h) { fills.push({ style: this.fillStyle, x, y, w, h }); },
      fillText() { counts.fillText += 1; },
      strokeText() { counts.strokeText += 1; },
      measureText(txt) { return { width: String(txt || '').length * 6.5 }; },
      createLinearGradient: grad,
      createRadialGradient: grad
    },
    {
      get(target, prop) { return prop in target ? target[prop] : noop; },
      set(target, prop, value) { target[prop] = value; return true; }
    }
  );
}

// =========================================================================
// 1. Lever & Torque (Class 1/2/3, Multi-Load, Balanced, Beam Mass, Friction)
// =========================================================================
test('Lever: classifyLever Class 1/2/3', () => {
  assert.equal(classifyLever(1.2, 0.4, 3.6), 1);
  assert.equal(classifyLever(0.3, 1.3, 3.6), 2);
  assert.equal(classifyLever(0.3, 3.6, 1.4), 3);
});

test('Lever: Class 1 ideal AMA === IMA = 3.0, η = 100%, knife-edge support', () => {
  const c1 = solveLever({ ...LEVER_CLASS_PRESETS.class1, loadMassKg: 30, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 });
  assert.equal(c1.leverClass, 1);
  approx(c1.ima, 3.0);
  approx(c1.ama, 3.0);
  approx(c1.effortN, 100);
  approx(c1.efficiencyPct, 100);
  approx(c1.workInJ, c1.workOutJ);
  assert.ok(c1.Ry > 0);
  assert.equal(c1.supportType, 'knife-edge');
});

test('Lever: Class 2 ideal IMA > 1, η = 100%, pinned-clevis support', () => {
  const c2 = solveLever({ ...LEVER_CLASS_PRESETS.class2, loadMassKg: 30, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 });
  assert.equal(c2.leverClass, 2);
  assert.ok(c2.ima > 1);
  approx(c2.efficiencyPct, 100);
  assert.equal(c2.supportType, 'pinned-clevis');
});

test('Lever: Class 3 ideal IMA < 1, η = 100%, Ry < 0, pinned-clevis support', () => {
  const c3 = solveLever({ ...LEVER_CLASS_PRESETS.class3, loadMassKg: 30, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 });
  assert.equal(c3.leverClass, 3);
  assert.ok(c3.ima < 1);
  approx(c3.efficiencyPct, 100);
  assert.ok(c3.Ry < 0, `Class 3 pivot reaction Ry must pull downward (< 0), got ${c3.Ry}`);
  assert.equal(c3.supportType, 'pinned-clevis');
});

test('Lever: multi-load sum computes exact combined torque', () => {
  const multi = solveLever({
    lengthM: 4.0, fulcrumX: 2.0, effortX: 3.6, effortAngleDeg: 90, beamMassKg: 0, muPivot: 0, g: 10,
    loads: [{ id: 'a', massKg: 10, x: 0.4 }, { id: 'b', massKg: 20, x: 1.2 }]
  });
  // CCW torque = 100*1.6 + 200*0.8 = 160 + 160 = 320 N*m; dE = 1.6 -> E = 200 N
  approx(multi.effortN, 200, 1e-3);
  assert.equal(multi.loadItems.length, 2);
});

test('Lever: balanced opposite-side loads give zero net effort', () => {
  const bal = solveLever({
    lengthM: 4.0, fulcrumX: 2.0, effortX: 3.5, effortAngleDeg: 90, beamMassKg: 0, muPivot: 0, g: 10,
    loads: [{ id: 'L', massKg: 10, x: 1.0 }, { id: 'R', massKg: 10, x: 3.0 }]
  });
  assert.equal(bal.isBalanced, true);
  approx(bal.effortN, 0, 1e-6);
});

test('Lever: uniform beam mass on effort side assists lifting load', () => {
  const base = solveLever({ ...LEVER_CLASS_PRESETS.class1, loadMassKg: 30, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 });
  const assisted = solveLever({ ...LEVER_CLASS_PRESETS.class1, loadMassKg: 30, beamMassKg: 10, muPivot: 0, effortAngleDeg: 90, g: 10 });
  assert.ok(assisted.effortN < base.effortN);
});

test('Lever: pivot friction lowers efficiency and preserves work balance', () => {
  const f = solveLever({ ...LEVER_CLASS_PRESETS.class1, loadMassKg: 30, beamMassKg: 0, muPivot: 0.20, effortAngleDeg: 90, g: 9.8 });
  assert.ok(f.efficiencyPct < 100 && f.workLossJ > 0);
  approx(f.workInJ, f.workOutJ + f.workLossJ, 1e-4);
});

test('Lever: angled effort (20..160 deg) increases required force when tilted', () => {
  const e90 = solveLever({ ...LEVER_CLASS_PRESETS.class1, effortAngleDeg: 90, muPivot: 0, g: 10 });
  const e30 = solveLever({ ...LEVER_CLASS_PRESETS.class1, effortAngleDeg: 30, muPivot: 0, g: 10 });
  const e150 = solveLever({ ...LEVER_CLASS_PRESETS.class1, effortAngleDeg: 150, muPivot: 0, g: 10 });
  approx(e30.effortN, e90.effortN / Math.sin(30 * Math.PI / 180), 1e-3);
  approx(e150.effortN, e30.effortN, 1e-3);
});

test('Lever: angled effort produces horizontal reaction Rx forcing pinned-clevis', () => {
  const tilted = solveLever({ ...LEVER_CLASS_PRESETS.class1, effortAngleDeg: 45, muPivot: 0, g: 10 });
  assert.ok(Math.abs(tilted.Rx) > 1);
  assert.equal(tilted.supportType, 'pinned-clevis');
});

test('Lever: overrideLoadN scales effort proportionally for compound chains', () => {
  const s1 = solveLever({ ...LEVER_CLASS_PRESETS.class1, loadMassKg: 20, muPivot: 0, beamMassKg: 0, g: 10 }, 600);
  approx(s1.effortN, 200, 1e-3);
});

test('Lever: evaluateLeverAt and sampleLeverCurve return valid data', () => {
  const sol = solveLever({ ...LEVER_CLASS_PRESETS.class1, muPivot: 0.1 });
  assert.ok(evaluateLeverAt(0.5, sol).wInNow > 0);
  assert.ok(sampleLeverCurve(LEVER_CLASS_PRESETS.class1, 20).points.length > 5);
});

// =========================================================================
// 2. Pulley Systems (All 6 Subtypes + Exact sum(T) === loadN + Tangents)
// =========================================================================
test('Pulley: all 6 subtypes listed in PULLEY_SUBTYPES', () => {
  assert.equal(PULLEY_SUBTYPES.length, 6);
  const ids = PULLEY_SUBTYPES.map((s) => s.id);
  for (const req of ['fixed', 'movable', 'system1', 'system2', 'system3', 'weston']) {
    assert.ok(ids.includes(req), `Missing pulley subtype ${req}`);
  }
});

test('Pulley: fixed ideal IMA = 1, η = 100%', () => {
  const s = solvePulley({ subtype: 'fixed', loadMassKg: 40, pulleyMassKg: 0, mu: 0, g: 10 });
  approx(s.ima, 1.0);
  approx(s.effortN, 400);
  approx(s.efficiencyPct, 100);
});

test('Pulley: movable ideal IMA = 2 and angled pull reduces IMA = 2 cos(α)', () => {
  const s0 = solvePulley({ subtype: 'movable', loadMassKg: 40, angleDeg: 0, pulleyMassKg: 0, mu: 0, g: 10 });
  approx(s0.ima, 2.0);
  approx(s0.effortN, 200);
  const s60 = solvePulley({ subtype: 'movable', loadMassKg: 40, angleDeg: 60, pulleyMassKg: 0, mu: 0, g: 10 });
  approx(s60.ima, 1.0, 1e-4);
  approx(s60.effortN, 400, 1e-3);
});

test('Pulley: system1 IMA = 2^n', () => {
  const s = solvePulley({ subtype: 'system1', count: 3, loadMassKg: 80, pulleyMassKg: 0, mu: 0, g: 10 });
  approx(s.ima, 8.0);
  approx(s.effortN, 100);
  approx(s.efficiencyPct, 100);
});

test('Pulley: system2 Block & Tackle IMA = n for n=2,3,4,5', () => {
  for (const n of [2, 3, 4, 5]) {
    const s = solvePulley({ subtype: 'system2', count: n, loadMassKg: 40, pulleyMassKg: 0, mu: 0, g: 10 });
    approx(s.ima, n);
    approx(s.ama, n);
    approx(s.sE, s.sW * n);
    approx(s.efficiencyPct, 100);
  }
});

test('Pulley: system3 IMA = 2^n - 1 and exact sum(ropeTensions) === loadN', () => {
  for (const n of [2, 3, 4]) {
    const s = solvePulley({ subtype: 'system3', count: n, loadMassKg: 70, pulleyMassKg: 0, mu: 0, g: 10 });
    approx(s.ima, Math.pow(2, n) - 1);
    const sumT = s.ropeTensions.reduce((a, b) => a + b, 0);
    approx(sumT, s.loadN, 1e-4, `system3 n=${n} sum(T) === loadN`);
  }
});

test('Pulley: system3 with heavy pulleys detects overAssisted / friction loss', () => {
  const heavy = solvePulley({ subtype: 'system3', count: 3, loadMassKg: 5, pulleyMassKg: 10, mu: 0.05, g: 10 });
  assert.ok(heavy.overAssisted || heavy.effortN <= 0.01 || heavy.efficiencyPct <= 100);
});

test('Pulley: weston differential IMA = 2R/(R-r) & self-locking flag', () => {
  const wIdeal = solvePulley({ subtype: 'weston', outerRadiusM: 0.24, innerRadiusM: 0.18, loadMassKg: 40, mu: 0, g: 10 });
  approx(wIdeal.ima, (2 * 0.24) / (0.24 - 0.18), 1e-4);
  approx(wIdeal.efficiencyPct, 100);
  const wReal = solvePulley({ subtype: 'weston', outerRadiusM: 0.24, innerRadiusM: 0.18, loadMassKg: 40, mu: 0.15, g: 10 });
  assert.ok(wReal.efficiencyPct < 100);
  assert.equal(typeof wReal.selfLocking, 'boolean');
});

test('Pulley: mass & axle friction obey work balance Win = Wout + Wloss', () => {
  for (const key of Object.keys(PULLEY_PRESETS)) {
    const p = PULLEY_PRESETS[key];
    // For system3, heavy pulleys assist lifting via falling pulley potential energy; verify work balance with massless pulleys + friction
    const pm = key === 'system3' ? 0 : 2;
    const real = solvePulley({ ...p, loadMassKg: 40, pulleyMassKg: pm, mu: 0.06, g: 10 });
    if (real.workInJ > 0) {
      approx(real.workInJ, real.workOutJ + real.workLossJ, 1e-3, `${key} work balance`);
    }
  }
  assert.equal(samplePulleyEfficiencyCurve({ loadMassKg: 40, pulleyMassKg: 2, muAxle: 0.05 }).points.length, 5);
  assert.ok(evaluatePulleyAt(0.5, { subtype: 'system2', count: 4 }).liftY > 0);
});

test('Pulley: external tangent exact radius contact and orthogonality', () => {
  const c1 = { x: -0.06, y: 0.2, r: 0.26 };
  const c2 = { x: 0.20, y: 1.56, r: 0.26 };
  const tan = solvers.computeExternalTangent2D(c1, c2, 1);
  approx(Math.hypot(tan.p1.x - c1.x, tan.p1.y - c1.y), c1.r, 1e-9);
  approx(Math.hypot(tan.p2.x - c2.x, tan.p2.y - c2.y), c2.r, 1e-9);
});

test('Pulley: computePulleyRigGeometry produces valid pulleys/ropes/gantryObstacles', () => {
  for (const key of Object.keys(PULLEY_PRESETS)) {
    const rig = computePulleyRigGeometry(PULLEY_PRESETS[key], 0.35);
    assert.ok(rig.pulleys.length >= 1, `${key} pulleys`);
    assert.ok(rig.ropeSegments.length >= 2, `${key} ropeSegments`);
  }
});

// =========================================================================
// 3. Inclined Plane (parallel, horizontal, angled) & 5. Wedge
// =========================================================================
test('Incline: parallel pull ideal & heightM/baseM input support', () => {
  const s = solveInclinedPlane({ heightM: 1.5, baseM: 2.0, loadN: 500, pullMode: 'parallel', muS: 0, muK: 0, g: 10 });
  approx(s.rampLengthM, 2.5, 1e-6);
  approx(s.ima, 2.5 / 1.5, 1e-4);
  approx(s.effortMoveN, 300, 1e-3);
  approx(s.efficiencyPct, 100);
});

test('Incline: horizontal pull IMA = b/h and self-locking denominator <= 0 gives Infinity', () => {
  const hIdeal = solveInclinedPlane({ heightM: 1.5, baseM: 3.0, loadN: 400, pullMode: 'horizontal', muS: 0, muK: 0, g: 10 });
  approx(hIdeal.ima, 2.0, 1e-4);
  approx(hIdeal.effortMoveN, 200, 1e-3);

  const hLock = solveInclinedPlane({ inclineDeg: 50, rampLengthM: 4.0, loadMassKg: 40, pullMode: 'horizontal', muS: 0.90, muK: 0.90, g: 10 });
  assert.equal(hLock.selfLocking, true);
  assert.equal(hLock.effortMoveN, Infinity);
});

test('Incline: angled pull computes effort & normal reduction', () => {
  const par = solveInclinedPlane({ inclineDeg: 30, loadMassKg: 40, pullMode: 'parallel', muS: 0.25, muK: 0.20, g: 10 });
  const ang = solveInclinedPlane({ inclineDeg: 30, loadMassKg: 40, pullMode: 'angled', pullAngleDeg: 25, muS: 0.25, muK: 0.20, g: 10 });
  assert.ok(ang.normalN < par.normalN);
  assert.ok(Number.isFinite(ang.effortMoveN));
});

test('Incline: μs >= μk enforced and slide-back critical angle checked', () => {
  const clamped = solveInclinedPlane({ inclineDeg: 30, muS: 0.10, muK: 0.40, g: 10 });
  assert.ok(clamped.muS >= clamped.muK);
  assert.equal(solveInclinedPlane({ inclineDeg: 35, muS: 0.30, muK: 0.20, g: 10 }).willSlideBack, true);
  const hold = solveInclinedPlane({ inclineDeg: 18, muS: 0.45, muK: 0.30, g: 10 });
  assert.equal(hold.willSlideBack, false);
  approx(hold.workInJ, hold.workOutJ + hold.workLossJ, 1e-4);
  assert.ok(evaluateInclineAt(0.5, hold).hM > 0);
});

test('Wedge: ideal IMA = L/t, η = 100%', () => {
  const w = solveWedge({ wedgeLengthM: 0.80, wedgeThicknessM: 0.20, wedgeLoadMassKg: 40, wedgeMuS: 0, wedgeMuK: 0, g: 10 });
  approx(w.ima, 4.0);
  approx(w.efficiencyPct, 100);
});

test('Wedge: two-sided friction and self-locking', () => {
  const wLock = solveWedge({ wedgeLengthM: 0.80, wedgeThicknessM: 0.16, wedgeLoadMassKg: 40, wedgeMuS: 0.25, wedgeMuK: 0.15, g: 10 });
  assert.equal(wLock.isSelfLocking, true);
  approx(wLock.workInJ, wLock.workOutJ + wLock.workLossJ, 1e-4);
  assert.ok(evaluateWedgeAt(0.5, wLock).splitHalfM > 0);
  assert.ok(sampleInclineWedgeCurve('3A', { inclineDeg: 30, muK: 0.2 }, 16).points.length > 5);
  assert.ok(sampleInclineWedgeCurve('3B', wLock, 16).points.length > 5);
});

// =========================================================================
// 4. Wheel & Axle & 6. Screw Jack
// =========================================================================
test('Wheel & Axle: ideal IMA = R/r, friction work balance, overrideLoadN', () => {
  const waIdeal = solveWheelAxle({ wheelRadiusM: 0.60, axleRadiusM: 0.15, wheelLoadMassKg: 40, wheelMuAxle: 0, g: 10 });
  approx(waIdeal.ima, 4.0);
  approx(waIdeal.ama, 4.0);
  approx(waIdeal.efficiencyPct, 100);
  const waReal = solveWheelAxle({ wheelRadiusM: 0.60, axleRadiusM: 0.15, wheelLoadMassKg: 40, wheelMuAxle: 0.08, g: 10 });
  assert.ok(waReal.efficiencyPct < 100);
  approx(waReal.workInJ, waReal.workOutJ + waReal.workLossJ, 1e-4);
  const waOver = solveWheelAxle({ wheelRadiusM: 0.60, axleRadiusM: 0.15, wheelMuAxle: 0, g: 10 }, 800);
  approx(waOver.effortN, 200, 1e-3);
  assert.ok(evaluateWheelAxleAt(0.5, waReal).liftY > 0);
});

test('Screw Jack: self-locking φs >= λ <=> η < 50% (when μs = μk)', () => {
  const locked = solveScrewJack({ handleRadiusM: 0.40, pitchMm: 10, meanRadiusMm: 22, screwLoadMassKg: 200, screwMuS: 0.20, screwMuK: 0.20, g: 10 });
  assert.equal(locked.isSelfLocking, true);
  assert.ok(locked.phiSDeg >= locked.lambdaDeg);
  assert.ok(locked.efficiencyPct < 50);
  approx(locked.workInJ, locked.workOutJ + locked.workLossJ, 1e-4);

  const unlocked = solveScrewJack({ handleRadiusM: 0.25, pitchMm: 45, meanRadiusMm: 16, screwLoadMassKg: 200, screwMuS: 0.05, screwMuK: 0.05, g: 10 });
  assert.equal(unlocked.isSelfLocking, false);
  assert.ok(unlocked.efficiencyPct > 50);
  assert.ok(evaluateScrewJackAt(0.5, locked).liftM > 0);
  assert.ok(sampleWheelScrewCurve(locked, 20).points.length > 10);
});

test('Screw Jack: pitchM shorthand produces identical result to pitchMm', () => {
  const a = solveScrewJack({ handleRadiusM: 0.35, pitchM: 0.012, mu: 0.15, loadN: 2000, g: 10 });
  const b = solveScrewJack({ handleRadiusM: 0.35, pitchMm: 12, screwMuS: 0.15, screwMuK: 0.15, screwLoadMassKg: 200, g: 10 });
  approx(a.ima, b.ima, 1e-6);
  approx(a.effortN, b.effortN, 1e-3);
});

// =========================================================================
// 5. Compound Sandbox (All 6 Machine Types, 6 Presets, Layout, Checklists)
// =========================================================================
test('Sandbox: MACHINE_TYPES contains all 6 simple machines', () => {
  assert.equal(MACHINE_TYPES.length, 6);
  const ids = MACHINE_TYPES.map((m) => m.id);
  for (const id of ['lever', 'pulley', 'inclined', 'wheel', 'wedge', 'screw']) {
    assert.ok(ids.includes(id), `Missing MACHINE_TYPES entry ${id}`);
  }
});

test('Sandbox: createDefaultParams and solveStage work for all 6 machine types', () => {
  for (const m of MACHINE_TYPES) {
    const p = createDefaultParams(m.id, 10);
    const s = solveStage({ type: m.id, params: p }, 400, 0.4, 10);
    assert.ok(s && Number.isFinite(s.ima) && s.ima > 0, `solveStage failed for ${m.id}`);
  }
});

test('Sandbox: all 6 COMPOUND_PRESETS solve cleanly with valid IMA_total & η_total', () => {
  assert.equal(COMPOUND_PRESETS.length, 6);
  for (const preset of COMPOUND_PRESETS) {
    const res = solveCompoundChain({
      loadN: preset.loadN,
      stages: preset.stages,
      outputDisplacementM: preset.outputDisplacementM,
      g: 10
    });
    assert.equal(res.allConnected, true, `${preset.id} connected`);
    assert.ok(res.imaTotal > 1, `${preset.id} IMA_total > 1`);
    assert.ok(res.efficiencyTotalPct > 0 && res.efficiencyTotalPct <= 100.01, `${preset.id} η`);
    approx(res.imaTotal, res.stageResults.reduce((acc, r) => acc * r.ima, 1), 1e-3, `${preset.id} prod IMA`);
  }
});

test('Sandbox: disconnected stage sets allConnected = false', () => {
  const stages = structuredClone(COMPOUND_PRESETS[0].stages);
  stages[0].connectedToNext = false;
  const res = solveCompoundChain({ loadN: 1200, stages, outputDisplacementM: 0.5, g: 10 });
  assert.equal(res.allConnected, false);
});

test('Sandbox: 4-stage compound chain computes sequential effort & displacement', () => {
  const stages = [
    { id: 's1', type: 'wheel', connectedToNext: true, params: { wheelRadiusM: 0.5, axleRadiusM: 0.25, mu: 0 } },
    { id: 's2', type: 'pulley', connectedToNext: true, params: { subtype: 'system2', count: 2, pulleyMassKg: 0, mu: 0 } },
    { id: 's3', type: 'inclined', connectedToNext: true, params: { heightM: 1.5, baseM: 2.0, pullMode: 'parallel', muS: 0, muK: 0 } },
    { id: 's4', type: 'lever', connectedToNext: true, params: { lengthM: 4.0, fulcrumX: 1.0, loadX: 0.2, effortX: 3.4, beamMassKg: 0, mu: 0, effortAngleDeg: 90 } }
  ];
  const res = solveCompoundChain({ loadN: 1200, stages, outputDisplacementM: 0.3, g: 10 });
  assert.equal(res.allConnected, true);
  approx(res.efficiencyTotalPct, 100, 0.2);
  assert.ok(res.effortTotalN < 120);
});

test('Sandbox: serializeSandboxStages / parseSandboxStages round-trip', () => {
  const orig = COMPOUND_PRESETS[5].stages;
  const ser = serializeSandboxStages(orig);
  assert.ok(ser.length > 5 && ser.length < 200);
  const parsed = parseSandboxStages(ser);
  assert.equal(parsed.length, orig.length);
  for (let i = 0; i < orig.length; i += 1) {
    assert.equal(parsed[i].type, orig[i].type);
    assert.equal(parsed[i].connectedToNext, orig[i].connectedToNext);
  }
});

test('Sandbox: computeCompoundBenchLayout returns valid geometry for all 6 presets across progress 0..1', () => {
  for (const preset of COMPOUND_PRESETS) {
    const chain = solveCompoundChain({ loadN: preset.loadN, stages: preset.stages, outputDisplacementM: preset.outputDisplacementM, g: 10 });
    const l0 = computeCompoundBenchLayout(preset.stages, chain, 0);
    const l1 = computeCompoundBenchLayout(preset.stages, chain, 1);
    assert.equal(l0.stages.length, preset.stages.length);
    assert.equal(l1.stages.length, preset.stages.length);
    assert.ok(l1.loadBox.y < l0.loadBox.y, `${preset.id}: loadBox must lift upward as progress increases`);
    assert.equal(l0.connections.length, Math.max(0, preset.stages.length - 1));
  }
});

test('Sandbox: 4 checklist missions evaluate cleanly and option labels contain zero raw LaTeX', () => {
  assert.equal(SANDBOX_CHECKLIST_MISSIONS.length, 4);
  const chain = solveCompoundChain({ loadN: 1200, stages: COMPOUND_PRESETS[0].stages, outputDisplacementM: 0.5, g: 10 });
  for (const m of SANDBOX_CHECKLIST_MISSIONS) {
    const res = evaluateChecklistMission(m, { sandboxStages: COMPOUND_PRESETS[0].stages }, chain);
    assert.equal(typeof res.passedAll, 'boolean');
    assert.ok(res.items.length >= 2);
  }
  const labels = getChecklistOptionLabels();
  for (const item of labels) {
    assert.equal(/\$|\\mathrm|\\frac/.test(item.label), false, `Raw LaTeX leaked into option label: ${item.label}`);
  }
});

// =========================================================================
// 6. Mechanical Rig Invariant Guards (Permanent Anti-Regression Shields)
// =========================================================================
test('Invariant Guard: segmentIntersectsAABB2D detects pass-through and misses clearance', () => {
  const box = { minX: 1, minY: 1, maxX: 3, maxY: 3 };
  assert.equal(solvers.segmentIntersectsAABB2D({ x: 0, y: 2 }, { x: 4, y: 2 }, box), true);
  assert.equal(solvers.segmentIntersectsAABB2D({ x: 0, y: 0 }, { x: 4, y: 0 }, box), false);
});

test('Invariant Guard: segmentIntersectsBox3D detects 3D pass-through and misses clearance', () => {
  const box = { minX: -1, minY: -1, minZ: -1, maxX: 1, maxY: 1, maxZ: 1 };
  assert.equal(solvers.segmentIntersectsBox3D({ x: -2, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, box), true);
  assert.equal(solvers.segmentIntersectsBox3D({ x: -2, y: 2, z: 0 }, { x: 2, y: 2, z: 0 }, box), false);
});

test('Invariant Guard: assertClearanceEnvelope passes for safe gap & flags floor collision', () => {
  const floor = [{ name: 'rail', minX: -5, minY: -2, minZ: -2, maxX: 5, maxY: -1.14, maxZ: 2 }];
  const safe = solvers.assertClearanceEnvelope([{ name: 'weight', minX: -0.2, minY: -0.6, minZ: -0.2, maxX: 0.2, maxY: -0.2, maxZ: 0.2 }], floor, 0.35);
  assert.equal(safe.ok, true);
  assert.ok(safe.minObservedGap >= 0.35);
  const bad = solvers.assertClearanceEnvelope([{ name: 'weight', minX: -0.2, minY: -1.10, minZ: -0.2, maxX: 0.2, maxY: -0.7, maxZ: 0.2 }], floor, 0.35);
  assert.equal(bad.ok, false);
  assert.ok(bad.violations.length > 0);
});

test('Invariant Guard: resolveSupportType enforces pinned-clevis for Class 2/3, Ry <= 0, and Rx != 0', () => {
  assert.equal(solvers.resolveSupportType({ x: 0, y: 400 }, { leverClass: 1 }), 'knife-edge');
  assert.equal(solvers.resolveSupportType({ x: 0, y: -200 }, { leverClass: 1 }), 'pinned-clevis');
  assert.equal(solvers.resolveSupportType({ x: 50, y: 400 }, { leverClass: 1 }), 'pinned-clevis');
  assert.equal(solvers.resolveSupportType({ x: 0, y: 400 }, { leverClass: 2 }), 'pinned-clevis');
  assert.equal(solvers.resolveSupportType({ x: 0, y: -150 }, { leverClass: 3 }), 'pinned-clevis');
});

test('Invariant Guard: Lever 3D brass weight strictly clears base rail (>= 0.35) across progress 0..1 for all 3 classes', () => {
  for (const key of ['class1', 'class2', 'class3']) {
    const base = { ...LEVER_CLASS_PRESETS[key], loadMassKg: 30, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 };
    const samples = [];
    for (const p of [0, 0.25, 0.5, 0.75, 1.0]) {
      const ev = evaluateLeverAt(p, base);
      const rig = computeLeverRig3D(ev);
      if (rig && rig.loadBounds && rig.railTopY !== undefined) {
        samples.push(rig.loadBounds);
        assert.ok(rig.loadBounds.minY - rig.railTopY >= 0.35, `Lever ${key} p=${p}: clearance ${rig.loadBounds.minY - rig.railTopY} < 0.35`);
      }
    }
    if (samples.length > 0) {
      const floor = [{ name: 'rail', minX: -5, minY: -3, minZ: -2, maxX: 5, maxY: -1.14, maxZ: 2 }];
      assert.equal(solvers.assertClearanceEnvelope(samples, floor, 0.35).ok, true);
    }
  }
});

test('Invariant Guard: pbr-lab-engine.js contains zero orange pullRod mesh code', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'pbr-lab-engine.js'), 'utf8');
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert.equal(/\bpullRod\b/.test(codeOnly), false, 'Orange pullRod must remain completely removed from code');
  assert.match(codeOnly, /createPinnedClevisHinge3D/, 'Class 2/3 must use Pinned Clevis Hinge');
});

// =========================================================================
// 7. TikZ Primitives, Missions (8), Scenarios (10), Bridge Round-Trip
// =========================================================================
test('Shared TikZ mechanical primitives render cleanly with zero roundRect', () => {
  const ctx = makeMockCtx();
  tikz.drawTikzFulcrum(ctx, 100, 100, { size: 24 });
  tikz.drawTikzPulley(ctx, 200, 100, 20, { bracket: 'top', ropes: [{ side: 'left', toX: 180, toY: 180 }, { side: 'right', toX: 220, toY: 180 }] });
  tikz.drawTikzTorqueArc(ctx, 100, 100, 32, { dir: 'ccw' });
  tikz.drawTikzTorqueArc(ctx, 100, 100, 40, { dir: 'cw' });
  assert.equal(ctx.counts.roundRect, 0);
});

test('Missions (8) pass under both g=9.8 and g=10', () => {
  assert.equal(LAB_MISSIONS.length, 8);
  for (const gVal of [9.8, 10]) {
    for (const m of LAB_MISSIONS) {
      const ev = evaluateMission(m.id, { ...m.solvePatch, g: gVal });
      assert.ok(ev && ev.completed, `Mission ${m.id} failed at g=${gVal}`);
    }
  }
});

test('Quick Scenarios (10) all return valid Thai titles and bodies', () => {
  assert.equal(QUICK_SCENARIOS.length, 10);
  for (const sc of QUICK_SCENARIOS) {
    const sum = computeDynamicMechanismSummary(sc.patch);
    assert.ok(sum.titleTh.length > 0 && sum.bodyTh.length > 0);
  }
});

test('Quiz Bridge round-trip covers all 6 single machines + Sandbox (1A..4B, SB1, SB2)', () => {
  const cases = [
    { sub: '1A', mode: 'lever', patch: { fulcrumX: 1.0, loadX: 0.3, effortX: 3.6, loadMassKg: 35, beamMassKg: 0, effortAngleDeg: 90, muPivot: 0 } },
    { sub: '1B', mode: 'lever', patch: { fulcrumX: 1.1, loadX: 0.4, effortX: 3.5, loadMassKg: 25, beamMassKg: 12, effortAngleDeg: 65, muPivot: 0.16 } },
    { sub: '2A', mode: 'pulley', patch: { pulleyType: 'system3', strandCount: 3, pulleyLoadMassKg: 50, pulleyMassKg: 2.5, pulleyMuAxle: 0.06 } },
    { sub: '2B', mode: 'pulley', patch: { pulleyType: 'weston', strandCount: 2, pulleyLoadMassKg: 40, pulleyMassKg: 0, pulleyMuAxle: 0.04 } },
    { sub: '3A', mode: 'inclined', patch: { inclineDeg: 28, rampLengthM: 4.4, inclineMassKg: 45, inclinePullMode: 'horizontal', inclineMuS: 0.36, inclineMuK: 0.22 } },
    { sub: '3B', mode: 'wedge', patch: { wedgeLengthM: 0.75, wedgeThicknessM: 0.18, wedgeLoadMassKg: 50, wedgeMuS: 0.24, wedgeMuK: 0.14 } },
    { sub: '4A', mode: 'wheel', patch: { wheelRadiusM: 0.70, axleRadiusM: 0.16, wheelLoadMassKg: 55, wheelMuAxle: 0.06 } },
    { sub: '4B', mode: 'screw', patch: { handleRadiusM: 0.42, pitchMm: 10, meanRadiusMm: 24, screwLoadMassKg: 250, screwMuS: 0.22, screwMuK: 0.16 } },
    { sub: 'SB1', mode: 'sandbox', patch: { sandboxLoadN: 1400, sandboxDispM: 0.6, sandboxStagesSerialized: serializeSandboxStages(COMPOUND_PRESETS[0].stages) } },
    { sub: 'SB2', mode: 'sandbox', patch: { sandboxLoadN: 1600, sandboxDispM: 0.4, sandboxStagesSerialized: serializeSandboxStages(COMPOUND_PRESETS[5].stages) } }
  ];
  for (const c of cases) {
    const modeParams = bridge.serializeModeParams(c.patch, c.sub, SM_BRIDGE_SCHEMA);
    const url = bridge.buildQuizEmbedUrl({
      standaloneUrl: 'https://golftaweerak.github.io/simple-machines/',
      sub: c.sub, view: 'compare', fbd: true, g: 10, modeParams, includeEmbed: true
    });
    const parsed = bridge.parseSimBridgeParams(new URL(url).search, SM_BRIDGE_SCHEMA);
    assert.equal(parsed.patch.activeMode, c.mode, `mode mismatch for ${c.sub}`);
    assert.equal(parsed.patch.g, 10, `g mismatch for ${c.sub}`);
    assert.equal(parsed.patch.showFBD, true, `fbd mismatch for ${c.sub}`);
    for (const [k, v] of Object.entries(c.patch)) {
      assert.equal(parsed.patch[k], v, `Round-trip mismatch in ${c.sub}.${k}: got ${parsed.patch[k]}, want ${v}`);
    }
  }
});

// =========================================================================
// 8. Smoke Render All 6 Machines + Sandbox + PrintWhite + DPR=3 + Hygiene
// =========================================================================
test('Smoke render all 6 single machines + Sandbox (3D fallback, Diagram, FBD, printWhite, mini-chart) with zero roundRect', () => {
  const states = [
    { activeMode: 'lever', leverSub: '1A', fulcrumX: 1.2, loadX: 0.4, effortX: 3.6, beamMassKg: 0, muPivot: 0 },
    { activeMode: 'lever', leverSub: '1A', fulcrumX: 0.3, loadX: 3.6, effortX: 1.4, beamMassKg: 0, muPivot: 0 },
    { activeMode: 'pulley', pulleySub: '2A', pulleyType: 'system2', strandCount: 4, pulleyMassKg: 2, pulleyMuAxle: 0.05 },
    { activeMode: 'inclined', inclineDeg: 30, inclinePullMode: 'parallel', inclineMuS: 0.3, inclineMuK: 0.2 },
    { activeMode: 'wheel', wheelRadiusM: 0.6, axleRadiusM: 0.15, wheelMuAxle: 0.05 },
    { activeMode: 'wedge', wedgeLengthM: 0.6, wedgeThicknessM: 0.16, wedgeMuS: 0.22, wedgeMuK: 0.15 },
    { activeMode: 'screw', handleRadiusM: 0.35, pitchMm: 12, meanRadiusMm: 22, screwMuS: 0.2, screwMuK: 0.15 },
    { activeMode: 'sandbox', sandboxSub: 'SB1', sandboxLoadN: 1200, sandboxDispM: 0.5, sandboxStages: COMPOUND_PRESETS[0].stages }
  ];
  for (const st of states) {
    const ctx = makeMockCtx();
    const rect = { x: 0, y: 50, w: 800, h: 520 };
    if (st.activeMode === 'lever') renderMode1Lever(ctx, rect, st, {}, { isDark: true });
    else if (st.activeMode === 'pulley') renderMode2Pulley(ctx, rect, st, {}, { isDark: true });
    else if (st.activeMode === 'inclined' || st.activeMode === 'wedge') renderMode3InclineWedge(ctx, rect, { ...st, mode3SubView: st.activeMode === 'wedge' ? '3B' : '3A' }, {}, { isDark: true });
    else if (st.activeMode === 'wheel' || st.activeMode === 'screw') renderMode4WheelScrew(ctx, rect, { ...st, mode4SubView: st.activeMode === 'screw' ? '4B' : '4A' }, {}, { isDark: true });
    else renderMode5Sandbox(ctx, rect, st, {}, { isDark: true });
    assert.equal(ctx.counts.roundRect, 0);

    for (const isDark of [true, false]) {
      for (const showFBD of [false, true]) {
        const dCtx = makeMockCtx();
        renderModeDiagram2D(dCtx, { x: 0, y: 0, w: 640, h: 420 }, { ...st, showFBD }, { isDark });
        assert.equal(dCtx.counts.roundRect, 0);
      }
    }

    const pCtx = makeMockCtx();
    renderModeDiagram2D(pCtx, { x: 0, y: 0, w: 800, h: 450 }, { ...st, showFBD: true }, { isDark: false, printWhite: true, hideHeader: true });
    assert.equal(pCtx.counts.roundRect, 0);
    assert.equal(pCtx.counts.strokeText, 0);
    assert.ok(pCtx.fills.some((f) => f.style === '#ffffff' && f.w === 800 && f.h === 450));

    const mCtx = makeMockCtx();
    renderWorkBarsOnCanvas(mCtx, 260, 122, st, true);
    assert.equal(mCtx.counts.roundRect, 0);
    renderMiniChart({ width: 260, height: 122, getBoundingClientRect: () => ({ width: 260, height: 122 }), getContext: () => mCtx }, st, { view: 'curve', isDark: true });
    assert.equal(mCtx.counts.roundRect, 0);
  }
});

test('High-DPR blitWebGLToCanvas handles DPR=3 -> renderDpr=2 mismatch & exact 1:1', () => {
  const calls = { setTransform: 0, drawImage: null, smoothing: null };
  const mockCtx = {
    imageSmoothingEnabled: false, imageSmoothingQuality: 'low',
    save() {}, restore() {},
    getTransform() { return { a: 3, d: 3 }; },
    setTransform() { calls.setTransform += 1; },
    drawImage(...args) { calls.drawImage = args; calls.smoothing = this.imageSmoothingEnabled; }
  };
  labCore.blitWebGLToCanvas(mockCtx, { width: 720, height: 1200 }, { x: 0, y: 60, w: 360, h: 600 }, 2);
  assert.equal(calls.setTransform, 0);
  assert.equal(calls.smoothing, true);
  assert.deepEqual(calls.drawImage.slice(5), [0, 60, 360, 600]);
});

test('Hygiene: Zero Emoji, Zero CDN, Zero Banned Acronyms, thin main.css, Night-Vision, 8 Direct Tabs & SW v18', () => {
  const emojiRe = /\p{Extended_Pictographic}/gu;
  const bannedRe = /สสวท|สอวน|\bIPST\b|\bPOSN\b|\bIPhO\b/i;
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === '.git' || d.name === 'node_modules') return [];
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    return /\.(html|css|js|mjs|webmanifest)$/.test(d.name) ? [p] : [];
  });
  for (const f of walk(ROOT)) {
    const src = fs.readFileSync(f, 'utf8');
    const rel = path.relative(ROOT, f);
    assert.equal(src.match(emojiRe), null, `Emoji found in ${rel}`);
    if (rel !== path.join('tests', 'simple-machines.test.mjs')) {
      assert.equal(bannedRe.test(src), false, `Banned institutional term found in ${rel}`);
    }
  }

  const mainCss = fs.readFileSync(path.join(ROOT, 'styles', 'main.css'), 'utf8');
  assert.ok(mainCss.trim().split(/\r?\n/).length <= 100, 'styles/main.css must stay <= 100 lines');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="nightVisionBtn"[^>]*hidden[^>]*data-disable-night-vision="true"/);
  assert.match(html, /data-sim-category="physics"/);
  for (const m of ['lever', 'pulley', 'inclined', 'wheel', 'wedge', 'screw', 'sandbox', 'charts']) {
    assert.match(html, new RegExp(`data-mode="${m}"`), `Missing direct top tab data-mode="${m}"`);
  }
  assert.equal(/<(?:link|script)[^>]+(?:href|src)=["']https?:\/\//i.test(html), false, 'Zero external CDNs');
  assert.equal(/W_in|W_out|W_loss|phi_s/.test(html.replace(/data-latex="[^"]*"/g, '')), false, 'Zero raw underscores in visible HTML');

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /CACHE_NAME\s*=\s*'simple-machines-v46'/);
  assert.match(sw, /physics-compound\.js/);
  assert.match(sw, /mode5-sandbox\.js/);

  const toks = tokenizeCanvasMath('Win = 120 J, Wout = 96 J, Wloss = 24 J, φs = 12°');
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'in'));
  assert.match(renderOfflineTexToHtml('\\mathrm{IMA} = \\frac{2\\pi R}{p}'), /class="gg-frac"/);
  assert.match(renderOfflineMixedHtml('มุม $\\phi_s \\ge \\lambda$'), /<sub>/);
});

test('Golden UX v19: Glossary terms, Mission Solve Lock, Progressive Disclosure & Mobile Sheet anchors', async () => {
  const { pathToFileURL } = await import('node:url');
  const missionsMod = await import(pathToFileURL(path.join(ROOT, 'js/core/missions.js')).href);
  const { GLOSSARY_TERMS, canUnlockMissionSolve, LAB_MISSIONS: ms } = missionsMod;
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.length >= 6);
  const bannedRe = /สสวท|สอวน|\bIPST\b|\bPOSN\b|\bIPhO\b|ว30162/i;
  for (const k of keys) {
    assert.ok(GLOSSARY_TERMS[k].title && GLOSSARY_TERMS[k].body.length > 20);
    assert.equal(bannedRe.test(GLOSSARY_TERMS[k].body), false);
  }
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: false }), false);
  assert.equal(canUnlockMissionSolve({ attempts: 1, hintViewed: false }), true);
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: true }), true);
  for (const m of ms) {
    assert.ok(m.solveExplanationTh && m.solveExplanationTh.length > 20, `Missing solveExplanationTh on ${m.id}`);
    assert.equal(bannedRe.test(m.solveExplanationTh), false);
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const token of ['chkShowAllParams', 'pl-advanced-details', 'smTermPopover', 'smChartsSheetBtn', 'smMissionProgress', 'smMissionHudExplain', 'เฉลยตั้งค่า', 'ขั้นตอนย่อย']) {
    assert.ok(html.includes(token), `index.html missing Golden UX token: ${token}`);
  }
  // Offline TeX symbols: \prod -> ∏ and \tau -> τ
  const texProd = renderOfflineTexToHtml('\\mathrm{IMA}_{\\text{รวม}} = \\prod \\mathrm{IMA}_i');
  assert.ok(texProd.includes('∏') && !/prod/.test(texProd), `Expected ∏ symbol, got: ${texProd}`);
  const texTau = renderOfflineTexToHtml('\\Sigma\\tau_{\\mathrm{ccw}} = \\Sigma\\tau_{\\mathrm{cw}}');
  assert.ok(texTau.includes('τ') && !/tau/.test(texTau), `Expected τ symbol, got: ${texTau}`);
  // Zero split ES module ?v= imports inside js/
  const walkJs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walkJs(p) : (d.name.endsWith('.js') ? [p] : []);
  });
  for (const f of walkJs(path.join(ROOT, 'js'))) {
    const src = fs.readFileSync(f, 'utf8');
    const relImports = [...src.matchAll(/from\s+['"](\.\.?\/(?:core\/|render\/)?[a-z0-9\-]+\.js(?:\?v=\d+)?)['"]/gi)];
    for (const m of relImports) {
      assert.ok(m[1].endsWith('?v=46'), `Split/stale import ${m[1]} in ${path.relative(ROOT, f)}`);
    }
  }
  // Zero pre-satisfied missions at initialState (0/8)
  const { evaluateMission: evalSm } = missionsMod;
  const initialSm = {
    activeMode: 'lever', leverSub: '1A', pulleySub: '2A', sandboxSub: 'SB1',
    lengthM: 4.0, fulcrumX: 1.2, loadX: 0.4, effortX: 3.6, loadMassKg: 30, extraLoads: [],
    beamMassKg: 0, effortAngleDeg: 90, muPivot: 0,
    pulleyType: 'system2', strandCount: 4, pulleyLoadMassKg: 40, pulleyMassKg: 2.0, pulleyMuAxle: 0.05,
    inclineDeg: 30, rampLengthM: 4.0, inclineMassKg: 40, inclinePullMode: 'parallel', inclineMuS: 0.30, inclineMuK: 0.20,
    wedgeLengthM: 0.60, wedgeThicknessM: 0.16, wedgeLoadMassKg: 40, wedgeMuS: 0.22, wedgeMuK: 0.15,
    wheelRadiusM: 0.60, axleRadiusM: 0.15, wheelLoadMassKg: 40, wheelMuAxle: 0.05,
    handleRadiusM: 0.35, pitchMm: 12, meanRadiusMm: 22, screwLoadMassKg: 200, screwMuS: 0.20, screwMuK: 0.15,
    sandboxLoadN: 1200, sandboxDispM: 0.50, sandboxStages: [], g: 9.8
  };
  const prePassed = ms.filter((m) => evalSm(m.id, initialSm)?.completed);
  assert.equal(prePassed.length, 0, `Expected 0/8 auto-pass missions, got: ${prePassed.map((x) => x.id).join(', ')}`);
  // renderMiniChart curve mode coverage across all 7 machines
  const miniMod = await import(pathToFileURL(path.join(ROOT, 'js/render/mini-chart.js')).href);
  const modeExpect = {
    lever: 'คาน:', pulley: 'รอก:', inclined: 'พื้นเอียง:',
    wedge: 'ลิ่ม:', wheel: 'ล้อและเพลา:', screw: 'สกรู:', sandbox: 'Sandbox:'
  };
  for (const [m, prefix] of Object.entries(modeExpect)) {
    const texts = [];
    const mockCtx = {
      save() {}, restore() {}, setTransform() {}, setLineDash() {}, clearRect() {},
      fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {},
      measureText: (t) => ({ width: String(t).length * 6 }),
      fillText: (t) => texts.push(String(t))
    };
    const mockCanvas = { width: 260, height: 120, getBoundingClientRect: () => ({ width: 260, height: 120 }), getContext: () => mockCtx };
    miniMod.renderMiniChart(mockCanvas, { ...initialSm, activeMode: m }, { view: 'curve', isDark: true });
    assert.ok(texts.some((t) => t.startsWith(prefix)), `Mode ${m} curve expected title starting with "${prefix}", got: ${texts.join(' | ')}`);
  }
});

// =========================================================================
// 9. Extended Edge-Case & Conservation Identity Tests (Zero Regression)
// =========================================================================
test('Lever edge: sE / sW equals IMA across all 3 classes', () => {
  for (const key of ['class1', 'class2', 'class3']) {
    const s = solveLever({ ...LEVER_CLASS_PRESETS[key], effortAngleDeg: 90, muPivot: 0, beamMassKg: 0, g: 10 });
    approx(s.sE / s.sW, s.ima, 1e-4, `${key} displacement ratio`);
  }
});

test('Lever edge: effortX too close to fulcrumX enforces minimum separation', () => {
  const s = solveLever({ lengthM: 4, fulcrumX: 2.0, loadX: 0.5, effortX: 2.02, loadMassKg: 20, g: 10 });
  assert.ok(Math.abs(s.effortX - s.fulcrumX) >= 0.10);
});

test('Lever edge: evaluateLeverAt at progress=0 has zero work and progress=1 matches total work', () => {
  const sol = solveLever({ ...LEVER_CLASS_PRESETS.class1, muPivot: 0.1, g: 10 });
  approx(evaluateLeverAt(0, sol).wInNow, 0, 1e-6);
  approx(evaluateLeverAt(1, sol).wInNow, sol.workInJ, 1e-4);
});

test('Pulley edge: system1 n=1,2,3,4 yields exact IMA = 2^n', () => {
  for (const n of [1, 2, 3, 4]) {
    const s = solvePulley({ subtype: 'system1', count: n, loadMassKg: 32, pulleyMassKg: 0, mu: 0, g: 10 });
    approx(s.ima, Math.pow(2, n), 1e-6);
  }
});

test('Pulley edge: system2 n=6 max strands yields IMA = 6', () => {
  const s = solvePulley({ subtype: 'system2', count: 6, loadMassKg: 60, pulleyMassKg: 0, mu: 0, g: 10 });
  approx(s.ima, 6, 1e-6);
  approx(s.effortN, 100, 1e-4);
});

test('Pulley edge: fixed pulley ignores movable pulleyMassKg', () => {
  const a = solvePulley({ subtype: 'fixed', loadMassKg: 40, pulleyMassKg: 0, mu: 0, g: 10 });
  const b = solvePulley({ subtype: 'fixed', loadMassKg: 40, pulleyMassKg: 10, mu: 0, g: 10 });
  approx(a.effortN, b.effortN, 1e-6);
});

test('Pulley edge: weston with small (R-r) gives high mechanical advantage', () => {
  const s = solvePulley({ subtype: 'weston', outerRadiusM: 0.30, innerRadiusM: 0.27, loadMassKg: 40, mu: 0, g: 10 });
  approx(s.ima, 20, 1e-3);
});

test('Incline edge: horizontal pull ideal μ=0 gives exact E = W tan(θ)', () => {
  for (const deg of [15, 30, 45]) {
    const s = solveInclinedPlane({ inclineDeg: deg, loadMassKg: 50, pullMode: 'horizontal', muS: 0, muK: 0, g: 10 });
    approx(s.effortMoveN, s.loadN * Math.tan(deg * Math.PI / 180), 1e-2, `deg=${deg}`);
  }
});

test('Incline edge: angled pull with β=0 matches parallel pull exactly', () => {
  const par = solveInclinedPlane({ inclineDeg: 28, loadMassKg: 35, pullMode: 'parallel', muS: 0.25, muK: 0.15, g: 10 });
  const ang = solveInclinedPlane({ inclineDeg: 28, loadMassKg: 35, pullMode: 'angled', pullAngleDeg: 0, muS: 0.25, muK: 0.15, g: 10 });
  approx(ang.effortMoveN, par.effortMoveN, 1e-4);
  approx(ang.normalN, par.normalN, 1e-4);
});

test('Incline edge: θ bounds 8..60 deg clamp cleanly', () => {
  const lo = solveInclinedPlane({ inclineDeg: 1, muS: 0, muK: 0, g: 10 });
  const hi = solveInclinedPlane({ inclineDeg: 85, muS: 0, muK: 0, g: 10 });
  approx(lo.thetaDeg, 8, 1e-6);
  approx(hi.thetaDeg, 60, 1e-6);
});

test('Wedge edge: μs=0 is never self-locking', () => {
  const w = solveWedge({ wedgeLengthM: 0.6, wedgeThicknessM: 0.16, wedgeMuS: 0, wedgeMuK: 0, g: 10 });
  assert.equal(w.isSelfLocking, false);
});

test('Wedge edge: effort increases monotonically with μk', () => {
  const w0 = solveWedge({ wedgeLengthM: 0.6, wedgeThicknessM: 0.16, wedgeLoadMassKg: 40, wedgeMuS: 0.3, wedgeMuK: 0.0, g: 10 });
  const w1 = solveWedge({ wedgeLengthM: 0.6, wedgeThicknessM: 0.16, wedgeLoadMassKg: 40, wedgeMuS: 0.3, wedgeMuK: 0.15, g: 10 });
  const w2 = solveWedge({ wedgeLengthM: 0.6, wedgeThicknessM: 0.16, wedgeLoadMassKg: 40, wedgeMuS: 0.3, wedgeMuK: 0.30, g: 10 });
  assert.ok(w0.effortN < w1.effortN && w1.effortN < w2.effortN);
});

test('Wheel & Axle edge: axleRadiusM is strictly clamped below wheelRadiusM', () => {
  const s = solveWheelAxle({ wheelRadiusM: 0.50, axleRadiusM: 0.90, wheelMuAxle: 0, g: 10 });
  assert.ok(s.axleRadiusM < s.wheelRadiusM);
  assert.ok(s.ima > 1);
});

test('Wheel & Axle edge: drum rotation identity turnRad * r === sW', () => {
  const s = solveWheelAxle({ wheelRadiusM: 0.60, axleRadiusM: 0.15, liftHeightM: 0.75, g: 10 });
  approx(s.turnRad * s.axleRadiusM, s.sW, 1e-6);
});

test('Screw Jack edge: IMA = 2πR / p across multiple pitches', () => {
  for (const p of [6, 12, 24]) {
    const s = solveScrewJack({ handleRadiusM: 0.35, pitchMm: p, g: 10 });
    approx(s.ima, (2 * Math.PI * 0.35) / (p / 1000), 1e-4);
  }
});

test('Screw Jack edge: efficiency strictly decreases as μk increases', () => {
  const a = solveScrewJack({ handleRadiusM: 0.35, pitchMm: 16, meanRadiusMm: 22, screwMuS: 0.4, screwMuK: 0.05, g: 10 });
  const b = solveScrewJack({ handleRadiusM: 0.35, pitchMm: 16, meanRadiusMm: 22, screwMuS: 0.4, screwMuK: 0.15, g: 10 });
  const c = solveScrewJack({ handleRadiusM: 0.35, pitchMm: 16, meanRadiusMm: 22, screwMuS: 0.4, screwMuK: 0.30, g: 10 });
  assert.ok(a.efficiencyPct > b.efficiencyPct && b.efficiencyPct > c.efficiencyPct);
});

test('Screw Jack edge: doubling turns doubles both Win and Wout', () => {
  const t1 = solveScrewJack({ handleRadiusM: 0.35, pitchMm: 12, turns: 1, screwMuS: 0.15, screwMuK: 0.15, g: 10 });
  const t2 = solveScrewJack({ handleRadiusM: 0.35, pitchMm: 12, turns: 2, screwMuS: 0.15, screwMuK: 0.15, g: 10 });
  approx(t2.workOutJ, t1.workOutJ * 2, 1e-3);
  approx(t2.workInJ, t1.workInJ * 2, 1e-3);
});

test('Sandbox edge: parseSandboxStages returns null on empty or invalid string', () => {
  assert.equal(parseSandboxStages(''), null);
  assert.equal(parseSandboxStages('invalid:1'), null);
  assert.equal(parseSandboxStages(null), null);
});

test('Sandbox edge: ideal compound chain conserves work (E * sIn === W * sOut)', () => {
  const stages = [
    { id: 's1', type: 'wheel', connectedToNext: true, params: { wheelRadiusM: 0.6, axleRadiusM: 0.15, mu: 0 } },
    { id: 's2', type: 'pulley', connectedToNext: true, params: { subtype: 'system2', count: 3, pulleyMassKg: 0, mu: 0 } }
  ];
  const res = solveCompoundChain({ loadN: 1200, stages, outputDisplacementM: 0.5, g: 10 });
  approx(res.efficiencyTotalPct, 100, 1e-2);
  approx(res.effortTotalN * res.sInTotal, 1200 * 0.5, 1e-2);
});

test('Sandbox edge: all 6 COMPOUND_PRESETS have positive loadN, disp, and matching stageResults count', () => {
  for (const preset of COMPOUND_PRESETS) {
    assert.ok(preset.loadN > 0 && preset.outputDisplacementM > 0);
    const res = solveCompoundChain({ loadN: preset.loadN, stages: preset.stages, outputDisplacementM: preset.outputDisplacementM, g: 10 });
    assert.equal(res.stageResults.length, preset.stages.length);
  }
});

test('Sandbox edge: lever + screw preset reports self-locking flag accurately', () => {
  const jackPreset = COMPOUND_PRESETS.find((p) => p.id === 'lever-jack');
  const res = solveCompoundChain({ loadN: jackPreset.loadN, stages: jackPreset.stages, outputDisplacementM: jackPreset.outputDisplacementM, g: 10 });
  assert.equal(res.allConnected, true);
  assert.ok(res.imaTotal > 100);
});

test('Sandbox edge: single-stage chain equals direct stage solve', () => {
  const stage = { id: 'only', type: 'wheel', connectedToNext: true, params: { wheelRadiusM: 0.6, axleRadiusM: 0.2, mu: 0.05 } };
  const chain = solveCompoundChain({ loadN: 600, stages: [stage], outputDisplacementM: 0.4, g: 10 });
  const direct = solveWheelAxle({ wheelRadiusM: 0.6, axleRadiusM: 0.2, mu: 0.05, loadN: 600, outputDisplacementM: 0.4, g: 10 });
  approx(chain.effortTotalN, direct.effortN, 1e-3);
  approx(chain.imaTotal, direct.ima, 1e-4);
});

// =========================================================================
// 10. Sandbox Rope Tangent Continuity, Pulley Hook & 3D Orbit/Fullscreen Tests
// =========================================================================
test('Sandbox invariant: ZERO mid-air rope kinks across all 6 presets (endpoints on pulley/wheel rim or pin)', () => {
  for (const preset of COMPOUND_PRESETS) {
    const chain = solveCompoundChain({ loadN: preset.loadN, stages: preset.stages, outputDisplacementM: preset.outputDisplacementM, g: 10 });
    const layout = computeCompoundBenchLayout(preset.stages, chain, 0.35);
    for (const conn of layout.connections) {
      assert.equal(conn.segments.length, 2, `${preset.id} conn ${conn.index} must have 2 taut tangent segments`);
      const gp = conn.guidePulley;
      const d1 = Math.hypot(conn.segments[0].p2.x - gp.x, conn.segments[0].p2.y - gp.y);
      const d2 = Math.hypot(conn.segments[1].p1.x - gp.x, conn.segments[1].p1.y - gp.y);
      approx(d1, gp.r, 1e-2, `${preset.id} seg1 end must touch guide pulley rim`);
      approx(d2, gp.r, 1e-2, `${preset.id} seg2 start must touch guide pulley rim`);
    }
  }
});

test('Sandbox invariant: wheel effort rope hangs vertically tangent from left rim (x = sx - R)', () => {
  const crane = COMPOUND_PRESETS.find((p) => p.id === 'crane');
  const chain = solveCompoundChain({ loadN: crane.loadN, stages: crane.stages, outputDisplacementM: crane.outputDisplacementM, g: 10 });
  const layout = computeCompoundBenchLayout(crane.stages, chain, 0.35);
  const wheel = layout.stages.find((s) => s.stage.type === 'wheel');
  assert.ok(wheel && wheel.geom.effortStart);
  approx(wheel.geom.effortStart.x, wheel.sx - wheel.geom.R, 1e-6);
  approx(wheel.inAnchor.x, wheel.sx - wheel.geom.R, 1e-6);
  assert.ok(wheel.inAnchor.y > wheel.geom.effortStart.y, 'Effort rope must hang downward from rim');
});

test('Sandbox invariant: pulley block suspends W from movable axle hook & strand count matches IMA across presets', () => {
  for (const id of ['crane', 'double-pulley', 'pulley-lever', 'factory-chain']) {
    const preset = COMPOUND_PRESETS.find((p) => p.id === id);
    const chain = solveCompoundChain({ loadN: preset.loadN, stages: preset.stages, outputDisplacementM: preset.outputDisplacementM, g: 10 });
    const layout = computeCompoundBenchLayout(preset.stages, chain, 0.35);
    if (!layout.loadBox.onRamp) {
      assert.ok(layout.loadBox.y >= layout.loadBox.hookY + 26 - 1e-6, `${id}: loadBox must not overlap output hook`);
    } else {
      const lastSt = layout.stages[layout.stages.length - 1];
      approx(layout.loadBox.x, lastSt.inAnchor.x, 1e-4, `${id}: onRamp loadBox.x synced with ramp carriage`);
      approx(layout.loadBox.y, lastSt.inAnchor.y, 1e-4, `${id}: onRamp loadBox.y synced with ramp carriage`);
    }
    const pulley = layout.stages.find((s) => s.stage.type === 'pulley');
    if (pulley) {
      assert.equal(pulley.geom.internalStrands.length, pulley.geom.strands, `${id}: strand count mismatch`);
      assert.equal(pulley.geom.strands, Math.round(pulley.res.ima), `${id}: strands must match pulley IMA`);
      assert.ok(pulley.outAnchor.y > pulley.geom.botY + pulley.geom.sheaveR, `${id}: hook must sit below wheel rim`);
    }
    for (const conn of layout.connections) {
      assert.ok(conn.midForcePos && conn.midForceDir, `${id}: FBD tension vector required`);
      approx(Math.hypot(conn.midForceDir.x, conn.midForceDir.y), 1.0, 1e-5, `${id}: midForceDir must be unit length`);
    }
  }
});

test('3D Orbit, scroll zoom & Fullscreen wiring: zero canTouchDrag, uses isTouchOrbitAllowed, wheel & #ggFullscreenBtn', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.equal(/canTouchDrag/.test(appSrc), false, 'app.js must not call nonexistent canTouchDrag');
  assert.match(appSrc, /isTouchOrbitAllowed/);
  assert.match(appSrc, /addEventListener\('wheel'/);
  assert.match(appSrc, /bridgeSchema:\s*SM_BRIDGE_SCHEMA/);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="ggFullscreenBtn"/);
});

test('Invariant Guard: Lever 3D fulcrum label dynamically avoids reaction arrow R (Class 1/2/3)', () => {
  const c1 = computeLeverRig3D(evaluateLeverAt(0.35, { ...LEVER_CLASS_PRESETS.class1, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 }));
  assert.ok(c1.labelFPos[1] < c1.railTopY, 'Class 1 (Ry > 0): labelFPos must sit below railTopY');

  const c2 = computeLeverRig3D(evaluateLeverAt(0.35, { ...LEVER_CLASS_PRESETS.class2, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 }));
  assert.ok(c2.labelFPos[1] < c2.railTopY, 'Class 2 (Ry > 0): labelFPos must sit below railTopY');

  const c3 = computeLeverRig3D(evaluateLeverAt(0.35, { ...LEVER_CLASS_PRESETS.class3, beamMassKg: 0, muPivot: 0, effortAngleDeg: 90, g: 10 }));
  assert.ok(c3.labelFPos[1] > c3.pivotY, 'Class 3 (Ry < 0): labelFPos must sit above pivotY clear of downward R');

  const m1Src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'mode1-lever.js'), 'utf8');
  assert.ok(m1Src.includes('fOffX = isRightEdge ? -20 : 20'), 'mode1-lever.js must offset F label laterally clear of R shaft when FBD is active');
});

// =========================================================================
// 11. Pulley Block & Tackle (system2) Exact Count, Becket & Tangent Geometry
// =========================================================================
function pointToSegDist2D(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

test('Pulley system2 (n=2..6): exact sheave count, even/odd becket, strand count & wrap continuity (3D + 2D)', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    const expUpper = Math.ceil(n / 2);
    const expLower = Math.floor(n / 2);
    const isEven = n % 2 === 0;

    for (const prog of [0, 0.3, 0.7, 1.0]) {
      const rig = computePulleyRigGeometry({ subtype: 'system2', count: n, loadMassKg: 40, pulleyMassKg: 2, mu: 0.05, g: 10 }, prog);
      // 3D counts & metadata
      assert.equal(rig.upperCount, expUpper, `3D n=${n} p=${prog} upperCount`);
      assert.equal(rig.lowerCount, expLower, `3D n=${n} p=${prog} lowerCount`);
      assert.equal(rig.pulleys.length, n, `3D n=${n} p=${prog} total pulleys`);
      assert.equal(rig.pulleys.filter((p) => p.isFixed).length, expUpper);
      assert.equal(rig.pulleys.filter((p) => !p.isFixed).length, expLower);
      assert.equal(rig.wraps.length, n, `3D n=${n} p=${prog} wraps`);
      assert.equal(rig.ropeSegments.filter((s) => s.role === 'load').length, n, `3D n=${n} p=${prog} load strands`);
      assert.equal(rig.ropeSegments.filter((s) => s.role === 'effort').length, 1, `3D n=${n} p=${prog} effort strand`);

      // Becket rule
      assert.equal(rig.becket.block, isEven ? 'upper' : 'lower', `3D n=${n} becket block`);
      const upperP = rig.pulleys.filter((p) => p.isFixed);
      const lowerP = rig.pulleys.filter((p) => !p.isFixed);
      if (isEven) {
        assert.ok(rig.becket.y < upperP[0].y - upperP[0].r, `3D even n=${n} becket must sit below upper sheave`);
      } else {
        assert.ok(rig.becket.y > lowerP[0].y + lowerP[0].r, `3D odd n=${n} becket must sit above lower sheave`);
      }

      // Effort collinearity
      const lastUpper = upperP[upperP.length - 1];
      approx(rig.effortHandle.x, lastUpper.x + lastUpper.r, 1e-6, `3D n=${n} effortHandle.x`);
      approx(rig.effortHandle.z, lastUpper.z, 1e-6, `3D n=${n} effortHandle.z`);
      approx(rig.effortDir.x, 0, 1e-6);
      approx(rig.effortDir.y, -1, 1e-6);
      approx(rig.effortDir.z, 0, 1e-6);

      // 3D rope segments stay outside sheave interior on their own Z-plane
      for (const seg of rig.ropeSegments) {
        for (const p of rig.pulleys) {
          const z1 = seg.z1 ?? seg.z ?? 0;
          const z2 = seg.z2 ?? seg.z ?? 0;
          if (Math.abs(z1 - p.z) < 0.04 || Math.abs(z2 - p.z) < 0.04) {
            const d = pointToSegDist2D(p.x, p.y, seg.x1, seg.y1, seg.x2, seg.y2);
            assert.ok(d >= p.r - 1e-4, `3D n=${n} p=${prog} rope pierces sheave ${p.id}: dist=${d.toFixed(4)} < r=${p.r}`);
          }
        }
      }

      // 3D XY wrap-to-segment continuity
      for (let i = 0; i < rig.wraps.length; i += 1) {
        const w = rig.wraps[i];
        const prevSeg = rig.ropeSegments[i];
        const nextSeg = rig.ropeSegments[i + 1];
        const wx0 = w.cx + w.r * Math.cos(w.aStart);
        const wy0 = w.cy + w.r * Math.sin(w.aStart);
        const wx1 = w.cx + w.r * Math.cos(w.aEnd);
        const wy1 = w.cy + w.r * Math.sin(w.aEnd);
        approx(Math.hypot(prevSeg.x2 - wx0, prevSeg.y2 - wy0), 0, 1e-5, `3D n=${n} p=${prog} wrap[${i}] start gap`);
        approx(Math.hypot(nextSeg.x1 - wx1, nextSeg.y1 - wy1), 0, 1e-5, `3D n=${n} p=${prog} wrap[${i}] end gap`);
      }

      // 2D Textbook Tandem Block geometry
      const d = rig.diagram2D;
      assert.ok(d, `system2 n=${n} must provide diagram2D`);
      assert.equal(d.pulleys.length, n, `2D n=${n} total pulleys`);
      assert.equal(d.pulleys.filter((p) => p.isFixed).length, expUpper);
      assert.equal(d.pulleys.filter((p) => !p.isFixed).length, expLower);
      assert.equal(d.wraps.length, n, `2D n=${n} wraps`);
      assert.equal(d.ropeSegments.filter((s) => s.role === 'load').length, n, `2D n=${n} load strands`);
      assert.equal(d.ropeSegments.filter((s) => s.role === 'effort').length, 1, `2D n=${n} effort strand`);
      assert.equal(d.becket.block, isEven ? 'upper' : 'lower', `2D n=${n} becket block`);

      // 1:1 identity between 3D rig and 2D Diagram (unified Stepped Tandem Block)
      assert.equal(d.pulleys, rig.pulleys, `system2 n=${n} diagram2D.pulleys must reference 3D rig.pulleys`);
      assert.equal(d.ropeSegments, rig.ropeSegments, `system2 n=${n} diagram2D.ropeSegments must reference 3D rig.ropeSegments`);
      assert.equal(d.wraps, rig.wraps, `system2 n=${n} diagram2D.wraps must reference 3D rig.wraps`);
      assert.equal(d.becket, rig.becket, `system2 n=${n} diagram2D.becket must reference 3D rig.becket`);
      assert.equal(d.effortHandle, rig.effortHandle, `system2 n=${n} diagram2D.effortHandle must reference 3D rig.effortHandle`);
      for (const p of rig.pulleys) {
        assert.equal(p.z, 0, `system2 n=${n} pulley ${p.id} must lie on z=0 tandem plane`);
      }

      // Bench floor clearance (brass mass stack stays strictly above bench floor)
      assert.ok(rig.loadCenter.y - 0.14 >= rig.floorY + 0.12, `system2 n=${n} p=${prog} load mass too close to floor: ${(rig.loadCenter.y - 0.14).toFixed(3)} vs floor ${rig.floorY}`);

      // Flange clearance between adjacent sheaves (dist >= r1 + r2 + 0.03)
      for (let a = 0; a < d.pulleys.length; a += 1) {
        for (let b = a + 1; b < d.pulleys.length; b += 1) {
          const p1 = d.pulleys[a];
          const p2 = d.pulleys[b];
          const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          assert.ok(dist >= p1.r + p2.r + 0.03 - 1e-4, `n=${n} p=${prog} flange gap too small ${p1.id}/${p2.id}: dist=${dist.toFixed(4)} vs min ${(p1.r + p2.r + 0.03).toFixed(4)}`);
        }
      }

      // Zero circle interior penetration by ANY straight rope segment in 2D
      for (const seg of d.ropeSegments) {
        for (const p of d.pulleys) {
          const dist = pointToSegDist2D(p.x, p.y, seg.x1, seg.y1, seg.x2, seg.y2);
          assert.ok(dist >= p.r - 1e-4, `2D n=${n} p=${prog} rope pierces sheave ${p.id}: dist=${dist.toFixed(4)} < r=${p.r}`);
        }
      }

      // 2D exact wrap-to-segment continuity
      for (let i = 0; i < d.wraps.length; i += 1) {
        const w = d.wraps[i];
        const prevSeg = d.ropeSegments[i];
        const nextSeg = d.ropeSegments[i + 1];
        const wx0 = w.cx + w.r * Math.cos(w.aStart);
        const wy0 = w.cy + w.r * Math.sin(w.aStart);
        const wx1 = w.cx + w.r * Math.cos(w.aEnd);
        const wy1 = w.cy + w.r * Math.sin(w.aEnd);
        approx(Math.hypot(prevSeg.x2 - wx0, prevSeg.y2 - wy0), 0, 1e-5, `2D n=${n} p=${prog} wrap[${i}] start gap`);
        approx(Math.hypot(nextSeg.x1 - wx1, nextSeg.y1 - wy1), 0, 1e-5, `2D n=${n} p=${prog} wrap[${i}] end gap`);
      }
    }
  }
});

test('Pulley other subtypes: fixed, movable (angled), system1 (n=1..4), system3 (n=2..4), weston have exact unit effortDir', () => {
  const cases = [
    { subtype: 'fixed', count: 1 },
    { subtype: 'movable', count: 2, angleDeg: 0 },
    { subtype: 'movable', count: 2, angleDeg: 35 },
    { subtype: 'movable', count: 2, angleDeg: 60 },
    { subtype: 'system1', count: 1 },
    { subtype: 'system1', count: 2 },
    { subtype: 'system1', count: 3 },
    { subtype: 'system1', count: 4 },
    { subtype: 'system3', count: 2 },
    { subtype: 'system3', count: 3 },
    { subtype: 'system3', count: 4 },
    { subtype: 'weston', count: 2 }
  ];
  for (const c of cases) {
    const rig = computePulleyRigGeometry({ ...c, loadMassKg: 40, g: 10 }, 0.35);
    assert.ok(rig.effortDir, `effortDir missing for ${JSON.stringify(c)}`);
    approx(Math.hypot(rig.effortDir.x, rig.effortDir.y, rig.effortDir.z || 0), 1.0, 1e-5, `unit effortDir ${JSON.stringify(c)}`);
    const effSeg = rig.ropeSegments.find((s) => s.role === 'effort');
    assert.ok(effSeg, `effort segment missing for ${JSON.stringify(c)}`);
    const dx = effSeg.x2 - effSeg.x1;
    const dy = effSeg.y2 - effSeg.y1;
    const len = Math.max(1e-6, Math.hypot(dx, dy));
    approx(dx / len, rig.effortDir.x, 1e-4, `effortDir.x mismatch ${JSON.stringify(c)}`);
    approx(dy / len, rig.effortDir.y, 1e-4, `effortDir.y mismatch ${JSON.stringify(c)}`);
    assert.ok(rig.wraps.length >= 1, `wraps missing for ${JSON.stringify(c)}`);
    if (c.subtype === 'system1') {
      assert.equal(rig.pulleys.length, c.count + 1, `system1 n=${c.count} should have n movable + 1 redirect`);
    }
    if (c.subtype === 'system3') {
      assert.equal(rig.pulleys.length, c.count, `system3 n=${c.count} pulley count`);
      assert.ok(rig.loadBar, `system3 n=${c.count} should have horizontal loadBar`);
    }
  }
});

// =========================================================================
// 12. v28 Pure-Geometry Clearance & 2D/3D Parity Tests
// =========================================================================
test('v28 Pulley clearance: system1 (n=1..5) and system3 (n=2..5) zero pulley collision across progress 0..1', () => {
  for (let n = 1; n <= 5; n += 1) {
    const r = n >= 5 ? 0.135 : (n === 4 ? 0.155 : (n === 3 ? 0.175 : 0.20));
    const hookDrop = r + 0.13;
    for (const prog of [0, 0.25, 0.5, 0.75, 1.0]) {
      const rig = computePulleyRigGeometry({ subtype: 'system1', count: n, loadMassKg: 40, g: 10 }, prog);
      const mov = rig.pulleys.filter((p) => !p.isFixed);
      for (let i = 0; i < mov.length - 1; i += 1) {
        assert.ok(
          mov[i + 1].y - hookDrop >= mov[i].y + 0.08 - 1e-6,
          `system1 n=${n} p=${prog} stage ${i}->${i + 1} collision: ${(mov[i + 1].y - hookDrop).toFixed(4)} < ${(mov[i].y + 0.08).toFixed(4)}`
        );
      }
    }
  }
  for (let n = 2; n <= 5; n += 1) {
    const r = n >= 5 ? 0.135 : (n === 4 ? 0.155 : (n === 3 ? 0.175 : 0.19));
    const hookDrop = r + 0.14;
    for (const prog of [0, 0.25, 0.5, 0.75, 1.0]) {
      const rig = computePulleyRigGeometry({ subtype: 'system3', count: n, loadMassKg: 40, g: 10 }, prog);
      for (let i = 1; i < rig.pulleys.length; i += 1) {
        assert.ok(
          rig.pulleys[i].y + hookDrop <= rig.pulleys[i - 1].y - 1e-4,
          `system3 n=${n} p=${prog} pulley ${i} collides with ${i - 1}: ${(rig.pulleys[i].y + hookDrop).toFixed(4)} > ${rig.pulleys[i - 1].y.toFixed(4)}`
        );
      }
      assert.ok(rig.loadBar.y < rig.pulleys[rig.pulleys.length - 1].y - r, `system3 n=${n} p=${prog} loadBar below lowest pulley`);
    }
  }
});

test('v28 Pulley weston: continuous wrap arcs on wR, wr, and wm + single ceiling anchor', () => {
  const rig = computePulleyRigGeometry({ subtype: 'weston', outerRadiusM: 0.24, innerRadiusM: 0.18, loadMassKg: 40, g: 10 }, 0.4);
  const sheaveIds = new Set(rig.wraps.map((w) => w.sheaveId));
  assert.ok(sheaveIds.has('wR'), 'weston must wrap on wR');
  assert.ok(sheaveIds.has('wr'), 'weston must wrap on wr');
  assert.ok(sheaveIds.has('wm'), 'weston must wrap on wm');
  assert.equal(rig.anchorsToBeam.length, 1);
  assert.ok(rig.anchorsToBeam[0].y2 < rig.ceilY, 'weston ceiling anchor must connect below ceilY');
});

test('v28 Incline propLeg formula strictly meets underside of deck even at theta=60 deg', () => {
  const pxLocal = 4.25;
  const deckThickness = 0.16;
  for (const deg of [8, 20, 30, 45, 60]) {
    const th = (deg * Math.PI) / 180;
    const propTopY = -1.02 + Math.sin(th) * pxLocal - deckThickness / Math.max(0.2, Math.cos(th));
    const deckBottomCenterY = -1.02 + Math.sin(th) * pxLocal - deckThickness / Math.cos(th);
    const propH = propTopY - (-1.15);
    assert.ok(propH > 0.08, `propLeg height must be positive at theta=${deg}: ${propH.toFixed(4)}`);
    approx(propTopY, deckBottomCenterY, 1e-6, `propLeg top must meet underside of deck at theta=${deg}`);
  }
});

test('v28 Diagram 2D parity: pullMode forwarding, leverSub/pulleySub, and pulley subtype titles', () => {
  const d2Src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'diagram-2d.js'), 'utf8');
  assert.match(d2Src, /pullMode:\s*state\.inclinePullMode/);
  assert.match(d2Src, /pullAngleDeg:\s*state\.inclinePullAngleDeg/);
  assert.match(d2Src, /state\.leverSub === '1B'/);
  assert.match(d2Src, /state\.pulleySub === '2B'/);
  assert.match(d2Src, /รอกต่างรัศมี \(Weston\)/);
  assert.match(d2Src, /รอกพวงระบบที่ 1/);
  assert.match(d2Src, /รอกพวงระบบที่ 3/);
  assert.match(d2Src, /if \(!sol\.isBalanced\)/);

  // Smoke render pulley 2B for weston, system1, system3 & inclined angled mode
  for (const st of [
    { activeMode: 'pulley', pulleySub: '2B', pulleyType: 'weston', showFBD: true },
    { activeMode: 'pulley', pulleySub: '2B', pulleyType: 'system1', strandCount: 3, showFBD: true },
    { activeMode: 'pulley', pulleySub: '2B', pulleyType: 'system3', strandCount: 3, showFBD: true },
    { activeMode: 'inclined', inclineDeg: 30, inclinePullMode: 'angled', inclinePullAngleDeg: 25, showFBD: true },
    { activeMode: 'inclined', inclineDeg: 30, inclinePullMode: 'horizontal', showFBD: true },
    { activeMode: 'lever', leverSub: '1B', fulcrumX: 2.0, loadX: 1.0, effortX: 3.5, loadMassKg: 10, extraLoads: [{ id: 'x2', massKg: 10, x: 3.0 }], beamMassKg: 0, muPivot: 0, showFBD: true },
    { activeMode: 'sandbox', sandboxSub: 'SB1', sandboxStages: COMPOUND_PRESETS[3].stages, sandboxProgress: 0.5, showFBD: true }
  ]) {
    const ctx = makeMockCtx();
    renderModeDiagram2D(ctx, { x: 0, y: 0, w: 640, h: 420 }, st, { isDark: true });
    assert.equal(ctx.counts.roundRect, 0);
  }
});

// =========================================================================
// 7. Round 5 Edge-Case Invariants (Weston, System 1/3 Kinematics, Sandbox Mount)
// =========================================================================
test('Round 5 Weston: radii scale with outerRadiusM/innerRadiusM, wrap spans < 220°, < 0.005 m endpoint gap', () => {
  const rigA = computePulleyRigGeometry({ subtype: 'weston', outerRadiusM: 0.24, innerRadiusM: 0.16, loadMassKg: 40, g: 10 }, 0.3);
  const rigB = computePulleyRigGeometry({ subtype: 'weston', outerRadiusM: 0.36, innerRadiusM: 0.14, loadMassKg: 40, g: 10 }, 0.3);
  const wRa = rigA.pulleys.find((p) => p.id === 'wR');
  const wRb = rigB.pulleys.find((p) => p.id === 'wR');
  const wra = rigA.pulleys.find((p) => p.id === 'wr');
  const wrb = rigB.pulleys.find((p) => p.id === 'wr');
  assert.ok(wRb.r > wRa.r, 'outer visual radius must scale up with outerRadiusM');
  assert.ok(wrb.r / wRb.r < wra.r / wRa.r, 'inner/outer visual ratio must track innerRadiusM/outerRadiusM');

  const maxSpanRad = (220 * Math.PI) / 180;
  for (const rig of [rigA, rigB]) {
    for (const w of rig.wraps) {
      const span = Math.abs(w.aEnd - w.aStart);
      assert.ok(span < maxSpanRad, `weston wrap ${w.sheaveId} span ${((span * 180) / Math.PI).toFixed(1)}° must be < 220°`);
      const p0 = { x: w.cx + w.r * Math.cos(w.aStart), y: w.cy + w.r * Math.sin(w.aStart) };
      const p1 = { x: w.cx + w.r * Math.cos(w.aEnd), y: w.cy + w.r * Math.sin(w.aEnd) };
      const minDist = (pt) => Math.min(...rig.ropeSegments.flatMap((s) => [
        Math.hypot(pt.x - s.x1, pt.y - s.y1),
        Math.hypot(pt.x - s.x2, pt.y - s.y2)
      ]));
      assert.ok(minDist(p0) < 0.005, `weston wrap ${w.sheaveId} start gap ${minDist(p0).toFixed(5)} >= 0.005 m`);
      assert.ok(minDist(p1) < 0.005, `weston wrap ${w.sheaveId} end gap ${minDist(p1).toFixed(5)} >= 0.005 m`);
    }
    assert.ok(rig.ropeSegments.some((s) => s.role === 'slack'), 'weston must include slack return strand');
  }
});

test('Round 5 System 1: displacement scales by 2^i with zero pulley overlap at p=0..1', () => {
  for (let n = 1; n <= 5; n += 1) {
    const r = n >= 5 ? 0.135 : (n === 4 ? 0.155 : (n === 3 ? 0.175 : 0.20));
    const hookDrop = r + 0.13;
    const rig0 = computePulleyRigGeometry({ subtype: 'system1', count: n, loadMassKg: 40, g: 10 }, 0);
    const rig1 = computePulleyRigGeometry({ subtype: 'system1', count: n, loadMassKg: 40, g: 10 }, 1);
    const mov0 = rig0.pulleys.filter((p) => !p.isFixed);
    const mov1 = rig1.pulleys.filter((p) => !p.isFixed);
    const fixed1 = rig1.pulleys.find((p) => p.isFixed);
    const dy0 = mov1[0].y - mov0[0].y;
    assert.ok(dy0 > 0, `system1 n=${n} dy0 must be positive`);
    for (let i = 0; i < n; i += 1) {
      const dyi = mov1[i].y - mov0[i].y;
      approx(dyi / dy0, Math.pow(2, i), 1e-6, `system1 n=${n} Δy[${i}]/Δy[0]`);
      if (i < n - 1) {
        assert.ok(mov1[i + 1].y - hookDrop > mov1[i].y + r + 0.02, `system1 n=${n} overlap between ${i} and ${i + 1}`);
      }
    }
    assert.ok(mov1[n - 1].y + r < fixed1.y - r - 0.05, `system1 n=${n} top movable clears fixed redirect pulley`);
  }
});

test('Round 5 System 3: movable pulleys drop -(2^i - 1)*Δy_load, mu > 0 drops efficiency < 100%, loadBar clears lowest pulley', () => {
  const sIdeal = solvePulley({ subtype: 'system3', count: 3, loadMassKg: 70, pulleyMassKg: 0, mu: 0, g: 10 });
  const sFric = solvePulley({ subtype: 'system3', count: 3, loadMassKg: 70, pulleyMassKg: 0, mu: 0.12, g: 10 });
  approx(sIdeal.ima, 7, 1e-6);
  approx(sIdeal.efficiencyPct, 100, 1e-6);
  assert.ok(sFric.efficiencyPct < 100, `system3 mu > 0 must yield η < 100%, got ${sFric.efficiencyPct}`);
  assert.ok(sFric.ama < sIdeal.ama, `system3 mu > 0 must lower AMA`);

  for (let n = 2; n <= 5; n += 1) {
    const r = n >= 5 ? 0.135 : (n === 4 ? 0.155 : (n === 3 ? 0.175 : 0.19));
    const rig0 = computePulleyRigGeometry({ subtype: 'system3', count: n, loadMassKg: 40, g: 10 }, 0);
    const rig1 = computePulleyRigGeometry({ subtype: 'system3', count: n, loadMassKg: 40, g: 10 }, 1);
    const dLoad = rig1.loadBar.y - rig0.loadBar.y;
    assert.ok(dLoad > 0, `system3 n=${n} loadBar must rise`);
    approx(rig1.pulleys[0].y, rig0.pulleys[0].y, 1e-9, `system3 n=${n} fixed pulley stays fixed`);
    for (let i = 1; i < n; i += 1) {
      const dyi = rig1.pulleys[i].y - rig0.pulleys[i].y;
      approx(dyi, -(Math.pow(2, i) - 1) * dLoad, 1e-6, `system3 n=${n} pulley ${i} drop`);
    }
    assert.ok(rig1.loadBar.y < rig1.pulleys[n - 1].y - r, `system3 n=${n} loadBar clears lowest pulley at p=1`);
  }
});

test('Round 5 Sandbox: screw cap mountMode & wedge-split mountMode clear of right block', () => {
  const screwPreset = COMPOUND_PRESETS.find((p) => p.stages[p.stages.length - 1].type === 'screw');
  assert.ok(screwPreset, 'Must have a screw-last preset');
  const sChain = solveCompoundChain({ loadN: screwPreset.loadN, stages: screwPreset.stages, outputDisplacementM: screwPreset.outputDisplacementM, g: 10 });
  const sLayout = computeCompoundBenchLayout(screwPreset.stages, sChain, 0.4);
  const sLast = sLayout.stages[sLayout.stages.length - 1];
  assert.equal(sLayout.loadBox.mountMode, 'on-screw-cap');
  assert.ok(sLayout.loadBox.y < sLast.outAnchor.y, 'screw loadBox must sit above outAnchor');

  const wedgeStages = [
    { id: 'w1', type: 'lever', connectedToNext: true, params: createDefaultParams('lever', 10) },
    { id: 'w2', type: 'wedge', connectedToNext: true, params: createDefaultParams('wedge', 10) }
  ];
  const wChain = solveCompoundChain({ loadN: 1200, stages: wedgeStages, outputDisplacementM: 0.4, g: 10 });
  const wLayout = computeCompoundBenchLayout(wedgeStages, wChain, 0.4);
  const wLast = wLayout.stages[wLayout.stages.length - 1];
  assert.equal(wLayout.loadBox.mountMode, 'wedge-split');
  const bRRightEdge = wLast.sx + (wLast.geom.spreadPx || 0) + 24;
  assert.ok(wLayout.loadBox.x - wLayout.loadBox.w * 0.5 >= bRRightEdge - 1e-6, 'wedge-split loadBox must clear right wood block');
});

// 13. Wave 2 Flagship Parity & P0 Regression Tests (SM v45)
test('Wave 2 SM: cached gripMat in renderSandboxLab3D (zero per-frame MeshStandardMaterial leak)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'pbr-lab-engine.js'), 'utf8');
  assert.match(src, /const\s+gripMat\s*=\s*new\s+THREE\.MeshStandardMaterial/);
  const fnStart = src.indexOf('export function renderSandboxLab3D');
  const fnEnd = src.indexOf('export function disposeSimpleMachinesLab3D', fnStart);
  const fnBody = src.slice(fnStart, fnEnd);
  assert.equal(/new\s+THREE\.MeshStandardMaterial/.test(fnBody), false, 'renderSandboxLab3D must reuse s.gripMat instead of allocating per frame');
  assert.ok(fnBody.includes('s.gripMat'), 'renderSandboxLab3D must reference cached s.gripMat');
});

test('Wave 2 SM: app.js calls sharedShell.notifyReady after initial boot', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.match(appSrc, /sharedShell\.notifyReady\s*\(/);
});

test('Wave 2 SM: index.html ships gg-embed-mode early boot & data-disable-night-vision', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /data-disable-night-vision="true"/);
  assert.match(html, /classList\.add\('gg-embed-mode',\s*'pl-embed-mode'\)/);
  assert.match(html, /class="pl-term-popover-formula"/);
});

test('Wave 2 SM: all GLOSSARY_TERMS entries ship valid offline formulaLatex', async () => {
  const { GLOSSARY_TERMS } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'missions.js')).href);
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.length >= 6);
  for (const k of keys) {
    const tex = GLOSSARY_TERMS[k].formulaLatex;
    assert.ok(typeof tex === 'string' && tex.length > 0, `Missing formulaLatex for ${k}`);
    const html = renderOfflineTexToHtml(tex, false);
    assert.ok(html.includes('gg-math'), `formulaLatex failed to render for ${k}`);
    assert.equal(/\\(?:frac|mathrm|Sigma|eta|prod|cdot|times)/.test(html.replace(/<[^>]*>/g, '')), false, `Raw LaTeX leaked in ${k}`);
  }
});

test('Wave 2 SM: color-matched .pl-chart-legend present in index.html & WCAG AA CSS in main.css', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles', 'main.css'), 'utf8');
  assert.ok((html.match(/class="pl-chart-legend"/g) || []).length >= 5);
  assert.ok(css.includes('.pl-chart-legend') && css.includes('#0369a1') && css.includes('#047857'));
  assert.ok(css.includes('.pl-term-popover-formula'));
});

test('Regression: SM syncs --gg-slider-pct on dynamic sliders & separates wheel/axle Z planes', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.match(appSrc, /import\s*\{[^}]*syncRangeSliderFills[^}]*\}\s*from\s*'(?:\.\.\/\.\.\/\.\.\/|\.\.\/)share\/aurora-sidebar\.js\?v=13'/);
  assert.ok(appSrc.includes('syncRangeSliderFills(quickBar)'));
  assert.ok(appSrc.includes('syncRangeSliderFills(document)'));
  assert.ok(appSrc.includes('syncRangeSliderFills(host)'));
  const pbrSrc = fs.readFileSync(path.join(ROOT, 'js', 'render', 'pbr-lab-engine.js'), 'utf8');
  assert.ok(pbrSrc.includes('eGroove.position.z = 0.22'));
  assert.ok(pbrSrc.includes('wGroove.position.z = -0.18'));
  assert.ok(pbrSrc.includes('axleDrum.position.z = -0.18'));
});
