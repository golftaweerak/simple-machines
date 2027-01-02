/**
 * Simple Machines 3D Lab — Main App Controller (Flagship v2 / v17)
 * All 6 simple machines directly selectable (lever, pulley, inclined, wheel, wedge, screw)
 * + Sandbox Compound Machine Builder + Live Charts + Compare + FBD + Quiz Bridge.
 * Zero-Idle-GPU on-demand rAF, High-DPR safe WebGL2 + TikZ 2D, Clean White 2x PNG Export.
 */

import { LEVER_CLASS_PRESETS, solveLever } from './core/physics-lever.js?v=47';
import { solvePulley } from './core/physics-pulley.js?v=47';
import { solveInclinedPlane, solveWedge } from './core/physics-incline-wedge.js?v=47';
import { solveWheelAxle, solveScrewJack } from './core/physics-wheel-screw.js?v=47';
import {
  MACHINE_TYPES,
  COMPOUND_PRESETS,
  SANDBOX_CHECKLIST_MISSIONS,
  createDefaultParams,
  solveCompoundChain,
  evaluateChecklistMission,
  serializeSandboxStages,
  parseSandboxStages
} from './core/physics-compound.js?v=47';
import { QUICK_SCENARIOS, SM_BRIDGE_SCHEMA, getActiveParamSubview, computeDynamicMechanismSummary } from './core/scenarios.js?v=47';
import { LAB_MISSIONS, GLOSSARY_TERMS, canUnlockMissionSolve, evaluateMission } from './core/missions.js?v=47';
import { renderOfflineStaticMath, renderOfflineMixedHtml, renderOfflineTexToHtml } from './core/math-render.js?v=47';
import { drawStaticBackdrop, getDefaultPhysicsLayers } from '../share/realworld/physics-lab-core.js?v=13';
import { G_DEFAULT } from '../share/realworld/physics-solvers.js?v=13';
import { parseSimBridgeParams } from '../share/sim-bridge.js?v=13';
import { attachSharedLabControls, initPhysicsGoldenUx, syncCameraHintTip } from '../share/physics-lab-shell.js?v=13';
import { applyExternalThemeSync, syncRangeSliderFills } from '../share/aurora-sidebar.js?v=13';
import {
  registerLabMissions,
  recordMissionComplete,
  markMissionAssisted,
  clearMissionAssisted,
  isMissionAssisted,
  recordSimInteract,
  bindSimInteractListeners
} from '../share/sim-gamification.js?v=13';
import { renderMode1Lever } from './render/mode1-lever.js?v=47';
import { renderMode2Pulley } from './render/mode2-pulley.js?v=47';
import { renderMode3InclineWedge } from './render/mode3-incline-wedge.js?v=47';
import { renderMode4WheelScrew } from './render/mode4-wheel-screw.js?v=47';
import { renderMode5Sandbox } from './render/mode5-sandbox.js?v=47';
import { renderModeDiagram2D } from './render/diagram-2d.js?v=47';
import { renderMiniChart } from './render/mini-chart.js?v=47';
import { renderLiveCharts } from './render/charts.js?v=47';
import { disposeSimpleMachinesLab3D } from './render/pbr-lab-engine.js?v=47';
import { resetCanvasOverlayRects, drawCleanLabel, getCleanLabelColors } from '../share/canvas-labels.js?v=13';

const TIP_KEY = 'sm_tip_dismissed_v18';
const MISSIONS_DONE_KEY = 'sm_missions_done_v18';
const LAB_KEY = 'simple-machines';
const SPEEDS = [0.25, 0.5, 1, 2];

const SUB_VIEWS = {
  lever: [
    { key: '1A', label: 'คาน 3 อันดับ' },
    { key: '1B', label: 'คานมีมวล & ฝืด' }
  ],
  pulley: [
    { key: '2A', label: 'รอกทั้ง 6 แบบ' },
    { key: '2B', label: 'เทียบระยะสาวเชือก' }
  ],
  sandbox: [
    { key: 'SB1', label: 'ชุดประกอบ' },
    { key: 'SB2', label: 'ผังส่งกำลัง' }
  ]
};

const DEFAULT_STATE = {
  activeMode: 'lever',
  leverSub: '1A',
  pulleySub: '2A',
  sandboxSub: 'SB1',
  // 1. Lever
  lengthM: 4.0,
  fulcrumX: 1.2,
  loadX: 0.4,
  effortX: 3.6,
  loadMassKg: 30,
  extraLoads: [],
  beamMassKg: 0,
  effortAngleDeg: 90,
  muPivot: 0,
  progress1: 0.35,
  // 2. Pulley
  pulleyType: 'system2',
  strandCount: 4,
  pulleyAngleDeg: 0,
  pulleyLoadMassKg: 40,
  pulleyMassKg: 2.0,
  pulleyMuAxle: 0.05,
  progress2: 0.30,
  // 3. Inclined Plane
  inclineDeg: 30,
  rampLengthM: 4.0,
  inclineMassKg: 40,
  inclinePullMode: 'parallel',
  inclinePullAngleDeg: 20,
  inclineMuS: 0.30,
  inclineMuK: 0.20,
  // 5. Wedge
  wedgeLengthM: 0.60,
  wedgeThicknessM: 0.16,
  wedgeLoadMassKg: 40,
  wedgeMuS: 0.22,
  wedgeMuK: 0.15,
  progress3: 0.35,
  // 4. Wheel & Axle
  wheelRadiusM: 0.60,
  axleRadiusM: 0.15,
  wheelLoadMassKg: 40,
  wheelMuAxle: 0.05,
  // 6. Screw Jack
  handleRadiusM: 0.35,
  pitchMm: 12,
  meanRadiusMm: 22,
  screwLoadMassKg: 200,
  screwMuS: 0.20,
  screwMuK: 0.15,
  progress4: 0.35,
  // 7. Sandbox Compound Builder
  sandboxPresetId: 'crane',
  sandboxLoadN: 1200,
  sandboxDispM: 0.50,
  sandboxStages: structuredClone(COMPOUND_PRESETS[0].stages),
  sandboxStagesSerialized: '',
  sandboxProgress: 0.35,
  checklistMissionId: SANDBOX_CHECKLIST_MISSIONS[0]?.id || '',
  // Shared
  g: G_DEFAULT,
  playing: false,
  speedIdx: 2,
  splitActive: false,
  viewMode: '3d',
  showFBD: false,
  layers: {
    showVelocityVec: true,
    showForceVec: true,
    showSecondaryLabels: true,
    showMechBar: true
  }
};

function defaultCams() {
  return {
    lever: { yawDeg: -10, pitchDeg: 16, zoom: 1.0 },
    pulley: { yawDeg: -14, pitchDeg: 14, zoom: 1.0 },
    inclined: { yawDeg: -12, pitchDeg: 16, zoom: 1.0 },
    wedge: { yawDeg: -12, pitchDeg: 16, zoom: 1.0 },
    wheel: { yawDeg: -16, pitchDeg: 18, zoom: 1.0 },
    screw: { yawDeg: -16, pitchDeg: 18, zoom: 1.0 },
    sandbox: { yawDeg: -12, pitchDeg: 18, zoom: 1.0 }
  };
}

function isDarkMode() {
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark';
}

function syncThemeMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDarkMode() ? '#060b19' : '#eef2f9');
}

function buildLeverState(state) {
  const loads = [{ id: 'load-1', massKg: state.loadMassKg, x: state.loadX }, ...(state.extraLoads || [])];
  return { ...state, loads };
}

function syncSandboxSerialized(state) {
  state.sandboxStagesSerialized = serializeSandboxStages(state.sandboxStages || []);
}

export function initSimpleMachinesApp({ initAuroraSidebar, toggleColorMode }) {
  if (document.documentElement.getAttribute('data-theme') === 'night-vision') {
    document.documentElement.removeAttribute('data-theme');
  }

  const state = structuredClone(DEFAULT_STATE);
  Object.assign(state.layers, getDefaultPhysicsLayers(window.innerWidth, window.innerHeight));
  const parsedBridge = parseSimBridgeParams(window.location.search, { ...SM_BRIDGE_SCHEMA, speeds: SPEEDS });
  const isEmbed = parsedBridge.isEmbed;
  if (parsedBridge.meta.preset) {
    const sc = QUICK_SCENARIOS.find((x) => x.id === parsedBridge.meta.preset);
    if (sc?.patch) Object.assign(state, structuredClone(sc.patch));
  }
  Object.assign(state, parsedBridge.patch);
  if (state.sandboxStagesSerialized) {
    const parsedStages = parseSandboxStages(state.sandboxStagesSerialized);
    if (Array.isArray(parsedStages) && parsedStages.length > 0) state.sandboxStages = parsedStages;
  }
  syncSandboxSerialized(state);
  if (parsedBridge.meta.mechOverride !== null) state.layers.showMechBar = parsedBridge.meta.mechOverride;
  else if (state.viewMode === 'compare') state.layers.showMechBar = false;
  const cams = defaultCams();

  let activeMissionId = null;
  let missionAttempts = 0;
  let missionHintViewed = false;
  let missionSolvedExplain = '';
  let completedMissions = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(MISSIONS_DONE_KEY) || '[]');
    if (Array.isArray(saved)) completedMissions = new Set(saved);
  } catch { /* ignore */ }
  const saveMissions = () => {
    try { localStorage.setItem(MISSIONS_DONE_KEY, JSON.stringify([...completedMissions])); } catch { /* ignore */ }
  };

  initAuroraSidebar?.({
    sidebarId: 'controlSidebar',
    toggleBtnId: 'ggSidebarToggleBtn',
    closeBtnId: 'ggSidebarCloseBtn',
    defaultOpenDesktop: !isEmbed,
    currentLab: 'simple-machines'
  });

  registerLabMissions(LAB_KEY, LAB_MISSIONS.length);
  bindSimInteractListeners(LAB_KEY);

  const goldenUx = initPhysicsGoldenUx({
    storageKey: 'sm_show_all_params_v1',
    glossaryTerms: GLOSSARY_TERMS,
    sidebarId: 'controlSidebar',
    popoverId: 'smTermPopover',
    showAllId: 'chkShowAllParams',
    chartsSheetBtnId: 'smChartsSheetBtn',
    onBeforeOpenSheet: () => {
      if (quickBarOpen) {
        quickBarOpen = false;
        renderQuickControls();
      }
    }
  });

  // Render glossary formulaLatex in capture phase BEFORE initPhysicsGoldenUx positions popover
  const smTermFormulaEl = document.querySelector('#smTermPopover .pl-term-popover-formula');
  const syncSmTermFormula = (e) => {
    if (!smTermFormulaEl) return;
    if ((e.type === 'pointerover' || e.type === 'focusin') && document.querySelector('[data-term].is-pinned')) return;
    const trig = e.target?.closest?.('[data-term]');
    if (!trig) return;
    const entry = GLOSSARY_TERMS[trig.getAttribute('data-term')];
    if (entry?.formulaLatex) {
      smTermFormulaEl.innerHTML = renderOfflineTexToHtml(entry.formulaLatex, false);
      smTermFormulaEl.hidden = false;
    } else {
      smTermFormulaEl.textContent = '';
      smTermFormulaEl.hidden = true;
    }
  };
  document.addEventListener('pointerover', syncSmTermFormula, true);
  document.addEventListener('focusin', syncSmTermFormula, true);
  document.addEventListener('click', syncSmTermFormula, true);

  const syncAdvancedBadgesFromState = () => {
    goldenUx.syncAdvancedBadges({
      lever: (Math.abs(state.effortAngleDeg - DEFAULT_STATE.effortAngleDeg) > 1e-4 ? 1 : 0)
        + (Math.abs(state.beamMassKg - DEFAULT_STATE.beamMassKg) > 1e-4 ? 1 : 0)
        + (Math.abs(state.muPivot - DEFAULT_STATE.muPivot) > 1e-4 ? 1 : 0)
        + ((state.extraLoads || []).length > 0 ? 1 : 0),
      pulley: (Math.abs(state.pulleyMassKg - DEFAULT_STATE.pulleyMassKg) > 1e-4 ? 1 : 0)
        + (Math.abs(state.pulleyMuAxle - DEFAULT_STATE.pulleyMuAxle) > 1e-4 ? 1 : 0),
      inclined: (Math.abs(state.rampLengthM - DEFAULT_STATE.rampLengthM) > 1e-4 ? 1 : 0)
        + (Math.abs(state.inclineMuS - DEFAULT_STATE.inclineMuS) > 1e-4 ? 1 : 0)
        + (Math.abs(state.inclineMuK - DEFAULT_STATE.inclineMuK) > 1e-4 ? 1 : 0),
      wheel: Math.abs(state.wheelMuAxle - DEFAULT_STATE.wheelMuAxle) > 1e-4 ? 1 : 0,
      wedge: (Math.abs(state.wedgeMuS - DEFAULT_STATE.wedgeMuS) > 1e-4 ? 1 : 0)
        + (Math.abs(state.wedgeMuK - DEFAULT_STATE.wedgeMuK) > 1e-4 ? 1 : 0),
      screw: (Math.abs(state.meanRadiusMm - DEFAULT_STATE.meanRadiusMm) > 1e-4 ? 1 : 0)
        + (Math.abs(state.screwMuS - DEFAULT_STATE.screwMuS) > 1e-4 ? 1 : 0)
        + (Math.abs(state.screwMuK - DEFAULT_STATE.screwMuK) > 1e-4 ? 1 : 0),
      sandbox: Math.abs(state.sandboxDispM - DEFAULT_STATE.sandboxDispM) > 1e-4 ? 1 : 0
    });
  };

  const expandTouchedAdvanced = (patch = {}) => {
    const diff = (k) => k in patch && Math.abs(Number(patch[k]) - Number(DEFAULT_STATE[k])) > 1e-4;
    if (diff('effortAngleDeg') || diff('beamMassKg') || diff('muPivot') || (Array.isArray(patch.extraLoads) && patch.extraLoads.length > 0)) goldenUx.expandAdvancedFor('lever');
    if (diff('pulleyMassKg') || diff('pulleyMuAxle')) goldenUx.expandAdvancedFor('pulley');
    if (diff('rampLengthM') || diff('inclineMuS') || diff('inclineMuK')) goldenUx.expandAdvancedFor('inclined');
    if (diff('wheelMuAxle')) goldenUx.expandAdvancedFor('wheel');
    if (diff('wedgeMuS') || diff('wedgeMuK')) goldenUx.expandAdvancedFor('wedge');
    if (diff('meanRadiusMm') || diff('screwMuS') || diff('screwMuK')) goldenUx.expandAdvancedFor('screw');
    if (diff('sandboxDispM')) goldenUx.expandAdvancedFor('sandbox');
  };

  const recordMissionAttempt = () => {
    if (!activeMissionId) return;
    missionAttempts += 1;
    const solveBtn = document.getElementById('smMissionSolveBtn');
    if (solveBtn) solveBtn.disabled = !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed });
  };
  if (parsedBridge.meta.theme || parsedBridge.meta.shop) {
    applyExternalThemeSync({ colorMode: parsedBridge.meta.theme, shopTheme: parsedBridge.meta.shop });
  }
  syncThemeMeta();
  if (parsedBridge.meta.lock) {
    const svb = document.getElementById('smSubViewBar');
    if (svb) svb.hidden = true;
  }

  const canvas = document.getElementById('smCanvas');
  const ctx = canvas?.getContext('2d');
  const panelStage = document.getElementById('panelStage');
  const panelCharts = document.getElementById('panelCharts');
  const mechBar = document.getElementById('smMechanismBar');
  const mechToggleBtn = document.getElementById('smMechToggleBtn');
  const missionHud = document.getElementById('smMissionHud');
  const tipEl = document.getElementById('smFirstTimeTip');
  const displayPop = document.getElementById('smDisplayPopover');
  const displayBtn = document.getElementById('smDisplayBtn');
  const splitBtn = document.getElementById('smSplitBtn');
  const playBtn = document.getElementById('smPlayBtn');
  const speedBtn = document.getElementById('smSpeedBtn');
  const dockStatus = document.getElementById('smDockStatus');
  const quickWrap = document.getElementById('smQuickWrap');
  const quickBar = document.getElementById('smQuickBar');
  const quickToggleBtn = document.getElementById('smQuickToggleBtn');
  const miniCard = document.getElementById('smMiniChartCard');
  const miniCanvas = document.getElementById('smMiniChartCanvas');
  const miniCollapseBtn = document.getElementById('smMiniCollapseBtn');
  const fbdBtn = document.getElementById('smFbdBtn');
  const exportPngBtn = document.getElementById('btnExportDiagramPng');
  const chartsParamSwitch = document.getElementById('smChartsParamSwitch');
  const chartsParamWrap = document.getElementById('smChartsParamWrap');

  let sharedShell = null;
  let dragMode = null;
  let quickBarOpen = false;
  let miniView = 'bars';
  let miniCollapsed = window.innerWidth < 1100 || state.viewMode === 'compare';
  let chartsParamGroup = 'lever';
  let lastFormulaTex = null;
  let lastBodyKey = null;
  let lastHudSyncTs = 0;
  let last3dPaneRect = null;
  let metrics = { width: 0, height: 0, dpr: 1, topSafe: 54, bottomSafe: 64 };
  const invalidateMetrics = () => { metrics.width = 0; };
  const inRect = (px, py, r) => Boolean(r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);

  const currentCam = () => cams[state.activeMode] || cams.lever;

  const syncGravityUi = () => {
    const gVal = Number(state.g);
    document.querySelectorAll('[data-gravity-opt]').forEach((b) => {
      const active = Math.abs(gVal - Number(b.getAttribute('data-gravity-opt'))) < 0.02;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };

  const syncTouchPolicy = () => { sharedShell?.applyTouchPolicyToCanvas?.(canvas, dragMode); };

  function syncTopTabs() {
    document.querySelectorAll('[role="tab"][data-mode]').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.getAttribute('data-mode') === state.activeMode));
    });
  }

  function syncViewModeUi() {
    document.querySelectorAll('[data-view-mode]').forEach((b) => {
      const act = !b.disabled && b.getAttribute('data-view-mode') === state.viewMode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    if (fbdBtn) {
      fbdBtn.classList.toggle('is-active', Boolean(state.showFBD));
      fbdBtn.setAttribute('aria-pressed', String(Boolean(state.showFBD)));
    }
    ['chkShowFbd', 'popShowFbd'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(state.showFBD);
    });
    if (exportPngBtn) exportPngBtn.hidden = state.viewMode === '3d';
    syncTouchPolicy();
    syncCameraHintTip({ state });
  }

  function syncMiniChartUi() {
    if (!miniCard) return;
    miniCard.hidden = state.activeMode === 'charts';
    const effCollapsed = miniCollapsed || state.splitActive;
    miniCard.classList.toggle('is-collapsed', effCollapsed);
    if (splitBtn) {
      splitBtn.textContent = state.splitActive ? 'ย่อ' : 'ขยาย';
      splitBtn.setAttribute('aria-pressed', String(state.splitActive));
    }
    if (miniCollapseBtn) {
      miniCollapseBtn.textContent = effCollapsed ? 'กราฟ' : 'พับ';
      miniCollapseBtn.setAttribute('aria-expanded', String(!effCollapsed));
    }
    document.querySelectorAll('.pl-mini-tab').forEach((tab) => {
      const act = tab.getAttribute('data-mini-view') === miniView;
      tab.classList.toggle('is-active', act);
      tab.setAttribute('aria-selected', String(act));
    });
  }

  function syncMechToggleBtn() {
    if (!mechToggleBtn) return;
    const isVisible = Boolean(
      mechBar && !mechBar.hidden && state.activeMode !== 'charts' &&
      (window.innerWidth >= 1100 || mechBar.classList.contains('is-user-shown'))
    );
    mechToggleBtn.classList.toggle('is-active', isVisible);
    mechToggleBtn.setAttribute('aria-pressed', String(isVisible));
  }

  function setMechBarVisible(show) {
    state.layers.showMechBar = show;
    if (mechBar) {
      mechBar.hidden = !show;
      if (window.innerWidth < 1100) mechBar.classList.toggle('is-user-shown', show);
      else mechBar.classList.remove('is-user-shown');
    }
    ['chkShowMechBar', 'popShowMechBar'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.checked = show;
    });
    syncMechToggleBtn();
    invalidateMetrics();
  }

  function ensureMetrics() {
    if (!canvas) return metrics;
    if (metrics.width > 0 && metrics.height > 0) return metrics;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, isEmbed ? 1.5 : 2);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    metrics.width = w;
    metrics.height = h;
    metrics.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const topEl = document.querySelector('.pl-stage-top');
    let topH = topEl ? Math.round(topEl.getBoundingClientRect().height + 14) : 54;
    const fbNotice = document.getElementById('plWebglFallbackNotice');
    if (fbNotice && !fbNotice.hidden) {
      const fbBot = fbNotice.getBoundingClientRect().bottom - (panelStage ? panelStage.getBoundingClientRect().top : 0);
      topH = Math.max(topH, Math.ceil(fbBot) + 8);
    }
    metrics.topSafe = Math.max(48, topH);
    if (window.innerWidth <= 1099 && window.innerHeight >= 541 && document.body.classList.contains('gg-sidebar-open')) {
      metrics.bottomSafe = 8;
    } else {
      const dockEl = document.getElementById('smControlDock');
      const dockTop = dockEl ? dockEl.getBoundingClientRect().top : window.innerHeight - 58;
      const stageBot = panelStage ? panelStage.getBoundingClientRect().bottom : window.innerHeight;
      let bottomSafe = Math.max(58, Math.round(stageBot - dockTop) + 8);
      if (missionHud && !missionHud.hidden) {
        const mRect = missionHud.getBoundingClientRect();
        if (mRect.height > 0) {
          bottomSafe = Math.max(bottomSafe, Math.min(Math.round(h * 0.42), Math.ceil(stageBot - mRect.top) + 12));
        }
      }
      metrics.bottomSafe = bottomSafe;
    }
    return metrics;
  }

  function renderStateForDraw() {
    return buildLeverState(state);
  }

  function drawCurrent() {
    resetCanvasOverlayRects();
    const drawSt = renderStateForDraw();
    if (!ctx || state.activeMode === 'charts') {
      if (state.activeMode === 'charts') renderLiveCharts({ ...drawSt, chartsParamGroup }, isDarkMode());
      return;
    }
    const m = ensureMetrics();
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    const isDark = isDarkMode();
    const pal = getCleanLabelColors(isDark);
    drawStaticBackdrop(ctx, m.width, m.height, isDark);

    const rect = {
      x: 0, y: m.topSafe, w: m.width,
      h: Math.max(120, m.height - m.topSafe - m.bottomSafe)
    };

    const render3DInto = (targetRect, opts = {}) => {
      const cam = currentCam();
      ctx.save();
      ctx.beginPath();
      ctx.rect(targetRect.x, targetRect.y, targetRect.w, targetRect.h);
      ctx.clip();
      let res = null;
      if (state.activeMode === 'lever') res = renderMode1Lever(ctx, targetRect, drawSt, cam, { isDark, ...opts });
      else if (state.activeMode === 'pulley') res = renderMode2Pulley(ctx, targetRect, drawSt, cam, { isDark, ...opts });
      else if (state.activeMode === 'inclined' || state.activeMode === 'wedge') {
        res = renderMode3InclineWedge(ctx, targetRect, { ...drawSt, mode3SubView: state.activeMode === 'wedge' ? '3B' : '3A' }, cam, { isDark, ...opts });
      } else if (state.activeMode === 'wheel' || state.activeMode === 'screw') {
        res = renderMode4WheelScrew(ctx, targetRect, { ...drawSt, mode4SubView: state.activeMode === 'screw' ? '4B' : '4A' }, cam, { isDark, ...opts });
      } else {
        res = renderMode5Sandbox(ctx, targetRect, drawSt, cam, { isDark, ...opts });
      }
      if (res && res.fellBack) {
        sharedShell?.handleWebGLFallback?.(true);
        renderModeDiagram2D(ctx, targetRect, drawSt, { isDark, compact: targetRect.w < 540, ...opts });
      }
      ctx.restore();
    };

    if (state.viewMode === 'diagram') {
      last3dPaneRect = null;
      renderModeDiagram2D(ctx, rect, drawSt, { isDark, compact: rect.w < 540 });
    } else if (state.viewMode === 'compare') {
      const sideBySide = rect.w >= 768;
      const r3d = sideBySide
        ? { x: rect.x, y: rect.y, w: Math.floor(rect.w * 0.5), h: rect.h }
        : { x: rect.x, y: rect.y, w: rect.w, h: Math.floor(rect.h * 0.5) };
      const rDiag = sideBySide
        ? { x: rect.x + Math.floor(rect.w * 0.5), y: rect.y, w: Math.ceil(rect.w * 0.5), h: rect.h }
        : { x: rect.x, y: rect.y + Math.floor(rect.h * 0.5), w: rect.w, h: Math.ceil(rect.h * 0.5) };

      last3dPaneRect = r3d;
      render3DInto(r3d, { compact: true });
      renderModeDiagram2D(ctx, rDiag, drawSt, { isDark, compact: true, hideHeader: true });

      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.36)' : 'rgba(15, 23, 42, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (sideBySide) { ctx.moveTo(rDiag.x, rect.y); ctx.lineTo(rDiag.x, rect.y + rect.h); }
      else { ctx.moveTo(rect.x, rDiag.y); ctx.lineTo(rect.x + rect.w, rDiag.y); }
      ctx.stroke();
      ctx.restore();

      drawCleanLabel(ctx, 'จำลอง', r3d.x + r3d.w - 14, r3d.y + r3d.h - 14, r3d, { isDark, align: 'right', tier: 'secondary', fontSize: 10.5, weight: '700', palette: pal });
      drawCleanLabel(ctx, 'Diagram', rDiag.x + 14, rDiag.y + rDiag.h - 14, rDiag, { isDark, align: 'left', tier: 'secondary', fontSize: 10.5, weight: '700', palette: pal });
    } else {
      last3dPaneRect = rect;
      render3DInto(rect);
    }

    if (state.splitActive && panelCharts && !panelCharts.hidden) {
      renderLiveCharts(drawSt, isDark);
    }
    if (miniCard && !miniCard.hidden && !miniCard.classList.contains('is-collapsed') && miniCanvas) {
      renderMiniChart(miniCanvas, drawSt, { view: miniView, isDark });
    }
  }

  function renderSubViewBar() {
    const bar = document.getElementById('smSubViewBar');
    if (!bar) return;
    const list = SUB_VIEWS[state.activeMode] || [];
    bar.hidden = list.length === 0;
    const activeKey = getActiveParamSubview(state);
    bar.innerHTML = '';
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pl-chip-btn${activeKey === item.key ? ' is-active' : ''}`;
      btn.setAttribute('data-subview', item.key);
      btn.setAttribute('aria-pressed', String(activeKey === item.key));
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        if (state.activeMode === 'lever') state.leverSub = item.key;
        else if (state.activeMode === 'pulley') state.pulleySub = item.key;
        else if (state.activeMode === 'sandbox') state.sandboxSub = item.key;
        syncSidebarParamGroups();
        renderSubViewBar();
        renderQuickControls();
        invalidateMetrics();
        updateHudAndReadouts();
        drawCurrent();
      });
      bar.appendChild(btn);
    });
    invalidateMetrics();
  }

  function syncSidebarParamGroups() {
    const isCharts = state.activeMode === 'charts';
    if (chartsParamSwitch) chartsParamSwitch.hidden = !isCharts;
    if (chartsParamWrap) chartsParamWrap.hidden = !isCharts;
    document.body.classList.toggle('is-charts-mode', isCharts);
    const target = isCharts ? chartsParamGroup : state.activeMode;
    document.querySelectorAll('[data-chart-param]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-chart-param') === chartsParamGroup);
    });
    const focusId = chartsParamGroup === 'pulley' ? 'smChartPulley'
      : (chartsParamGroup === 'inclined' || chartsParamGroup === 'wedge') ? 'smChartInclineWedge'
        : (chartsParamGroup === 'wheel' || chartsParamGroup === 'screw') ? 'smChartScrewLock' : 'smChartLever';
    document.querySelectorAll('#panelCharts .pl-chart-card').forEach((card) => {
      card.classList.toggle('is-chart-focus', Boolean(card.querySelector(`#${focusId}`)));
    });
    document.querySelectorAll('.pl-subview-group').forEach((grp) => {
      grp.hidden = grp.getAttribute('data-param-subview') !== target;
    });
  }

  function enforceLinkedSliders() {
    const syncMuPair = (sKey, kKey, kId) => {
      if (state[kKey] > state[sKey]) state[kKey] = state[sKey];
      const kEl = document.getElementById(kId);
      if (kEl) kEl.max = String(state[sKey]);
    };
    syncMuPair('inclineMuS', 'inclineMuK', 'slInclineMuK');
    syncMuPair('wedgeMuS', 'wedgeMuK', 'slWedgeMuK');
    syncMuPair('screwMuS', 'screwMuK', 'slScrewMuK');

    const maxAxle = Math.max(0.08, Math.round((state.wheelRadiusM - 0.08) * 100) / 100);
    if (state.axleRadiusM > maxAxle) state.axleRadiusM = maxAxle;
    const arEl = document.getElementById('slAxleR');
    if (arEl) arEl.max = String(maxAxle);

    const pmGrp = document.getElementById('grpPulleyMass');
    if (pmGrp) pmGrp.hidden = state.pulleyType === 'fixed';
    const pcGrp = document.getElementById('grpPulleyCount');
    if (pcGrp) pcGrp.hidden = state.pulleyType === 'fixed' || state.pulleyType === 'movable' || state.pulleyType === 'weston';
    const paGrp = document.getElementById('grpPulleyAngle');
    if (paGrp) paGrp.hidden = state.pulleyType !== 'movable';
    const incAng = document.getElementById('grpInclinePullAngle');
    if (incAng) incAng.hidden = state.inclinePullMode !== 'angled';
  }

  function renderLeverLoadsList() {
    const host = document.getElementById('smLeverLoadsList');
    if (!host) return;
    host.innerHTML = '';
    (state.extraLoads || []).forEach((ld, idx) => {
      const row = document.createElement('div');
      row.className = 'sm-load-row';
      row.innerHTML = `<div class="sm-stage-head"><span>มวลเสริม #${idx + 2}</span><button type="button" class="pl-mini-btn" data-del-load="${idx}">ลบ</button></div>` +
        `<div class="pl-field-head"><label>มวล (kg)</label><input type="number" min="1" max="80" step="1" value="${ld.massKg}" data-load-mass="${idx}" style="width:68px;">` +
        `<label>ตำแหน่ง x (m)</label><input type="number" min="0.1" max="3.9" step="0.1" value="${ld.x}" data-load-x="${idx}" style="width:68px;"></div>`;
      host.appendChild(row);
    });
    host.querySelectorAll('[data-del-load]').forEach((btn) => btn.addEventListener('click', () => {
      state.extraLoads.splice(Number(btn.getAttribute('data-del-load')), 1);
      renderLeverLoadsList(); updateHudAndReadouts(); drawCurrent();
    }));
    host.querySelectorAll('[data-load-mass]').forEach((inp) => inp.addEventListener('input', () => {
      const idx = Number(inp.getAttribute('data-load-mass'));
      state.extraLoads[idx].massKg = Math.max(0, Math.min(80, Number(inp.value) || 0));
      updateHudAndReadouts(); drawCurrent();
    }));
    host.querySelectorAll('[data-load-x]').forEach((inp) => inp.addEventListener('input', () => {
      const idx = Number(inp.getAttribute('data-load-x'));
      state.extraLoads[idx].x = Math.max(0.1, Math.min(3.9, Number(inp.value) || 0.4));
      updateHudAndReadouts(); drawCurrent();
    }));
  }

  function renderSandboxUI() {
    const presetSel = document.getElementById('selSandboxPreset');
    if (presetSel && presetSel.options.length === 0) {
      COMPOUND_PRESETS.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.nameTh;
        presetSel.appendChild(opt);
      });
    }
    if (presetSel) presetSel.value = state.sandboxPresetId || 'crane';

    const host = document.getElementById('smSandboxStagesList');
    if (host) {
      host.innerHTML = '';
      (state.sandboxStages || []).forEach((st, idx) => {
        const card = document.createElement('div');
        card.className = 'sm-stage-card';
        const typeOpts = MACHINE_TYPES.map((mt) => `<option value="${mt.id}"${mt.id === st.type ? ' selected' : ''}>${mt.shortTh}</option>`).join('');
        const muVal = Number(st.params?.mu ?? st.params?.muK ?? 0);
        const showConn = idx < state.sandboxStages.length - 1;
        card.innerHTML =
          `<div class="sm-stage-head"><span>ขั้นที่ ${idx + 1}</span>` +
          `<div style="display:flex;gap:4px;">` +
          `${state.sandboxStages.length > 1 ? `<button type="button" class="pl-mini-btn" data-sb-del="${idx}">ลบ</button>` : ''}` +
          `</div></div>` +
          `<select class="pl-select" data-sb-type="${idx}">${typeOpts}</select>` +
          `<div class="pl-field-head"><label>ความฝืด μ</label><span class="pl-val">${muVal.toFixed(2)}</span></div>` +
          `<input type="range" min="0" max="0.35" step="0.01" value="${muVal}" data-sb-mu="${idx}">` +
          (showConn ? `<label class="pl-switch-row" style="padding:2px 0;"><span>เชื่อมต่อกับขั้นถัดไป</span><input type="checkbox" data-sb-conn="${idx}"${st.connectedToNext !== false ? ' checked' : ''}></label>` : '');
        host.appendChild(card);
      });

      host.querySelectorAll('[data-sb-type]').forEach((sel) => sel.addEventListener('change', () => {
        const idx = Number(sel.getAttribute('data-sb-type'));
        const newType = sel.value;
        state.sandboxStages[idx] = { id: state.sandboxStages[idx].id || `st-${idx + 1}`, type: newType, connectedToNext: state.sandboxStages[idx].connectedToNext !== false, params: createDefaultParams(newType, state.g) };
        syncSandboxSerialized(state); renderSandboxUI(); updateHudAndReadouts(); drawCurrent();
      }));
      host.querySelectorAll('[data-sb-mu]').forEach((inp) => inp.addEventListener('input', () => {
        const idx = Number(inp.getAttribute('data-sb-mu'));
        const v = Number(inp.value);
        const p = state.sandboxStages[idx].params;
        p.mu = v; p.muPivot = v; p.muK = v; p.muS = Math.max(v, Number(p.muS ?? v));
        const valSpan = inp.previousElementSibling?.querySelector('.pl-val');
        if (valSpan) valSpan.textContent = v.toFixed(2);
        syncSandboxSerialized(state); updateHudAndReadouts(); drawCurrent();
      }));
      host.querySelectorAll('[data-sb-conn]').forEach((chk) => chk.addEventListener('change', () => {
        const idx = Number(chk.getAttribute('data-sb-conn'));
        state.sandboxStages[idx].connectedToNext = chk.checked;
        syncSandboxSerialized(state); updateHudAndReadouts(); drawCurrent();
      }));
      host.querySelectorAll('[data-sb-del]').forEach((btn) => btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-sb-del'));
        if (state.sandboxStages.length <= 1) return;
        state.sandboxStages.splice(idx, 1);
        syncSandboxSerialized(state); renderSandboxUI(); updateHudAndReadouts(); drawCurrent();
      }));
      syncRangeSliderFills(host);
    }

    const cmSel = document.getElementById('selChecklistMission');
    if (cmSel && cmSel.options.length === 0) {
      SANDBOX_CHECKLIST_MISSIONS.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.titleTh;
        cmSel.appendChild(opt);
      });
    }
    const cmRes = document.getElementById('smChecklistResult');
    if (cmRes && state.checklistMissionId) {
      const m = SANDBOX_CHECKLIST_MISSIONS.find((x) => x.id === state.checklistMissionId);
      if (m) {
        const chain = solveCompoundChain({ loadN: state.sandboxLoadN, stages: state.sandboxStages, outputDisplacementM: state.sandboxDispM, g: state.g });
        const ev = evaluateChecklistMission(m, state, chain);
        const metCount = ev.items.filter((i) => i.met).length;
        cmRes.textContent = `${ev.passedAll ? '[ผ่าน] ' : `(${metCount}/${ev.items.length}) `}${m.goalTh}`;
      }
    }
  }

  function syncControlsFromState() {
    enforceLinkedSliders();
    const setRange = (id, val, text) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
      const valEl = document.getElementById(`${id}Val`);
      if (valEl) valEl.textContent = text;
    };

    // 1. Lever
    setRange('slFulcrumX', state.fulcrumX, `${Number(state.fulcrumX).toFixed(2)} m`);
    setRange('slLoadX', state.loadX, `${Number(state.loadX).toFixed(2)} m`);
    setRange('slEffortX', state.effortX, `${Number(state.effortX).toFixed(2)} m`);
    setRange('slLoadMassKg', state.loadMassKg, `${Number(state.loadMassKg).toFixed(0)} kg`);
    setRange('slEffortAngle', state.effortAngleDeg, `${Number(state.effortAngleDeg).toFixed(0)}°`);
    setRange('slBeamMassKg', state.beamMassKg, `${Number(state.beamMassKg).toFixed(0)} kg`);
    setRange('slMuPivot', state.muPivot, Number(state.muPivot).toFixed(2));
    const lvClass = solveLever(buildLeverState(state)).leverClass;
    document.querySelectorAll('[data-lever-preset]').forEach((b) => {
      const act = b.getAttribute('data-lever-preset') === `class${lvClass}`;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    // 2. Pulley
    const pSel = document.getElementById('selPulleySubtype');
    if (pSel) pSel.value = state.pulleyType;
    setRange('slPulleyCount', state.strandCount, String(state.strandCount));
    setRange('slPulleyAngle', state.pulleyAngleDeg, `${Number(state.pulleyAngleDeg).toFixed(0)}°`);
    setRange('slPulleyLoadMass', state.pulleyLoadMassKg, `${Number(state.pulleyLoadMassKg).toFixed(0)} kg`);
    setRange('slPulleyMass', state.pulleyMassKg, `${Number(state.pulleyMassKg).toFixed(1)} kg`);
    setRange('slPulleyMu', state.pulleyMuAxle, Number(state.pulleyMuAxle).toFixed(2));

    // 3. Incline & 5. Wedge
    document.querySelectorAll('[data-pull-mode]').forEach((b) => {
      const act = b.getAttribute('data-pull-mode') === state.inclinePullMode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    setRange('slInclinePullAngle', state.inclinePullAngleDeg, `${Number(state.inclinePullAngleDeg).toFixed(0)}°`);
    setRange('slInclineDeg', state.inclineDeg, `${Number(state.inclineDeg).toFixed(0)}°`);
    setRange('slRampLen', state.rampLengthM, `${Number(state.rampLengthM).toFixed(1)} m`);
    setRange('slInclineMass', state.inclineMassKg, `${Number(state.inclineMassKg).toFixed(0)} kg`);
    setRange('slInclineMuS', state.inclineMuS, Number(state.inclineMuS).toFixed(2));
    setRange('slInclineMuK', state.inclineMuK, Number(state.inclineMuK).toFixed(2));

    setRange('slWedgeLen', state.wedgeLengthM, `${Number(state.wedgeLengthM).toFixed(2)} m`);
    setRange('slWedgeThick', state.wedgeThicknessM, `${Number(state.wedgeThicknessM).toFixed(2)} m`);
    setRange('slWedgeMass', state.wedgeLoadMassKg, `${Number(state.wedgeLoadMassKg).toFixed(0)} kg`);
    setRange('slWedgeMuS', state.wedgeMuS, Number(state.wedgeMuS).toFixed(2));
    setRange('slWedgeMuK', state.wedgeMuK, Number(state.wedgeMuK).toFixed(2));

    // 4. Wheel & 6. Screw
    setRange('slWheelR', state.wheelRadiusM, `${Number(state.wheelRadiusM).toFixed(2)} m`);
    setRange('slAxleR', state.axleRadiusM, `${Number(state.axleRadiusM).toFixed(2)} m`);
    setRange('slWheelMass', state.wheelLoadMassKg, `${Number(state.wheelLoadMassKg).toFixed(0)} kg`);
    setRange('slWheelMu', state.wheelMuAxle, Number(state.wheelMuAxle).toFixed(2));

    setRange('slHandleR', state.handleRadiusM, `${Number(state.handleRadiusM).toFixed(2)} m`);
    setRange('slPitchMm', state.pitchMm, `${Number(state.pitchMm).toFixed(0)} mm`);
    setRange('slMeanRMm', state.meanRadiusMm, `${Number(state.meanRadiusMm).toFixed(0)} mm`);
    setRange('slScrewMass', state.screwLoadMassKg, `${Number(state.screwLoadMassKg).toFixed(0)} kg`);
    setRange('slScrewMuS', state.screwMuS, Number(state.screwMuS).toFixed(2));
    setRange('slScrewMuK', state.screwMuK, Number(state.screwMuK).toFixed(2));

    // 7. Sandbox
    setRange('slSandboxLoadN', state.sandboxLoadN, `${Number(state.sandboxLoadN).toFixed(0)} N`);
    setRange('slSandboxDispM', state.sandboxDispM, `${Number(state.sandboxDispM).toFixed(2)} m`);

    syncAdvancedBadgesFromState();

    const syncChk = (a, b, val) => {
      const ea = document.getElementById(a); const eb = document.getElementById(b);
      if (ea) ea.checked = val; if (eb) eb.checked = val;
    };
    syncChk('chkShowVel', 'popShowVel', state.layers.showVelocityVec);
    syncChk('chkShowForce', 'popShowForce', state.layers.showForceVec);
    syncChk('chkShowSecondary', 'popShowSecondary', state.layers.showSecondaryLabels);
    syncChk('chkShowMechBar', 'popShowMechBar', state.layers.showMechBar);

    if (speedBtn) speedBtn.textContent = `${SPEEDS[state.speedIdx]}×`;
    playBtn?.classList.toggle('is-playing', state.playing);
    syncRangeSliderFills(document);
  }

  const formatQuickVal = (k, v) => {
    const n = Number(v);
    if (k === 'fulcrumX' || k === 'wedgeThicknessM' || k === 'wheelRadiusM' || k === 'axleRadiusM' || k === 'sandboxDispM') return `${n.toFixed(2)} m`;
    if (k === 'effortAngleDeg' || k === 'inclineDeg') return `${n.toFixed(0)}°`;
    if (k === 'pitchMm') return `${n.toFixed(0)} mm`;
    if (k === 'pulleyLoadMassKg' || k === 'loadMassKg' || k === 'inclineMassKg' || k === 'wheelLoadMassKg') return `${n.toFixed(0)} kg`;
    if (k === 'pulleyMassKg') return `${n.toFixed(1)} kg`;
    if (k === 'sandboxLoadN') return `${n.toFixed(0)} N`;
    if (k === 'strandCount') return String(Math.round(n));
    return n.toFixed(2);
  };

  function renderQuickControls() {
    if (!quickWrap || !quickBar) return;
    const isNarrow = window.innerWidth < 1100;
    const show = isNarrow && quickBarOpen && state.activeMode !== 'charts';
    const wasOpen = Boolean(panelStage?.classList.contains('pl-quick-open'));
    quickWrap.hidden = !show;
    panelStage?.classList.toggle('pl-quick-open', show);
    if (wasOpen !== show) invalidateMetrics();
    quickToggleBtn?.setAttribute('aria-expanded', String(show));
    if (!show) return;

    const slider = (key, label, min, max, step, val) => (
      `<div class="pl-quick-slider"><label for="qq_${key}">${label}</label>` +
      `<input id="qq_${key}" type="range" data-qq-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}">` +
      `<span class="pl-quick-val" id="qqv_${key}">${formatQuickVal(key, val)}</span></div>`
    );

    const m = state.activeMode;
    let html = '';
    if (m === 'lever') {
      html = slider('fulcrumX', 'จุดหมุน x<sub>F</sub>', 0.2, 3.8, 0.1, state.fulcrumX) +
        slider('loadMassKg', 'มวล m', 5, 80, 5, state.loadMassKg);
    } else if (m === 'pulley') {
      const showCount = ['system1', 'system2', 'system3'].includes(state.pulleyType);
      html = slider('pulleyLoadMassKg', 'มวล m', 10, 100, 5, state.pulleyLoadMassKg) +
        (showCount ? slider('strandCount', 'จำนวน n', 2, 6, 1, state.strandCount) : '');
    } else if (m === 'inclined') {
      html = slider('inclineDeg', 'มุมเอียง θ', 8, 60, 1, state.inclineDeg) +
        slider('inclineMuS', 'μ<sub>s</sub>', 0, 0.9, 0.02, state.inclineMuS) +
        slider('inclineMuK', 'μ<sub>k</sub>', 0, state.inclineMuS, 0.02, state.inclineMuK);
    } else if (m === 'wedge') {
      html = slider('wedgeThicknessM', 'ฐาน t', 0.08, 0.46, 0.02, state.wedgeThicknessM) +
        slider('wedgeMuS', 'μ<sub>s</sub>', 0, 0.65, 0.02, state.wedgeMuS);
    } else if (m === 'wheel') {
      html = slider('wheelRadiusM', 'รัศมี R', 0.25, 1.0, 0.05, state.wheelRadiusM) +
        slider('axleRadiusM', 'เพลา r', 0.06, Math.max(0.08, state.wheelRadiusM - 0.08), 0.02, state.axleRadiusM);
    } else if (m === 'screw') {
      html = slider('pitchMm', 'เกลียว p', 4, 50, 2, state.pitchMm) +
        slider('screwMuS', 'μ<sub>s</sub>', 0, 0.5, 0.02, state.screwMuS);
    } else {
      html = slider('sandboxLoadN', 'ภาระ W', 200, 3000, 100, state.sandboxLoadN) +
        slider('sandboxDispM', 'ระยะยก', 0.1, 1.5, 0.05, state.sandboxDispM);
    }
    quickBar.innerHTML = html + `<div class="pl-quick-row"><button type="button" class="pl-quick-sheet-btn" data-qq-open-sheet="1">ปรับค่าทั้งหมด</button></div>`;

    quickBar.querySelector('[data-qq-open-sheet]')?.addEventListener('click', () => goldenUx.openBottomSheet());

    quickBar.querySelectorAll('input[data-qq-key]').forEach((inp) => {
      const k = inp.getAttribute('data-qq-key');
      inp.addEventListener('input', () => {
        state[k] = Number(inp.value);
        recordMissionAttempt();
        syncControlsFromState();
        const vEl = document.getElementById(`qqv_${k}`);
        if (vEl) vEl.textContent = formatQuickVal(k, state[k]);
        // Keep linked sliders inside Quick Bar synchronized
        if (k === 'inclineMuS') {
          const mk = document.getElementById('qq_inclineMuK');
          const mkv = document.getElementById('qqv_inclineMuK');
          if (mk) { mk.max = String(state.inclineMuS); mk.value = String(state.inclineMuK); }
          if (mkv) mkv.textContent = formatQuickVal('inclineMuK', state.inclineMuK);
        }
        if (k === 'wheelRadiusM') {
          const ar = document.getElementById('qq_axleRadiusM');
          const arv = document.getElementById('qqv_axleRadiusM');
          if (ar) { ar.max = String(Math.max(0.08, state.wheelRadiusM - 0.08).toFixed(2)); ar.value = String(state.axleRadiusM); }
          if (arv) arv.textContent = formatQuickVal('axleRadiusM', state.axleRadiusM);
        }
        syncRangeSliderFills(quickBar);
        updateHudAndReadouts();
        drawCurrent();
      });
    });
    syncRangeSliderFills(quickBar);
  }

  function updateHudAndReadouts() {
    const drawSt = buildLeverState(state);
    const sum = computeDynamicMechanismSummary(drawSt);
    const titleEl = document.getElementById('smMechTitle');
    const formulaEl = document.getElementById('smMechFormula');
    const bodyEl = document.getElementById('smMechBody');
    if (titleEl) titleEl.textContent = sum.titleTh;
    if (formulaEl) {
      const fTex = sum.formulaTex || '';
      if (fTex !== lastFormulaTex) {
        lastFormulaTex = fTex;
        if (fTex) { formulaEl.innerHTML = renderOfflineTexToHtml(fTex, false); formulaEl.hidden = false; }
        else { formulaEl.textContent = ''; formulaEl.hidden = true; }
      }
    }
    if (bodyEl) {
      const bKey = sum.bodyTex || sum.bodyTh || '';
      if (bKey !== lastBodyKey) {
        lastBodyKey = bKey;
        if (sum.bodyTex) bodyEl.innerHTML = renderOfflineMixedHtml(sum.bodyTex);
        else bodyEl.textContent = sum.bodyTh || '';
      }
    }
    syncMechToggleBtn();

    if (dockStatus) {
      const m = state.activeMode;
      let statusTex = '';
      if (m === 'lever') {
        const s = solveLever(drawSt);
        statusTex = `IMA ${s.ima.toFixed(2)} • $\\eta$ ${s.efficiencyPct.toFixed(0)}%`;
      } else if (m === 'pulley') {
        const s = solvePulley({ subtype: state.pulleyType, count: state.strandCount, loadMassKg: state.pulleyLoadMassKg, pulleyMassKg: state.pulleyMassKg, mu: state.pulleyMuAxle, angleDeg: state.pulleyAngleDeg, g: state.g });
        statusTex = `E ${s.effortN.toFixed(0)} N • $\\eta$ ${s.efficiencyPct.toFixed(0)}%`;
      } else if (m === 'inclined') {
        const s = solveInclinedPlane({ loadMassKg: state.inclineMassKg, inclineDeg: state.inclineDeg, rampLengthM: state.rampLengthM, pullMode: state.inclinePullMode, pullAngleDeg: state.inclinePullAngleDeg, muS: state.inclineMuS, muK: state.inclineMuK, g: state.g });
        statusTex = (!s.selfLocking && Number.isFinite(s.effortMoveN)) ? `E ${s.effortMoveN.toFixed(0)} N • $\\eta$ ${s.efficiencyPct.toFixed(0)}%` : 'ล็อกตัวเชิงกล (ดันไม่ขึ้นด้วยมุมแรงนี้)';
      } else if (m === 'wedge') {
        const s = solveWedge(state);
        statusTex = `IMA ${s.ima.toFixed(2)} • ${s.isSelfLocking ? 'ล็อก' : 'เด้งได้'}`;
      } else if (m === 'wheel') {
        const s = solveWheelAxle(state);
        statusTex = `IMA ${s.ima.toFixed(2)} • $\\eta$ ${s.efficiencyPct.toFixed(0)}%`;
      } else if (m === 'screw') {
        const s = solveScrewJack(state);
        statusTex = `${s.isSelfLocking ? 'ล็อกตัวเอง' : 'ไหลรูด'} • $\\eta$ ${s.efficiencyPct.toFixed(0)}%`;
      } else {
        const c = solveCompoundChain({ loadN: state.sandboxLoadN, stages: state.sandboxStages, outputDisplacementM: state.sandboxDispM, g: state.g });
        statusTex = !c.allConnected ? 'ข้อต่อหลุด' : `IMA ${c.imaTotal.toFixed(1)} • $\\eta$ ${c.efficiencyTotalPct.toFixed(0)}%`;
      }
      dockStatus.innerHTML = renderOfflineMixedHtml(statusTex);
    }

    const progressEl = document.getElementById('smMissionProgress');
    if (progressEl) progressEl.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;

    if (activeMissionId) {
      const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
      const ev = evaluateMission(activeMissionId, drawSt);
      if (m && ev) {
        if (ev.completed) {
          const assisted = isMissionAssisted(LAB_KEY, m.id);
          if (!assisted) {
            completedMissions.add(m.id);
            saveMissions();
          }
          recordMissionComplete(LAB_KEY, m.id, { solvedBySelf: !assisted });
          if (!missionSolvedExplain && m.solveExplanationTh) missionSolvedExplain = m.solveExplanationTh;
        }
        if (progressEl) progressEl.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;
        document.getElementById('smMissionHudTitle').innerHTML = renderOfflineMixedHtml(m.titleTh);
        document.getElementById('smMissionHudGoal').innerHTML = renderOfflineMixedHtml(m.goalTh);
        document.getElementById('smMissionHudHint').innerHTML = renderOfflineMixedHtml(m.hintTh);
        const passCount = ev.checks.filter((c) => c.pass).length;
        document.getElementById('smMissionHudBadge').textContent = `ขั้นตอนย่อย ${passCount}/${ev.checks.length}`;
        const solveBtn = document.getElementById('smMissionSolveBtn');
        if (solveBtn) solveBtn.disabled = !(ev.completed || canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed }));
        const expEl = document.getElementById('smMissionHudExplain');
        if (expEl) {
          expEl.textContent = missionSolvedExplain;
          expEl.hidden = !missionSolvedExplain;
        }
        const ul = document.getElementById('smMissionHudChecks');
        ul.innerHTML = '';
        ev.checks.forEach((c) => {
          const li = document.createElement('li');
          li.className = c.pass ? 'is-pass' : '';
          li.innerHTML = renderOfflineMixedHtml(`${c.pass ? '[ผ่าน] ' : ''}${c.label}`);
          ul.appendChild(li);
        });
        renderMissionsList();
      }
    }
  }

  function renderMissionsList() {
    const host = document.getElementById('smMissionList');
    if (!host) return;
    host.innerHTML = '';
    LAB_MISSIONS.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pl-mission-btn${completedMissions.has(m.id) ? ' is-done' : ''}`;
      const strong = document.createElement('strong');
      strong.innerHTML = renderOfflineMixedHtml(m.titleTh);
      const small = document.createElement('small');
      small.innerHTML = completedMissions.has(m.id) ? 'สำเร็จแล้ว • แตะเพื่อทบทวน' : renderOfflineMixedHtml(m.goalTh);
      btn.append(strong, small);
      btn.addEventListener('click', () => {
        activeMissionId = m.id;
        missionAttempts = 0;
        missionHintViewed = false;
        missionSolvedExplain = '';
        if (missionHud) { missionHud.hidden = false; invalidateMetrics(); }
        setMechBarVisible(false);
        document.getElementById('smMissionHudHint').hidden = true;
        const expEl = document.getElementById('smMissionHudExplain');
        if (expEl) { expEl.textContent = ''; expEl.hidden = true; }
        if (m.startPatch && !completedMissions.has(m.id)) {
          Object.assign(state, structuredClone(m.startPatch));
          syncSandboxSerialized(state);
          syncControlsFromState();
          renderSandboxUI();
          renderLeverLoadsList();
        }
        expandTouchedAdvanced(m.startPatch || {});
        if (m.solvePatch.activeMode) switchMode(m.solvePatch.activeMode, true);
        if (window.innerWidth < 1100) document.getElementById('ggSidebarCloseBtn')?.click();
        updateHudAndReadouts();
      });
      host.appendChild(btn);
    });
  }

  function renderScenariosList() {
    const host = document.getElementById('smScenarioList');
    if (!host) return;
    host.innerHTML = '';
    QUICK_SCENARIOS.forEach((sc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pl-preset-btn';
      const strong = document.createElement('strong');
      strong.innerHTML = renderOfflineMixedHtml(sc.titleTh);
      const small = document.createElement('small');
      small.innerHTML = renderOfflineMixedHtml(sc.descTh);
      btn.append(strong, small);
      btn.addEventListener('click', () => {
        Object.assign(state, structuredClone(sc.patch));
        syncSandboxSerialized(state);
        expandTouchedAdvanced(sc.patch);
        if (sc.patch.activeMode) switchMode(sc.patch.activeMode, false);
        syncControlsFromState(); renderSandboxUI(); renderLeverLoadsList();
        syncSidebarParamGroups(); renderSubViewBar(); renderQuickControls();
        updateHudAndReadouts(); drawCurrent();
        if (window.innerWidth < 1100) document.getElementById('ggSidebarCloseBtn')?.click();
      });
      host.appendChild(btn);
    });
  }

  function switchMode(mode, keepMission = false) {
    goldenUx.closePopover();
    state.activeMode = mode;
    if (!keepMission && mode === 'charts' && state.splitActive) setSplitMode(false);
    syncTopTabs();
    if (panelStage) panelStage.hidden = mode === 'charts';
    if (panelCharts) panelCharts.hidden = mode !== 'charts' && !state.splitActive;

    syncSidebarParamGroups();
    renderSubViewBar();
    renderQuickControls();
    syncMiniChartUi();
    updateHudAndReadouts();
    invalidateMetrics();
    drawCurrent();
  }

  function setSplitMode(active) {
    if (active && window.innerWidth < 1100) { switchMode('charts'); return; }
    const next = Boolean(active) && window.innerWidth >= 1100;
    state.splitActive = next;
    document.body.classList.toggle('pl-split-active', next);
    splitBtn?.setAttribute('aria-pressed', String(next));
    splitBtn?.classList.toggle('is-active', next);
    if (next) {
      if (state.activeMode === 'charts') state.activeMode = 'lever';
      if (panelStage) panelStage.hidden = false;
      if (panelCharts) panelCharts.hidden = false;
      setMechBarVisible(false);
      document.getElementById('ggSidebarCloseBtn')?.click();
    } else if (panelCharts && state.activeMode !== 'charts') {
      panelCharts.hidden = true;
    }
    syncMiniChartUi();
    invalidateMetrics();
    drawCurrent();
  }

  window.matchMedia('(max-width: 1099px)').addEventListener?.('change', (e) => {
    if (e.matches && state.splitActive) setSplitMode(false);
  });

  // Strict On-Demand rAF (Zero-Idle-GPU)
  let rafId = 0;
  let lastTs = 0;

  function stepAnimation(ts) {
    if (!state.playing) { rafId = 0; lastTs = 0; return; }
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const dp = rawDt * SPEEDS[state.speedIdx] * 0.42;

    if (state.activeMode === 'lever') state.progress1 = (state.progress1 + dp) % 1.0;
    else if (state.activeMode === 'pulley') state.progress2 = (state.progress2 + dp) % 1.0;
    else if (state.activeMode === 'inclined' || state.activeMode === 'wedge') state.progress3 = (state.progress3 + dp) % 1.0;
    else if (state.activeMode === 'wheel' || state.activeMode === 'screw') state.progress4 = (state.progress4 + dp) % 1.0;
    else if (state.activeMode === 'sandbox') state.sandboxProgress = (state.sandboxProgress + dp) % 1.0;

    drawCurrent();
    if (!lastHudSyncTs || ts - lastHudSyncTs >= 80) {
      lastHudSyncTs = ts;
      updateHudAndReadouts();
    }
    rafId = requestAnimationFrame(stepAnimation);
  }

  function setPlaying(play) {
    state.playing = Boolean(play);
    playBtn?.classList.toggle('is-playing', state.playing);
    playBtn?.setAttribute('aria-pressed', String(state.playing));
    playBtn?.setAttribute('aria-label', state.playing ? 'หยุดชั่วคราว' : 'เล่นการจำลอง');
    if (state.playing && !rafId) { lastTs = 0; rafId = requestAnimationFrame(stepAnimation); }
    else if (!state.playing && rafId) { cancelAnimationFrame(rafId); rafId = 0; lastTs = 0; }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) { cancelAnimationFrame(rafId); rafId = 0; lastTs = 0; }
    else if (!document.hidden && state.playing && !rafId) rafId = requestAnimationFrame(stepAnimation);
  });

  // Wire top tabs & sidebar tabs
  document.querySelectorAll('[role="tab"][data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.getAttribute('data-mode')));
  });
  document.querySelectorAll('[data-sb-tab]').forEach((btn) => btn.addEventListener('click', () => {
    goldenUx.closePopover();
    const key = btn.getAttribute('data-sb-tab');
    document.querySelectorAll('[data-sb-tab]').forEach((b) => {
      const act = b.getAttribute('data-sb-tab') === key;
      b.classList.toggle('is-active', act); b.setAttribute('aria-selected', String(act));
    });
    document.querySelectorAll('[data-sb-pane]').forEach((p) => { p.hidden = p.getAttribute('data-sb-pane') !== key; });
  }));
  document.querySelectorAll('[data-chart-param]').forEach((btn) => btn.addEventListener('click', () => {
    chartsParamGroup = btn.getAttribute('data-chart-param');
    syncSidebarParamGroups();
    if (state.activeMode === 'charts') renderLiveCharts({ ...state, chartsParamGroup }, isDarkMode());
  }));

  // Wire sliders
  const bindRange = (id, key, onExtra) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      state[key] = Number(el.value);
      recordMissionAttempt();
      syncControlsFromState();
      onExtra?.();
      updateHudAndReadouts();
      drawCurrent();
    });
  };
  bindRange('slFulcrumX', 'fulcrumX'); bindRange('slLoadX', 'loadX'); bindRange('slEffortX', 'effortX');
  bindRange('slLoadMassKg', 'loadMassKg'); bindRange('slEffortAngle', 'effortAngleDeg');
  bindRange('slBeamMassKg', 'beamMassKg'); bindRange('slMuPivot', 'muPivot');
  bindRange('slPulleyCount', 'strandCount'); bindRange('slPulleyAngle', 'pulleyAngleDeg');
  bindRange('slPulleyLoadMass', 'pulleyLoadMassKg'); bindRange('slPulleyMass', 'pulleyMassKg'); bindRange('slPulleyMu', 'pulleyMuAxle');
  bindRange('slInclinePullAngle', 'inclinePullAngleDeg');
  bindRange('slInclineDeg', 'inclineDeg'); bindRange('slRampLen', 'rampLengthM');
  bindRange('slInclineMass', 'inclineMassKg'); bindRange('slInclineMuS', 'inclineMuS'); bindRange('slInclineMuK', 'inclineMuK');
  bindRange('slWedgeLen', 'wedgeLengthM'); bindRange('slWedgeThick', 'wedgeThicknessM');
  bindRange('slWedgeMass', 'wedgeLoadMassKg'); bindRange('slWedgeMuS', 'wedgeMuS'); bindRange('slWedgeMuK', 'wedgeMuK');
  bindRange('slWheelR', 'wheelRadiusM'); bindRange('slAxleR', 'axleRadiusM');
  bindRange('slWheelMass', 'wheelLoadMassKg'); bindRange('slWheelMu', 'wheelMuAxle');
  bindRange('slHandleR', 'handleRadiusM'); bindRange('slPitchMm', 'pitchMm');
  bindRange('slMeanRMm', 'meanRadiusMm'); bindRange('slScrewMass', 'screwLoadMassKg');
  bindRange('slScrewMuS', 'screwMuS'); bindRange('slScrewMuK', 'screwMuK');
  bindRange('slSandboxLoadN', 'sandboxLoadN', () => renderSandboxUI());
  bindRange('slSandboxDispM', 'sandboxDispM', () => renderSandboxUI());

  // Lever presets + multi-load
  document.querySelectorAll('[data-lever-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = LEVER_CLASS_PRESETS[b.getAttribute('data-lever-preset')];
    if (!p) return;
    state.fulcrumX = p.fulcrumX; state.loadX = p.loadX; state.effortX = p.effortX;
    recordMissionAttempt();
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  }));
  document.getElementById('btnAddLeverLoad')?.addEventListener('click', () => {
    if ((state.extraLoads || []).length >= 3) return;
    state.extraLoads.push({ id: `load-${Date.now()}`, massKg: 10, x: 2.0 });
    recordMissionAttempt();
    syncAdvancedBadgesFromState();
    renderLeverLoadsList(); updateHudAndReadouts(); drawCurrent();
  });

  // Pulley 6 subtypes
  document.getElementById('selPulleySubtype')?.addEventListener('change', (e) => {
    state.pulleyType = e.target.value;
    recordMissionAttempt();
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  });

  // Incline 3 pullModes
  document.querySelectorAll('[data-pull-mode]').forEach((b) => b.addEventListener('click', () => {
    state.inclinePullMode = b.getAttribute('data-pull-mode');
    recordMissionAttempt();
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  }));

  // Sandbox preset / add stage / checklist
  document.getElementById('selSandboxPreset')?.addEventListener('change', (e) => {
    const preset = COMPOUND_PRESETS.find((p) => p.id === e.target.value);
    if (!preset) return;
    state.sandboxPresetId = preset.id;
    state.sandboxLoadN = preset.loadN;
    state.sandboxDispM = preset.outputDisplacementM;
    state.sandboxStages = structuredClone(preset.stages);
    recordMissionAttempt();
    syncSandboxSerialized(state); syncControlsFromState(); renderSandboxUI(); updateHudAndReadouts(); drawCurrent();
  });
  document.getElementById('btnAddSandboxStage')?.addEventListener('click', () => {
    if (state.sandboxStages.length >= 4) return;
    state.sandboxStages.push({ id: `st-${Date.now()}`, type: 'pulley', connectedToNext: true, params: createDefaultParams('pulley', state.g) });
    recordMissionAttempt();
    syncSandboxSerialized(state); renderSandboxUI(); updateHudAndReadouts(); drawCurrent();
  });
  document.getElementById('selChecklistMission')?.addEventListener('change', (e) => {
    state.checklistMissionId = e.target.value;
    renderSandboxUI();
  });

  // Reset cameras
  const resetCamBtn = (id, key) => document.getElementById(id)?.addEventListener('click', () => { cams[key] = defaultCams()[key]; drawCurrent(); });
  resetCamBtn('btnResetCam1', 'lever'); resetCamBtn('btnResetCam2', 'pulley');
  resetCamBtn('btnResetCam3', 'inclined'); resetCamBtn('btnResetCam3B', 'wedge');
  resetCamBtn('btnResetCam4', 'wheel'); resetCamBtn('btnResetCam4B', 'screw');
  resetCamBtn('btnResetCamSB', 'sandbox');

  // View mode & FBD
  document.querySelectorAll('[data-view-mode]').forEach((b) => b.addEventListener('click', () => {
    if (b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    state.viewMode = b.getAttribute('data-view-mode');
    if (state.viewMode === 'compare') { miniCollapsed = true; setMechBarVisible(false); }
    syncViewModeUi(); syncMiniChartUi(); drawCurrent();
  }));
  const toggleFbd = (val) => { state.showFBD = Boolean(val); syncViewModeUi(); drawCurrent(); };
  fbdBtn?.addEventListener('click', () => toggleFbd(!state.showFBD));
  ['chkShowFbd', 'popShowFbd'].forEach((id) => document.getElementById(id)?.addEventListener('change', (e) => toggleFbd(e.target.checked)));

  // Layers
  const bindLayerPair = (a, b, key) => {
    [a, b].forEach((id) => document.getElementById(id)?.addEventListener('change', (e) => {
      state.layers[key] = e.target.checked;
      syncControlsFromState(); drawCurrent();
    }));
  };
  bindLayerPair('chkShowVel', 'popShowVel', 'showVelocityVec');
  bindLayerPair('chkShowForce', 'popShowForce', 'showForceVec');
  bindLayerPair('chkShowSecondary', 'popShowSecondary', 'showSecondaryLabels');
  ['chkShowMechBar', 'popShowMechBar'].forEach((id) => document.getElementById(id)?.addEventListener('change', (e) => setMechBarVisible(e.target.checked)));
  document.getElementById('smMechCloseBtn')?.addEventListener('click', () => setMechBarVisible(false));
  mechToggleBtn?.addEventListener('click', () => setMechBarVisible(!state.layers.showMechBar || (window.innerWidth < 1100 && !mechBar?.classList.contains('is-user-shown'))));

  // Dock controls
  playBtn?.addEventListener('click', () => {
    if (!state.playing) recordSimInteract(LAB_KEY, 'run');
    setPlaying(!state.playing);
  });
  speedBtn?.addEventListener('click', () => { state.speedIdx = (state.speedIdx + 1) % SPEEDS.length; syncControlsFromState(); });
  document.getElementById('smResetBtn')?.addEventListener('click', () => {
    setPlaying(false);
    clearMissionAssisted(LAB_KEY);
    Object.assign(state, structuredClone(DEFAULT_STATE), {
      activeMode: state.activeMode,
      leverSub: state.leverSub,
      pulleySub: state.pulleySub,
      sandboxSub: state.sandboxSub,
      viewMode: state.viewMode,
      showFBD: state.showFBD,
      g: state.g
    });
    syncSandboxSerialized(state); syncControlsFromState(); renderSandboxUI(); renderLeverLoadsList();
    renderQuickControls(); updateHudAndReadouts(); drawCurrent();
  });
  quickToggleBtn?.addEventListener('click', () => { quickBarOpen = !quickBarOpen; renderQuickControls(); drawCurrent(); });
  splitBtn?.addEventListener('click', () => setSplitMode(!state.splitActive));
  miniCollapseBtn?.addEventListener('click', () => { miniCollapsed = !miniCollapsed; syncMiniChartUi(); drawCurrent(); });
  document.querySelectorAll('.pl-mini-tab').forEach((t) => t.addEventListener('click', () => { miniView = t.getAttribute('data-mini-view'); syncMiniChartUi(); drawCurrent(); }));

  // Display popover & guide dialog
  const setDisplayPopOpen = (open) => {
    if (!displayPop) return;
    displayPop.hidden = !open;
    displayBtn?.setAttribute('aria-expanded', String(open));
  };
  displayBtn?.addEventListener('click', () => setDisplayPopOpen(Boolean(displayPop?.hidden)));
  document.getElementById('smDisplayCloseBtn')?.addEventListener('click', () => setDisplayPopOpen(false));
  document.addEventListener('pointerdown', (e) => {
    if (displayPop && !displayPop.hidden && !displayPop.contains(e.target) && !displayBtn?.contains(e.target)) {
      setDisplayPopOpen(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (displayPop && !displayPop.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setDisplayPopOpen(false);
      } else if (state.splitActive) {
        setSplitMode(false);
      }
    }
  }, true);
  document.getElementById('openGuideBtn')?.addEventListener('click', () => document.getElementById('guideDialog')?.showModal());
  document.getElementById('closeGuideBtn')?.addEventListener('click', () => document.getElementById('guideDialog')?.close());
  document.getElementById('smTipCloseBtn')?.addEventListener('click', () => { if (tipEl) tipEl.hidden = true; try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ } });

  // Mission HUD actions
  document.getElementById('smMissionHudCloseBtn')?.addEventListener('click', () => { activeMissionId = null; if (missionHud) missionHud.hidden = true; invalidateMetrics(); drawCurrent(); });
  document.getElementById('smMissionHintBtn')?.addEventListener('click', () => {
    const h = document.getElementById('smMissionHudHint');
    if (h) h.hidden = !h.hidden;
    missionHintViewed = true;
    const solveBtn = document.getElementById('smMissionSolveBtn');
    if (solveBtn) solveBtn.disabled = !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed });
  });
  document.getElementById('smMissionSolveBtn')?.addEventListener('click', () => {
    const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
    if (!m || !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed })) return;
    markMissionAssisted(LAB_KEY, m.id);
    Object.assign(state, structuredClone(m.solvePatch));
    syncSandboxSerialized(state);
    expandTouchedAdvanced(m.solvePatch);
    missionSolvedExplain = m.solveExplanationTh || '';
    if (m.solvePatch.activeMode) switchMode(m.solvePatch.activeMode, true);
    syncControlsFromState(); renderSandboxUI(); renderLeverLoadsList();
    renderQuickControls(); updateHudAndReadouts(); drawCurrent();
  });

  // Theme toggle
  document.getElementById('ggColorModeBtn')?.addEventListener('click', () => {
    toggleColorMode?.(); syncThemeMeta(); drawCurrent();
  });

  // Orbit drag & scroll-wheel zoom on 3D canvas (pane-scoped in Compare mode)
  let dragStart = null;
  canvas?.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    if (state.viewMode === 'diagram' || !last3dPaneRect || !inRect(px, py, last3dPaneRect)) return;
    if (sharedShell && !sharedShell.isTouchOrbitAllowed()) return;
    dragMode = 'orbit';
    dragStart = { x: e.clientX, y: e.clientY, yaw: currentCam().yawDeg, pitch: currentCam().pitchDeg };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas?.addEventListener('pointermove', (e) => {
    if (dragMode !== 'orbit' || !dragStart) return;
    const cam = currentCam();
    cam.yawDeg = dragStart.yaw - (e.clientX - dragStart.x) * 0.42;
    cam.pitchDeg = Math.max(6, Math.min(72, dragStart.pitch + (e.clientY - dragStart.y) * 0.30));
    drawCurrent();
  });
  const endDrag = () => { dragMode = null; dragStart = null; };
  canvas?.addEventListener('pointerup', endDrag);
  canvas?.addEventListener('pointercancel', endDrag);
  canvas?.addEventListener('wheel', (e) => {
    if (!canvas || !last3dPaneRect || (sharedShell && !sharedShell.isTouchOrbitAllowed())) return;
    const r = canvas.getBoundingClientRect();
    if (!inRect(e.clientX - r.left, e.clientY - r.top, last3dPaneRect)) return;
    e.preventDefault();
    const cam = currentCam();
    cam.zoom = Math.max(0.6, Math.min(2.0, (cam.zoom || 1.0) * (e.deltaY > 0 ? 0.92 : 1.08)));
    drawCurrent();
  }, { passive: false });

  // Shared Physics Lab Controls (Quiz Bridge + 2× Clean White PNG Export + g switch + Fullscreen + touch orbit pill)
  sharedShell = attachSharedLabControls({
    labSlug: 'simple-machines',
    standaloneUrl: 'https://golftaweerak.github.io/simple-machines/',
    state,
    bridgeSchema: SM_BRIDGE_SCHEMA,
    isEmbed,
    ids: {
      exportPngBtn: 'btnExportDiagramPng',
      copyQuizBtn: 'btnCopyQuizLink',
      embedOpenBtn: 'smEmbedOpenBtn',
      touchOrbitBtn: 'smTouchOrbitBtn',
      fullscreenBtn: 'ggFullscreenBtn'
    },
    getActiveSubView: () => getActiveParamSubview(state),
    renderDiagram2D: (expCtx, rect, st, opts) => renderModeDiagram2D(expCtx, rect, buildLeverState(st), opts),
    setPlaying,
    syncViewModeUi,
    syncGravityUi,
    syncTouchPolicy,
    updateHud: updateHudAndReadouts,
    drawCurrent,
    invalidateMetrics,
    dispose3D: disposeSimpleMachinesLab3D
  });

  // Resize observer (skip redundant initial callback so startup only draws once)
  let lastRoW = 0;
  let lastRoH = 0;
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
    const r = entries[0]?.contentRect;
    const w = Math.round(r?.width || 0);
    const h = Math.round(r?.height || 0);
    if (w === lastRoW && h === lastRoH) return;
    const first = lastRoW === 0 && lastRoH === 0;
    lastRoW = w;
    lastRoH = h;
    if (first) return;
    invalidateMetrics();
    drawCurrent();
  }) : null;
  if (ro && panelStage) ro.observe(panelStage);
  window.addEventListener('beforeunload', () => disposeSimpleMachinesLab3D());

  // Offline PWA SW
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // First-time onboarding tip
  try {
    if (tipEl && !isEmbed && !localStorage.getItem(TIP_KEY)) {
      tipEl.hidden = false;
      setTimeout(() => { if (tipEl) tipEl.hidden = true; }, 6500);
    }
  } catch { /* ignore */ }

  // Initial render
  renderOfflineStaticMath(document);
  syncTopTabs();
  syncGravityUi();
  syncControlsFromState();
  renderSandboxUI();
  renderLeverLoadsList();
  renderMissionsList();
  renderScenariosList();
  syncSidebarParamGroups();
  renderSubViewBar();
  syncViewModeUi();
  syncMiniChartUi();
  setMechBarVisible(state.layers.showMechBar);
  updateHudAndReadouts();
  drawCurrent();
  sharedShell.notifyReady(getActiveParamSubview(state));
  document.fonts?.ready?.then(() => drawCurrent()).catch(() => {});
  window.addEventListener('gg-fonts-ready', () => drawCurrent(), { once: true });
}
