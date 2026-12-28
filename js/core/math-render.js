/**
 * Thin Simple Machines adapter over shared GGieSimulations/share/math-core.js
 * Offline textbook HTML math & Canvas math typography (lining numerals + SI Unit Guard).
 */

import {
  renderOfflineTexToHtml as sharedTexToHtml,
  renderOfflineMixedHtml as sharedMixedHtml,
  renderOfflineStaticMath as sharedStaticMath,
  createCanvasMathTokenizer,
  makeCanvasMathOpts as sharedMakeCanvasMathOpts,
  getMathTokenFont,
  measureMathTokens,
  drawMathTokens
} from '../../share/math-core.js?v=10';

export {
  escapeHtml,
  parseMathSegments,
  isKaTeXReady,
  plainFallbackFromTex,
  texToHtml,
  renderMixedHtml,
  renderStaticMath,
  getMathTokenFont,
  measureMathTokens,
  drawMathTokens
} from '../../share/math-core.js?v=10';

export const getSmMathFont = getMathTokenFont;
export const measureSmMathTokens = measureMathTokens;
export const drawSmMathTokens = drawMathTokens;

const SUB_MAP = {
  W_in: ['W', 'in'], Win: ['W', 'in'],
  W_out: ['W', 'out'], Wout: ['W', 'out'],
  W_loss: ['W', 'loss'], Wloss: ['W', 'loss'],
  W_beam: ['W', 'beam'], Wbeam: ['W', 'beam'],
  W_p: ['W', 'p'],
  F_E: ['F', 'E'], FE: ['F', 'E'],
  F_W: ['F', 'W'], FW: ['F', 'W'],
  s_E: ['s', 'E'], sE: ['s', 'E'],
  s_W: ['s', 'W'], sW: ['s', 'W'],
  d_E: ['d', 'E'], dE: ['d', 'E'],
  d_W: ['d', 'W'], dW: ['d', 'W'],
  r_m: ['r', 'm'], rm: ['r', 'm'],
  m_p: ['m', 'p'], m_beam: ['m', 'beam'],
  f_s: ['f', 's'], fs: ['f', 's'],
  f_k: ['f', 'k'], fk: ['f', 'k'],
  mu_s: ['μ', 's'], μs: ['μ', 's'],
  mu_k: ['μ', 'k'], μk: ['μ', 'k'],
  T_1: ['T', '1'], T1: ['T', '1'],
  T_2: ['T', '2'], T2: ['T', '2'],
  T_3: ['T', '3'], T3: ['T', '3'],
  T_4: ['T', '4'], T4: ['T', '4'],
  R_x: ['R', 'x'], R_y: ['R', 'y'],
  E_start: ['E', 'start'], E_move: ['E', 'move'],
  N_face: ['N', 'face'],
  phi_s: ['φ', 's'], φs: ['φ', 's'],
  phi_k: ['φ', 'k'], φk: ['φ', 'k'],
  tau_ccw: ['τ', 'ccw'], tau_cw: ['τ', 'cw'],
  θ_c: ['θ', 'c'], L_s: ['L', 's']
};

export const tokenizeCanvasMath = createCanvasMathTokenizer({ subMap: SUB_MAP });

export function renderOfflineTexToHtml(tex, displayMode = false) {
  return sharedTexToHtml(tex, displayMode, { classPrefix: 'gg' });
}

export function renderOfflineMixedHtml(text) {
  return sharedMixedHtml(text, { classPrefix: 'gg' });
}

export function renderOfflineStaticMath(root) {
  return sharedStaticMath(root, { classPrefix: 'gg' });
}

export function makeCanvasMathOpts(extra = {}) {
  return sharedMakeCanvasMathOpts(tokenizeCanvasMath, extra);
}
