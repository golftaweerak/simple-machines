/**
 * Simple Machines 3D PBR Lab Engine (Zero-Regression Flagship v2)
 * Uses shared GGieSimulations/share/realworld/physics-lab-core.js?v=10:
 *   - High-DPR safe blitWebGLToCanvas via compositeRetinaWebGL
 *   - Lever: Knife-Edge (Class 1, Ry > 0) OR Pinned Clevis Hinge (Class 2/3 or Ry <= 0)
 *   - Elevated pivot (+0.48) keeping hanging brass mass W strictly >= 0.50 above rail
 *   - Zero protruding orange pullRod tube — compact brass shackle ring + crisp TikZ vector E
 *   - 5th lazy PBR scene: Sandbox Compound Machine Bench (1–4 linked stages)
 */

import * as THREE from '../../share/vendor/three.module.min.js';
import { clamp } from '../../share/realworld/diorama-core.js?v=10';
import {
  getPhysicsRenderer,
  getPhysicsStudioEnvMap,
  compositeRetinaWebGL,
  createLabStudioLights,
  createLabBenchSurface,
  setBenchTheme,
  createLabMaterials,
  makeWoodTexture,
  createBrassMassStack,
  createKnifeEdgeFulcrum3D,
  createPinnedClevisHinge3D,
  createGraduatedBeam3D,
  createGroovedPulleyBlock3D,
  createAcmeScrewThread3D,
  createCableWrapArcGeometry,
  computeExternalTangent2D,
  positionOrbitCamera,
  projectPoint,
  projectVec3D,
  disposeThreeScene,
  registerPhysicsSceneDisposer
} from '../../share/realworld/physics-lab-core.js?v=10';
import { computeLeverRig3D } from '../core/physics-lever.js?v=27';

const DEG2RAD = Math.PI / 180;

const scenes = {
  lever: null,
  pulley: null,
  inclineWedge: null,
  wheelScrew: null,
  sandbox: null
};

function placeCylinderBetween(mesh, p1, p2, z = 0) {
  const z1 = p1.z ?? z;
  const z2 = p2.z ?? z;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dz = z2 - z1;
  const len = Math.max(0.01, Math.hypot(dx, dy, dz));
  mesh.scale.set(1, len, 1);
  if (Math.abs(dz) < 1e-6) {
    mesh.rotation.set(0, 0, Math.atan2(dy, dx) - Math.PI * 0.5);
  } else {
    const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }
  mesh.position.set((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, (z1 + z2) * 0.5);
}

/**
 * Unified 3D Stepped Tandem Block & Tackle housing (1:1 identical with 2D Diagram).
 * Places graduated brass sheaves vertically along (0, sh.y, 0) with twin OUTER
 * steel cheek plates strictly at z = ±(halfW + 0.022), keeping z = 0 unobstructed
 * so every tangent rope wraps cleanly without clipping flanges or housing.
 */
function createTandemSheaveBlock3D({
  sheaves = [],
  sheaveWidth = 0.088,
  bracketSide = 'top',
  hasHook = true,
  becket = null,
  rotationAngle = 0,
  refR = 0.25,
  brassMat,
  steelMat
}) {
  const group = new THREE.Group();
  if (!sheaves.length) return group;

  const spinDir = bracketSide === 'top' ? 1 : -1;
  const halfW = sheaveWidth * 0.5;
  const cheekThickness = 0.020;
  const zCheek = halfW + 0.022;
  const axleLen = (zCheek * 2) + cheekThickness + 0.03;

  let topSheave = sheaves[0];
  let botSheave = sheaves[0];

  for (const sh of sheaves) {
    if (sh.y + sh.r > topSheave.y + topSheave.r) topSheave = sh;
    if (sh.y - sh.r < botSheave.y - botSheave.r) botSheave = sh;

    const flangeExtra = Math.min(0.015, sh.r * 0.12);
    const flangeR = sh.r + flangeExtra;
    const innerR = Math.max(0.03, sh.r - 0.011);
    const hubR = Math.min(0.036, sh.r * 0.28);
    const axleR = Math.min(0.022, sh.r * 0.16);

    const sheaveGroup = new THREE.Group();
    sheaveGroup.position.set(0, sh.y, 0);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(innerR, innerR, sheaveWidth, 28), brassMat);
    core.rotation.x = Math.PI / 2;
    core.castShadow = true;

    const flGeo = new THREE.CylinderGeometry(flangeR, flangeR, 0.013, 28);
    const flL = new THREE.Mesh(flGeo, brassMat);
    flL.rotation.x = Math.PI / 2;
    flL.position.z = -halfW;
    const flR = flL.clone();
    flR.position.z = halfW;

    const spoke = new THREE.Mesh(new THREE.BoxGeometry(innerR * 1.56, Math.max(0.014, sh.r * 0.11), sheaveWidth + 0.026), steelMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(hubR, hubR, sheaveWidth + 0.032, 14), steelMat);
    hub.rotation.x = Math.PI / 2;

    sheaveGroup.add(core, flL, flR, spoke, hub);
    const ratio = refR / Math.max(0.05, sh.r);
    sheaveGroup.rotation.z = rotationAngle * spinDir * ratio;
    group.add(sheaveGroup);

    // Individual through-axle pin at each sheave center spanning both cheek plates
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(axleR, axleR, axleLen, 12), steelMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(0, sh.y, 0);
    group.add(axle);
  }

  const plateW = 0.072;
  const spanZ = zCheek * 2;
  const isUpper = bracketSide === 'top';
  const yTop = isUpper
    ? (topSheave.y + topSheave.r + 0.065)
    : (becket ? becket.y : topSheave.y);
  const yBot = isUpper
    ? (becket ? becket.y : botSheave.y)
    : (botSheave.y - botSheave.r - 0.065);
  const plateH = Math.max(0.08, yTop - yBot);
  const plateMidY = (yTop + yBot) * 0.5;

  const strapGeo = new THREE.BoxGeometry(plateW, plateH, cheekThickness);
  const strapL = new THREE.Mesh(strapGeo, steelMat);
  strapL.position.set(0, plateMidY, -zCheek);
  strapL.castShadow = true;
  const strapR = strapL.clone();
  strapR.position.z = zCheek;
  group.add(strapL, strapR);

  // Outer crossbar & suspension / load eye
  const crossY = isUpper ? yTop : yBot;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(plateW + 0.018, 0.032, spanZ + cheekThickness), steelMat);
  cross.position.set(0, crossY, 0);
  cross.castShadow = true;
  group.add(cross);

  if (hasHook) {
    const eyeY = isUpper ? (yTop + 0.055) : (yBot - 0.055);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.013, 10, 18), steelMat);
    eye.position.set(0, eyeY, 0);
    eye.castShadow = true;
    group.add(eye);
  }

  // Becket anchor cross-pin & ring at (0, becket.y, 0)
  if (becket) {
    const bPin = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, spanZ + cheekThickness + 0.02, 12), steelMat);
    bPin.rotation.x = Math.PI / 2;
    bPin.position.set(0, becket.y, 0);
    const bEye = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.009, 8, 16), steelMat);
    bEye.position.set(0, becket.y, 0);
    group.add(bPin, bEye);
  }

  return group;
}

// =========================================================================
// SCENE 1: LEVER & TORQUE (Elevated Knife-Edge OR Pinned Clevis Hinge)
// =========================================================================
function getLeverScene(renderer) {
  if (scenes.lever) return scenes.lever;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.8 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 9, y: -1.28 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(34, 1.6, 0.1, 60);

  const { alumMat, darkSteel, brassMat } = createLabMaterials(renderer);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.90), darkSteel);
  rail.position.set(0, -1.21, 0);
  rail.receiveShadow = true;
  scene.add(rail);

  const knifeFulcrum = createKnifeEdgeFulcrum3D(renderer, {
    height: 1.62, baseWidth: 0.58, depth: 0.48, steelMat: alumMat, baseMat: darkSteel
  });
  const clevisHinge = createPinnedClevisHinge3D(renderer, {
    height: 1.62, baseWidth: 0.62, depth: 0.54, beamDepth: 0.36, steelMat: alumMat, baseMat: darkSteel, brassMat
  });
  knifeFulcrum.group.position.set(0, -1.14, 0);
  clevisHinge.group.position.set(0, -1.14, 0);
  scene.add(knifeFulcrum.group, clevisHinge.group);

  const beamPivot = new THREE.Group();
  const beam = createGraduatedBeam3D(renderer, {
    length: 4.4, height: 0.13, depth: 0.36, maxMeters: 4.0, alumMat
  });
  beam.group.position.set(0, 0, 0);
  beamPivot.add(beam.group);
  scene.add(beamPivot);

  // Compact hanging brass load stack (stays >= 0.55 units above rail at all tilts)
  const loadGroup = new THREE.Group();
  const loadCollar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.40), darkSteel);
  loadCollar.position.set(0, 0, 0);
  const loadRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10), darkSteel);
  loadRod.position.set(0, -0.185, 0);
  const loadMass = createBrassMassStack(brassMat);
  loadMass.position.set(0, -0.525, 0);
  loadGroup.add(loadCollar, loadRod, loadMass);
  scene.add(loadGroup);

  // Compact brass effort collar + shackle eye ring (NO protruding orange tube!)
  const effortCollar = new THREE.Group();
  const eBlock = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.40), brassMat);
  const eRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 10, 20), brassMat);
  eRing.position.set(0, 0.11, 0);
  effortCollar.add(eBlock, eRing);
  scene.add(effortCollar);

  scenes.lever = {
    scene, camera, bench, knifeFulcrum, clevisHinge, beamPivot, loadGroup, loadMass, effortCollar, eRing
  };
  return scenes.lever;
}

export function renderLeverLab3D(ctx, rect, evalData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getLeverScene(renderer);
  setBenchTheme(s.bench, isDark);

  const sol = evalData.solution;
  const rig = computeLeverRig3D(evalData);
  const useClevis = rig.supportType === 'pinned-clevis';

  s.knifeFulcrum.group.visible = !useClevis;
  s.clevisHinge.group.visible = useClevis;
  s.knifeFulcrum.group.position.set(rig.fxW, rig.railTopY, 0);
  s.clevisHinge.group.position.set(rig.fxW, rig.railTopY, 0);

  s.beamPivot.position.set(rig.fxW, rig.pivotY, 0);
  s.beamPivot.children[0].position.x = -rig.fxW;
  s.beamPivot.rotation.z = evalData.tiltRad;

  const [lx, ly] = rig.beamPt(sol.loadX, 0);
  s.loadGroup.position.set(lx, ly, 0);
  s.loadMass.scale.setScalar(rig.massScale);

  const [ex, ey] = rig.beamPt(sol.effortX, 0);
  s.effortCollar.position.set(ex, ey, 0);
  s.effortCollar.rotation.z = evalData.tiltRad;
  s.eRing.position.y = sol.effortPushSignY > 0 ? 0.12 : -0.12;

  positionOrbitCamera(s.camera, [0, -0.06, 0], cam, 7.6, rect, 1.65);
  const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = {};

  const phi = sol.effortAngleDeg * DEG2RAD;
  const exDir = -Math.sign(sol.effortSigned || 1) * Math.cos(phi);
  const eyDir = sol.effortPushSignY * Math.sin(phi);

  if (layers.showForceVec !== false && Number.isFinite(sol.effortN) && !sol.isBalanced) {
    const eLen = clamp(sol.effortN / Math.max(80, sol.loadN) * 1.25, 0.50, 1.25);
    const eStartY = ey + (sol.effortPushSignY > 0 ? 0.12 : -0.12);
    const eVec = projectVec3D(s.camera, rect, [ex, eStartY, 0.24], [exDir, eyDir, 0], eLen, { kind: 'f', originDot: true, lineWidth: 2.35 });
    if (eVec) {
      vectors.push(eVec);
      fbdLabels.push({ text: 'E', sx: eVec.sx1 + 14 * Math.sign(exDir || 1), sy: eVec.sy1 + 12 * Math.sign(eyDir || 1), kind: 'f' });
    }
  }

  if (state.showFBD) {
    const wVec = projectVec3D(s.camera, rect, [lx, ly - 0.12, 0.26], [0, -1, 0], 0.72, { kind: 'mg', originDot: true, lineWidth: 2.2 });
    if (wVec) { vectors.push(wVec); fbdLabels.push({ text: 'W', sx: wVec.sx1 - 14, sy: wVec.sy1 + 4, kind: 'mg' }); }

    const rLen = clamp(sol.reactionN / Math.max(100, sol.loadN) * 0.92, 0.48, 1.12);
    const rDirX = sol.reactionN > 1e-4 ? sol.Rx / sol.reactionN : 0;
    const rDirY = sol.reactionN > 1e-4 ? sol.Ry / sol.reactionN : 1;
    const rOrigY = rig.pivotY + (rDirY >= 0 ? 0.10 : -0.10);
    const rVec = projectVec3D(s.camera, rect, [rig.fxW, rOrigY, 0.26], [rDirX, rDirY, 0], rLen, { kind: 'n', originDot: true, lineWidth: 2.2 });
    if (rVec) {
      vectors.push(rVec);
      fbdLabels.push({ text: 'R', sx: rVec.sx1 + 10, sy: rVec.sy1 + (rDirY >= 0 ? -12 : 14), kind: 'n' });
    }

    if (sol.beamMassKg > 0) {
      const [cgx, cgy] = rig.beamPt(sol.cgX, 0);
      const bVec = projectVec3D(s.camera, rect, [cgx, cgy - 0.08, 0.24], [0, -1, 0], 0.50, { kind: 'mg', dashed: true, lineWidth: 1.8 });
      if (bVec) { vectors.push(bVec); fbdLabels.push({ text: 'W_beam', sx: bVec.sx1 + 16, sy: bVec.sy1 + 4, kind: 'mg' }); }
    }
  }

  const isDownwardReaction = Boolean(state.showFBD && sol.Ry < -1e-4);
  const fLabelPt = isDownwardReaction ? (rig.labelFPosAbove || rig.labelFPos) : (rig.labelFPosBelow || rig.labelFPos);
  anchors.fulcrum = projectPoint(s.camera, rect, fLabelPt[0], fLabelPt[1], fLabelPt[2]);
  anchors.fulcrumAbove = isDownwardReaction;
  anchors.fulcrumAlign = sol.fulcrumX < 0.85 ? 'left' : (sol.fulcrumX > sol.lengthM - 0.85 ? 'right' : 'center');
  anchors.load = projectPoint(s.camera, rect, lx, rig.massBotY - 0.08, 0.24);
  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 2: PULLEY SYSTEMS (All 6 Subtypes)
// =========================================================================
function getPulleyScene(renderer) {
  if (scenes.pulley) return scenes.pulley;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.5 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 9, y: -1.35 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(34, 1.6, 0.1, 60);

  const { alumMat, darkSteel, brassMat } = createLabMaterials(renderer);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.52, metalness: 0.28 });

  const gantry = new THREE.Group();
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.65, 0.20), darkSteel);
  postL.position.set(-1.95, 0.45, -0.04);
  const postR = postL.clone();
  postR.position.x = 1.95;
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.18, 0.28), darkSteel);
  topBeam.position.set(0, 2.24, -0.04);
  postL.castShadow = true; postR.castShadow = true; topBeam.castShadow = true;
  gantry.add(postL, postR, topBeam);
  scene.add(gantry);

  const rigGroup = new THREE.Group();
  scene.add(rigGroup);

  const loadMass = createBrassMassStack(brassMat);
  loadMass.scale.setScalar(1.55);
  scene.add(loadMass);

  const effortHandle = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.35, roughness: 0.30 }));
  scene.add(effortHandle);

  scenes.pulley = { scene, camera, bench, rigGroup, loadMass, effortHandle, alumMat, darkSteel, brassMat, ropeMat };
  return scenes.pulley;
}

export function renderPulleyLab3D(ctx, rect, rig, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getPulleyScene(renderer);
  setBenchTheme(s.bench, isDark);

  while (s.rigGroup.children.length > 0) {
    const ch = s.rigGroup.children[s.rigGroup.children.length - 1];
    s.rigGroup.remove(ch);
    ch.traverse?.((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  const isTandem = Boolean(rig.blocks);
  const ropeRadius = isTandem ? 0.014 : 0.017;

  if (isTandem) {
    const allR = rig.pulleys.map((p) => p.r);
    const refR = Math.max(...allR, 0.20);
    const upperGrp = createTandemSheaveBlock3D({
      sheaves: rig.blocks.upper.sheaves,
      sheaveWidth: rig.blocks.sheaveWidth,
      bracketSide: 'top',
      hasHook: true,
      becket: rig.blocks.upper.hasBecket ? rig.blocks.becket : null,
      rotationAngle: rig.rotationAngle,
      refR,
      brassMat: s.brassMat,
      steelMat: s.darkSteel
    });
    const lowerGrp = createTandemSheaveBlock3D({
      sheaves: rig.blocks.lower.sheaves,
      sheaveWidth: rig.blocks.sheaveWidth,
      bracketSide: 'bottom',
      hasHook: true,
      becket: rig.blocks.lower.hasBecket ? rig.blocks.becket : null,
      rotationAngle: rig.rotationAngle,
      refR,
      brassMat: s.brassMat,
      steelMat: s.darkSteel
    });
    s.rigGroup.add(upperGrp, lowerGrp);
  } else {
    for (const p of rig.pulleys) {
      const blk = createGroovedPulleyBlock3D(renderer, {
        radius: p.r, width: 0.13, bracketSide: p.isFixed ? 'top' : 'bottom', hasHook: true, brassMat: s.brassMat, steelMat: s.darkSteel
      });
      blk.group.position.set(p.x, p.y, p.z || 0);
      blk.sheaveGroup.rotation.z = rig.rotationAngle * (p.isFixed ? 1 : -1);
      s.rigGroup.add(blk.group);
    }
  }
  if (rig.loadBar) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 10), s.darkSteel);
    placeCylinderBetween(bar, { x: rig.loadBar.x1, y: rig.loadBar.y, z: rig.loadBar.z || 0 }, { x: rig.loadBar.x2, y: rig.loadBar.y, z: rig.loadBar.z || 0 }, 0);
    s.rigGroup.add(bar);
  }
  for (const a of rig.anchorsToBeam) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 10), s.darkSteel);
    placeCylinderBetween(rod, { x: a.x, y: a.y1, z: a.z || 0 }, { x: a.x, y: a.y2, z: a.z || 0 }, a.z || 0);
    s.rigGroup.add(rod);
  }
  for (const seg of rig.ropeSegments) {
    const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(ropeRadius, ropeRadius, 1, 10), s.ropeMat);
    placeCylinderBetween(
      rMesh,
      { x: seg.x1, y: seg.y1, z: seg.z1 ?? seg.z ?? 0 },
      { x: seg.x2, y: seg.y2, z: seg.z2 ?? seg.z ?? 0 },
      seg.z || 0
    );
    s.rigGroup.add(rMesh);
  }
  for (const w of rig.wraps) {
    s.rigGroup.add(new THREE.Mesh(createCableWrapArcGeometry(w.cx, w.cy, w.r, w.aStart, w.aEnd, ropeRadius, w.z || 0, 20), s.ropeMat));
  }

  const lc = rig.loadCenter;
  const la = rig.loadAnchor;
  s.loadMass.scale.setScalar(isTandem ? 1.35 : 1.55);
  s.loadMass.position.set(lc.x, lc.y - 0.14, lc.z || 0);
  const link = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), s.darkSteel);
  placeCylinderBetween(link, { x: la.x, y: la.y, z: la.z || 0 }, { x: lc.x, y: lc.y + 0.16, z: lc.z || 0 }, lc.z || 0);
  s.rigGroup.add(link);
  s.effortHandle.position.set(rig.effortHandle.x, rig.effortHandle.y, rig.effortHandle.z || 0);

  positionOrbitCamera(s.camera, [0, 0.50, 0], cam, 6.8, rect, 1.55);
  const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const sol = rig.sol;
  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = {};

  if (layers.showForceVec !== false) {
    const eDir = rig.effortDir
      ? [rig.effortDir.x, rig.effortDir.y, rig.effortDir.z || 0]
      : (sol.pullDir === 'up' ? [0, 1, 0] : [0, -1, 0]);
    const eVec = projectVec3D(
      s.camera,
      rect,
      [rig.effortHandle.x, rig.effortHandle.y, rig.effortHandle.z || 0],
      eDir,
      0.78,
      { kind: 'f', originDot: true, lineWidth: 2.3 }
    );
    if (eVec) { vectors.push(eVec); fbdLabels.push({ text: 'E', sx: eVec.sx1 + 14, sy: eVec.sy1, kind: 'f' }); }
  }
  if (state.showFBD) {
    const wVec = projectVec3D(s.camera, rect, [lc.x, lc.y - 0.04, (lc.z || 0) + 0.32], [0, -1, 0], 0.80, { kind: 'mg', originDot: true, lineWidth: 2.2 });
    if (wVec) { vectors.push(wVec); fbdLabels.push({ text: `W = ${sol.loadN.toFixed(0)} N`, sx: wVec.sx1 - 20, sy: wVec.sy1 + 6, kind: 'mg' }); }
    if (sol.subtype !== 'fixed') {
      if (isTandem) {
        const loadSegs = rig.ropeSegments.filter((seg) => seg.role === 'load');
        const midGapY = (rig.blocks.upper.botY + rig.blocks.lower.topY) * 0.5;
        const tLen = Math.min(0.46, Math.max(0.28, (rig.blocks.upper.botY - rig.blocks.lower.topY) * 0.52));
        let minLeftX = Infinity;
        let leftmostVec = null;
        for (const seg of loadSegs) {
          const sxAtY = Math.abs(seg.y2 - seg.y1) > 1e-5
            ? seg.x1 + ((midGapY - seg.y1) / (seg.y2 - seg.y1)) * (seg.x2 - seg.x1)
            : (seg.x1 + seg.x2) * 0.5;
          const tVec = projectVec3D(s.camera, rect, [sxAtY, midGapY - tLen * 0.45, 0.02], [0, 1, 0], tLen, { kind: 'n', originDot: true, lineWidth: 1.9 });
          if (tVec) {
            vectors.push(tVec);
            if (sxAtY < minLeftX) {
              minLeftX = sxAtY;
              leftmostVec = tVec;
            }
          }
        }
        if (leftmostVec) {
          fbdLabels.push({ text: `${sol.strandCount}T`, sx: leftmostVec.sx1 - 16, sy: leftmostVec.sy1, kind: 'n' });
        }
      } else {
        const nShow = Math.min(sol.strandCount, 4);
        const tY = rig.pulleys.find((p) => !p.isFixed)?.y ?? 0.2;
        for (let k = 0; k < nShow; k += 1) {
          const ox = -0.24 + (nShow > 1 ? (k / (nShow - 1)) * 0.48 : 0);
          const tVec = projectVec3D(s.camera, rect, [ox, tY + 0.22, 0.26], [0, 1, 0], 0.58, { kind: 'n', originDot: true, lineWidth: 1.9 });
          if (tVec) { vectors.push(tVec); if (k === 0) fbdLabels.push({ text: 'T', sx: tVec.sx1 - 18, sy: tVec.sy1 - 6, kind: 'n' }); }
        }
      }
    }
  }
  anchors.load = projectPoint(s.camera, rect, lc.x, lc.y - 0.22, 0.34);
  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 3: INCLINED PLANE & SPLITTING WEDGE
// =========================================================================
function getInclineWedgeScene(renderer) {
  if (scenes.inclineWedge) return scenes.inclineWedge;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.8 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 9, y: -1.15 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(34, 1.6, 0.1, 60);

  const { alumMat, darkSteel, brassMat } = createLabMaterials(renderer);
  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(renderer), roughness: 0.62, metalness: 0.08 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.50, metalness: 0.24 });

  const inclineGroup = new THREE.Group();
  const rampPivot = new THREE.Group();
  rampPivot.position.set(-2.15, -1.02, 0);
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 1.32), alumMat);
  rampDeck.position.set(2.3, -0.08, 0);
  rampDeck.castShadow = true; rampDeck.receiveShadow = true;

  const sled = new THREE.Group();
  const sledBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.72), woodMat);
  sledBox.position.y = 0.21; sledBox.castShadow = true;
  const sledMass = createBrassMassStack(brassMat);
  sledMass.position.set(0, 0.42, 0);
  sled.add(sledBox, sledMass);

  const topPulley = createGroovedPulleyBlock3D(renderer, { radius: 0.18, width: 0.12, bracketSide: 'bottom', hasHook: false, brassMat, steelMat: darkSteel });
  topPulley.group.position.set(4.56, 0.22, 0);
  const pullRope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), ropeMat);
  pullRope.rotation.z = Math.PI / 2;
  rampPivot.add(rampDeck, sled, topPulley.group, pullRope);

  const propLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 1, 14), darkSteel);
  propLeg.castShadow = true;
  inclineGroup.add(rampPivot, propLeg);
  scene.add(inclineGroup);

  const wedgeGroup = new THREE.Group();
  const baseTrack = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 1.5), darkSteel);
  baseTrack.position.set(0, -1.08, 0); baseTrack.receiveShadow = true;
  const blockL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.92), woodMat);
  blockL.castShadow = true; blockL.receiveShadow = true;
  const blockR = blockL.clone();
  const wedgeMesh = new THREE.Mesh(new THREE.BufferGeometry(), alumMat);
  wedgeMesh.castShadow = true; wedgeMesh.receiveShadow = true;
  const hammerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.26, 20), brassMat);
  hammerHead.castShadow = true;
  wedgeGroup.add(baseTrack, blockL, blockR, wedgeMesh, hammerHead);
  wedgeGroup.visible = false;
  scene.add(wedgeGroup);

  scenes.inclineWedge = { scene, camera, bench, inclineGroup, rampPivot, sled, topPulley, pullRope, propLeg, wedgeGroup, blockL, blockR, wedgeMesh, hammerHead, lastWedgeKey: '' };
  return scenes.inclineWedge;
}

function updateWedgeMesh(mesh, halfW, lengthH, depth = 0.86) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, lengthH); shape.lineTo(halfW, lengthH); shape.lineTo(0, 0); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  mesh.geometry.dispose();
  mesh.geometry = geo;
}

export function renderInclineWedgeLab3D(ctx, rect, evalData, state, cam, isDark = true, isWedge = false) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };
  const s = getInclineWedgeScene(renderer);
  setBenchTheme(s.bench, isDark);
  s.inclineGroup.visible = !isWedge;
  s.wedgeGroup.visible = isWedge;
  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = {};

  if (!isWedge) {
    const sol = evalData.solution;
    const th = sol.thetaRad;
    s.rampPivot.rotation.z = th;
    const pxLocal = 4.25;
    const topY = -1.02 + Math.sin(th) * pxLocal - 0.14;
    const h = Math.max(0.20, topY - (-1.15));
    s.propLeg.scale.set(1, h, 1);
    s.propLeg.position.set(-2.15 + Math.cos(th) * pxLocal, -1.15 + h * 0.5, 0);
    const sx = 0.72 + evalData.progress * 2.95;
    s.sled.position.set(sx, 0, 0);
    s.topPulley.group.visible = sol.pullMode === 'parallel';
    s.pullRope.visible = sol.pullMode === 'parallel';
    if (sol.pullMode === 'parallel') {
      s.topPulley.sheaveGroup.rotation.z = -evalData.progress * 3.2;
      const ropeLen = Math.max(0.18, 4.56 - (sx + 0.38));
      s.pullRope.scale.set(1, ropeLen, 1);
      s.pullRope.position.set((sx + 0.38) + ropeLen * 0.5, 0.34, 0);
    }

    positionOrbitCamera(s.camera, [0.15, 0.05, 0], cam, 7.6, rect, 1.65);
    const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
    if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

    const toW = (lx, ly, lz = 0) => [-2.15 + lx * Math.cos(th) - ly * Math.sin(th), -1.02 + lx * Math.sin(th) + ly * Math.cos(th), lz];
    const tDir = [Math.cos(th), Math.sin(th), 0];
    const nDir = [-Math.sin(th), Math.cos(th), 0];
    const cmW = toW(sx, 0.24, 0.38);

    if (layers.showForceVec !== false) {
      const eDir = sol.pullMode === 'horizontal' ? [1, 0, 0] : tDir;
      const eOrig = sol.pullMode === 'horizontal' ? toW(sx - 0.38, 0.24, 0.38) : toW(sx + 0.38, 0.26, 0.38);
      const eVec = projectVec3D(s.camera, rect, eOrig, eDir, 1.0, { kind: 'f', originDot: true, lineWidth: 2.3 });
      if (eVec) { vectors.push(eVec); fbdLabels.push({ text: 'E', sx: eVec.sx1 + 10, sy: eVec.sy1 - 10, kind: 'f' }); }
    }
    if (state.showFBD) {
      const nVec = projectVec3D(s.camera, rect, cmW, nDir, 0.88, { kind: 'n', originDot: true, lineWidth: 2.0 });
      const wVec = projectVec3D(s.camera, rect, cmW, [0, -1, 0], 1.0, { kind: 'mg', lineWidth: 2.0 });
      if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 12, sy: nVec.sy1 - 8, kind: 'n' }); }
      if (wVec) { vectors.push(wVec); fbdLabels.push({ text: 'mg', sx: wVec.sx1 + 14, sy: wVec.sy1, kind: 'mg' }); }
      if (sol.fk > 0.2) {
        const fVec = projectVec3D(s.camera, rect, toW(sx, 0.06, 0.42), [-tDir[0], -tDir[1], 0], 0.65, { kind: 'f', originDot: true, lineWidth: 2.0 });
        if (fVec) { vectors.push(fVec); fbdLabels.push({ text: 'fk', sx: fVec.sx1 - 14, sy: fVec.sy1 + 10, kind: 'f' }); }
      }
    }
    return { rendered: true, vectors, fbdLabels, anchors };
  }

  // 3B Wedge
  const sol = evalData.solution;
  const halfW = clamp(sol.thicknessM * 2.1, 0.22, 0.68);
  const lengthH = clamp(sol.lengthM * 2.1, 0.95, 2.05);
  const wKey = `${halfW.toFixed(3)}:${lengthH.toFixed(3)}`;
  if (s.lastWedgeKey !== wKey) { s.lastWedgeKey = wKey; updateWedgeMesh(s.wedgeMesh, halfW, lengthH, 0.86); }
  const driveFrac = evalData.progress;
  const wedgeTipY = 0.04 - driveFrac * (lengthH * 0.48);
  s.wedgeMesh.position.set(0, wedgeTipY, 0);
  s.hammerHead.position.set(0, wedgeTipY + lengthH + 0.16, 0);
  const spread = 0.14 + driveFrac * halfW * 0.65;
  s.blockL.position.set(-(0.525 + spread), -0.43, 0);
  s.blockR.position.set(0.525 + spread, -0.43, 0);

  positionOrbitCamera(s.camera, [0, 0.05, 0], cam, 6.2, rect, 1.55);
  const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  if (layers.showForceVec !== false) {
    const eTop = wedgeTipY + lengthH + 0.92;
    const eVec = projectVec3D(s.camera, rect, [0, eTop, 0.35], [0, -1, 0], 0.72, { kind: 'f', originDot: true, lineWidth: 2.3 });
    if (eVec) { vectors.push(eVec); fbdLabels.push({ text: 'E', sx: eVec.sx0 + 16, sy: (eVec.sy0 + eVec.sy1) * 0.5, kind: 'f' }); }
  }
  if (state.showFBD) {
    const nL = projectVec3D(s.camera, rect, [-(0.08 + spread * 0.6), -0.35, 0.48], [-1, 0.2, 0], 0.76, { kind: 'n', originDot: true, lineWidth: 2.1 });
    const nR = projectVec3D(s.camera, rect, [0.08 + spread * 0.6, -0.35, 0.48], [1, 0.2, 0], 0.76, { kind: 'n', originDot: true, lineWidth: 2.1 });
    if (nL) { vectors.push(nL); fbdLabels.push({ text: 'N_face', sx: nL.sx1 - 14, sy: nL.sy1 - 10, kind: 'n' }); }
    if (nR) { vectors.push(nR); fbdLabels.push({ text: 'N_face', sx: nR.sx1 + 14, sy: nR.sy1 - 10, kind: 'n' }); }
    const wL = projectVec3D(s.camera, rect, [-(1.05 + spread), -0.43, 0.45], [1, 0, 0], 0.48, { kind: 'mg', originDot: true, lineWidth: 1.9 });
    const wR = projectVec3D(s.camera, rect, [1.05 + spread, -0.43, 0.45], [-1, 0, 0], 0.48, { kind: 'mg', originDot: true, lineWidth: 1.9 });
    if (wL) { vectors.push(wL); fbdLabels.push({ text: 'W', sx: wL.sx0 - 14, sy: wL.sy0, kind: 'mg' }); }
    if (wR) { vectors.push(wR); fbdLabels.push({ text: 'W', sx: wR.sx0 + 14, sy: wR.sy0, kind: 'mg' }); }
  }
  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 4: WHEEL & AXLE  &  ACME SCREW JACK
// =========================================================================
function getWheelScrewScene(renderer) {
  if (scenes.wheelScrew) return scenes.wheelScrew;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.5 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 9, y: -1.35 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(34, 1.6, 0.1, 60);

  const { alumMat, darkSteel, brassMat } = createLabMaterials(renderer);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.48, metalness: 0.25 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.62, roughness: 0.28 });

  const wheelGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.5), darkSteel);
  basePlate.position.set(0, -1.29, 0);
  const standF = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.20, 0.14), darkSteel);
  standF.position.set(0, -0.18, 0.48);
  const standB = standF.clone(); standB.position.z = -0.48;
  const rotor = new THREE.Group(); rotor.position.set(0, 0.78, 0);
  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 14, 42), wheelMat);
  const spokes = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.88, 10), alumMat);
    sp.rotation.z = (i * Math.PI) / 4; spokes.add(sp);
  }
  const axleDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 26), brassMat);
  axleDrum.rotation.x = Math.PI / 2;
  rotor.add(outerRim, spokes, axleDrum);
  const wRope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), ropeMat);
  const eRope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), ropeMat);
  const wMass = createBrassMassStack(brassMat); wMass.scale.setScalar(1.45);
  const eGrip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 }));
  wheelGroup.add(basePlate, standF, standB, rotor, wRope, eRope, wMass, eGrip);
  scene.add(wheelGroup);

  const screwGroup = new THREE.Group();
  const jackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.94, 0.62, 28), darkSteel);
  jackBase.position.set(0, -1.04, 0); jackBase.castShadow = true; jackBase.receiveShadow = true;
  const collarNut = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.24, 6), brassMat);
  collarNut.position.set(0, -0.62, 0); collarNut.castShadow = true;
  const screwObj = createAcmeScrewThread3D(renderer, { coreRadius: 0.14, threadDepth: 0.042, pitch: 0.12, length: 1.75, radialSegs: 28, steelMat: alumMat });
  const capGroup = new THREE.Group();
  const crankBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.45, 14), alumMat);
  crankBar.rotation.z = Math.PI / 2; crankBar.position.set(0.72, 0, 0);
  const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 14), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28 }));
  crankKnob.position.set(1.42, 0.12, 0);
  const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.16, 24), darkSteel);
  saddle.position.set(0, 0.16, 0);
  const jackMass = createBrassMassStack(brassMat); jackMass.scale.setScalar(1.85); jackMass.position.set(0, 0.24, 0);
  capGroup.add(crankBar, crankKnob, saddle, jackMass);
  screwGroup.add(jackBase, collarNut, screwObj.group, capGroup);
  screwGroup.visible = false;
  scene.add(screwGroup);

  scenes.wheelScrew = { scene, camera, bench, wheelGroup, rotor, outerRim, spokes, axleDrum, wRope, eRope, wMass, eGrip, screwGroup, screwObj, capGroup, crankBar, crankKnob };
  return scenes.wheelScrew;
}

export function renderWheelScrewLab3D(ctx, rect, evalData, state, cam, isDark = true, isScrew = false) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };
  const s = getWheelScrewScene(renderer);
  setBenchTheme(s.bench, isDark);
  s.wheelGroup.visible = !isScrew;
  s.screwGroup.visible = isScrew;
  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = {};

  if (!isScrew) {
    const sol = evalData.solution;
    const R = clamp(sol.wheelRadiusM * 1.45, 0.52, 1.32);
    const r = clamp(sol.axleRadiusM * 1.45, 0.16, R * 0.65);
    s.outerRim.scale.setScalar(R / 0.95);
    s.spokes.scale.setScalar(R / 0.95);
    s.axleDrum.scale.set(r / 0.28, 1, r / 0.28);
    s.rotor.rotation.z = evalData.angleRad;
    const cy = 0.78;
    const massY = -0.82 + evalData.progress * 0.72;
    const effY = 0.22 - evalData.progress * 0.72;
    placeCylinderBetween(s.wRope, { x: -r, y: cy }, { x: -r, y: massY + 0.30 }, -0.14);
    placeCylinderBetween(s.eRope, { x: R, y: cy }, { x: R, y: effY }, 0.0);
    s.wMass.position.set(-r, massY - 0.12, -0.14);
    s.eGrip.position.set(R, effY, 0.0);

    positionOrbitCamera(s.camera, [0, 0.20, 0], cam, 6.2, rect, 1.55);
    const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
    if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };
    if (layers.showForceVec !== false) {
      const eVec = projectVec3D(s.camera, rect, [R, effY, 0.18], [0, -1, 0], 0.75, { kind: 'f', originDot: true, lineWidth: 2.3 });
      if (eVec) { vectors.push(eVec); fbdLabels.push({ text: 'E', sx: eVec.sx1 + 14, sy: eVec.sy1, kind: 'f' }); }
    }
    if (state.showFBD) {
      const wVec = projectVec3D(s.camera, rect, [-r, massY - 0.08, 0.22], [0, -1, 0], 0.80, { kind: 'mg', originDot: true, lineWidth: 2.1 });
      const tVec = projectVec3D(s.camera, rect, [-r, cy - 0.12, 0.22], [0, 1, 0], 0.56, { kind: 'n', originDot: true, lineWidth: 1.9 });
      if (wVec) { vectors.push(wVec); fbdLabels.push({ text: 'W', sx: wVec.sx1 - 14, sy: wVec.sy1, kind: 'mg' }); }
      if (tVec) { vectors.push(tVec); fbdLabels.push({ text: 'T', sx: tVec.sx1 - 14, sy: tVec.sy1, kind: 'n' }); }
    }
    return { rendered: true, vectors, fbdLabels, anchors };
  }

  const sol = evalData.solution;
  const liftY = evalData.progress * 0.65;
  const baseScrewY = -1.25 + liftY;
  s.screwObj.group.position.set(0, baseScrewY, 0);
  s.screwObj.group.rotation.y = -evalData.angleRad;
  const armLen = clamp(sol.handleRadiusM * 3.4, 0.82, 2.05);
  s.crankBar.scale.set(1, armLen / 1.45, 1);
  s.crankBar.position.set(armLen * 0.5, 0, 0);
  s.crankKnob.position.set(armLen, 0.12, 0);
  s.capGroup.position.set(0, baseScrewY + 1.75, 0);
  s.capGroup.rotation.y = -evalData.angleRad;

  positionOrbitCamera(s.camera, [0.15, 0.18, 0], cam, 6.2, rect, 1.55);
  const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };
  const knobW = [Math.cos(-evalData.angleRad) * armLen, baseScrewY + 1.75 + 0.14, -Math.sin(-evalData.angleRad) * armLen];
  const tangDir = [Math.sin(-evalData.angleRad), 0, Math.cos(-evalData.angleRad)];
  if (layers.showForceVec !== false) {
    const eVec = projectVec3D(s.camera, rect, knobW, tangDir, 0.85, { kind: 'f', originDot: true, lineWidth: 2.3 });
    if (eVec) { vectors.push(eVec); fbdLabels.push({ text: 'E', sx: eVec.sx1 + 12, sy: eVec.sy1 - 8, kind: 'f' }); }
  }
  if (state.showFBD) {
    const wVec = projectVec3D(s.camera, rect, [0, baseScrewY + 2.40, 0.34], [0, -1, 0], 0.82, { kind: 'mg', originDot: true, lineWidth: 2.1 });
    const nVec = projectVec3D(s.camera, rect, [0, baseScrewY + 1.78, 0.34], [0, 1, 0], 0.60, { kind: 'n', originDot: true, lineWidth: 2.0 });
    if (wVec) { vectors.push(wVec); fbdLabels.push({ text: 'W', sx: wVec.sx1 + 14, sy: wVec.sy1, kind: 'mg' }); }
    if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 14, sy: nVec.sy1, kind: 'n' }); }
  }
  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 5: SANDBOX COMPOUND MACHINE BENCH (1–4 Linked 3D Stages)
// =========================================================================
function getSandboxScene(renderer) {
  if (scenes.sandbox) return scenes.sandbox;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 7.5 });
  const bench = createLabBenchSurface(renderer, { width: 20, depth: 10, y: -1.35 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(34, 1.75, 0.1, 70);

  const { alumMat, darkSteel, brassMat } = createLabMaterials(renderer);
  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(renderer), roughness: 0.6, metalness: 0.08 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45, metalness: 0.30 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.62, roughness: 0.28 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.2 });

  const dynGroup = new THREE.Group();
  scene.add(dynGroup);

  scenes.sandbox = { scene, camera, bench, dynGroup, alumMat, darkSteel, brassMat, woodMat, ropeMat, wheelMat, discMat };
  return scenes.sandbox;
}

export function renderSandboxLab3D(ctx, rect, layout, chainRes, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };
  const s = getSandboxScene(renderer);
  setBenchTheme(s.bench, isDark);

  while (s.dynGroup.children.length > 0) {
    const ch = s.dynGroup.children[s.dynGroup.children.length - 1];
    s.dynGroup.remove(ch);
    ch.traverse?.((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  const sc = 0.0115;
  const cxMid = layout.totalWidth * 0.5;
  const toW = (x, y, z = 0) => [(x - cxMid) * sc, (layout.floorY - y) * sc - 1.35, z];
  const progress = state.sandboxProgress ?? 0.35;

  // Overhead gantry frame spanning all stages
  const spanW = Math.max(4.4, layout.totalWidth * sc + 0.8);
  const ceilWY = (layout.floorY - layout.ceilY) * sc - 1.35;
  const postH = Math.max(1.5, ceilWY - (-1.35));
  const beam = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.16, 0.28), s.darkSteel);
  beam.position.set(0, ceilWY + 0.08, -0.18);
  beam.castShadow = true;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.16, postH, 0.20), s.darkSteel);
  postL.position.set(-spanW * 0.48, -1.35 + postH * 0.5, -0.18);
  const postR = postL.clone(); postR.position.x = spanW * 0.48;
  s.dynGroup.add(beam, postL, postR);

  // Build miniature 3D machine at each stage slot
  const stageLabels = [];
  for (const st of layout.stages) {
    const [wx] = toW(st.sx, layout.floorY);
    const type = st.stage.type;

    if (type === 'wheel') {
      const [, wy] = toW(st.sx, st.geom.standY);
      const R3d = st.geom.R * sc;
      const r3d = st.geom.rPx * sc;
      const standH = Math.max(0.5, wy - (-1.35));
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.14, standH, 0.36), s.darkSteel);
      stand.position.set(wx, -1.35 + standH * 0.5, -0.12);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R3d, 0.042, 10, 28), s.wheelMat);
      rim.position.set(wx, wy, 0);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(r3d, r3d, 0.22, 18), s.brassMat);
      drum.rotation.x = Math.PI / 2; drum.position.set(wx, wy, 0);
      // Effort rope hanging vertically tangent from left rim of large wheel to E grip
      if (st.geom.effortStart) {
        const [ex0, ey0] = toW(st.geom.effortStart.x, st.geom.effortStart.y);
        const [ex1, ey1] = toW(st.inAnchor.x, st.inAnchor.y);
        const eRope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), s.ropeMat);
        placeCylinderBetween(eRope, { x: ex0, y: ey0 }, { x: ex1, y: ey1 }, 0);
        const eGrip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 }));
        eGrip.position.set(ex1, ey1, 0);
        s.dynGroup.add(eRope, eGrip);
      }
      s.dynGroup.add(stand, rim, drum);
    } else if (type === 'pulley') {
      const topSheaves = st.geom.topSheaves || [{ x: st.sx, y: st.geom.topY, r: st.geom.sheaveR, z: 0 }];
      const botSheaves = st.geom.botSheaves || [{ x: st.sx, y: st.geom.botY, r: st.geom.sheaveR, z: 0 }];
      for (const sh of topSheaves) {
        const [tx, ty] = toW(sh.x, sh.y);
        const blk = createGroovedPulleyBlock3D(renderer, { radius: sh.r * sc, width: 0.09, bracketSide: 'top', hasHook: false, brassMat: s.brassMat, steelMat: s.darkSteel });
        blk.group.position.set(tx, ty, sh.z || 0);
        s.dynGroup.add(blk.group);
      }
      for (let idx = 0; idx < botSheaves.length; idx += 1) {
        const sh = botSheaves[idx];
        const [bx, by] = toW(sh.x, sh.y);
        const blk = createGroovedPulleyBlock3D(renderer, { radius: sh.r * sc, width: 0.09, bracketSide: 'bottom', hasHook: idx === 0, brassMat: s.brassMat, steelMat: s.darkSteel });
        blk.group.position.set(bx, by, sh.z || 0);
        s.dynGroup.add(blk.group);
      }
      // Exact load-bearing rope strands matching IMA / strand count
      for (const strand of (st.geom.internalStrands || [])) {
        const p1 = toW(strand.p1.x, strand.p1.y);
        const p2 = toW(strand.p2.x, strand.p2.y);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8), s.ropeMat);
        placeCylinderBetween(seg, { x: p1[0], y: p1[1] }, { x: p2[0], y: p2[1] }, strand.z || 0);
        s.dynGroup.add(seg);
      }
      // Hook rod from movable pulley axle down to load hook (zero cable through wheel!)
      const [hx, hy0] = toW(st.sx, st.geom.botY);
      const [, hy1] = toW(st.outAnchor.x, st.outAnchor.y);
      const hookRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), s.darkSteel);
      placeCylinderBetween(hookRod, { x: hx, y: hy0 }, { x: hx, y: hy1 }, 0);
      s.dynGroup.add(hookRod);
    } else if (type === 'lever') {
      const hinge = createPinnedClevisHinge3D(renderer, { height: 1.15, baseWidth: 0.42, depth: 0.32, beamDepth: 0.22, steelMat: s.alumMat, baseMat: s.darkSteel, brassMat: s.brassMat });
      hinge.group.position.set(wx, -1.35, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 0.22), s.alumMat);
      bar.position.set(wx, -0.20, 0);
      bar.rotation.z = (progress - 0.5) * 0.24;
      s.dynGroup.add(hinge.group, bar);
    } else if (type === 'inclined') {
      const th = st.geom.th || 0.46;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.10, 0.58), s.alumMat);
      deck.position.set(wx, -0.92, 0);
      deck.rotation.z = th;
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.36), s.woodMat);
      const dOff = (progress - 0.5) * 0.95;
      crate.position.set(wx + Math.cos(th) * dOff - Math.sin(th) * 0.18, -0.92 + Math.sin(th) * dOff + Math.cos(th) * 0.18, 0);
      crate.rotation.z = th;
      s.dynGroup.add(deck, crate);
    } else if (type === 'wedge') {
      const bL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.48), s.woodMat);
      const bR = bL.clone();
      const sp = 0.28 + progress * 0.16;
      bL.position.set(wx - sp, -1.06, 0); bR.position.set(wx + sp, -1.06, 0);
      const wMesh = new THREE.Mesh(new THREE.BufferGeometry(), s.alumMat);
      updateWedgeMesh(wMesh, 0.20, 0.85, 0.44);
      wMesh.position.set(wx, -0.82 - progress * 0.32, 0);
      s.dynGroup.add(bL, bR, wMesh);
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.34, 18), s.darkSteel);
      base.position.set(wx, -1.18, 0);
      const scObj = createAcmeScrewThread3D(renderer, { coreRadius: 0.08, threadDepth: 0.028, pitch: 0.09, length: 0.92, radialSegs: 18, steelMat: s.alumMat });
      scObj.group.position.set(wx, -1.12 + progress * 0.35, 0);
      scObj.group.rotation.y = -progress * 4.5;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.12, 16), s.brassMat);
      cap.position.set(wx, -0.18 + progress * 0.35, 0);
      s.dynGroup.add(base, scObj.group, cap);
    }

    stageLabels.push({ text: st.labelText, pt: toW(st.sx, layout.ceilY - layout.ceilBeamH - 22, 0.1) });
  }

  // Guide pulleys & connecting transmission cables (exact external tangents + curved groove wrap!)
  for (const gp of layout.guidePulleys) {
    const [gx, gy] = toW(gp.x, gp.y);
    const blk = createGroovedPulleyBlock3D(renderer, { radius: gp.r * sc, width: 0.08, bracketSide: 'top', hasHook: false, brassMat: s.brassMat, steelMat: s.darkSteel });
    blk.group.position.set(gx, gy, 0);
    s.dynGroup.add(blk.group);
  }
  for (const conn of layout.connections) {
    if (conn.connected) {
      if (Array.isArray(conn.segments) && conn.segments.length > 0) {
        for (const segInfo of conn.segments) {
          const p1 = toW(segInfo.p1.x, segInfo.p1.y);
          const p2 = toW(segInfo.p2.x, segInfo.p2.y);
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), s.ropeMat);
          placeCylinderBetween(seg, { x: p1[0], y: p1[1] }, { x: p2[0], y: p2[1] }, 0);
          s.dynGroup.add(seg);
        }
        if (conn.wrapArc) {
          const wa = conn.wrapArc;
          const [wx0, wy0] = toW(wa.cx, wa.cy);
          let a0 = -wa.startAngle;
          let a1 = -wa.endAngle;
          while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
          while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
          const wrapGeo = createCableWrapArcGeometry(wx0, wy0, wa.r * sc, a0, a1, 0.015, 0, 14);
          if (wrapGeo) {
            const wrapMesh = new THREE.Mesh(wrapGeo, s.ropeMat);
            s.dynGroup.add(wrapMesh);
          }
        }
      } else {
        for (let k = 0; k < conn.routePts.length - 1; k += 1) {
          const p1 = toW(conn.routePts[k].x, conn.routePts[k].y);
          const p2 = toW(conn.routePts[k + 1].x, conn.routePts[k + 1].y);
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 6), s.ropeMat);
          placeCylinderBetween(seg, { x: p1[0], y: p1[1] }, { x: p2[0], y: p2[1] }, 0);
          s.dynGroup.add(seg);
        }
      }
    } else {
      const m = toW((conn.outAnchor.x + conn.target.x) * 0.5, layout.ceilY + 26);
      const alertSphere = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), s.discMat);
      alertSphere.position.set(m[0], m[1], 0.1);
      s.dynGroup.add(alertSphere);
    }
  }

  // Final brass load mass W hanging directly from bottom hook (0 gap!)
  const [lbx, lby] = toW(layout.loadBox.x, layout.loadBox.y);
  const wMass = createBrassMassStack(s.brassMat);
  wMass.scale.setScalar(1.28);
  wMass.position.set(lbx, lby - 0.10, 0);
  const lastStage = layout.stages[layout.stages.length - 1];
  if (lastStage) {
    const [ox, oy] = toW(lastStage.outAnchor.x, lastStage.outAnchor.y);
    const sling = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), s.darkSteel);
    placeCylinderBetween(sling, { x: ox, y: oy }, { x: lbx, y: lby + 0.12 }, 0);
    s.dynGroup.add(sling);
  }
  s.dynGroup.add(wMass);

  const dist = clamp(5.8 + layout.stages.length * 1.15, 6.8, 11.2);
  positionOrbitCamera(s.camera, [0, 0.12, 0], cam, dist, rect, 1.72);
  const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const first = layout.stages[0];
  if (layers.showForceVec !== false && first) {
    const pIn = toW(first.inAnchor.x, first.inAnchor.y, 0.22);
    const eVec = projectVec3D(s.camera, rect, pIn, [0, -1, 0], 0.72, { kind: 'f', originDot: true, lineWidth: 2.3 });
    if (eVec) { vectors.push(eVec); fbdLabels.push({ text: 'E', sx: eVec.sx1 - 14, sy: eVec.sy1, kind: 'f' }); }
  }
  if (state.showFBD) {
    const wVec = projectVec3D(s.camera, rect, [lbx, lby, 0.28], [0, -1, 0], 0.76, { kind: 'mg', originDot: true, lineWidth: 2.2 });
    if (wVec) { vectors.push(wVec); fbdLabels.push({ text: 'W', sx: wVec.sx1 + 14, sy: wVec.sy1, kind: 'mg' }); }
    for (const conn of layout.connections) {
      if (!conn.connected || !Number.isFinite(conn.forceN) || !conn.midForcePos || !conn.midForceDir) continue;
      const fp = toW(conn.midForcePos.x, conn.midForcePos.y, 0.16);
      const fd = [conn.midForceDir.x, -conn.midForceDir.y, 0];
      const fVec = projectVec3D(s.camera, rect, fp, fd, 0.56, { kind: 'n', originDot: true, lineWidth: 2.1 });
      if (fVec) {
        const sub = ['₁', '₂', '₃', '₄'][conn.index] || String(conn.index + 1);
        vectors.push(fVec);
        fbdLabels.push({ text: `F${sub}`, sx: fVec.sx1, sy: fVec.sy1 + 14, kind: 'n' });
      }
    }
  }

  const anchors = { stageLabels: stageLabels.map((sl) => ({ text: sl.text, pt: projectPoint(s.camera, rect, sl.pt[0], sl.pt[1], sl.pt[2]) })) };
  void chainRes;
  return { rendered: true, vectors, fbdLabels, anchors };
}

export function disposeSimpleMachinesLab3D() {
  Object.keys(scenes).forEach((k) => {
    if (scenes[k]?.scene) disposeThreeScene(scenes[k].scene);
    scenes[k] = null;
  });
}

registerPhysicsSceneDisposer(disposeSimpleMachinesLab3D);
export { computeExternalTangent2D };
