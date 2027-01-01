importScripts('./share/sw-core.js');

const CACHE_PREFIX = 'simple-machines-';
const CACHE_NAME = 'simple-machines-v45';

self.GGieSwCore.initLabServiceWorker({
  cachePrefix: CACHE_PREFIX,
  cacheName: CACHE_NAME,
  shareBase: './share/',
  labUrls: [
    './',
    './index.html',
    './manifest.webmanifest',
    './styles/main.css',
    './assets/icon.svg',
    './js/core/math-render.js',
    './js/core/physics-lever.js',
    './js/core/physics-pulley.js',
    './js/core/physics-incline-wedge.js',
    './js/core/physics-wheel-screw.js',
    './js/core/physics-compound.js',
    './js/core/scenarios.js',
    './js/core/missions.js',
    './js/render/pbr-lab-engine.js',
    './js/render/mode1-lever.js',
    './js/render/mode2-pulley.js',
    './js/render/mode3-incline-wedge.js',
    './js/render/mode4-wheel-screw.js',
    './js/render/mode5-sandbox.js',
    './js/render/diagram-2d.js',
    './js/render/mini-chart.js',
    './js/render/charts.js',
    './js/app.js'
  ]
});
