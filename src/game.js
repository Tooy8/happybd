/* =========================================================
   生日小世界 · 单文件游戏引擎
   ---------------------------------------------------------
   想改台词/礼物：编辑根目录的 config.json，然后运行
       python3 tools/build.py
   生成的 index.html 就可以直接双击打开。
   ========================================================= */
(() => {
'use strict';

/* ---------------- 基础工具 ---------------- */
const W = 640, H = 360;                 // 游戏内部逻辑分辨率
const $ = (s, r = document) => r.querySelector(s);
const cv = $('#world'), ctx = cv.getContext('2d');
const stage = cv.parentElement;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wait = ms => new Promise(r => setTimeout(r, ms));
const now = () => performance.now() / 1000;
const store = {
  get(k, d) { try { const v = localStorage.getItem('hb_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('hb_' + k, JSON.stringify(v)); } catch (e) {} }
};
const C = (typeof CONFIG !== 'undefined' && CONFIG) ? CONFIG : {};
const D = C.dialogues || {};
const line = t => ({ who: 'boy', text: t });
const toLine = l => (typeof l === 'string' ? { who: 'boy', text: l } : { who: l.who || 'boy', text: l.text || '' });

/* ---------------- 素材 ---------------- */
const imgs = {};
let assetsReady = false;
function loadAssets() {
  const keys = Object.keys(typeof ASSETS !== 'undefined' ? ASSETS : {});
  return Promise.all(keys.map(k => new Promise(res => {
    const im = new Image();
    im.onload = im.onerror = () => { imgs[k] = im; res(); };
    im.src = ASSETS[k];
  }))).then(() => { assetsReady = true; });
}

/* 素材是 4 倍放大保存的像素图，所以基础缩放是 0.25 */
function spr(name, x, y, s = 1, opt = {}) {
  const im = imgs[name];
  if (!im || !im.width) return;
  const w = im.width * 0.25 * s, h = im.height * 0.25 * s;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (opt.flip) ctx.scale(-1, 1);
  if (opt.alpha != null) ctx.globalAlpha = opt.alpha;
  ctx.drawImage(im, -w / 2, -h, w, h);
  ctx.restore();
}
const spriteSize = (name, s = 1) => {
  const im = imgs[name];
  return im && im.width ? { w: im.width * 0.25 * s, h: im.height * 0.25 * s } : { w: 40, h: 60 };
};

/* ---------------- 音效（网页内合成，无需音乐文件） ---------------- */
const Sound = {
  on: false, ac: null, timer: null, step: 0, master: null,
  bpm: 88,
  // 《生日快乐》主旋律：MIDI 音高 + 时值（单位：八分音符）
  song: [
    [67, 1], [67, 1], [69, 2], [67, 2], [72, 2], [71, 4],
    [67, 1], [67, 1], [69, 2], [67, 2], [74, 2], [72, 4],
    [67, 1], [67, 1], [79, 2], [76, 2], [72, 2], [71, 2], [69, 2],
    [77, 1], [77, 1], [76, 2], [72, 2], [74, 2], [72, 4],
    [0, 2]
  ],
  init() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ac.destination);
    }
    if (this.ac.state === 'suspended') this.ac.resume();
    return true;
  },
  note(f, t, dur, vol, type) {
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type || 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },
  get eighth() { return 60 / this.bpm / 2; },
  build() {
    if (this.steps) return this.steps;
    const steps = [];
    for (const [midi, dur] of this.song) {
      steps.push({ midi, dur });
      for (let i = 1; i < dur; i++) steps.push(null);
    }
    return (this.steps = steps);
  },
  tick() {
    if (!this.ac || !this.on) return;
    const steps = this.build();
    const cur = steps[this.step % steps.length];
    const t = this.ac.currentTime + 0.04;
    if (cur && cur.midi) {
      const f = 440 * Math.pow(2, (cur.midi - 69) / 12);
      const len = cur.dur * this.eighth;
      // 八音盒：主音 + 高八度泛音，轻轻响着就好
      this.note(f, t, Math.max(0.55, len * 1.35), 0.2, 'triangle');
      this.note(f * 2, t, Math.max(0.35, len * 0.9), 0.045, 'sine');
    }
    this.step++;
  },
  start() {
    if (!this.init()) return;
    this.on = true;
    this.step = 0;
    this.tick();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.on && this.tick(), this.eighth * 1000);
  },
  stop() { this.on = false; clearInterval(this.timer); },
  toggle() { this.on ? this.stop() : this.start(); return this.on; }
};
function chime() {
  if (!Sound.on || !Sound.ac) return;
  const t = Sound.ac.currentTime;
  [523, 659, 784, 1046].forEach((f, i) => Sound.note(f, t + i * 0.07, 0.5, 0.18, 'sine'));
}

/* ---------------- 场景数据 ---------------- */
const SCENES = {
  living: {
    kicker: 'OUR LITTLE HOME',
    title: '有你在，就是好天气',
    hint: '拖动摇杆，去找那个等你的人',
    wall: ['#eee2c9', '#e4d3b4'], floor: ['#dcb789', '#d3ab79'],
    bounds: { x0: 26, x1: 614, y0: 168, y1: 346 },
    npc: { x: 250, y: 250 },
    start: { x: 330, y: 316 },
    decals: [{ n: 'rug', x: 300, y: 310, s: 1.75 }],
    items: [
      { n: 'shelf', x: 108, y: 96, s: 0.9 },
      { n: 'window', x: 258, y: 88, s: 0.95 },
      { n: 'desk', x: 336, y: 152, s: 1 },
      { n: 'tv', x: 512, y: 152, s: 0.95 },
      { n: 'plant', x: 58, y: 312, s: 1.1 },
      { n: 'small-plant', x: 588, y: 240, s: 1.1 },
      { n: 'flowers', x: 596, y: 316, s: 1 }
    ],
    solids: [
      { x: 276, y: 128, w: 120, h: 26 },
      { x: 470, y: 130, w: 84, h: 22 }
    ],
    exits: [
      { to: 'bedroom', x: 600, y: 150, w: 40, h: 200, label: '去卧室', icon: '→' }
    ]
  },
  bedroom: {
    kicker: 'GOOD NIGHT ROOM',
    title: '把晚安，说给你听',
    hint: '床边可以一起躺下，先牵住我的手',
    wall: ['#efe4d2', '#e4d6c0'], floor: ['#d9b489', '#cfa97d'],
    bounds: { x0: 26, x1: 614, y0: 150, y1: 346 },
    npc: { x: 330, y: 292 },
    start: { x: 340, y: 332 },
    decals: [{ n: 'rug', x: 386, y: 330, s: 1.35 }],
    items: [
      { n: 'bed', x: 152, y: 262, s: 1.25 },
      { n: 'bear', x: 108, y: 266, s: 0.55 },
      { n: 'nightstand', x: 278, y: 252, s: 1 },
      { n: 'record', x: 282, y: 246, s: 0.5 },
      { n: 'wardrobe', x: 560, y: 252, s: 1 },
      { n: 'window', x: 424, y: 88, s: 0.95 },
      { n: 'lamp', x: 492, y: 300, s: 1.1 },
      { n: 'small-plant', x: 606, y: 332, s: 1.1 }
    ],
    solids: [
      { x: 48, y: 224, w: 210, h: 40 },
      { x: 252, y: 228, w: 54, h: 26 },
      { x: 526, y: 202, w: 70, h: 52 }
    ],
    exits: [
      { to: 'living', x: 0, y: 180, w: 38, h: 170, label: '回客厅', icon: '←' },
      { to: 'garden', x: 602, y: 150, w: 38, h: 200, label: '去花园', icon: '→' }
    ]
  },
  garden: {
    outdoor: true,
    kicker: 'THE STARLIGHT GARDEN',
    title: '今晚的星星，分你一半',
    hint: '走到树下，可以一起许个愿',
    sky: ['#2f3b52', '#5d5a75', '#8f7f86'],
    floor: ['#6d7b52', '#63714a'],
    bounds: { x0: 26, x1: 614, y0: 190, y1: 348 },
    npc: { x: 300, y: 316 },
    start: { x: 250, y: 338 },
    decals: [],
    items: [
      { n: 'fence', x: 120, y: 208, s: 1.15 },
      { n: 'fence', x: 330, y: 208, s: 1.15 },
      { n: 'fence', x: 540, y: 208, s: 1.15 },
      { n: 'tree', x: 92, y: 282, s: 1.55 },
      { n: 'tree', x: 578, y: 268, s: 1.1 },
      { n: 'lamp', x: 214, y: 322, s: 1.3 },
      { n: 'lamp', x: 486, y: 322, s: 1.3 },
      { n: 'flowers', x: 262, y: 336, s: 1.15 },
      { n: 'small-plant', x: 540, y: 340, s: 1.15 }
    ],
    solids: [
      { x: 46, y: 254, w: 92, h: 26 },
      { x: 550, y: 244, w: 58, h: 22 }
    ],
    exits: [
      { to: 'bedroom', x: 0, y: 210, w: 38, h: 150, label: '回卧室', icon: '←' }
    ]
  }
};

/* ---------------- 游戏状态 ---------------- */
const G = {
  scene: 'living',
  player: { x: 330, y: 316, dir: 'down', moving: false, bob: 0, phase: 0, walk: 0, stepIdx: 0 },
  holding: false,
  busy: false,
  started: false,
  gifts: {},
  sleep: 0,
  starT: 0,
  lastHint: 0
};

const gifts = (Array.isArray(C.gifts) ? C.gifts : []).map(g => ({
  id: g.id || Math.random().toString(36).slice(2),
  scene: g.scene || 'living',
  x: g.x || 320,
  y: g.y || 320,
  name: g.name || '小小惊喜',
  message: g.message || '这里藏着一份为你准备的礼物。',
  image: g.image || null
}));
const giftsInScene = () => gifts.filter(g => g.scene === G.scene);
const collectedCount = () => gifts.filter(g => G.gifts[g.id]).length;

let photoData = store.get('photo', null);

/* ---------------- 对话 ---------------- */
let talk = null;
let talkTimer = 0;

const talkEl = document.createElement('div');
talkEl.className = 'talk';
talkEl.innerHTML = '<div class="talk-portrait"><img alt=""></div>' +
  '<div class="talk-body"><span class="talk-name"></span><p class="talk-text"></p></div>' +
  '<span class="talk-next">▸ 点这里继续</span>';
stage.appendChild(talkEl);

const nightEl = document.createElement('div');
nightEl.className = 'night';
nightEl.innerHTML = '<div class="night-inner"><span class="night-star">✦</span><p class="night-text"></p></div>';
stage.appendChild(nightEl);

function portrait(who) {
  if (who === 'her') return photoData || (ASSETS && ASSETS['girl-front']) || '';
  return (ASSETS && ASSETS['boy-front']) || '';
}

function say(lines) {
  if (typeof lines === 'string') lines = [line(lines)];
  if (!lines || !lines.length) return Promise.resolve();
  return new Promise(resolve => {
    talk = {
      lines: lines.map(l => typeof l === 'string' ? { who: 'boy', text: l } : l),
      i: 0, shown: 0, resolve
    };
    talkEl.classList.add('on');
    showLine();
  });
}

function showLine() {
  const l = talk.lines[talk.i];
  talk.shown = 0;
  talkEl.querySelector('.talk-name').textContent = l.who === 'her' ? (C.playerName || '你') : (C.npcName || '我');
  talkEl.querySelector('.talk-text').textContent = '';
  const img = talkEl.querySelector('.talk-portrait img');
  img.src = portrait(l.who);
  img.classList.toggle('photo', l.who === 'her' && !!photoData);
  talkEl.classList.remove('done');
}

function advanceTalk() {
  if (!talk) return;
  const l = talk.lines[talk.i];
  if (talk.shown < l.text.length) { talk.shown = l.text.length; talkEl.querySelector('.talk-text').textContent = l.text; talkEl.classList.add('done'); return; }
  talk.i++;
  if (talk.i >= talk.lines.length) {
    const r = talk.resolve;
    talk = null;
    talkEl.classList.remove('on');
    r();
  } else {
    showLine();
  }
}
talkEl.addEventListener('click', advanceTalk);

/* ---------------- 弹窗 / 提示 ---------------- */
const modalEl = $('#modal'), modalArt = $('#modal-art'), modalTitle = $('#modal-title'),
  modalText = $('#modal-text'), modalActions = $('#modal-actions'), modalKicker = $('#modal-kicker');
let modalResolve = null;

function openModal(opt = {}) {
  return new Promise(resolve => {
    modalResolve = resolve;
    modalKicker.textContent = opt.kicker || 'A LITTLE SURPRISE';
    modalArt.innerHTML = opt.art || '';
    modalTitle.textContent = opt.title || '';
    modalText.textContent = opt.text || '';
    modalActions.innerHTML = '';
    (opt.actions || [{ label: '好', primary: true }]).forEach((a, i) => {
      const b = document.createElement('button');
      b.textContent = a.label;
      if (i === 0) b.className = 'primary-action';
      b.onclick = () => { closeModal(); a.onClick && a.onClick(); };
      modalActions.appendChild(b);
    });
    modalEl.hidden = false;
    requestAnimationFrame(() => modalEl.classList.add('on'));
  });
}
function closeModal() {
  modalEl.classList.remove('on');
  modalEl.hidden = true;
  const r = modalResolve; modalResolve = null;
  r && r();
}
$('#close-modal').onclick = closeModal;
modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------------- 礼物盒绘制 ---------------- */
function drawGift(g, t) {
  const bob = Math.sin(t * 2.2 + g.x * 0.05) * 1.6;
  const x = Math.round(g.x), y = Math.round(g.y + bob);
  ctx.fillStyle = 'rgba(60,42,24,.18)';
  ctx.beginPath(); ctx.ellipse(x, g.y + 1, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  // 盒身
  ctx.fillStyle = '#f6ecd8'; ctx.fillRect(x - 13, y - 17, 26, 17);
  ctx.fillStyle = '#e6d7bd'; ctx.fillRect(x + 4, y - 17, 9, 17);
  // 缎带
  ctx.fillStyle = '#c97a6f'; ctx.fillRect(x - 3, y - 17, 6, 17);
  // 盒盖
  ctx.fillStyle = '#fbf3e3'; ctx.fillRect(x - 15, y - 23, 30, 7);
  ctx.fillStyle = '#d98a7e'; ctx.fillRect(x - 3, y - 23, 6, 7);
  // 蝴蝶结
  ctx.fillStyle = '#cf7d72';
  ctx.fillRect(x - 7, y - 27, 5, 4); ctx.fillRect(x + 2, y - 27, 5, 4);
  ctx.fillRect(x - 1, y - 26, 2, 3);
  // 闪光
  const sp = (Math.sin(t * 3 + g.x) + 1) / 2;
  if (sp > 0.72) {
    ctx.fillStyle = 'rgba(255,250,226,' + (sp - 0.7).toFixed(2) + ')';
    ctx.fillRect(x + 17, y - 30, 2, 8); ctx.fillRect(x + 14, y - 27, 8, 2);
  }
}
function drawOpenGift(g, t) {
  const x = Math.round(g.x), y = Math.round(g.y);
  ctx.fillStyle = 'rgba(60,42,24,.14)';
  ctx.beginPath(); ctx.ellipse(x, y + 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8dcc6'; ctx.fillRect(x - 13, y - 11, 26, 11);
  ctx.fillStyle = '#d7c8ad'; ctx.fillRect(x - 13, y - 12, 5, 12);
  ctx.fillStyle = '#cf7d72'; ctx.fillRect(x - 2, y - 11, 4, 11);
  const bob = Math.sin(t * 2) * 3;
  heart(x, y - 30 + bob, 4, 'rgba(214,130,124,.85)');
}

/* ---------------- 粒子 ---------------- */
const parts = [];
function spawnHearts(x, y, n = 6) {
  for (let i = 0; i < n; i++) parts.push({ t: 'heart', x: x + (Math.random() - 0.5) * 26, y: y - 10, vx: (Math.random() - 0.5) * 12, vy: -18 - Math.random() * 16, life: 1.2 + Math.random() * 0.8, age: 0, s: 2 + Math.random() * 2 });
}
function spawnSparkle(x, y, n = 5) {
  for (let i = 0; i < n; i++) parts.push({ t: 'spark', x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 26, vx: 0, vy: -8, life: 0.8 + Math.random(), age: 0, s: 1 + Math.random() * 1.5 });
}
function spawnDust(x, y, n = 2) {
  for (let i = 0; i < n; i++) parts.push({
    t: 'dust', x: x + (Math.random() - 0.5) * 10, y: y - 1,
    vx: (Math.random() - 0.5) * 12, vy: -6 - Math.random() * 6,
    life: 0.35 + Math.random() * 0.25, age: 0, s: 1 + Math.random()
  });
}
function heart(x, y, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - s, y - s * 0.5, s * 2, s);
  ctx.fillRect(x - s * 1.5, y - s * 1.3, s, s);
  ctx.fillRect(x + s * 0.5, y - s * 1.3, s, s);
  ctx.fillRect(x - s * 0.5, y - s * 0.1, s, s * 1.2);
}

/* 像素礼盒占位图（没有放礼物照片时显示） */
let giftArtCache = null;
function giftImage() {
  if (giftArtCache) return giftArtCache;
  const c = document.createElement('canvas');
  c.width = 160; c.height = 148;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  // 柔光
  const glow = g.createRadialGradient(80, 80, 10, 80, 80, 74);
  glow.addColorStop(0, 'rgba(255,236,190,.55)');
  glow.addColorStop(1, 'rgba(255,236,190,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 160, 148);
  // 影子
  g.fillStyle = 'rgba(90,64,40,.16)';
  g.beginPath(); g.ellipse(80, 130, 40, 10, 0, 0, Math.PI * 2); g.fill();
  // 盒身
  g.fillStyle = '#f8efdb'; g.fillRect(32, 74, 96, 52);
  g.fillStyle = '#e8d8bd'; g.fillRect(104, 74, 24, 52);
  g.fillStyle = '#cf7d72'; g.fillRect(70, 74, 20, 52);
  // 盒盖
  g.fillStyle = '#fdf6e7'; g.fillRect(24, 60, 112, 18);
  g.fillStyle = '#dfa094'; g.fillRect(70, 60, 20, 18);
  // 缎带蝴蝶结
  g.fillStyle = '#d58277';
  g.fillRect(52, 48, 24, 10); g.fillRect(84, 48, 24, 10);
  g.fillRect(76, 54, 8, 9);
  g.fillStyle = '#c4736a';
  g.fillRect(58, 50, 6, 4); g.fillRect(96, 50, 6, 4);
  // 一点高光 & 星星
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.fillRect(36, 78, 4, 4); g.fillRect(96, 92, 3, 3);
  g.fillStyle = '#fff6cf';
  g.fillRect(20, 34, 4, 12); g.fillRect(16, 38, 12, 4);
  g.fillRect(132, 96, 4, 12); g.fillRect(128, 100, 12, 4);
  giftArtCache = c.toDataURL();
  return giftArtCache;
}

/* ---------------- 场景绘制 ---------------- */
function drawRoom(sc, t) {
  if (sc.outdoor) {
    const g = ctx.createLinearGradient(0, 0, 0, 210);
    g.addColorStop(0, sc.sky[0]); g.addColorStop(0.62, sc.sky[1]); g.addColorStop(1, sc.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 212);
    // 星星
    for (let i = 0; i < 46; i++) {
      const sx = (i * 137.5) % W, sy = (i * 71.3) % 150;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.1 + i));
      ctx.fillStyle = 'rgba(255,246,212,' + (tw * 0.8).toFixed(2) + ')';
      const size = i % 7 === 0 ? 2 : 1;
      ctx.fillRect(sx, sy, size, size);
    }
    // 月亮
    const halo = ctx.createRadialGradient(548, 52, 6, 548, 52, 42);
    halo.addColorStop(0, 'rgba(255,246,214,.35)');
    halo.addColorStop(1, 'rgba(255,246,214,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(548, 52, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,214,.9)';
    ctx.beginPath(); ctx.arc(548, 52, 17, 0, Math.PI * 2); ctx.fill();
    // 草地
    const fg = ctx.createLinearGradient(0, 150, 0, H);
    fg.addColorStop(0, sc.floor[0]); fg.addColorStop(1, '#4f5c3b');
    ctx.fillStyle = fg; ctx.fillRect(0, 150, W, H - 150);
    // 石板小径
    ctx.fillStyle = 'rgba(206,193,164,.16)';
    for (let i = 0; i < 9; i++) {
      const yy = 176 + i * 21;
      const xx = 296 + Math.sin(i * 0.9) * 18;
      ctx.beginPath(); ctx.ellipse(xx, yy, 16 - i * 0.4, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 草叶
    ctx.strokeStyle = 'rgba(255,255,255,.06)';
    for (let i = 0; i < 90; i++) {
      const gx = (i * 53) % W, gy = 160 + ((i * 37) % 190);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 1.5, gy - 4); ctx.stroke();
    }
    return;
  }
  // 墙面
  const wg = ctx.createLinearGradient(0, 0, 0, 92);
  wg.addColorStop(0, sc.wall[0]); wg.addColorStop(1, sc.wall[1]);
  ctx.fillStyle = wg; ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = 'rgba(255,255,255,.20)';
  for (let y = 16; y < 80; y += 20) {
    for (let x = 18 + (y % 40 ? 14 : 0); x < W; x += 30) ctx.fillRect(x, y, 2, 2);
  }
  // 踢脚线
  ctx.fillStyle = '#b98f60'; ctx.fillRect(0, 84, W, 8);
  ctx.fillStyle = '#cba274'; ctx.fillRect(0, 84, W, 3);
  // 地板
  const fg = ctx.createLinearGradient(0, 92, 0, H);
  fg.addColorStop(0, sc.floor[0]); fg.addColorStop(1, sc.floor[1]);
  ctx.fillStyle = fg; ctx.fillRect(0, 92, W, H - 92);
  for (let y = 92, i = 0; y < H; y += 19, i++) {
    if (i % 2) { ctx.fillStyle = 'rgba(126,86,44,.07)'; ctx.fillRect(0, y, W, 19); }
    ctx.fillStyle = 'rgba(120,82,42,.20)'; ctx.fillRect(0, y, W, 1);
    const off = i % 2 ? 46 : 0;
    for (let x = off; x < W; x += 96) { ctx.fillStyle = 'rgba(120,82,42,.14)'; ctx.fillRect(x, y, 1, 19); }
  }
  // 窗口透进来的暖光
  const lg = ctx.createRadialGradient(258, 120, 10, 258, 120, 250);
  lg.addColorStop(0, 'rgba(255,240,200,.22)'); lg.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, 60, W, 260);
}

function drawExits(sc, t) {
  for (const e of sc.exits || []) {
    const cx = e.x < W / 2 ? Math.max(16, e.x + e.w / 2) : W - 18;
    const cy = clamp(e.y + e.h / 2, 170, H - 40);
    const a = 0.55 + 0.28 * Math.sin(t * 2 + cx);
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
    glow.addColorStop(0, 'rgba(255,240,196,' + (a * 0.4).toFixed(2) + ')');
    glow.addColorStop(1, 'rgba(255,240,196,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2 + cx);
    ctx.fillStyle = 'rgba(86,64,40,.65)';
    ctx.fillRect(cx - 10, cy - 10, 20, 20);
    ctx.fillStyle = 'rgba(250,240,214,.95)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(e.icon || '→', cx, cy + 1);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
}

/* ---------------- 人物动作（走路骨骼） ----------------
   把小人按「上半身 / 左右腿」拆成几块来画，
   走路时身体上下起伏、上半身左右摇、两条腿交替抬起，
   不再是一整张贴图平移。
   legTop / split 都是相对精灵尺寸的比例。 */
const RIG = {
  // legTop: 腿从精灵多高处开始（占高度比例）; split: 左右腿在何处分界
  // lift: 抬腿像素; stride: 侧身走路时前后摆腿的像素
  'girl-front': { legTop: 0.928, split: 0.535, lift: 1.4, stride: 0, sway: 1.1 },
  'girl-back':  { legTop: 0.928, split: 0.535, lift: 1.4, stride: 0, sway: 1.1 },
  'girl-side':  { legTop: 0.928, split: 0.545, lift: 1.8, stride: 2.2, sway: 0.8 },
  'boy-front':  { legTop: 0.757, split: 0.500, lift: 2.6, stride: 0, sway: 1.0 },
  'boy-back':   { legTop: 0.769, split: 0.500, lift: 2.6, stride: 0, sway: 1.0 },
  'boy-side':   { legTop: 0.746, split: 0.500, lift: 2.2, stride: 2.4, sway: 0.6 },
  'couple':     { legTop: 0.9, split: 0.5, lift: 0, stride: 0, sway: 0 }
};

// 只画精灵的一块区域（可整体偏移），用来把腿单独拿出来做动画
function clipDraw(im, iw, ih, w, h, cx, cy, cw, ch, ox, oy) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx, cy, cw, ch);
  ctx.clip();
  ctx.drawImage(im, 0, 0, iw, ih, ox || 0, oy || 0, w, h);
  ctx.restore();
}

/* 走路不是整张贴图平移：
   身体上下起伏 + 左右摇 + 前倾，两条腿交替抬起 / 前后摆动。
   侧身：前腿后腿反向摆，撑地的那条腿相对身体往后走，所以脚不会打滑。
   正/背面：双腿交替抬起，配合身体起伏。 */
function drawChar(name, x, y, opt = {}) {
  const im = imgs[name];
  if (!im || !im.width) return;
  const s = opt.s == null ? 1 : opt.s;
  const iw = im.width, ih = im.height;
  const w = iw * 0.25 * s, h = ih * 0.25 * s;
  const rig = RIG[name] || RIG['girl-front'];
  const ph = opt.phase || 0;
  const moving = !!opt.moving;
  const k = moving ? 1 : 0;

  // 起伏：落地时最低、迈到一半时最高；身体轻微左右摇，有一点点前倾
  const bob = moving ? -Math.abs(Math.sin(ph)) * 1.8 : Math.sin(ph * 0.9) * 0.7;
  const sway = moving ? Math.sin(ph) * rig.sway * 0.9 : 0;
  const lean = moving ? (opt.lean || 0) : 0;

  const bx = Math.round(x - w / 2 + sway + lean);
  const by = Math.round(y - h + bob);

  ctx.save();
  ctx.translate(bx, by);
  if (opt.flip) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.imageSmoothingEnabled = false;

  if (!moving) {
    ctx.drawImage(im, 0, 0, iw, ih, 0, 0, w, h);
    ctx.restore();
    return;
  }

  const legTop = rig.legTop * h;
  const splitX = Math.round(rig.split * w);
  const clipTop = Math.max(0, Math.floor(legTop - 6));
  const over = 3;   // 两腿裁切区域互相重叠几像素，避免分界处露缝
  const sn = Math.sin(ph);

  // 抬起的那条腿同时向前摆（摆过去以后落地撑住）
  const liftL = Math.round(Math.max(0, sn) * rig.lift);
  const liftR = Math.round(Math.max(0, -sn) * rig.lift);
  // 侧身时两条腿一前一后摆；正面 / 背面时只有抬腿
  const oxL = Math.round(sn * rig.stride);
  const oxR = -oxL;

  // 两条腿
  clipDraw(im, iw, ih, w, h, 0, clipTop, splitX + over, h - clipTop, oxL, -liftL);
  clipDraw(im, iw, ih, w, h, splitX - over, clipTop, w - splitX + over, h - clipTop, oxR, -liftR);

  // 上半身最后画，盖住腿根，接缝藏在衣服 / 裤腰里
  const bodyH = Math.min(h, Math.round(legTop) + 2);
  clipDraw(im, iw, ih, w, h, 0, 0, w, bodyH, 0, 0);

  ctx.restore();
}

function drawPlayer(t) {
  const p = G.player;
  const moving = p.walk > 0.08 && p.moving;
  const dir = p.dir;

  if (G.holding) {
    if (!moving) {
      // couple 贴图画得比单人精灵大一号，缩到跟走路时一样高，切换时不会突然变大变小
      spr('couple', p.x, p.y + Math.sin(t * 2.1) * 0.7, 0.82, { flip: dir === 'left' });
      return;
    }
    // 牵着手一起走：两个人各自迈步，步子故意错开半拍
    const side = dir === 'left' || dir === 'right';
    const up = dir === 'up';
    const gName = side ? 'girl-side' : up ? 'girl-back' : 'girl-front';
    const bName = side ? 'boy-side' : up ? 'boy-back' : 'boy-front';
    const lean = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const ph = p.phase;
    if (side) {
      // 左右走时两个人一起转成侧面像，朝行进方向并肩迈步；
      // 站位保持「她在左、他在右」，停下变回正面牵手贴图时不会左右互换。
      const flip = dir === 'left';
      drawChar(bName, p.x + 17, p.y + 1, { moving: true, phase: ph + Math.PI * 0.16, flip, lean, s: 1 });
      drawChar(gName, p.x - 17, p.y, { moving: true, phase: ph, flip, lean, s: 1 });
    } else {
      drawChar(gName, p.x - 17, p.y, { moving: true, phase: ph, lean, s: 1 });
      drawChar(bName, p.x + 18, p.y + 1, { moving: true, phase: ph + Math.PI * 0.16, lean, s: 1 });
    }
    const hb = Math.sin(ph * 2) * 1.2;
    heart(p.x + (side ? 0 : 1), p.y - 33 + hb, 1.6, 'rgba(206,131,124,.55)');
  } else {
    const name = dir === 'up' ? 'girl-back' : (dir === 'left' || dir === 'right') ? 'girl-side' : 'girl-front';
    const lean = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    drawChar(name, p.x, p.y, { moving, phase: p.phase, flip: dir === 'left', lean, s: 1 });
    if (moving && Math.random() < 0.08) spawnDust(p.x, p.y - 1, 1);
  }
}

function drawNpc(t) {
  const sc = SCENES[G.scene];
  if (!sc.npc) return;
  const n = sc.npc;
  const near = Math.hypot(G.player.x - n.x, G.player.y - n.y) < 80;
  const flip = G.player.x < n.x;
  drawChar('boy-front', n.x, n.y, { moving: false, phase: t * 1.4, flip, s: 1 });
  if (near && !talk) {
    const by = n.y - 88 + Math.sin(t * 3) * 2;
    heart(n.x, by, 3, 'rgba(200,130,124,.85)');
  }
}

function drawShadow(x, y, w) {
  ctx.fillStyle = 'rgba(60,42,24,.16)';
  ctx.beginPath(); ctx.ellipse(x, y - 1, w, 4, 0, 0, Math.PI * 2); ctx.fill();
}

function drawScene(t) {
  const sc = SCENES[G.scene];
  drawRoom(sc, t);
  for (const d of sc.decals || []) spr(d.n, d.x, d.y, d.s);

  const list = [];
  for (const it of sc.items) list.push({ y: it.y, draw: () => spr(it.n, it.x, it.y, it.s, { flip: it.flip }) });
  for (const g of giftsInScene()) {
    list.push({ y: g.y, draw: () => G.gifts[g.id] ? drawOpenGift(g, t) : drawGift(g, t) });
    if (!G.gifts[g.id] && Math.random() < 0.02) spawnSparkle(g.x, g.y - 20, 1);
  }
  if (!G.holding && !G.busy) list.push({ y: sc.npc ? sc.npc.y : 0, draw: () => drawNpc(t) });
  if (!G.busy) {
    const bounce = G.player.moving ? Math.abs(Math.sin(G.player.phase)) : 0;
    if (G.holding) {
      drawShadow(G.player.x - 17, G.player.y, 12 * (1 - bounce * 0.12));
      drawShadow(G.player.x + 17, G.player.y, 12 * (1 - bounce * 0.12));
    } else {
      drawShadow(G.player.x, G.player.y, 15 * (1 - bounce * 0.12));
    }
    list.push({ y: G.player.y, draw: () => drawPlayer(t) });
  }
  list.sort((a, b) => a.y - b.y);
  list.forEach(o => o.draw());

  // 睡觉的时候，两个人坐在床边（画在最上层）
  if (G.sleep >= 1) spr('couple-sit', 150, 252, 0.95);

  // 粒子
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p.t === 'heart') {
      ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
      heart(p.x, p.y, p.s, '#d98a80');
    } else if (p.t === 'dust') {
      ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1) * 0.45;
      ctx.fillStyle = '#fff6dd';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    } else {
      ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
      ctx.fillStyle = '#fff3c8';
      ctx.fillRect(p.x, p.y, p.s, p.s);
      ctx.fillRect(p.x - 2, p.y + 1, p.s + 4, 1);
    }
    ctx.globalAlpha = 1;
  }

  // 萤火虫 / 卧室夜灯氛围
  if (sc.outdoor) {
    for (let i = 0; i < 16; i++) {
      const fx = 40 + ((i * 97) % 560) + Math.sin(t * 0.7 + i) * 14;
      const fy = 200 + ((i * 47) % 130) + Math.cos(t * 0.9 + i) * 10;
      const a = 0.25 + 0.45 * Math.abs(Math.sin(t * 1.6 + i));
      const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, 6);
      glow.addColorStop(0, 'rgba(255,246,180,' + a.toFixed(2) + ')');
      glow.addColorStop(1, 'rgba(255,246,180,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(fx, fy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,252,210,' + Math.min(1, a + 0.3).toFixed(2) + ')';
      ctx.fillRect(fx - 1, fy - 1, 2, 2);
    }
  }

  // 暗角
  const vg = ctx.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 400);
  vg.addColorStop(0, 'rgba(40,30,15,0)'); vg.addColorStop(1, 'rgba(40,30,15,.28)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  drawExits(sc, t);

  if (G.sleep >= 1) {
    const a = G.sleep >= 1.6 ? 0.45 : 0.2;
    ctx.fillStyle = 'rgba(24,26,44,' + a + ')'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,246,214,.85)';
    ctx.font = '10px monospace';
    ctx.fillText('z z Z', 200, 210 + Math.sin(t * 2) * 3);
  }
}

/* ---------------- 输入 ---------------- */
const keys = {};
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ' || e.key.toLowerCase() === 'e') {
    if (talk) advanceTalk();
    else if (modalEl.hidden && !G.busy) doAction();
  }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

let joyVec = { x: 0, y: 0 };
const joy = $('#joystick'), stick = $('#stick');
let joyId = null;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const max = r.width * 0.32;
  const len = Math.hypot(dx, dy);
  if (len > max) { dx = dx / len * max; dy = dy / len * max; }
  stick.style.transform = `translate(${dx}px,${dy}px)`;
  joyVec = { x: dx / max, y: dy / max };
}
joy.addEventListener('pointerdown', e => {
  joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e);
});
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
function joyEnd(e) {
  if (e.pointerId !== joyId) return;
  joyId = null; joyVec = { x: 0, y: 0 }; stick.style.transform = '';
}
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);

/* ---------------- 移动 ---------------- */
function solidsAt(scene) { return SCENES[scene].solids || []; }

function movePlayer(dt) {
  const p = G.player;
  const decay = () => { p.walk = Math.max(0, p.walk - dt * 10); p.moving = false; };
  if (!G.started || G.busy || talk || !modalEl.hidden) { decay(); return; }
  let ix = 0, iy = 0;
  if (keys['a'] || keys['arrowleft']) ix -= 1;
  if (keys['d'] || keys['arrowright']) ix += 1;
  if (keys['w'] || keys['arrowup']) iy -= 1;
  if (keys['s'] || keys['arrowdown']) iy += 1;
  ix += joyVec.x; iy += joyVec.y;
  const len = Math.hypot(ix, iy);
  if (len < 0.18) { decay(); return; }
  ix /= len; iy /= len;
  const startX = p.x, startY = p.y;
  const speed = G.holding ? 72 : 92;
  const nx = p.x + ix * speed * dt;
  const ny = p.y + iy * speed * dt;
  const b = SCENES[G.scene].bounds;
  const tryMove = (x, y) => {
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return false;
    for (const s of solidsAt(G.scene)) {
      if (x > s.x - 6 && x < s.x + s.w + 6 && y > s.y - 4 && y < s.y + s.h + 6) return false;
    }
    return true;
  };
  if (tryMove(nx, p.y)) p.x = nx;
  if (tryMove(p.x, ny)) p.y = ny;
  if (Math.abs(ix) > Math.abs(iy)) p.dir = ix < 0 ? 'left' : 'right';
  else p.dir = iy < 0 ? 'up' : 'down';

  // 步子相位按实际走过的距离推进，脚不会打滑
  const moved = Math.hypot(p.x - startX, p.y - startY);
  if (moved < 0.02) { decay(); return; }
  p.phase += moved * 0.105;
  const step = Math.floor(p.phase / Math.PI);
  if (step !== p.stepIdx) {
    p.stepIdx = step;
    spawnDust(p.x + (ix < 0 ? -5 : 5), p.y - 1, 2);
  }
  p.walk = Math.min(1, p.walk + dt * 8);
  p.moving = true;
}

/* ---------------- 交互 ---------------- */
function interactables() {
  const sc = SCENES[G.scene];
  const list = [];
  for (const g of giftsInScene()) {
    if (!G.gifts[g.id]) list.push({ kind: 'gift', x: g.x, y: g.y, r: 44, label: '拆礼物', icon: '✦', gift: g });
  }
  if (!G.holding && sc.npc) list.push({ kind: 'npc', x: sc.npc.x, y: sc.npc.y, r: 52, label: G.metNpc ? '牵手' : '说说话', icon: '♡' });
  if (G.scene === 'bedroom') list.push({ kind: 'bed', x: 150, y: 262, r: 62, label: '一起躺下', icon: '☾' });
  if (G.scene === 'garden') list.push({ kind: 'star', x: 92, y: 292, r: 60, label: '树下许愿', icon: '✧' });
  for (const e of sc.exits || []) {
    const inZone = G.player.x > e.x - 8 && G.player.x < e.x + e.w + 8 &&
      G.player.y > e.y && G.player.y < e.y + e.h;
    if (inZone) list.push({ kind: 'exit', x: e.x + e.w / 2, y: e.y + e.h / 2, r: 0, label: e.label, icon: e.icon || '→', exit: e });
  }
  return list;
}

function nearest() {
  let best = null, bd = 1e9;
  for (const it of interactables()) {
    if (it.kind === 'exit') return it;
    const d = Math.hypot(G.player.x - it.x, G.player.y - it.y);
    if (d < it.r && d < bd) { bd = d; best = it; }
  }
  return best;
}

function updateUI() {
  const it = G.busy ? null : nearest();
  const btn = $('#interact');
  const label = $('#action-label'), icon = $('#action-icon');
  if (it) {
    btn.disabled = false;
    label.textContent = it.label;
    icon.textContent = it.icon;
    $('#context-title').textContent = it.kind === 'gift' ? '好像有个盒子在发光' :
      it.kind === 'npc' ? (G.metNpc ? '他伸出手，在等你' : '他在等你说话') :
      it.kind === 'bed' ? '被子里还留着白天的阳光' :
      it.kind === 'star' ? '今晚的星星很亮' : '门就在旁边';
    $('#context-hint').textContent = '点右边的按钮，或者按空格';
  } else {
    btn.disabled = true;
    label.textContent = '互动';
    icon.textContent = '✧';
    $('#context-title').textContent = '每个角落，都有一点偏爱';
    $('#context-hint').textContent = G.holding ? '牵着手，按状态条可以松手' : '靠近人物或礼物，发现互动';
  }
  $('#gift-count').textContent = collectedCount() + ' / ' + gifts.length;
  $('#holding-status').hidden = !G.holding;
}

async function doAction() {
  if (talk) { advanceTalk(); return; }
  if (G.busy) return;
  const it = nearest();
  if (!it) return;
  if (it.kind === 'npc') { await talkToNpc(); }
  else if (it.kind === 'gift') { await openGift(it.gift); }
  else if (it.kind === 'bed') { await bedAction(); }
  else if (it.kind === 'star') { await starAction(); }
  else if (it.kind === 'exit') { goScene(it.exit.to); }
}

const idleLines = D.idle && D.idle.length ? D.idle : ['我在呢，不着急。'];
let idleIndex = 0;

async function talkToNpc() {
  G.busy = true;
  if (!G.metNpc) {
    G.metNpc = true;
    await say((D.start && D.start.length ? D.start : [C.intro || '生日快乐呀。']).map(toLine));
    G.holding = true;
    spawnHearts(G.player.x, G.player.y - 30, 8);
    toast('牵上手了，我们一起逛吧 ♡');
  } else if (!G.holding) {
    await say([line(idleLines[idleIndex++ % idleLines.length]), line('来，把手给我。')]);
    G.holding = true;
    spawnHearts(G.player.x, G.player.y - 30, 6);
  } else {
    await say([line(idleLines[idleIndex++ % idleLines.length])]);
  }
  G.busy = false;
  updateUI();
}

async function openGift(g) {
  G.busy = true;
  chime();
  const art = g.image
    ? `<img class="gift-photo" src="${g.image}" alt="礼物图片">`
    : `<img class="gift-art" src="${giftImage()}" alt="礼盒">`;
  await openModal({
    kicker: 'A LITTLE SURPRISE',
    title: g.name,
    text: g.message,
    art,
    actions: [{ label: '收下这份心意 ♡', primary: true }]
  });
  const first = !G.gifts[g.id];
  G.gifts[g.id] = true;
  store.set('gifts', G.gifts);
  updateUI();
  spawnHearts(g.x, g.y - 20, 10);
  G.busy = false;
  if (first) {
    const left = gifts.length - collectedCount();
    if (left > 0) toast(left === 1 ? '收好啦，还剩最后一份小惊喜' : '收好啦，还有 ' + left + ' 份小惊喜');
  }
  if (first && collectedCount() === gifts.length) await ending();
}

async function ending() {
  G.busy = true;
  await wait(400);
  await say((D.allGifts || ['都找到了。']).map(toLine));
  await openModal({
    kicker: 'A LETTER FOR YOU',
    title: '写给你的信',
    text: C.letter || '',
    art: `<div class="letter-art">✉</div>`,
    actions: [{ label: '生日快乐 ♡', primary: true }]
  });
  toast('生日快乐，我最喜欢的人。');
  G.busy = false;
}

async function bedAction() {
  if (!G.holding) {
    G.busy = true;
    await say((D.bedNoHold || ['想一起躺一会儿呀？', '不过得先牵手才行。']).map(toLine));
    G.busy = false;
    return;
  }
  G.busy = true;
  await say((D.bed || ['灯关掉啦。', '晚安。']).map(toLine));
  G.sleep = 1;
  await wait(1500);
  G.sleep = 2;
  nightCard('晚安 · 好梦');
  await wait(3400);
  nightCard('早安 · 今天也一起');
  await wait(1500);
  nightCard(null);
  G.sleep = 0;
  await say([line('醒啦？外面好像有光，要不要去花园看看。')]);
  G.busy = false;
  updateUI();
}

async function starAction() {
  G.busy = true;
  await say((D.star || ['今晚的星星很亮。']).map(toLine));
  for (let i = 0; i < 3; i++) { spawnSparkle(92 + (Math.random() - 0.5) * 80, 200 + Math.random() * 90, 6); await wait(280); }
  await openModal({
    kicker: 'A WISH UNDER THE TREE',
    title: '树下的小愿望',
    text: '希望你新的一岁，被很多很多温柔的事围住。\n也希望下一个生日，还是我陪你过。',
    actions: [{ label: '那就说定了 ♡', primary: true }]
  });
  G.busy = false;
  updateUI();
}

function nightCard(text) {
  if (text == null) { nightEl.classList.remove('on'); return; }
  nightEl.querySelector('.night-text').textContent = text;
  nightEl.classList.add('on');
}

/* ---------------- 场景切换 ---------------- */
let switching = false;
async function goScene(name) {
  if (!name || switching) return;
  switching = true;
  const fade = $('#fade');
  fade.classList.add('on');
  await wait(260);
  G.scene = name;
  const sc = SCENES[name];
  G.player.x = sc.start.x; G.player.y = sc.start.y;
  G.player.dir = 'up';
  $('#room-kicker').textContent = sc.kicker;
  $('#room-title').textContent = sc.title;
  $('#scene-note').textContent = sc.hint;
  document.querySelectorAll('.place').forEach(el => el.classList.toggle('active', el.dataset.room === name));
  updateUI();
  if (name === 'bedroom' && !G.gifts['gift-bedroom'] && G.seenBedroom !== true) {
    G.seenBedroom = true;
    setTimeout(() => toast('卧室到了，床边好像藏着什么'), 400);
  }
  await wait(120);
  fade.classList.remove('on');
  switching = false;
}

/* ---------------- 照片 → 像素头像 ---------------- */
function pixelate(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const S = 72;
      const c = document.createElement('canvas'); c.width = S; c.height = S;
      const g = c.getContext('2d');
      const side = Math.min(im.width, im.height);
      const sx = (im.width - side) / 2;
      const sy = Math.max(0, (im.height - side) * 0.12);
      g.imageSmoothingEnabled = true;
      g.drawImage(im, sx, sy, side, side, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S);
      const lv = 8;
      for (let i = 0; i < d.data.length; i += 4) {
        for (let k = 0; k < 3; k++) {
          let v = d.data[i + k];
          v = Math.round(v / 255 * lv) / lv * 255;
          d.data[i + k] = v;
        }
        // 轻微提亮，贴近像素小人的奶油色调
        d.data[i] = Math.min(255, d.data[i] * 1.04 + 4);
        d.data[i + 1] = Math.min(255, d.data[i + 1] * 1.04 + 4);
        d.data[i + 2] = Math.min(255, d.data[i + 2] * 1.05 + 6);
      }
      g.putImageData(d, 0, 0);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    im.onerror = reject;
    im.src = url;
  });
}

function setPhoto(data) {
  photoData = data;
  store.set('photo', data);
  updatePhotoUI();
}

function updatePhotoUI() {
  const wc = $('#welcome-photo');
  if (wc) {
    wc.src = photoData || (ASSETS && ASSETS['girl-front']) || '';
    wc.style.display = photoData ? 'block' : 'none';
    wc.classList.toggle('photo', !!photoData);
  }
  const foot = $('#photo-btn');
  if (foot) foot.textContent = photoData ? '换成她的照片 ↺' : '把她的照片变成像素小人 ✧';
}

const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = 'image/*';
fileInput.style.display = 'none';
document.body.appendChild(fileInput);
fileInput.addEventListener('change', async () => {
  const f = fileInput.files && fileInput.files[0];
  if (!f) return;
  try {
    const data = await pixelate(f);
    setPhoto(data);
    toast('收到啦，她已经在里面了 ♡');
  } catch (e) { toast('这张照片读不出来，换一张试试？'); }
});

/* ---------------- 启动 ---------------- */
function setupWelcome() {
  const card = $('.welcome-card');
  const small = card.querySelector('small');
  const photoBtn = document.createElement('button');
  photoBtn.id = 'photo-btn';
  photoBtn.className = 'text-button photo-btn';
  photoBtn.textContent = '把她的照片变成像素小人 ✧';
  photoBtn.onclick = () => fileInput.click();
  if (small && small.parentNode) small.parentNode.insertBefore(photoBtn, small);
  const art = card.querySelector('.welcome-art');
  if (art) {
    const im = document.createElement('img');
    im.id = 'welcome-photo';
    im.className = 'welcome-photo';
    im.alt = '像素小人';
    art.appendChild(im);
  }
  updatePhotoUI();
  const wc = $('#welcome-couple');
  if (wc && ASSETS && ASSETS['couple']) wc.src = ASSETS['couple'];
}

function boot() {
  loadAssets().then(() => {
    const btn = $('#start');
    btn.disabled = false;
    btn.textContent = '进入小世界 →';
    renderFrame(now());
    btn.onclick = async () => {
      $('#welcome').hidden = true;
      Sound.start();
      $('#sound').classList.add('playing');
      G.started = true;
      G.busy = true;
      await wait(350);
      await say([line(C.intro || '生日快乐呀。'), line('我就在小屋中间等你，过来牵我的手吧。')]);
      G.busy = false;
      updateUI();
    };
    // 调试用：index.html#play 直接进入游戏（方便截图检查排版）
    if (location.hash === '#play') {
      $('#welcome').hidden = true;
      G.started = true;
      G.busy = false;
      updateUI();
    }
  });
  setupNav();
  setupWelcome();
  updateUI();
}

function setupNav() {
  document.querySelectorAll('.place').forEach(el => {
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => { if (G.started && !G.busy) goScene(el.dataset.room); });
  });
  $('#sound').addEventListener('click', e => {
    const on = Sound.toggle();
    e.currentTarget.classList.toggle('playing', on);
  });
  $('#interact').addEventListener('click', () => doAction());
  $('#holding-status').addEventListener('click', () => {
    if (!G.holding) return;
    G.holding = false;
    toast('手松开了，他还在旁边');
    spawnHearts(G.player.x, G.player.y - 40, 4);
    updateUI();
  });
  $('#collection').addEventListener('click', showCollection);
  $('#help').addEventListener('click', showHelp);
}

async function showCollection() {
  if (G.busy || talk) return;
  const list = gifts.map(g => {
    const got = !!G.gifts[g.id];
    const thumb = got && g.image ? g.image : giftImage();
    return `<button disabled><img class="gift-thumb" src="${thumb}" alt="">` +
      `<span>${got ? '♡ ' + g.name : '· 还没找到'}</span>` +
      `<span>${got ? '已收下' : SCENES[g.scene] ? SCENES[g.scene].title : ''}</span></button>`;
  }).join('');
  await openModal({
    kicker: 'MY LITTLE GIFTS',
    title: '已经收到的惊喜',
    text: collectedCount() ? '每一份都替你留好了。' : '去各个房间找找看吧。',
    art: `<div class="collection-list">${list}</div>`,
    actions: collectedCount() === gifts.length
      ? [{ label: '继续逛逛', primary: true }, { label: '再看一遍那封信', onClick: () => replayLetter() }]
      : [{ label: '继续逛逛', primary: true }]
  });
}

async function replayLetter() {
  await openModal({
    kicker: 'A LETTER FOR YOU',
    title: '写给你的信',
    text: C.letter || '',
    art: `<div class="letter-art">✉</div>`,
    actions: [{ label: '生日快乐 ♡', primary: true }]
  });
}

async function showHelp() {
  if (G.busy || talk) return;
  await openModal({
    kicker: 'HOW TO PLAY',
    title: '小小玩法',
    text: '① 摇杆 / 方向键 / WASD 移动\n② 靠近角色、礼物盒或门，按右边按钮（或空格）互动\n③ 和「我」说话，可以牵手一起走\n④ 卧室床边：牵手后可以一起躺下\n⑤ 花园树下：可以许愿\n⑥ 三个房间由左右门连通，也可以点上面的房间名切换',
    actions: [{ label: '知道啦', primary: true }]
  });
}

/* ---------------- 主循环 ---------------- */
let last = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, t - last);
  last = t;

  if (G.started) {
    movePlayer(dt);
    if (talk) {
      const l = talk.lines[talk.i];
      if (talk.shown < l.text.length) {
        talk.shown = Math.min(l.text.length, talk.shown + dt * 34);
        talkEl.querySelector('.talk-text').textContent = l.text.slice(0, Math.floor(talk.shown));
        if (talk.shown >= l.text.length) talkEl.classList.add('done');
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t === 'heart') p.vy += 6 * dt;
      if (p.age > p.life) parts.splice(i, 1);
    }
    updateUIThrottled(t);
  }

  // 画布尺寸
  renderFrame(t);

  requestAnimationFrame(frame);
}

function renderFrame(t) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(1, Math.round(stage.clientWidth * dpr));
  const ch = Math.max(1, Math.round(stage.clientHeight * dpr));
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#20261f';
  ctx.fillRect(0, 0, cv.width, cv.height);
  const s = Math.min(cv.width / W, cv.height / H);
  ctx.setTransform(s, 0, 0, s, (cv.width - W * s) / 2, (cv.height - H * s) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  if (assetsReady) drawScene(t);
  ctx.restore();
}

let lastUI = 0;
function updateUIThrottled(t) {
  if (t - lastUI > 0.12) { lastUI = t; updateUI(); }
}

/* ---------------- 初始化 ---------------- */
G.gifts = store.get('gifts', {}) || {};
$('#scene-note').textContent = SCENES[G.scene].hint;
boot();
requestAnimationFrame(frame);

// 调试方便：控制台可见
window.__hb = { G, SCENES, Sound, gifts, openGift, showCollection, say, goScene, openModal, draw: () => renderFrame(now()), drawChar, spr, step: dt => movePlayer(dt) };
})();
