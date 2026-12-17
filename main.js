'use strict';
/* 狗狗哇沙米光律方塊 — 介面、渲染、特效、場景、設定 */
(function () {
  const E = window.Engine;
  const Snd = window.LumenAudio;
  const SCENES = window.LumenScenes;
  const { Input, ACTIONS, DEFAULT_KEYS, ACTION_LABEL } = window.LumenInput;
  const { W, H, HIDDEN, VIS, SHAPES } = E;

  // 版本號：日期 + 當天第幾版（每次發佈更新）
  const VERSION = '2026.12.17-stadium';

  // ================= 設定 =================
  const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const DEFAULTS = {
    das: 130, arr: 20, sdf: 20,
    controls: coarse ? 'buttons' : 'off',
    haptics: true, sfx: 0.7, music: 0.6, ghost: true, fx: coarse ? 'balanced' : 'high', showFps: false, startLevel: 1, hdMode: 'release', show180: false, hdGap: 36, btnScale: 1, customPad: null, difficulty: 'relaxed', transitions: true, name: '', vsRounds: 3, stage: -1,
    keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)),
  };
  let settings = loadSettings();
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('lumen.settings.v1') || '{}');
      const merged = Object.assign({}, JSON.parse(JSON.stringify(DEFAULTS)), s);
      merged.keys = Object.assign({}, DEFAULTS.keys, s.keys || {});
      merged.startLevel = 1; // 起始等級只在本次開啟有效，避免下次還停在高等級
      // 舊版手機預設是「高」：第一次升級到有省電模式的版本時，自動改成省電
      if (!s.fxv) { if (coarse && merged.fx === 'high') merged.fx = 'balanced'; merged.fxv = 1; }
      return merged;
    } catch (_) { return JSON.parse(JSON.stringify(DEFAULTS)); }
  }
  function saveSettings() {
    try { localStorage.setItem('lumen.settings.v1', JSON.stringify(Object.assign({}, settings, { startLevel: 1, fxv: 1 }))); } catch (_) { /* ignore */ }
  }
  function getBest() { try { return +localStorage.getItem('lumen.best') || 0; } catch (_) { return 0; } }
  function setBest(v) { try { localStorage.setItem('lumen.best', String(v)); } catch (_) { /* ignore */ } }

  // ================= DOM =================
  const $ = (id) => document.getElementById(id);
  const canvas = $('c');
  let ctx = canvas.getContext('2d');
  // 場景背景另外畫在一張解析度較低的畫布，再放大貼到主畫布（省電模式）
  const sceneCanvas = document.createElement('canvas');
  const sceneCtx = sceneCanvas.getContext('2d', { alpha: false });
  let sdpr = 1;
  // 特定關卡（球場）即使開省電也用完整畫質；離開後回到原本設定
  let fxBoost = false;
  const fxLevel = () => (fxBoost ? 'high' : settings.fx);
  const powerSave = () => fxLevel() !== 'high';
  const touchEl = $('touch');
  const glCanvas = $('gl');
  let post = null;
  function setupPost() {
    if (fxLevel() === 'low') post = null;
    else if (!post) post = window.LumenPost && window.LumenPost.create(glCanvas);
    if (post) post.setLight(fxLevel() === 'balanced');
    document.body.classList.toggle('post-on', !!post && !post.lightMode);
    document.body.classList.toggle('post-light', !!post && post.lightMode);
  }
  const pauseBtn = $('btn-pause');
  const zoneBtn = $('btn-zone');
  const overlays = ['menu', 'pause', 'gameover', 'help', 'settings', 'versus', 'room', 'vsresult', 'vsquit', 'intro'].reduce((o, k) => (o[k] = $(k), o), {});
  function showOverlay(name) {
    for (const k in overlays) overlays[k].classList.toggle('hidden', k !== name);
  }

  // ================= 狀態 =================
  let mode = 'menu'; // menu | countdown | playing | transition | paused | over | vsround | vsdone
  let vs = null; // 對戰狀態（單機時為 null）
  let resumeMode = 'playing';
  let tr = null; // 過關過場
  let levelStart = { time: 0, score: 0, lines: 0, maxCombo: 0 };
  const DIFFICULTY = { relaxed: { linesPerLevel: 30, gravityScale: 0.55, reward: 0.6 }, normal: { linesPerLevel: 30, gravityScale: 0.8, reward: 0.7 }, classic: { linesPerLevel: 30, gravityScale: 1, reward: 0.85 } };
  let game = null;
  let countdown = 0;
  let lastCount = 4;
  let overDelay = 0;
  let overFade = 0;
  let overShown = false;
  let settingsReturn = 'menu';
  let wakeLock = null;
  let audioStarted = false;

  const input = new Input({
    getGame: () => (mode === 'playing' && !(vs && vs.quitOpen) ? game : null),
    settings,
    onPause: () => {
      if (vs && vs.kind === 'net') { if (mode === 'playing' || mode === 'countdown' || mode === 'vsround') toggleVsQuit(); return; }
      if (mode === 'playing') pauseGame(); else if (mode === 'paused') resumeGame(); else if (mode === 'menu' && !overlays.menu.classList.contains('hidden')) startGame();
    },
    onRestart: () => { if (vs) return; if (mode === 'playing' || mode === 'paused' || mode === 'over') startGame(); },
    onFirstInput: () => Snd.resume(),
    onHaptic: haptic,
  });

  function haptic(action) {
    if (!settings.haptics || !navigator.vibrate) return;
    const ms = { hardDrop: 18, hold: 10, cw: 8, ccw: 8, r180: 8, left: 5, right: 5, softDrop: 4 }[action] || 0;
    if (ms) navigator.vibrate(ms);
  }

  // 第一次互動才能啟動音訊（瀏覽器規定）
  function ensureAudio() {
    Snd.resume();
    Snd.setMusicVolume(settings.music);
    Snd.setSfxVolume(settings.sfx);
    if (!audioStarted) {
      audioStarted = true;
      if (mode === 'menu') Snd.playSong(THEMES[0].name, 0);
    }
  }
  window.addEventListener('pointerdown', ensureAudio, { capture: true });
  window.addEventListener('keydown', ensureAudio, { capture: true });

  // ================= 主題 / 場景 =================
  const THEMES = [
    { name: '星空', accent: [122, 167, 255], style: 'gem', sub: '在星河之間，靜靜落下' },
    { name: '深海', accent: [77, 232, 255], style: 'glass', sub: '沉入光照不到的地方' },
    { name: '竹林', accent: [150, 225, 140], style: 'porcelain', sub: '風過竹林，一葉知秋', light: true },
    { name: '極光', accent: [109, 255, 176], style: 'glass', sub: '夜空在呼吸' },
    { name: '景福宮', accent: [120, 210, 190], style: 'jade', sub: '宮燈照亮千年的屋簷' },
    { name: '水墨', accent: [214, 72, 58], style: 'porcelain', sub: '山色有無中', light: true },
    { name: '荷塘月色', accent: [255, 170, 205], style: 'jade', sub: '荷塘月色，曲曲折折' },
    { name: '螢火森林', accent: [200, 255, 120], style: 'glass', sub: '森林在夜裡發光' },
    { name: '霓虹都市', accent: [255, 93, 230], style: 'neon', sub: '午夜的城市不睡' },
    { name: '土星環', accent: [255, 200, 140], style: 'gem', sub: '在星環的陰影裡漂流' },
    { name: '敦煌', accent: [240, 180, 90], style: 'gold', sub: '飛天的彩帶穿過千年' },
    { name: '櫻花', accent: [255, 166, 216], style: 'soft', sub: '花落知多少' },
    { name: '韓屋月夜', accent: [255, 196, 110], style: 'gold', sub: '月圓的夜晚，屋瓦上落滿銀杏' },
    { name: '長城', accent: [255, 190, 130], style: 'gold', sub: '萬里長城今猶在' },
    { name: '冰晶洞窟', accent: [150, 230, 255], style: 'glass', sub: '光在冰裡迷了路' },
    { name: '首爾夜光', accent: [255, 110, 210], style: 'neon', sub: '漢江上的彩虹在夜裡跳舞' },
    { name: '楓紅', accent: [255, 120, 60], style: 'porcelain', sub: '停車坐愛楓林晚', light: true },
    { name: '燈節', accent: [255, 170, 60], style: 'gold', sub: '東風夜放花千樹' },
    { name: '雨夜', accent: [120, 180, 255], style: 'neon', sub: '霓虹在雨裡暈開' },
    { name: '仙山', accent: [150, 220, 210], style: 'porcelain', sub: '雲深不知處', light: true },
    { name: '海上風暴', accent: [140, 190, 255], style: 'glass', sub: '風暴中守著一盞燈' },
    { name: '熔岩', accent: [255, 110, 50], style: 'gem', sub: '大地的心跳' },
    { name: '飛龍', accent: [255, 200, 80], style: 'gold', sub: '龍騰九霄' },
    { name: '夕陽雲海', accent: [255, 179, 107], style: 'gem', sub: '雲海盡頭是黃昏' },
    { name: '主場應援', accent: [255, 96, 90], style: 'gem', sub: '全場一起喊出來！', hiFx: true, favor: true, songs: ['主場應援', '龍光乍現'] },
  ];
  let themeIdx = 0;
  // 有多首歌的關卡：每次進這關就從上次的下一首開始（記在本機，重開遊戲也接著輪），播完一首換下一首
  const songTurn = {};
  function nextSong(i, cont) {
    const th = THEMES[i];
    if (!th.songs) return th.name;
    if (!cont) {
      let first = 0;
      try { first = +(localStorage.getItem('lumen-song-turn-' + th.name) || 0) || 0; } catch (_) { /* ignore */ }
      try { localStorage.setItem('lumen-song-turn-' + th.name, String(first + 1)); } catch (_) { /* ignore */ }
      songTurn[i] = first;
    } else songTurn[i] = (songTurn[i] || 0) + 1;
    return th.songs[songTurn[i] % th.songs.length];
  }
  const accent = THEMES[0].accent.slice();
  const scenes = [];
  let scene = null;
  let prevScene = null;
  let sceneFade = 1;
  let sceneFadeMs = 2200;

  function getScene(i) {
    if (!scenes[i]) {
      scenes[i] = new SCENES[THEMES[i].name](!THEMES[i].hiFx && settings.fx === 'low');
      scenes[i].resize(vw, vh);
    }
    return scenes[i];
  }
  function setTheme(i, instant) {
    themeIdx = i;
    const boost = !!THEMES[i].hiFx && settings.fx !== 'high';
    if (boost !== fxBoost) { fxBoost = boost; if (vw) setSceneRes(); setupPost(); }
    touchEl.classList.toggle('light', !!THEMES[i].light);
    const next = getScene(i);
    if (next === scene) return;
    if (instant || !scene) { scene = next; prevScene = null; sceneFade = 1; return; }
    prevScene = scene; scene = next; sceneFade = 0;
    sceneFadeMs = vs ? 4800 : 2200; // 對戰中場景慢慢轉換，不打斷比賽
  }
  function rebuildScenes() {
    scenes.length = 0;
    scene = null; prevScene = null;
    setTheme(themeIdx, true);
  }
  let accentCssLast = 0;
  function updateTheme(dt) {
    const k = Math.min(1, dt / 1000 * 1.8);
    const tgt = THEMES[themeIdx].accent;
    for (let i = 0; i < 3; i++) accent[i] += (tgt[i] - accent[i]) * k;
    const now = performance.now();
    if (now - accentCssLast > 120) {
      accentCssLast = now;
      const r = accent[0] | 0, g = accent[1] | 0, b = accent[2] | 0;
      document.documentElement.style.setProperty('--accent', `rgb(${r},${g},${b})`);
      document.documentElement.style.setProperty('--accent-rgb', `${r},${g},${b}`);
    }
    if (sceneFade < 1) {
      sceneFade = Math.min(1, sceneFade + dt / sceneFadeMs);
      if (sceneFade >= 1) prevScene = null;
    }
  }
  const rgb = (a, al) => (al == null ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`);

  // ================= 方塊精靈（重製 7 種材質＋垃圾塊/Zone 塊） =================
  const COLORS = { I: '#38e8ff', O: '#ffdf4d', T: '#c673ff', S: '#52ff92', Z: '#ff586e', J: '#5b8cff', L: '#ffa447', G: '#687387', W: '#eaf2ff' };
  const ID_TYPE = ['', 'I', 'O', 'T', 'S', 'Z', 'J', 'L', 'G', 'W']; // 8 = 對戰垃圾行、9 = Zone 累積行
  let sprites = {};
  let spriteKey = '';

  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function makeSprite(type, c, dpr, style) {
    const pad = Math.ceil(c * 0.48);
    const size = c + pad * 2;
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.ceil(size * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const col = hex(COLORS[type]);
    const inset = Math.max(1, c * 0.042);
    const x = pad + inset, y = pad + inset, s = c - inset * 2;
    const rad = c * 0.2;

    // 特殊方塊：垃圾行（黑曜金屬）與 Zone 累積行（珍珠星光）
    if (type === 'G') {
      g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = c * 0.25;
      const gr = g.createLinearGradient(x, y, x + s, y + s);
      gr.addColorStop(0, '#5a6477'); gr.addColorStop(0.5, '#3d4555'); gr.addColorStop(1, '#222834');
      g.fillStyle = gr; rr(g, x, y, s, s, c * 0.14); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = Math.max(1, c * 0.05);
      rr(g, x + 0.5, y + 0.5, s - 1, s - 1, c * 0.14); g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.28)';
      rr(g, x + s * 0.22, y + s * 0.22, s * 0.56, s * 0.56, c * 0.08); g.fill();
      return { cv, pad, c, size };
    }
    if (type === 'W') {
      g.shadowColor = 'rgba(180,225,255,0.95)'; g.shadowBlur = c * 0.55;
      const gr = g.createLinearGradient(x, y, x + s, y + s);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#d8ebff'); gr.addColorStop(1, '#9cc4ff');
      g.fillStyle = gr; rr(g, x, y, s, s, rad); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = Math.max(1.2, c * 0.07);
      rr(g, x + 0.5, y + 0.5, s - 1, s - 1, rad); g.stroke();
      const rg = g.createRadialGradient(x + s * 0.5, y + s * 0.5, 0, x + s * 0.5, y + s * 0.5, s * 0.45);
      rg.addColorStop(0, 'rgba(255,255,255,0.95)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; rr(g, x, y, s, s, rad); g.fill();
      return { cv, pad, c, size };
    }

    if (style === 'neon') {
      // 霓虹等離子：深邃黑底 + 雙層霓虹導管 + 白熱內芯
      g.shadowColor = rgb(col); g.shadowBlur = c * 0.65;
      const bg = g.createRadialGradient(x + s * 0.5, y + s * 0.5, 0, x + s * 0.5, y + s * 0.5, s * 0.72);
      bg.addColorStop(0, rgb(mix(col, [12, 6, 32], 0.55)));
      bg.addColorStop(1, rgb(mix(col, [4, 2, 16], 0.86)));
      g.fillStyle = bg; rr(g, x, y, s, s, rad); g.fill();
      g.strokeStyle = rgb(col, 0.95); g.lineWidth = Math.max(1.8, c * 0.105);
      rr(g, x + 1, y + 1, s - 2, s - 2, rad); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = rgb(mix(col, [255, 255, 255], 0.75), 0.9); g.lineWidth = Math.max(0.8, c * 0.036);
      rr(g, x + 1, y + 1, s - 2, s - 2, rad); g.stroke();
      // 內嵌發光稜鏡
      g.shadowColor = rgb(col); g.shadowBlur = c * 0.28;
      g.fillStyle = rgb(mix(col, [255, 255, 255], 0.45), 0.9);
      rr(g, x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4, c * 0.08); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,0.85)';
      rr(g, x + s * 0.39, y + s * 0.39, s * 0.22, s * 0.22, c * 0.04); g.fill();
    } else if (style === 'glass') {
      // 折射琉璃：晶瑩漸層 + 斜切折射面 + 焦散底光 + 弧形高光
      g.shadowColor = rgb(col, 0.88); g.shadowBlur = c * 0.44;
      const body = g.createLinearGradient(x, y, x + s, y + s);
      body.addColorStop(0, rgb(mix(col, [255, 255, 255], 0.32), 0.62));
      body.addColorStop(0.55, rgb(col, 0.44));
      body.addColorStop(1, rgb(mix(col, [10, 20, 45], 0.35), 0.56));
      g.fillStyle = body; rr(g, x, y, s, s, rad); g.fill();
      g.shadowBlur = 0;
      // 斜面折射帶
      g.save(); rr(g, x, y, s, s, rad); g.clip();
      const refr = g.createLinearGradient(x, y, x + s * 0.8, y + s * 0.8);
      refr.addColorStop(0, 'rgba(255,255,255,0.52)'); refr.addColorStop(0.45, 'rgba(255,255,255,0.06)'); refr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = refr;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x + s * 0.35, y + s); g.lineTo(x, y + s); g.closePath(); g.fill();
      // 底部焦散光
      const caust = g.createRadialGradient(x + s * 0.65, y + s * 0.85, 0, x + s * 0.65, y + s * 0.85, s * 0.55);
      caust.addColorStop(0, rgb(mix(col, [255, 255, 255], 0.7), 0.65)); caust.addColorStop(1, rgb(col, 0));
      g.fillStyle = caust; g.fillRect(x, y, s, s);
      g.restore();
      g.strokeStyle = rgb(mix(col, [255, 255, 255], 0.6), 0.95); g.lineWidth = Math.max(1.1, c * 0.062);
      rr(g, x + 0.5, y + 0.5, s - 1, s - 1, rad); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.ellipse(x + s * 0.32, y + s * 0.22, s * 0.2, s * 0.075, -0.45, 0, Math.PI * 2); g.fill();
    } else if (style === 'porcelain') {
      // 釉彩青瓷：溫潤瓷釉 + 細墨勾邊 + 內凹釉面反光
      const pc = mix(col, [246, 240, 228], 0.18);
      g.shadowColor = 'rgba(12,14,22,0.42)'; g.shadowBlur = c * 0.22; g.shadowOffsetY = c * 0.05;
      g.fillStyle = rgb(pc); rr(g, x, y, s, s, c * 0.18); g.fill();
      g.shadowBlur = 0; g.shadowOffsetY = 0;
      const glaze = g.createRadialGradient(x + s * 0.3, y + s * 0.24, 0, x + s * 0.52, y + s * 0.52, s * 0.82);
      glaze.addColorStop(0, 'rgba(255,255,255,0.78)');
      glaze.addColorStop(0.38, 'rgba(255,255,255,0.16)');
      glaze.addColorStop(0.75, rgb(mix(col, [25, 28, 38], 0.35), 0.18));
      glaze.addColorStop(1, rgb(mix(col, [18, 20, 28], 0.65), 0.44));
      g.fillStyle = glaze; rr(g, x, y, s, s, c * 0.18); g.fill();
      // 內嵌釉框與光點
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = Math.max(0.8, c * 0.04);
      rr(g, x + s * 0.15, y + s * 0.15, s * 0.7, s * 0.7, c * 0.1); g.stroke();
      g.strokeStyle = 'rgba(22,22,30,0.78)'; g.lineWidth = Math.max(1.2, c * 0.06);
      rr(g, x + 0.5, y + 0.5, s - 1, s - 1, c * 0.18); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.88)';
      g.beginPath(); g.arc(x + s * 0.26, y + s * 0.24, s * 0.08, 0, Math.PI * 2); g.fill();
    } else if (style === 'jade') {
      // 溫潤碧玉：玉石次表面透光 + 絲綢光澤 + 細金點綴
      const jc = mix(col, [165, 232, 202], 0.16);
      g.shadowColor = rgb(jc, 0.72); g.shadowBlur = c * 0.38;
      const gr0 = g.createLinearGradient(x, y, x + s, y + s);
      gr0.addColorStop(0, rgb(mix(jc, [255, 255, 255], 0.5)));
      gr0.addColorStop(0.45, rgb(jc));
      gr0.addColorStop(1, rgb(mix(jc, [8, 38, 30], 0.52)));
      g.fillStyle = gr0; rr(g, x, y, s, s, c * 0.24); g.fill();
      g.shadowBlur = 0;
      const sub = g.createRadialGradient(x + s * 0.55, y + s * 0.58, 0, x + s * 0.55, y + s * 0.58, s * 0.45);
      sub.addColorStop(0, rgb(mix(jc, [255, 255, 240], 0.72), 0.5)); sub.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sub; rr(g, x, y, s, s, c * 0.24); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.32)';
      g.beginPath(); g.ellipse(x + s * 0.34, y + s * 0.28, s * 0.24, s * 0.1, -0.55, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,244,210,0.58)'; g.lineWidth = Math.max(1, c * 0.055);
      rr(g, x + 1, y + 1, s - 2, s - 2, c * 0.22); g.stroke();
    } else if (style === 'soft') {
      // 柔光花瓣：絲滑粉彩 + 珍珠內暈 + 柔和白邊
      const pc = mix(col, [255, 236, 246], 0.34);
      g.shadowColor = rgb(pc, 0.82); g.shadowBlur = c * 0.4;
      const gr = g.createRadialGradient(x + s * 0.32, y + s * 0.26, 0, x + s * 0.5, y + s * 0.5, s * 0.8);
      gr.addColorStop(0, rgb(mix(pc, [255, 255, 255], 0.65)));
      gr.addColorStop(0.55, rgb(pc));
      gr.addColorStop(1, rgb(mix(col, [120, 42, 96], 0.32)));
      g.fillStyle = gr; rr(g, x, y, s, s, c * 0.3); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = Math.max(1, c * 0.055);
      rr(g, x + 0.8, y + 0.8, s - 1.6, s - 1.6, c * 0.28); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath(); g.ellipse(x + s * 0.32, y + s * 0.25, s * 0.18, s * 0.09, -0.45, 0, Math.PI * 2); g.fill();
    } else {
      // 寶石切面（gem）與 鎏金琺瑯（gold）：多面立體切角 + 內光核 + 鏡面高光
      g.shadowColor = rgb(col, 0.92); g.shadowBlur = c * 0.52;
      const base = g.createLinearGradient(x, y, x + s, y + s);
      base.addColorStop(0, rgb(mix(col, [255, 255, 255], 0.45)));
      base.addColorStop(0.5, rgb(col));
      base.addColorStop(1, rgb(mix(col, [8, 10, 38], 0.52)));
      g.fillStyle = base; rr(g, x, y, s, s, rad); g.fill();
      g.shadowBlur = 0;

      // 四向立體寶石切面
      const b = s * 0.17;
      g.save(); rr(g, x, y, s, s, rad); g.clip();
      // 上亮面
      g.fillStyle = 'rgba(255,255,255,0.34)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x + s - b, y + b); g.lineTo(x + b, y + b); g.closePath(); g.fill();
      // 左次亮面
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + b, y + b); g.lineTo(x + b, y + s - b); g.lineTo(x, y + s); g.closePath(); g.fill();
      // 下暗面
      g.fillStyle = 'rgba(0,0,22,0.32)';
      g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + b, y + s - b); g.lineTo(x + s - b, y + s - b); g.lineTo(x + s, y + s); g.closePath(); g.fill();
      // 右次暗面
      g.fillStyle = 'rgba(0,0,22,0.18)';
      g.beginPath(); g.moveTo(x + s, y); g.lineTo(x + s, y + s); g.lineTo(x + s - b, y + s - b); g.lineTo(x + s - b, y + b); g.closePath(); g.fill();
      // 中央光核
      const core = g.createRadialGradient(x + s * 0.44, y + s * 0.42, 0, x + s * 0.5, y + s * 0.5, s * 0.42);
      core.addColorStop(0, 'rgba(255,255,255,0.42)');
      core.addColorStop(0.55, rgb(mix(col, [255, 255, 255], 0.2), 0.18));
      core.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = core; g.fillRect(x + b, y + b, s - b * 2, s - b * 2);
      g.restore();

      // 內切面亮邊
      g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = Math.max(0.8, c * 0.036);
      rr(g, x + b, y + b, s - b * 2, s - b * 2, c * 0.08); g.stroke();
      // 左上鏡面閃點
      g.fillStyle = 'rgba(255,255,255,0.88)';
      g.beginPath(); g.arc(x + b * 1.15, y + b * 1.15, Math.max(1.2, c * 0.055), 0, Math.PI * 2); g.fill();

      if (style === 'gold') {
        const gStroke = g.createLinearGradient(x, y, x + s, y + s);
        gStroke.addColorStop(0, '#fff5cc'); gStroke.addColorStop(0.45, '#f4c762'); gStroke.addColorStop(1, '#b87a1c');
        g.strokeStyle = gStroke; g.lineWidth = Math.max(1.5, c * 0.085);
        rr(g, x + 0.6, y + 0.6, s - 1.2, s - 1.2, rad); g.stroke();
      } else {
        g.strokeStyle = rgb(mix(col, [255, 255, 255], 0.45), 0.55); g.lineWidth = Math.max(0.9, c * 0.045);
        rr(g, x + 0.5, y + 0.5, s - 1, s - 1, rad); g.stroke();
      }
    }
    return { cv, pad, c, size };
  }
  function getSprite(type) {
    const style = THEMES[themeIdx].style;
    const key = `${Math.round(cell * dpr)}`;
    if (key !== spriteKey) { sprites = {}; spriteKey = key; }
    const k = style + type;
    return sprites[k] || (sprites[k] = makeSprite(type, cell, dpr, style));
  }
  function drawCell(type, x, y, size, alpha) {
    const sp = getSprite(type);
    const r = size / sp.c;
    if (alpha != null && alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(sp.cv, x - sp.pad * r, y - sp.pad * r, sp.size * r, sp.size * r);
    if (alpha != null && alpha !== 1) ctx.globalAlpha = 1;
  }

  // ================= 版面 =================
  let dpr = 1, vw = 0, vh = 0, cell = 24, bx = 0, by = 0, sideW = 0, gap = 0, portrait = true;
  function setSceneRes() {
    const f = fxLevel();
    sdpr = f === 'high' ? dpr : f === 'low' ? Math.min(dpr, 1) : Math.min(dpr * 0.5, 1.5);
    sceneCanvas.width = Math.round(vw * sdpr); sceneCanvas.height = Math.round(vh * sdpr);
  }
  function layout() {
    const pw = vw, ph = vh;
    vw = window.innerWidth; vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    setSceneRes();
    portrait = vh > vw * 1.05;
    const buttons = settings.controls === 'buttons';
    // 螢幕按鍵尺寸（左手區：硬降 / 間隔 / ◀▶ / ▼）
    const bs = Math.max(0.7, Math.min(1.4, +settings.btnScale || 1));
    const rs = Math.round(Math.min(56, Math.max(44, vh * 0.062)) * bs);
    const rb = Math.round(Math.min(100, Math.max(76, vh * 0.108)) * bs);
    touchEl.style.setProperty('--padw', `${Math.round(Math.min(vw * 0.485, Math.min(vw * 0.44, 212) * bs))}px`);
    touchEl.style.setProperty('--bfs', String(bs));
    const hdGap = Math.max(0, (settings.hdGap | 0) - 16); // 扣掉格線間距，讓設定值 = 實際距離
    touchEl.style.setProperty('--rs', rs + 'px');
    touchEl.style.setProperty('--rb', rb + 'px');
    touchEl.style.setProperty('--hdgap', hdGap + 'px');
    const padH = rs * 2 + rb + hdGap + 8 * 3 + 14;
    const gapK = vs ? 0.5 : 0.3; // 對戰時加寬場地左側間隙，放垃圾行量表
    if (portrait) {
      const reserve = buttons ? padH + 12 : 12;
      const top = 10;
      cell = Math.floor(Math.min((vw - 14) / (16.6 + gapK * 2), (vh - reserve - top - 6) / 20));
      const avail = vh - reserve - top;
      by = top + Math.max(0, (avail - cell * 20) * 0.5);
    } else {
      cell = Math.floor(Math.min((vh - 20) / 20, vw / 24));
      by = (vh - cell * 20) / 2;
    }
    sideW = cell * 3.3; gap = cell * gapK;
    const totalW = sideW * 2 + gap * 2 + cell * 10;
    bx = (vw - totalW) / 2 + sideW + gap;
    input.cellPx = cell;
    const lx = bx - gap - sideW;
    pauseBtn.style.left = `${lx}px`;
    pauseBtn.style.top = `${by + cell * (vs ? 16.6 : 11.6)}px`;
    pauseBtn.style.width = `${sideW}px`;
    pauseBtn.style.height = `${cell * 1.7}px`;
    pauseBtn.style.fontSize = `${Math.max(11, cell * 0.55)}px`;
    pauseBtn.textContent = vs && vs.kind === 'net' ? '離開' : '❚❚';
    zoneBtn.style.left = `${lx}px`; zoneBtn.style.top = `${by + cell * 13.7}px`;
    zoneBtn.style.width = `${sideW}px`; zoneBtn.style.height = `${cell * 2.7}px`;
    zoneBtn.classList.toggle('hidden', !!vs);
    touchEl.classList.toggle('mode-gesture', settings.controls === 'gesture');
    touchEl.classList.toggle('show180', !!settings.show180);
    applyCustomPad();
    if (pw !== vw || ph !== vh) for (const s of scenes) if (s) s.resize(vw, vh);
  }
  // ================= 自訂按鍵位置 =================
  const padButtons = () => Array.from(touchEl.querySelectorAll('.b'));
  // customPad 儲存「未乘整體倍率」的左上角與寬高（占視窗比例）；實際顯示再乘上 btnScale，以中心縮放
  const bsNow = () => Math.max(0.7, Math.min(1.4, +settings.btnScale || 1));
  function applyCustomPad() {
    const cp = settings.customPad;
    touchEl.classList.toggle('custom', !!cp);
    const bs = bsNow();
    for (const b of padButtons()) {
      const r = cp && cp[b.dataset.action];
      if (cp) {
        const q = r || { x: 0.42, y: 0.8, w: 64 / vw, h: 56 / vh };
        const w0 = q.w * vw, h0 = q.h * vh, w = w0 * bs, h = h0 * bs;
        const cx = q.x * vw + w0 / 2, cy = q.y * vh + h0 / 2;
        b.style.left = `${Math.max(0, Math.min(vw - w, cx - w / 2))}px`; b.style.top = `${Math.max(0, Math.min(vh - h, cy - h / 2))}px`;
        b.style.width = `${w}px`; b.style.height = `${h}px`;
      } else {
        b.style.left = b.style.top = b.style.width = b.style.height = '';
      }
    }
  }
  function rectToStore(r) {
    const bs = bsNow();
    const w0 = r.width / bs, h0 = r.height / bs;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return { x: (cx - w0 / 2) / vw, y: (cy - h0 / 2) / vh, w: w0 / vw, h: h0 / vh };
  }
  function capturePad() {
    const cp = {};
    for (const b of padButtons()) {
      const r = b.getBoundingClientRect();
      if (r.width === 0) continue;
      cp[b.dataset.action] = rectToStore(r);
    }
    return cp;
  }
  let editSel = null, editReturn = null, editWasHidden = false;
  function openPadEditor() {
    editReturn = settingsReturn;
    showOverlay(null);
    if (settings.controls !== 'buttons') { settings.controls = 'buttons'; layout(); }
    editWasHidden = touchEl.classList.contains('hidden');
    touchEl.classList.remove('hidden');
    if (!settings.customPad) { settings.customPad = capturePad(); applyCustomPad(); }
    touchEl.classList.add('editing');
    input.editing = true;
    $('pad-editor').classList.remove('hidden');
    selectBtn(padButtons().find((b) => b.dataset.action === 'cw') || padButtons()[0]);
  }
  function closePadEditor() {
    if (editSel) editSel.classList.remove('sel');
    editSel = null;
    touchEl.classList.remove('editing');
    input.editing = false;
    $('pad-editor').classList.add('hidden');
    if (editWasHidden) touchEl.classList.add('hidden');
    saveSettings();
    buildSettings();
    showOverlay('settings');
    settingsReturn = editReturn || 'menu';
  }
  function storeBtn(b) {
    settings.customPad[b.dataset.action] = rectToStore(b.getBoundingClientRect());
  }
  function selectBtn(b) {
    if (editSel) editSel.classList.remove('sel');
    editSel = b;
    if (b) { b.classList.add('sel'); syncSizeSliders(); }
    $('pe-sel').textContent = b ? `已選：${b.getAttribute('aria-label') || b.dataset.action}` : '先點選一顆按鍵';
  }
  function syncSizeSliders() {
    if (!editSel) return;
    const r = editSel.getBoundingClientRect();
    $('pe-w').value = Math.round(r.width); $('pe-h').value = Math.round(r.height);
    $('pe-w-v').textContent = `${Math.round(r.width)}px`; $('pe-h-v').textContent = `${Math.round(r.height)}px`;
    $('pe-all').value = Math.round(bsNow() * 100); $('pe-all-v').textContent = `${Math.round(bsNow() * 100)}%`;
  }
  function setSelSize(w, hgt) {
    if (!editSel) return;
    const r = editSel.getBoundingClientRect();
    w = w == null ? r.width : Math.max(36, Math.min(vw * 0.9, w));
    hgt = hgt == null ? r.height : Math.max(32, Math.min(vh * 0.5, hgt));
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    editSel.style.width = `${w}px`; editSel.style.height = `${hgt}px`;
    editSel.style.left = `${Math.max(0, Math.min(vw - w, cx - w / 2))}px`;
    editSel.style.top = `${Math.max(0, Math.min(vh - hgt, cy - hgt / 2))}px`;
    storeBtn(editSel);
    syncSizeSliders();
  }
  for (const b of padButtons()) {
    let drag = null;
    b.addEventListener('pointerdown', (e) => {
      if (!input.editing) return;
      e.preventDefault();
      selectBtn(b);
      const r = b.getBoundingClientRect();
      drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { b.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    b.addEventListener('pointermove', (e) => {
      if (!input.editing || !drag || drag.id !== e.pointerId) return;
      const r = b.getBoundingClientRect();
      const x = Math.max(0, Math.min(vw - r.width, e.clientX - drag.dx));
      const y = Math.max(0, Math.min(vh - r.height, e.clientY - drag.dy));
      b.style.left = `${x}px`; b.style.top = `${y}px`;
    });
    const end = (e) => { if (!input.editing || !drag || drag.id !== e.pointerId) return; drag = null; storeBtn(b); syncSizeSliders(); };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
  }
  function resizeSel(k) {
    if (!editSel) return;
    const r = editSel.getBoundingClientRect();
    setSelSize(r.width * k, r.height * k);
  }

  function boardInfo() { return { x: bx, y: by, w: cell * 10, h: cell * VIS, c: cell, cx: bx + cell * 5, cy: by + cell * 10 }; }

  // ================= 特效（Tetris Effect 共感覺引擎） =================
  const fx = {
    missiles: [], particles: [], flashes: [], rings: [], streaks: [], popups: [],
    lockFlash: [], shards: [], waves: [],
    afterimages: [], spinRings: [], dropBars: [], gridRipples: [], anamorphic: [], speedLines: [],
    shake: 0, pulse: 0, aberr: 0, flash: 0, impact: 0, impactV: 0, rowOff: null, rowT: 1,
  };
  // 動態 3D 運鏡物理（微傾、平移回彈、節拍呼吸與 Fever 能量）
  const cam = { x: 0, vx: 0, rot: 0, vrot: 0, zoom: 0, vzoom: 0, fever: 0 };
  let lastCurX = 4, lastCurY = 0, lastCurRot = 0, lastCurType = null;
  // 即時 20 段音訊光譜平滑陣列（供棋盤兩側聲光能量軌使用）
  const SPEC_N = 20;
  const specSmooth = new Float32Array(SPEC_N);

  // 3D 景深共感覺光粒宇宙（環繞棋盤前後景漂浮、隨音樂加速、Zone 時化為星光漩渦）
  const synField = { pts: [], rush: 0, vortex: 0, init: false };
  function makeSynPt(far) {
    const a = Math.random() * Math.PI * 2;
    const rad = 0.25 + Math.random() * 1.45;
    return {
      x: Math.cos(a) * rad * 1.15,
      y: Math.sin(a) * rad * 0.9,
      z: far ? 2.4 + Math.random() * 0.9 : 0.28 + Math.random() * 2.8,
      vz: 0.16 + Math.random() * 0.34,
      ang: a,
      omega: (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.22),
      r: 0.7 + Math.random() * 1.85,
      ph: Math.random() * Math.PI * 2,
      tint: Math.random(),
      px: 0, py: 0, hasPrev: false,
    };
  }
  function ensureSynField() {
    const target = fxLevel() === 'low' ? 34 : 108;
    if (synField.pts.length < target) {
      while (synField.pts.length < target) synField.pts.push(makeSynPt(false));
    } else if (synField.pts.length > target) {
      synField.pts.length = target;
    }
    synField.init = true;
  }
  function updateSynField(dt) {
    ensureSynField();
    const s = dt / 1000;
    synField.rush *= Math.pow(0.06, s);
    const zK = zoneFx.on;
    const speedMult = (0.65 + beat * 1.35 + midEnergy * 0.75 + cam.fever * 1.1 + synField.rush * 4.5) * (1 - zK * 0.62);
    const swirlMult = 1 + cam.fever * 1.2 + zK * 3.2;
    for (const p of synField.pts) {
      // 緩慢螺旋環繞 + 朝鏡頭推進
      const da = p.omega * swirlMult * s;
      const ca = Math.cos(da), sa = Math.sin(da);
      const nx = p.x * ca - p.y * sa;
      const ny = p.x * sa + p.y * ca;
      p.x = nx; p.y = ny;
      p.z -= p.vz * speedMult * s;
      p.ph += s * (1.8 + highEnergy * 2.5);
      if (p.z < 0.16) {
        const np = makeSynPt(true);
        p.x = np.x; p.y = np.y; p.z = np.z; p.vz = np.vz; p.r = np.r; p.omega = np.omega; p.tint = np.tint; p.hasPrev = false;
      }
    }
  }

  const maxParticles = () => (fxLevel() === 'low' ? 160 : 560);
  function addParticle(p) { if (fx.particles.length < maxParticles()) fx.particles.push(p); }
  function burst(x, y, color, n, speed, life, gravity) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = speed * (0.3 + Math.random() * 0.9);
      addParticle({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life * (0.6 + Math.random() * 0.6), size: cell * (0.07 + Math.random() * 0.13), color, g: gravity || 0 });
    }
  }
  function cellPos(x, y) { return [bx + x * cell, by + (y - HIDDEN) * cell]; }
  function pieceCenter(p) {
    const cells = SHAPES[p.type][p.rot];
    let sx = 0, sy = 0;
    for (const [cx, cy] of cells) { sx += p.x + cx + 0.5; sy += p.y + cy + 0.5; }
    return [bx + (sx / cells.length) * cell, by + (sy / cells.length - HIDDEN) * cell];
  }

  function updateFx(dt) {
    const s = dt / 1000;
    for (let i = fx.particles.length - 1; i >= 0; i--) {
      const p = fx.particles[i];
      p.life -= s; if (p.life <= 0) { fx.particles.splice(i, 1); continue; }
      p.vy += p.g * s; p.x += p.vx * s; p.y += p.vy * s;
    }
    for (let i = fx.missiles.length - 1; i >= 0; i--) {
      const m = fx.missiles[i];
      m.t += s;
      if (m.t >= m.life) { burst(m.x1, m.y1, m.color, fxLevel() === 'low' ? 5 : 14, cell * 5, 0.45, 0); fx.missiles.splice(i, 1); }
    }
    for (const arr of [fx.flashes, fx.rings, fx.streaks, fx.popups, fx.lockFlash, fx.afterimages, fx.spinRings, fx.dropBars, fx.gridRipples, fx.anamorphic, fx.speedLines]) {
      for (let i = arr.length - 1; i >= 0; i--) { arr[i].t += s; if (arr[i].t >= arr[i].life) arr.splice(i, 1); }
    }
    fx.shake *= Math.pow(0.0008, s);
    fx.pulse *= Math.pow(0.05, s);
    fx.aberr *= Math.pow(0.02, s);
    fx.flash *= Math.pow(0.004, s);
    // 撞擊彈簧（場地被硬降撞得往下沉再彈回）
    const k = 520, damp = 22;
    fx.impactV += (-k * fx.impact - damp * fx.impactV) * s;
    fx.impact += fx.impactV * s;
    // 3D 運鏡彈簧物理（水平微移、微幅傾斜、縮放回彈）
    cam.vx += (-180 * cam.x - 18 * cam.vx) * s;
    cam.x = Math.max(-cell * 0.45, Math.min(cell * 0.45, cam.x + cam.vx * s));
    cam.vrot += (-220 * cam.rot - 19 * cam.vrot) * s;
    cam.rot = Math.max(-0.016, Math.min(0.016, cam.rot + cam.vrot * s));
    cam.vzoom += (-160 * cam.zoom - 16 * cam.vzoom) * s;
    cam.zoom = Math.max(-0.03, Math.min(0.055, cam.zoom + cam.vzoom * s));
    const targetFever = game ? Math.min(1, (game.combo >= 2 ? 0.25 + game.combo * 0.14 : 0) + (game.b2b ? 0.28 : 0)) : 0;
    cam.fever += (targetFever - cam.fever) * Math.min(1, s * (targetFever > cam.fever ? 5 : 0.7));

    if (fx.rowT < 1) fx.rowT = Math.min(1, fx.rowT + s / 0.2);
    for (let i = fx.shards.length - 1; i >= 0; i--) {
      const p = fx.shards[i];
      p.life -= s; if (p.life <= 0) { fx.shards.splice(i, 1); continue; }
      p.vy += cell * 30 * s; p.x += p.vx * s; p.y += p.vy * s; p.rot += p.vr * s;
    }
    for (let i = fx.waves.length - 1; i >= 0; i--) { fx.waves[i].t += s; if (fx.waves[i].t >= fx.waves[i].life) fx.waves.splice(i, 1); }
    if (mode === 'over') overFade = Math.min(1, overFade + s * 1.2);
  }

  // ================= 遊戲事件 =================
  let lastWasHardDrop = false;
  // 音樂強度：關內每消 2 行升一階；越後面的關卡起點越高，不會退回安靜
  const musicStage = () => {
    if (!game) return 0;
    // 每關都是一首完整的歌：前奏 → 主歌 → 主歌二 → 副歌 → 副歌二 → 最終副歌（升 Key）
    const lpl = game.settings.linesPerLevel;
    const f = (game.lines % lpl) / lpl;
    let st = 0;
    for (const x of [0.1, 0.3, 0.5, 0.7, 0.87]) if (f >= x) st++;
    return Math.max(st, Math.min(1, Math.floor((game.level - 1) / 4)));
  };
  // 每輪完所有場景，下一輪曲速加快
  const musicRate = () => (game ? 1 + 0.05 * Math.min(3, Math.floor((game.level - 1) / THEMES.length)) : 1);
  function onGameEvent(type, d) {
    const cur = game && game.cur;
    const pxPos = cur ? cur.x + 1.5 : 4.5;
    const low = fxLevel() === 'low';
    switch (type) {
      case 'spawn':
        if (cur) { lastCurX = cur.x; lastCurY = cur.y; lastCurRot = cur.rot; lastCurType = cur.type; }
        break;
      case 'move': {
        Snd.play('move', { x: pxPos });
        if (cur) {
          const dir = (d && d.dir) || (lastCurType === cur.type ? Math.sign(cur.x - lastCurX) : 0);
          if (dir !== 0) {
            cam.vx += dir * cell * 1.5;
            cam.vrot += dir * 0.022;
            if (!low) {
              fx.afterimages.push({ type: cur.type, x: cur.x - dir, y: cur.y, rot: cur.rot, t: 0, life: 0.16 });
              if (fx.afterimages.length > 8) fx.afterimages.shift();
              const [pcx, pcy] = pieceCenter(cur);
              for (let i = 0; i < 3; i++) {
                addParticle({ x: pcx + (Math.random() - 0.5) * cell * 1.8, y: pcy + (Math.random() - 0.5) * cell * 1.4, vx: -dir * cell * (1.8 + Math.random() * 2.4), vy: (Math.random() - 0.5) * cell * 1.5, life: 0.34, max: 0.34, size: cell * 0.085, color: COLORS[cur.type], g: 0 });
              }
            }
          }
          lastCurX = cur.x; lastCurY = cur.y; lastCurRot = cur.rot; lastCurType = cur.type;
        }
        break;
      }
      case 'rotate': {
        Snd.play('rotate', { x: pxPos });
        if (cur) {
          const [pcx, pcy] = pieceCenter(cur);
          const spinDir = (d && d.dir) || 1;
          cam.vrot += spinDir * 0.036;
          cam.vzoom += 0.028;
          if (!low) {
            fx.afterimages.push({ type: cur.type, x: lastCurX, y: lastCurY, rot: lastCurRot, t: 0, life: 0.22 });
            if (fx.afterimages.length > 8) fx.afterimages.shift();
          }
          fx.spinRings.push({ x: pcx, y: pcy, color: COLORS[cur.type], dir: spinDir, t: 0, life: 0.34 });
          burst(pcx, pcy, COLORS[cur.type], low ? 3 : 8, cell * 4.4, 0.38, 0);
          lastCurX = cur.x; lastCurY = cur.y; lastCurRot = cur.rot; lastCurType = cur.type;
        }
        break;
      }
      case 'hold': {
        Snd.play('hold');
        cam.vzoom += 0.04;
        if (cur) {
          const [pcx, pcy] = pieceCenter(cur);
          burst(pcx, pcy, COLORS[cur.type], low ? 4 : 10, cell * 4.5, 0.42, 0);
          lastCurX = cur.x; lastCurY = cur.y; lastCurRot = cur.rot; lastCurType = cur.type;
        }
        break;
      }
      case 'hardDrop': {
        lastWasHardDrop = true;
        Snd.play('hardDrop', { x: d.x + 1.5 });
        const fin = SHAPES[d.type][d.rot].map(([cx, cy]) => [d.x + cx, d.y + cy]);
        const cols = {};
        for (const [x, y] of d.trail) cols[x] = Math.min(cols[x] == null ? 99 : cols[x], y);
        const finTop = {};
        let maxRow = 0, minCol = 99, maxCol = -99;
        for (const [x, y] of fin) {
          finTop[x] = Math.min(finTop[x] == null ? 99 : finTop[x], y);
          if (y > maxRow) maxRow = y;
          if (x < minCol) minCol = x;
          if (x > maxCol) maxCol = x;
        }
        if (d.dist > 0) for (const x in cols) fx.streaks.push({ x: +x, y0: cols[x], y1: finTop[x], color: COLORS[d.type], t: 0, life: 0.34 });
        const occupied = new Set(fin.map((c) => c.join()));
        for (const [x, y] of fin) {
          if (occupied.has(`${x},${y + 1}`)) continue;
          const [px, py] = cellPos(x, y + 1);
          burst(px + cell / 2, py, COLORS[d.type], low ? 3 : 10, cell * 7.2, 0.52, cell * 14);
        }
        // Tetris Effect 招牌硬降落地橫向光衝擊條與網格聲波
        const landY = by + (maxRow - HIDDEN + 1) * cell;
        const landX = bx + ((minCol + maxCol + 1) * 0.5) * cell;
        fx.dropBars.push({ x: landX, y: landY, color: COLORS[d.type], t: 0, life: 0.38 });
        fx.gridRipples.push({ x: landX, y: landY, color: COLORS[d.type], rMax: cell * 7.5, t: 0, life: 0.55 });
        fx.shake = Math.max(fx.shake, Math.min(1.2 + d.dist * 0.22, 5.5));
        fx.impactV += Math.min(35 + d.dist * 8.5, 220);
        cam.vzoom += Math.min(0.14, 0.038 + d.dist * 0.005);
        fx.aberr = Math.max(fx.aberr, Math.min(0.18 + d.dist * 0.032, 0.65));
        synField.rush = Math.min(1.2, synField.rush + 0.14);
        break;
      }
      case 'lock': {
        if (!lastWasHardDrop) { Snd.play('lock', { x: pxPos }); fx.impactV += 20; cam.vzoom += 0.025; }
        if (d.lines === 0) Snd.setBoost(0);
        lastWasHardDrop = false;
        const lockCol = d.type && COLORS[d.type] ? COLORS[d.type] : '#ffffff';
        fx.lockFlash.push({ cells: d.cells, color: lockCol, t: 0, life: 0.28 });
        // 落地共鳴波紋沿棋盤網格點陣擴散
        if (d.cells && d.cells.length) {
          let sx = 0, sy = 0;
          for (const [cx, cy] of d.cells) { sx += cx + 0.5; sy += cy - HIDDEN + 0.5; }
          fx.gridRipples.push({ x: bx + (sx / d.cells.length) * cell, y: by + (sy / d.cells.length) * cell, color: lockCol, rMax: cell * 5.2, t: 0, life: 0.48 });
        }
        if (d.tspin && d.lines === 0) {
          Snd.play('tspinNoLines');
          popup(['T-SPIN' + (d.mini ? ' MINI' : '')], '#d9a8ff');
          fx.pulse = Math.min(1, fx.pulse + 0.35);
        }
        lastCurType = null;
        break;
      }
      case 'clear': {
        const n = d.lines;
        if (n === 0) break;
        Snd.play('clear', d);
        Snd.setStage(musicStage());
        intensity = musicStage();
        {
          const lpl = game.settings.linesPerLevel;
          Snd.setBuild(vs ? game.pendingGarbage() >= 4 : lpl - (game.lines % lpl) <= 2);
        }
        Snd.setBoost(d.combo >= 2 ? d.combo : 0);
        levelStart.maxCombo = Math.max(levelStart.maxCombo, d.combo);
        const cxB = bx + cell * 5;
        for (const row of d.rows) {
          fx.flashes.push({ y: row.y, t: 0, life: 0.48 });
          // Tetris Effect 電影級橫向變形鏡頭光矛（貫穿全畫面）
          const ry = by + (row.y - HIDDEN + 0.5) * cell;
          fx.anamorphic.push({ y: ry, power: n >= 4 || d.tspin ? 1.35 : 0.7 + n * 0.16, t: 0, life: n >= 4 ? 0.78 : 0.52 });
          for (let x = 0; x < W; x++) {
            const t = ID_TYPE[row.row[x]];
            if (!t) continue;
            const [px, py] = cellPos(x, row.y);
            burst(px + cell / 2, py + cell / 2, COLORS[t], low ? 1 : 4, cell * (n >= 4 ? 15.5 : 9), 0.78, cell * 7.5);
            // 方塊碎片：整格方塊旋轉著飛散
            if (!low || x % 2 === 0) {
              const dir = (px + cell / 2 - cxB) / (cell * 5);
              const power = n >= 4 ? 1.65 : 1.05;
              fx.shards.push({
                type: t, x: px + cell / 2, y: py + cell / 2,
                vx: (dir * 9.5 + (Math.random() - 0.5) * 6) * cell * power,
                vy: -(6.5 + Math.random() * 8.5) * cell * power,
                rot: 0, vr: (Math.random() - 0.5) * 14, s: 0.55 + Math.random() * 0.35, life: 0.92, max: 0.92,
              });
            }
          }
        }
        // 上方方塊往下掉的動畫
        const cleared = d.rows.map((r) => r.y).sort((a, b) => b - a);
        const off = new Float32Array(H);
        let cnt = 0, ci = 0;
        for (let oy = H - 1; oy >= 0; oy--) {
          if (ci < cleared.length && cleared[ci] === oy) { cnt++; ci++; continue; }
          if (oy + cnt < H) off[oy + cnt] = -cnt;
        }
        fx.rowOff = off; fx.rowT = 0;
        const midY = (d.rows.reduce((a, r) => a + r.y, 0) / d.rows.length - HIDDEN + 0.5) * cell + by;
        fx.gridRipples.push({ x: cxB, y: midY, color: '#ffffff', rMax: cell * (9 + n * 3), t: 0, life: 0.72 });
        synField.rush = Math.min(2.4, synField.rush + 0.45 + n * 0.35 + (d.combo || 0) * 0.14);
        cam.vzoom += 0.08 + n * 0.048;
        cam.fever = Math.min(1, cam.fever + 0.25 + n * 0.15 + (d.combo || 0) * 0.1);
        if (n >= 4 || d.tspin || d.pc || d.zone) {
          fx.waves.push({ x: cxB / vw, y: midY / vh, t: 0, life: 0.92, s: n >= 4 || d.zone ? 1.15 : 0.78 });
          fx.aberr = Math.max(fx.aberr, n >= 4 || d.zone ? 1.35 : 1.0);
          fx.flash = Math.max(fx.flash, n >= 4 || d.zone ? 0.26 : 0.18);
          // 徑向星光速度線爆發
          const slCount = low ? 10 : 28;
          for (let i = 0; i < slCount; i++) {
            fx.speedLines.push({ a: (i / slCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2, len: 0.28 + Math.random() * 0.35, w: 1.2 + Math.random() * 2.2, t: 0, life: 0.55 + Math.random() * 0.25 });
          }
        } else if (n >= 2) {
          fx.waves.push({ x: cxB / vw, y: midY / vh, t: 0, life: 0.65, s: 0.42 });
        }
        if (scene) scene.burst(Object.assign({}, d, { rows: d.rows.map((r) => ({ vy: r.y - HIDDEN })) }), boardInfo());
        const names = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];
        const lines = [];
        if (d.zone) lines.push(zoneName(n), `${n} LINES`);
        else if (d.tspin) lines.push('T-SPIN' + (d.mini ? ' MINI' : '') + (n ? ' ' + names[n] : ''));
        else lines.push(names[n]);
        if (d.b2b) lines.push('BACK-TO-BACK');
        if (d.combo > 0) lines.push(`${d.combo} COMBO`);
        if (d.pc) lines.push('PERFECT CLEAR');
        popup(lines, d.zone ? '#e6f6ff' : n >= 4 || d.tspin ? '#ffe98a' : '#ffffff');
        fx.shake = Math.max(fx.shake, 3 + n * 2.6);
        fx.pulse = Math.min(1, fx.pulse + 0.3 + n * 0.2);
        if (n >= 4 || d.pc || d.zone) fx.rings.push({ t: 0, life: 0.95 });
        else if (n >= 2) fx.rings.push({ t: 0, life: 0.62, small: true });
        break;
      }
      case 'levelUp': {
        const idx = themeFor(d.level);
        Snd.setBuild(false);
        intensity = musicStage();
        Snd.play('levelUp');
        synField.rush = Math.min(2.5, synField.rush + 1.4);
        if (vs) {
          // 對戰：沒有過場、沒有減速獎勵，場景與音樂慢慢轉換
          Snd.playSong(nextSong(idx), musicStage(), musicRate());
          setTheme(idx);
          popup([`LEVEL ${d.level}`, THEMES[idx].name], '#8be9ff');
          fx.rings.push({ t: 0, life: 1.1 });
          fx.pulse = Math.max(fx.pulse, 0.6);
          break;
        }
        if (settings.transitions && mode === 'playing') {
          startTransition(idx, d.level);
          break;
        }
        Snd.playSong(nextSong(idx), musicStage(), musicRate());
        setTheme(idx);
        popup([`LEVEL ${d.level}`, '過關獎勵：速度放慢'], '#8be9ff');
        fx.rings.push({ t: 0, life: 1.1 });
        fx.pulse = 1;
        fx.waves.push({ x: (bx + cell * 5) / vw, y: (by + cell * 10) / vh, t: 0, life: 1.2, s: 1.2 });
        fx.flash = Math.max(fx.flash, 0.35);
        break;
      }
      case 'attack': if (vs) vsSendAttack(d.lines); break;
      case 'zoneStart':
        Snd.setZone(true); Snd.play('zoneStart');
        zoneFx.on = 1; zoneFx.crescendo = false;
        popup(['ZONE'], '#e6eeff');
        fx.flash = Math.max(fx.flash, 0.38); fx.pulse = 1;
        cam.vzoom += 0.16;
        fx.anamorphic.push({ y: by + cell * 10, power: 1.4, t: 0, life: 0.9 });
        fx.waves.push({ x: (bx + cell * 5) / vw, y: (by + cell * 10) / vh, t: 0, life: 1.15, s: 1.3 });
        if (navigator.vibrate && settings.haptics) navigator.vibrate([20, 40, 20]);
        break;
      case 'zoneLine': {
        Snd.play('zoneLine', d);
        zoneFx.hit = 1;
        cam.vzoom += 0.06;
        const yb = by + cell * VIS;
        fx.anamorphic.push({ y: yb - cell * (d.total - 0.5), power: 1.0, t: 0, life: 0.55 });
        for (let i = 0; i < (low ? 10 : 28); i++) addParticle({ x: bx + Math.random() * cell * 10, y: yb - Math.random() * cell * d.total, vx: (Math.random() - 0.5) * cell * 7.5, vy: -Math.random() * cell * 7.5, life: 0.85, max: 0.85, size: cell * 0.13, color: '#e6f5ff', g: 0 });
        break;
      }
      case 'zoneEnd':
        Snd.setZone(false); zoneFx.crescendo = false;
        if (d.lines) {
          Snd.play('zoneEnd', d);
          synField.rush = Math.min(2.8, synField.rush + 1.8);
          fx.anamorphic.push({ y: by + cell * (VIS - d.lines * 0.5), power: 1.6, t: 0, life: 0.95 });
        }
        break;
      case 'garbageQueued':
        if (!vs) break;
        Snd.play('warn');
        missile(oppBoardCenter(), meterTop(), d.lines, '#ff5d6c', 0.55);
        Snd.setBuild(game.pendingGarbage() >= 4);
        break;
      case 'garbageCancel':
        if (!vs) break;
        popup([`抵銷 ${d.lines}`], '#8be9ff');
        Snd.setBuild(game.pendingGarbage() >= 4);
        break;
      case 'garbage': {
        if (!vs) break;
        Snd.play('garbage');
        Snd.setBuild(game.pendingGarbage() >= 4);
        fx.shake = Math.max(fx.shake, 4 + d.lines * 1.2);
        fx.impactV -= Math.min(60 + d.lines * 20, 220);
        fx.aberr = Math.max(fx.aberr, 0.5);
        for (let i = 0; i < Math.min(d.lines, 8); i++) {
          const [px, py] = cellPos(0, H - 1 - i);
          for (let x = 0; x < W; x += 2) burst(px + x * cell + cell / 2, py + cell / 2, '#ff6b7a', 1, cell * 6, 0.5, cell * 10);
        }
        if (navigator.vibrate && settings.haptics) navigator.vibrate(30);
        break;
      }
      case 'gameOver':
        Snd.setZone(false);
        if (vs) {
          Snd.setBoost(0); Snd.setBuild(false); Snd.play('gameOver');
          input.releaseAll();
          vsLocalDead();
          break;
        }
        Snd.stopMusic(2);
        Snd.setBoost(0);
        Snd.setBuild(false);
        Snd.play('gameOver');
        mode = 'over'; overDelay = 1.1; overFade = 0; overShown = false;
        input.releaseAll();
        break;
    }
  }
  // Zone 結算名稱（沿用 Tetris Effect 的說法）
  function zoneName(n) {
    if (n >= 20) return 'ULTIMATRIS';
    if (n >= 18) return 'PERFECTRIS';
    if (n >= 16) return 'DECAHEXATRIS';
    if (n >= 12) return 'DODECATRIS';
    if (n >= 8) return 'OCTORIS';
    return 'ZONE CLEAR';
  }
  const zoneFx = { on: 0, hit: 0, crescendo: false };
  function popup(lines, color) { fx.popups.push({ lines, color, t: 0, life: 1.5 }); if (fx.popups.length > 3) fx.popups.shift(); }

  // ================= 遊戲流程 =================
  function startGame(opts) {
    const versus = !!(opts && opts.versus);
    if (!versus && vs) cleanupVs();
    ensureAudio();
    input.releaseAll();
    const lv = versus ? 1 : Math.max(1, Math.min(THEMES.length, settings.startLevel | 0));
    if (!versus) newSoloOrder();
    const diff = DIFFICULTY[settings.difficulty] || DIFFICULTY.relaxed;
    game = versus
      ? new E.Game({ seed: opts.seed, settings: vsGameSettings(), onEvent: onGameEvent })
      : new E.Game({ settings: { das: settings.das, arr: settings.arr, sdf: settings.sdf, startLevel: lv, linesPerLevel: diff.linesPerLevel, gravityScale: diff.gravityScale, reward: diff.reward, zone: true }, onEvent: onGameEvent });
    levelStart = { time: 0, score: 0, lines: 0, maxCombo: 0 };
    tr = null;
    fx.particles.length = 0; fx.flashes.length = 0; fx.rings.length = 0; fx.streaks.length = 0; fx.popups.length = 0; fx.lockFlash.length = 0;
    fx.afterimages.length = 0; fx.spinRings.length = 0; fx.dropBars.length = 0; fx.gridRipples.length = 0; fx.anamorphic.length = 0; fx.speedLines.length = 0;
    cam.x = 0; cam.vx = 0; cam.rot = 0; cam.vrot = 0; cam.zoom = 0; cam.vzoom = 0; cam.fever = 0; synField.rush = 0;
    fx.shards.length = 0; fx.waves.length = 0; fx.missiles.length = 0; fx.aberr = 0; fx.flash = 0; fx.impact = 0; fx.impactV = 0; fx.rowT = 1;
    fx.shake = 0; fx.pulse = 0; overFade = 0; overShown = false; lastWasHardDrop = false;
    const idx = themeFor(lv);
    setTheme(idx);
    Snd.setMuffled(false);
    Snd.setBoost(0);
    Snd.setBuild(false);
    Snd.setZone(false); zoneFx.on = 0; zoneFx.crescendo = false;
    intensity = musicStage();
    Snd.playSong(nextSong(idx), musicStage(), musicRate());
    mode = 'countdown'; countdown = 2.2; lastCount = 4;
    showOverlay(null);
    touchEl.classList.toggle('hidden', settings.controls === 'off');
    layout();
    requestWake();
  }
  function pauseGame() {
    if (mode !== 'playing' && mode !== 'transition') return;
    resumeMode = mode;
    mode = 'paused'; input.releaseAll(); showOverlay('pause'); Snd.setMuffled(true); Snd.play('ui');
  }
  function resumeGame() {
    if (mode !== 'paused') return;
    mode = resumeMode || 'playing'; showOverlay(null); Snd.setMuffled(false); Snd.play('ui');
  }
  function toMenu() {
    cleanupVs();
    Snd.setZone(false); zoneFx.on = 0;
    mode = 'menu'; input.releaseAll(); game = null; showOverlay('menu');
    layout();
    touchEl.classList.add('hidden');
    $('best-score').textContent = getBest().toLocaleString();
    setTheme(0);
    Snd.setMuffled(false);
    if (audioStarted) Snd.playSong(THEMES[0].name, 0);
    releaseWake();
  }

  // ================= 對戰 =================
  // 電腦對戰：另一個 Engine.Game + LumenBot；連線對戰：LumenNet（PeerJS），房主判定每局勝負。
  // 訊息：hello{name,rounds} round{r,seed,rounds,lpl,gs} atk{n,r} b{s,p,l,a,n} dead{r}
  //       result{r,hostWon,wins,over} rematch ping{ts} pong{ts} bye full
  const ROUND_NAMES = { 1: '一局決勝', 3: '三戰兩勝', 5: '五戰三勝' };
  const CPU_NAMES = { easy: '電腦・簡單', normal: '電腦・普通', hard: '電腦・困難' };
  const myName = () => (settings.name || '').trim().slice(0, 12) || '玩家';
  const needWins = () => Math.ceil((vs ? vs.rounds : 1) / 2);
  const randSeed = () => (Math.random() * 4294967296) >>> 0;
  function vsGameSettings() {
    return { das: settings.das, arr: settings.arr, sdf: settings.sdf, startLevel: 1, linesPerLevel: vs.lpl, gravityScale: vs.gs, reward: 1 };
  }
  function newVs(o) {
    return Object.assign({
      kind: 'cpu', isHost: true, rounds: 3, lpl: 12, gs: 0.55, round: 0, wins: [0, 0], oppName: null, code: null,
      opp: { s: '', p: 0, l: 1, a: 0, n: 0 }, oppGame: null, bot: null, net: null, started: false, matchOver: false,
      decided: false, banner: null, oppDead: false, localDead: false, myReady: false, oppReady: false,
      rtt: 0, lastSnap: 0, lastRecv: 0, lagging: false, quitOpen: false, gone: false, pingTimer: null,
      tot: { atk: 0, lines: 0, pieces: 0, time: 0 },
    }, o);
  }
  const forgetHostRoom = () => { try { sessionStorage.removeItem('lumen.hostRoom'); } catch (_) { /* ignore */ } };
  function cleanupVs() {
    forgetHostRoom();
    if (!vs) return;
    const v = vs;
    vs = null;
    clearInterval(v.pingTimer);
    if (v.net) { try { v.net.send({ t: 'bye' }); } catch (_) { /* ignore */ } setTimeout(() => v.net.close(), 120); }
    Snd.setBuild(false);
    fx.missiles.length = 0;
  }
  function snapshot(g) {
    const b = [];
    for (let y = HIDDEN; y < H; y++) b.push(Array.from(g.board[y]));
    if (g.cur && !g.over) {
      const id = ID_TYPE.indexOf(g.cur.type);
      for (const [x, y] of g.cellsOf(g.cur)) if (y >= HIDDEN && x >= 0 && x < W) b[y - HIDDEN][x] = id;
    }
    return b.map((r) => r.join('')).join('');
  }

  // ---------- 選單 ----------
  function openVersus() {
    cleanupVs();
    $('vs-name').value = settings.name || '';
    $('vs-name').classList.remove('need');
    for (const b of $('vs-rounds').children) b.classList.toggle('on', +b.dataset.v === +settings.vsRounds);
    showOverlay('versus');
  }
  function needName() {
    if ((settings.name || '').trim()) return true;
    const el = $('vs-name');
    el.classList.add('need'); el.placeholder = '請先輸入暱稱'; el.focus();
    return false;
  }
  function roomStatus(text, err) { const el = $('room-status'); el.textContent = text; el.classList.toggle('err', !!err); }
  function updateRoom() {
    if (!vs || vs.kind !== 'net') return;
    $('room-title').textContent = vs.isHost ? '你的房間' : '加入房間';
    $('room-code').textContent = vs.code || '';
    $('room-share').classList.toggle('hidden', !(vs.isHost && vs.code));
    const pl = $('room-players');
    pl.innerHTML = '';
    const row = (name, tag, empty) => {
      const d = document.createElement('div');
      if (empty) { d.className = 'empty'; d.textContent = name; } else { const sp = document.createElement('span'); sp.textContent = tag; d.append(name, sp); }
      pl.append(d);
    };
    row(myName(), vs.isHost ? '你・房主' : '你');
    if (vs.oppName) row(vs.oppName, `${vs.isHost ? '對手' : '房主'}${vs.rtt ? `・延遲 ${Math.round(vs.rtt)} ms` : ''}`);
    else row(vs.isHost ? '等待對手加入…' : '連線中…', '', true);
    $('room-info').textContent = `賽制：${ROUND_NAMES[vs.rounds] || ''}${vs.isHost ? '' : '（房主決定）'}`;
    const st = $('room-start');
    st.classList.toggle('hidden', !vs.isHost);
    st.disabled = !(vs.net && vs.net.connected && vs.oppName);
  }
  function netHandlers(my) {
    return {
      connected: () => {
        if (vs !== my) return;
        my.gone = false; my.lastRecv = performance.now();
        my.net.send({ t: 'hello', name: myName(), rounds: my.isHost ? my.rounds : 0 });
        clearInterval(my.pingTimer);
        my.pingTimer = setInterval(() => { if (my.net && my.net.connected) my.net.send({ t: 'ping', ts: performance.now() }); }, 1000);
        roomStatus(my.isHost ? '對手已加入！按「開始比賽」' : '已連線，等待房主開始比賽…');
        updateRoom();
      },
      data: (m) => { if (vs === my) onNetData(m); },
      closed: () => { if (vs === my) onNetClosed(); },
      error: (msg) => {
        if (vs !== my) return;
        if (mode === 'menu') roomStatus(msg, true);
        else if (mode === 'vsdone') $('vr-note').textContent = msg;
      },
      unstable: () => { if (vs === my) my.lagging = true; },
      revived: () => { if (vs === my && mode === 'menu' && !my.oppName) roomStatus('房間已恢復，等待對手加入…'); },
      retry: (n, why) => {
        if (vs !== my || mode !== 'menu') return;
        roomStatus(why === 'peer-unavailable' ? `還找不到房間，持續嘗試中（第 ${n} 次）…\n請房主回到遊戲的房間畫面` : `連線中，持續嘗試（第 ${n} 次）…`);
      },
    };
  }
  async function createRoom(preferred) {
    if (typeof preferred !== 'string') preferred = null;
    if (!needName()) return;
    cleanupVs();
    const diff = DIFFICULTY[settings.difficulty] || DIFFICULTY.relaxed;
    const my = vs = newVs({ kind: 'net', isHost: true, rounds: +settings.vsRounds || 3, lpl: diff.linesPerLevel, gs: diff.gravityScale });
    showOverlay('room'); updateRoom(); roomStatus('正在建立房間…');
    my.net = new window.LumenNet.Net(netHandlers(my));
    try {
      const code = await my.net.host(preferred);
      if (vs !== my) { my.net.close(); return; }
      my.code = code;
      try { sessionStorage.setItem('lumen.hostRoom', JSON.stringify({ code, t: Date.now() })); } catch (_) { /* ignore */ }
      roomStatus('把房號或邀請連結傳給朋友，傳完請回到這個畫面等待');
      updateRoom();
    } catch (e) { if (vs === my) roomStatus((e && e.message) || '建立房間失敗', true); }
  }
  async function joinRoom(code) {
    if (!needName()) return;
    code = String(code || '').replace(/\D/g, '');
    if (code.length !== 4) { $('vs-code').focus(); return; }
    cleanupVs();
    const my = vs = newVs({ kind: 'net', isHost: false, code });
    showOverlay('room'); updateRoom(); roomStatus(`正在連線到房間 ${code}…`);
    my.net = new window.LumenNet.Net(netHandlers(my));
    try {
      await my.net.join(code);
    } catch (e) {
      if (vs !== my) return;
      roomStatus((e && e.message) || '連線失敗', true);
      my.net.close();
    }
  }
  async function shareRoom() {
    if (!vs || !vs.code) return;
    const url = `${location.origin}${location.pathname}?room=${vs.code}`;
    const text = `來跟我玩狗狗哇沙米光律方塊對戰！房號 ${vs.code}`;
    try {
      if (navigator.share) { await navigator.share({ title: '狗狗哇沙米光律方塊', text, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); roomStatus('已複製邀請連結'); } catch (_) { roomStatus(url); }
  }
  function startCpu(level) {
    cleanupVs();
    const diff = DIFFICULTY[settings.difficulty] || DIFFICULTY.relaxed;
    vs = newVs({ kind: 'cpu', cpuLevel: level, rounds: +settings.vsRounds || 3, oppName: CPU_NAMES[level], lpl: diff.linesPerLevel, gs: diff.gravityScale });
    beginMatch();
  }

  // ---------- 連線訊息 ----------
  function onNetData(m) {
    if (!m || typeof m !== 'object') return;
    vs.lastRecv = performance.now();
    vs.lagging = false;
    switch (m.t) {
      case 'hello':
        vs.oppName = String(m.name || '對手').slice(0, 12);
        if (!vs.isHost && ROUND_NAMES[m.rounds]) vs.rounds = m.rounds;
        updateRoom();
        break;
      case 'round':
        if (vs.isHost) break;
        if (ROUND_NAMES[m.rounds]) vs.rounds = m.rounds;
        vs.lpl = +m.lpl || 12; vs.gs = +m.gs || 0.55;
        if (m.r === 1) { vs.wins = [0, 0]; vs.tot = { atk: 0, lines: 0, pieces: 0, time: 0 }; vs.matchOver = false; vs.myReady = vs.oppReady = false; }
        vs.started = true;
        startRound(m.r, m.seed >>> 0);
        break;
      case 'atk':
        if (m.r === vs.round && game && !game.over && !vs.decided) game.receiveGarbage(Math.min(20, m.n | 0));
        break;
      case 'b':
        if (typeof m.s === 'string') vs.opp = { s: m.s.slice(0, 200), p: m.p | 0, l: m.l | 0, a: m.a | 0, n: m.n | 0 };
        break;
      case 'dead':
        if (vs.isHost && m.r === vs.round) roundDecided(true);
        break;
      case 'result':
        if (vs.isHost || m.r !== vs.round || vs.decided) break;
        vs.decided = true;
        vs.wins = [m.wins[0] | 0, m.wins[1] | 0];
        showRoundEnd(!m.hostWon, !!m.over);
        break;
      case 'rematch':
        vs.oppReady = true;
        updateResultBtn();
        if (vs.isHost && vs.myReady) beginMatch();
        break;
      case 'ping': vs.net.send({ t: 'pong', ts: m.ts }); break;
      case 'pong':
        vs.rtt = vs.rtt ? vs.rtt * 0.7 + (performance.now() - m.ts) * 0.3 : performance.now() - m.ts;
        if (mode === 'menu') updateRoom();
        break;
      case 'full': roomStatus('這個房間已經有兩個人了', true); break;
      case 'bye': onNetClosed(); break;
    }
  }
  function onNetClosed() {
    if (!vs || vs.kind !== 'net' || vs.gone) return;
    vs.gone = true;
    clearInterval(vs.pingTimer);
    if (vs.started && !vs.matchOver && mode !== 'menu') {
      finishMatch(true, `${vs.oppName || '對手'} 已離線，你獲勝`);
    } else if (mode === 'vsdone') {
      $('vr-note').textContent = `${vs.oppName || '對手'} 已離開`;
      updateResultBtn();
    } else {
      vs.oppName = null; vs.rtt = 0;
      if (vs.isHost) roomStatus('對手離開了，等待新的對手加入…');
      else roomStatus('和房主的連線中斷了', true);
      updateRoom();
    }
  }

  // ---------- 比賽流程 ----------
  function beginMatch() {
    forgetHostRoom();
    vs.wins = [0, 0]; vs.tot = { atk: 0, lines: 0, pieces: 0, time: 0 };
    vs.matchOver = false; vs.started = true; vs.myReady = vs.oppReady = false;
    hostStartRound(1);
  }
  function hostStartRound(r) {
    const seed = randSeed();
    if (vs.kind !== 'net') { startRound(r, seed); return; }
    vs.net.send({ t: 'round', r, seed, rounds: vs.rounds, lpl: vs.lpl, gs: vs.gs });
    // 房主晚半個往返時間再開始，讓兩邊倒數大致同步
    const delay = Math.min(250, (vs.rtt || 0) / 2);
    const my = vs;
    if (delay > 5) setTimeout(() => { if (vs === my) startRound(r, seed); }, delay);
    else startRound(r, seed);
  }
  // 對戰場景順序：每局用這局的種子洗牌，兩邊（同種子）看到同一套隨機順序
  function shuffledThemes(seed) {
    let a = (seed ^ 0x5bd1e995) >>> 0;
    const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const order = THEMES.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // 加權關卡（球場）：每一局出現兩次，第 3～6 關隨機一次、第 9～12 關隨機一次
    const fav = THEMES.findIndex((th) => th.favor);
    if (fav >= 0) {
      order.splice(order.indexOf(fav), 1);
      order.splice(2 + Math.floor(rnd() * 4), 0, fav);
      order.splice(8 + Math.floor(rnd() * 4), 0, fav);
    }
    return order;
  }
  function startRound(r, seed) {
    vs.themeOrder = shuffledThemes(seed);
    Object.assign(vs, { round: r, seed, decided: false, banner: null, oppDead: false, localDead: false, quitOpen: false, lastRecv: performance.now(), lagging: false });
    vs.opp = { s: '', p: 0, l: 1, a: 0, n: 0 };
    startGame({ versus: true, seed });
    if (vs.kind === 'cpu') {
      vs.oppGame = new E.Game({ seed, settings: Object.assign(vsGameSettings(), { das: 130, arr: 20, sdf: 20 }), onEvent: onCpuEvent });
      vs.bot = new window.LumenBot.Bot(vs.oppGame, vs.cpuLevel);
    }
  }
  function onCpuEvent(type, d) {
    if (!vs || vs.kind !== 'cpu' || !game) return;
    if (type === 'attack') { if (!game.over && !vs.decided) game.receiveGarbage(d.lines); } else if (type === 'gameOver') roundDecided(true);
  }
  function vsSendAttack(n) {
    Snd.play('attack');
    missile([bx + cell * 5, by + cell * 10], oppBoardCenter(), n, '#' + mix(accent, [255, 255, 255], 0.4).map((v) => (v | 0).toString(16).padStart(2, '0')).join(''), 0.5);
    if (vs.kind === 'cpu') { if (vs.oppGame && !vs.oppGame.over) vs.oppGame.receiveGarbage(n); } else vs.net.send({ t: 'atk', n, r: vs.round });
  }
  function vsLocalDead() {
    vs.localDead = true;
    if (vs.kind === 'net') vs.net.send({ t: 'b', s: snapshot(game), p: 0, l: game.level, a: game.attackSent, n: game.lines });
    if (vs.kind === 'cpu' || vs.isHost) roundDecided(false);
    else vs.net.send({ t: 'dead', r: vs.round });
  }
  // 只有房主（或電腦對戰）會呼叫：決定這局勝負並通知對方
  function roundDecided(iWon) {
    if (!vs || vs.decided || mode === 'vsdone') return;
    vs.decided = true;
    vs.wins[iWon ? 0 : 1]++;
    const over = vs.wins[0] >= needWins() || vs.wins[1] >= needWins();
    if (vs.kind === 'net') vs.net.send({ t: 'result', r: vs.round, hostWon: iWon, wins: [vs.wins[1], vs.wins[0]], over });
    showRoundEnd(iWon, over);
  }
  function addTotals() {
    if (!game || vs.counted === vs.round) return;
    vs.counted = vs.round;
    vs.tot.atk += game.attackSent; vs.tot.lines += game.lines; vs.tot.pieces += game.pieces; vs.tot.time += game.time;
  }
  function showRoundEnd(iWon, over) {
    addTotals();
    mode = 'vsround';
    vs.banner = { win: iWon, t: 0, over, next: false };
    vs.oppDead = iWon;
    input.releaseAll();
    Snd.setBuild(false); Snd.setBoost(0);
    if (iWon) {
      Snd.play('win');
      fx.rings.push({ t: 0, life: 1.2 });
      fx.flash = Math.max(fx.flash, 0.3);
      fx.pulse = 1;
      fx.waves.push({ x: (bx + cell * 5) / vw, y: (by + cell * 10) / vh, t: 0, life: 1.2, s: 1 });
    }
  }
  function finishMatch(forcedWin, note) {
    if (!vs) return;
    if (game && vs.counted !== vs.round) addTotals();
    vs.matchOver = true;
    vs.quitOpen = false;
    mode = 'vsdone';
    const win = forcedWin != null ? forcedWin : vs.wins[0] > vs.wins[1];
    const t = $('vr-title');
    t.textContent = win ? '你贏了！' : '你輸了';
    t.className = win ? 'win' : 'lose';
    $('vr-note').textContent = note || `${ROUND_NAMES[vs.rounds]}・對手 ${vs.oppName || ''}`;
    const sc = $('vr-score');
    sc.innerHTML = '';
    const sp = (txt) => { const e = document.createElement('span'); e.textContent = txt; return e; };
    const bb = document.createElement('b'); bb.textContent = `${vs.wins[0]} : ${vs.wins[1]}`;
    sc.append(sp(myName()), bb, sp(vs.oppName || '對手'));
    const secs = vs.tot.time / 1000;
    $('vr-stats').innerHTML = [
      ['送出攻擊', vs.tot.atk], ['消除行數', vs.tot.lines], ['方塊數', vs.tot.pieces], ['每秒方塊', (vs.tot.pieces / Math.max(secs, 1)).toFixed(2)],
    ].map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('');
    Snd.play(win ? 'win' : 'ui');
    touchEl.classList.add('hidden');
    showOverlay('vsresult');
    updateResultBtn();
    releaseWake();
  }
  function updateResultBtn() {
    if (!vs) return;
    const b = $('vr-again');
    if (vs.kind === 'cpu') { b.disabled = false; b.textContent = '再來一場'; return; }
    const ok = vs.net && vs.net.connected && !vs.gone;
    b.disabled = !ok || vs.myReady;
    b.textContent = !ok ? '對手已離開' : vs.myReady ? '等待對手…' : vs.oppReady ? '再來一場（對手已準備）' : '再來一場';
  }
  function rematch() {
    if (!vs) return;
    if (vs.kind === 'cpu') { beginMatch(); return; }
    if (!vs.net || !vs.net.connected) return;
    vs.myReady = true;
    vs.net.send({ t: 'rematch' });
    updateResultBtn();
    if (vs.isHost && vs.oppReady) beginMatch();
  }
  function toggleVsQuit() {
    if (!vs) return;
    vs.quitOpen = !vs.quitOpen;
    input.releaseAll();
    showOverlay(vs.quitOpen ? 'vsquit' : null);
  }
  function updateVs(dt) {
    if (!vs) return;
    const now = performance.now();
    if (vs.kind === 'cpu' && vs.oppGame) {
      const g = vs.oppGame;
      if (mode === 'playing') { g.update(dt); vs.bot.update(dt); }
      vs.opp = { s: snapshot(g), p: g.pendingGarbage(), l: g.level, a: g.attackSent, n: g.lines };
    }
    if (vs.kind === 'net' && vs.net && vs.net.connected && game && (mode === 'playing' || mode === 'countdown') && !game.over && now - vs.lastSnap > 90) {
      vs.lastSnap = now;
      vs.net.send({ t: 'b', s: snapshot(game), p: game.pendingGarbage(), l: game.level, a: game.attackSent, n: game.lines });
    }
    if (vs.kind === 'net' && vs.started && !vs.matchOver && !vs.gone) {
      const quiet = now - vs.lastRecv;
      if (quiet > 2500) vs.lagging = true;
      if (quiet > 12000) { onNetClosed(); vs && vs.net && vs.net.close(); }
    }
    if (mode === 'vsround' && vs.banner) {
      vs.banner.t += dt / 1000;
      if (vs.banner.t >= 3.2 && !vs.banner.next) {
        vs.banner.next = true;
        if (vs.banner.over) finishMatch();
        else if (vs.kind === 'cpu' || vs.isHost) hostStartRound(vs.round + 1);
      }
    }
  }

  // ---------- 對戰畫面 ----------
  function oppGeom() {
    const x = bx - gap - sideW, y = by + cell * 3.6, w = sideW;
    const mc = (sideW - cell * 0.5) / 10;
    return { x, y, w, h: cell * 1.8 + mc * VIS, mc, ox: x + (w - mc * 10) / 2, oy: y + cell * 0.9 };
  }
  function oppBoardCenter() { const o = oppGeom(); return [o.ox + o.mc * 5, o.oy + o.mc * VIS / 2]; }
  function meterTop() { return [bx - gap / 2, by + cell * VIS - Math.min(VIS, game ? game.pendingGarbage() : 0) * cell]; }
  function missile(from, to, n, color, life) {
    fx.missiles.push({ x0: from[0], y0: from[1], x1: to[0], y1: to[1], n, color, t: 0, life, bend: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.25) });
  }
  function drawMissiles() {
    if (!fx.missiles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of fx.missiles) {
      const dx = m.x1 - m.x0, dy = m.y1 - m.y0;
      const cxp = (m.x0 + m.x1) / 2 - dy * m.bend, cyp = (m.y0 + m.y1) / 2 + dx * m.bend;
      const at = (k) => [(1 - k) * (1 - k) * m.x0 + 2 * (1 - k) * k * cxp + k * k * m.x1, (1 - k) * (1 - k) * m.y0 + 2 * (1 - k) * k * cyp + k * k * m.y1];
      const k = ease(m.t / m.life);
      const r = cell * (0.22 + 0.05 * Math.min(m.n, 8));
      const c = hex(m.color);
      for (let i = 10; i >= 0; i--) {
        const kk = Math.max(0, k - i * 0.025);
        const [px, py] = at(kk);
        const a = (1 - i / 11) * 0.8;
        ctx.fillStyle = rgb(c, a);
        ctx.beginPath(); ctx.arc(px, py, r * (1 - i / 14), 0, Math.PI * 2); ctx.fill();
      }
      const [hx, hy] = at(k);
      const rg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 3);
      rg.addColorStop(0, 'rgba(255,255,255,0.95)'); rg.addColorStop(0.3, rgb(c, 0.6)); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(hx - r * 3, hy - r * 3, r * 6, r * 6);
    }
    ctx.restore();
  }
  function drawGarbageMeter() {
    const p = game.pendingGarbage();
    const x = bx - gap + cell * 0.08, w = Math.max(3, gap - cell * 0.16 - 2), bot = by + cell * VIS;
    ctx.fillStyle = 'rgba(2,4,18,0.6)';
    ctx.fillRect(x, by, w, cell * VIS);
    if (p <= 0) return;
    const hh = Math.min(VIS, p) * cell;
    const blink = p >= 6 ? 0.65 + 0.35 * Math.sin(performance.now() / 70) : 1;
    ctx.save();
    ctx.shadowColor = '#ff3050'; ctx.shadowBlur = cell * 0.6;
    const gr = ctx.createLinearGradient(0, bot - hh, 0, bot);
    gr.addColorStop(0, `rgba(255,120,120,${blink})`); gr.addColorStop(1, `rgba(255,40,70,${blink})`);
    ctx.fillStyle = gr;
    ctx.fillRect(x, bot - hh, w, hh);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (let i = 1; i < Math.min(VIS, p); i++) ctx.fillRect(x, bot - i * cell, w, 1);
  }
  function drawVsHud(lx, rx) {
    const dim = 'rgba(200,210,245,0.75)';
    const o = oppGeom();
    panelBox(o.x, o.y, o.w, o.h);
    fitLabel(vs.oppName || '對手', o.x + o.w / 2, o.y + cell * 0.46, o.w - cell * 0.3, cell * 0.42, '#ffb3c0', 'center');
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(o.ox, o.oy, o.mc * 10, o.mc * VIS);
    const str = vs.opp.s || '';
    for (let i = 0; i < str.length && i < W * VIS; i++) {
      const id = str.charCodeAt(i) - 48;
      if (id <= 0 || id > 8) continue;
      ctx.fillStyle = COLORS[ID_TYPE[id]];
      ctx.fillRect(o.ox + (i % W) * o.mc + 0.5, o.oy + ((i / W) | 0) * o.mc + 0.5, o.mc - 1, o.mc - 1);
    }
    ctx.strokeStyle = 'rgba(255,180,200,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(o.ox - 0.5, o.oy - 0.5, o.mc * 10 + 1, o.mc * VIS + 1);
    if (vs.opp.p > 0) {
      const hh = Math.min(VIS, vs.opp.p) * o.mc;
      ctx.fillStyle = '#ff4060';
      ctx.fillRect(o.ox - Math.max(2, cell * 0.12), o.oy + o.mc * VIS - hh, Math.max(2, cell * 0.09), hh);
    }
    if (vs.oppDead) {
      ctx.fillStyle = 'rgba(20,0,10,0.6)'; ctx.fillRect(o.ox, o.oy, o.mc * 10, o.mc * VIS);
      label('KO', o.ox + o.mc * 5, o.oy + o.mc * VIS / 2, cell * 0.9, '#ff6b7a', 'center', 900);
    } else if (vs.lagging && vs.kind === 'net') {
      label('連線不穩…', o.ox + o.mc * 5, o.oy + o.mc * VIS / 2, cell * 0.36, '#ffd27a', 'center', 700);
    }
    label(`LV ${vs.opp.l || 1}・${vs.opp.n || 0} 行`, o.x + o.w / 2, o.y + o.h - cell * 0.45, cell * 0.34, dim, 'center');
    [['LEVEL', String(game.level)], ['LINES', String(game.lines)]].forEach(([k, v], i) => {
      const y = by + cell * (11.5 + i * 2.5);
      panelBox(lx, y, sideW, cell * 2.1);
      label(k, lx + sideW / 2, y + cell * 0.5, cell * 0.38, dim, 'center');
      fitLabel(v, lx + sideW / 2, y + cell * 1.3, sideW - cell * 0.4, cell * 0.85, '#fff', 'center');
    });
    const sy = by + cell * 15;
    panelBox(rx, sy, sideW, cell * 5);
    label(vs.rounds > 1 ? `第 ${vs.round} 局` : '一局決勝', rx + sideW / 2, sy + cell * 0.5, cell * 0.36, dim, 'center');
    fitLabel(myName(), rx + sideW / 2, sy + cell * 1.35, sideW - cell * 0.3, cell * 0.4, '#8be9ff', 'center');
    label(`${vs.wins[0]} : ${vs.wins[1]}`, rx + sideW / 2, sy + cell * 2.45, cell * 0.95, '#fff', 'center', 800);
    fitLabel(vs.oppName || '對手', rx + sideW / 2, sy + cell * 3.55, sideW - cell * 0.3, cell * 0.4, '#ffb3c0', 'center');
    label(`攻擊 ${game.attackSent}`, rx + sideW / 2, sy + cell * 4.45, cell * 0.34, dim, 'center');
  }
  function drawRoundBanner() {
    const b = vs.banner;
    const k = Math.min(1, b.t / 0.4);
    ctx.fillStyle = `rgba(0,0,10,${0.55 * k})`;
    ctx.fillRect(bx, by, cell * 10, cell * VIS);
    const cx = bx + cell * 5, cy = by + cell * 7.5;
    label(vs.rounds > 1 ? `第 ${vs.round} 局` : '一局決勝', cx, cy - cell * 2.3, cell * 0.6, 'rgba(220,228,255,0.9)', 'center', 700);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(cx, cy);
    const sc = 1.5 - 0.5 * ease(b.t / 0.5);
    ctx.scale(sc, sc);
    ctx.shadowColor = b.win ? '#ffd860' : '#6f86ff'; ctx.shadowBlur = cell * 1.2;
    label(b.win ? '勝利' : '落敗', 0, 0, cell * 2.2, b.win ? '#ffe98a' : '#b5c2ff', 'center', 900);
    ctx.restore();
    const nw = needWins();
    const rows = [[myName(), vs.wins[0], '#8be9ff'], [vs.oppName || '對手', vs.wins[1], '#ffb3c0']];
    rows.forEach(([name, w, col], i) => {
      const y = cy + cell * (2.6 + i * 1.3);
      fitLabel(name, bx + cell * 4.6, y, cell * 4, cell * 0.5, col, 'right');
      for (let j = 0; j < nw; j++) {
        const dx = bx + cell * (5.4 + j * 0.9);
        ctx.beginPath(); ctx.arc(dx, y, cell * 0.28, 0, Math.PI * 2);
        if (j < w) { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = cell * 0.5; ctx.fill(); ctx.shadowBlur = 0; } else { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.stroke(); }
      }
    });
    const msg = b.over ? '比賽結束' : (b.t > 3.2 && vs.kind === 'net' && !vs.isHost ? '等待房主…' : '下一局即將開始');
    label(msg, cx, cy + cell * 5.6, cell * 0.5, 'rgba(220,228,255,0.85)', 'center', 600);
  }

  // 單機：每局隨機洗牌場景順序，而且第一關不會和上一局一樣
  let soloOrder = null, lastFirstTheme = -1;
  function newSoloOrder() {
    soloOrder = shuffledThemes((Math.random() * 4294967296) >>> 0);
    if (soloOrder[0] === lastFirstTheme) [soloOrder[0], soloOrder[1]] = [soloOrder[1], soloOrder[0]];
    lastFirstTheme = soloOrder[0];
  }
  function themeFor(level) {
    // 單人模式可在設定裡指定關卡：整局都在那個場景
    if (!vs && settings.stage >= 0 && settings.stage < THEMES.length) return settings.stage | 0;
    const order = vs ? vs.themeOrder : soloOrder;
    return order ? order[(level - 1) % order.length] : (level - 1) % THEMES.length;
  }

  // ================= 過關過場 =================
  // 時間軸（秒）：0 光帶掃過＋LEVEL CLEAR 逐字飛入 → 0.6 成績 → 1.6 超空間隧道 → 2.7 白光抵達、
  // 新場景光圈擴散 → 3.1 場景名逐字浮現、光芒旋轉、副標打字 → 5.0 READY → 5.45 GO! → 5.9 結束
  const TR_LEN = 5.9, TR_WARP = 1.6, TR_ARRIVE = 2.7, TR_IRIS = 1.1;
  function startTransition(toIdx, level) {
    const secs = (game.time - levelStart.time) / 1000;
    tr = {
      t: 0, to: toIdx, level, switched: false, warped: false, ready: false, go: false, prev: null, streaks: [],
      lines: game.lines - levelStart.lines, score: game.score - levelStart.score,
      time: `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`, combo: levelStart.maxCombo,
    };
    mode = 'transition';
    fx.popups.length = 0;
    input.releaseAll();
    // 場地四周噴出彩光
    for (let i = 0; i < (fxLevel() === 'low' ? 30 : 90); i++) {
      const side = i % 4;
      const x = side < 2 ? bx + Math.random() * cell * 10 : side === 2 ? bx : bx + cell * 10;
      const y = side === 0 ? by : side === 1 ? by + cell * VIS : by + Math.random() * cell * VIS;
      const a = Math.atan2(y - (by + cell * 10), x - (bx + cell * 5)) + (Math.random() - 0.5) * 0.8;
      const sp = cell * (6 + Math.random() * 10);
      addParticle({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.2, max: 1.2, size: cell * (0.1 + Math.random() * 0.15), color: Object.values(COLORS)[i % 7], g: 0 });
    }
  }
  function updateTransition(dt) {
    const s = dt / 1000;
    tr.t += s;
    const t = tr.t;
    if (!tr.warped && t >= TR_WARP) { tr.warped = true; Snd.play('warp'); }
    // 超空間光束：越接近抵達越密、越快
    if (t >= TR_WARP && t < TR_ARRIVE + 0.2) {
      const k = Math.min(1, (t - TR_WARP) / (TR_ARRIVE - TR_WARP));
      const n = Math.floor((fxLevel() === 'low' ? 60 : 160) * k * s * 10);
      for (let i = 0; i < n; i++) tr.streaks.push({ a: Math.random() * Math.PI * 2, r: Math.random() * 0.15, v: 0.6 + Math.random() * 1.2, w: 0.5 + Math.random() * 1.8, hue: Math.random() });
      fx.aberr = Math.max(fx.aberr, 0.6 + k * 1.6);
    }
    for (const st of tr.streaks) st.r += st.v * s * (1 + st.r * 4);
    tr.streaks = tr.streaks.filter((st) => st.r < 1.6);
    if (!tr.switched && t >= TR_ARRIVE) {
      tr.switched = true;
      tr.prev = scene;
      setTheme(tr.to, true);
      Snd.playSong(nextSong(tr.to), musicStage(), musicRate());
      Snd.play('arrive');
      fx.flash = 1;
      fx.pulse = 1;
      fx.shake = Math.max(fx.shake, 10);
      fx.waves.push({ x: (bx + cell * 5) / vw, y: (by + cell * 10) / vh, t: 0, life: 1.6, s: 1.6 });
      fx.rings.push({ t: 0, life: 1.3 });
    }
    if (tr.prev && t > TR_ARRIVE + TR_IRIS) tr.prev = null;
    if (!tr.ready && t >= 5.0) { tr.ready = true; Snd.play('count'); }
    if (!tr.go && t >= 5.45) { tr.go = true; Snd.play('goShout'); }
    if (t >= TR_LEN) {
      mode = 'playing';
      levelStart = { time: game.time, score: game.score, lines: game.lines, maxCombo: 0 };
      tr = null;
      popup(['BONUS TIME', '過關獎勵：速度放慢'], '#8be9ff');
    }
  }
  const SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", "PMingLiU", serif';
  const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  const fade = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  // 逐字飛入：每個字從放大、透明縮回原位
  function letters(text, cx, cy, size, font, color, t, t0, stagger, glowCol) {
    ctx.font = font.replace('{s}', size);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const chars = [...text];
    const widths = chars.map((c) => ctx.measureText(c).width);
    const sp = size * 0.06;
    const total = widths.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
    let x = cx - total / 2;
    chars.forEach((c, i) => {
      const k = ease((t - t0 - i * stagger) / 0.35);
      if (k > 0) {
        ctx.save();
        ctx.globalAlpha *= k;
        ctx.translate(x + widths[i] / 2, cy - (1 - k) * size * 0.4);
        const sc = 1 + (1 - k) * 1.2;
        ctx.scale(sc, sc);
        ctx.shadowColor = glowCol; ctx.shadowBlur = size * (0.4 + (1 - k));
        ctx.fillStyle = color;
        ctx.fillText(c, -widths[i] / 2, 0);
        ctx.restore();
      }
      x += widths[i] + sp;
    });
  }
  function drawTransition() {
    const t = tr.t;
    const cx = bx + cell * 5, cy = by + cell * 8.5;
    const W = cell * 10, Hh = cell * VIS;
    // 背景壓暗：超空間時最暗
    const dim = Math.min(1, t / 0.3) * Math.min(1, (TR_LEN - t) / 0.5) * (t < TR_WARP ? 0.5 : t < TR_ARRIVE ? 0.5 + 0.4 * fade(TR_WARP, TR_ARRIVE, t) : 0.45);
    ctx.fillStyle = `rgba(0,0,8,${dim})`;
    ctx.fillRect(0, 0, vw, vh);
    // 1. 光帶掃過場地
    if (t < 0.9) {
      const k = t / 0.9;
      ctx.save();
      ctx.beginPath(); ctx.rect(bx, by, W, Hh); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const y = by + Hh * (1.2 - k * 1.6);
      const gr = ctx.createLinearGradient(0, y - cell * 3, 0, y + cell * 3);
      gr.addColorStop(0, rgb(accent, 0)); gr.addColorStop(0.5, `rgba(255,255,255,${0.55 * (1 - k * 0.5)})`); gr.addColorStop(1, rgb(accent, 0));
      ctx.fillStyle = gr; ctx.fillRect(bx, y - cell * 3, W, cell * 6);
      ctx.restore();
    }
    // 2. LEVEL CLEAR 逐字＋成績
    const a1 = 1 - fade(TR_WARP, TR_WARP + 0.25, t);
    if (a1 > 0 && t > 0.1) {
      ctx.save(); ctx.globalAlpha = a1;
      letters(`LEVEL ${tr.level - 1} CLEAR`, cx, cy - cell * 1.4, cell * 1.1, '800 {s}px system-ui, sans-serif', '#fff', t, 0.12, 0.035, rgb(accent));
      const a2 = fade(0.6, 0.9, t);
      if (a2 > 0) {
        ctx.globalAlpha = a1 * a2;
        const rows = [[`消除 ${tr.lines} 行`, `+${tr.score.toLocaleString()} 分`], [`用時 ${tr.time}`, `最大連擊 ${Math.max(0, tr.combo)}`]];
        rows.forEach(([l, r], i) => {
          const yy = cy + cell * (0.4 + i * 1.1) + (1 - ease(a2)) * cell * 0.6;
          label(l, cx - cell * 0.4, yy, cell * 0.62, 'rgba(220,228,255,0.95)', 'right', 600);
          label(r, cx + cell * 0.4, yy, cell * 0.62, 'rgba(220,228,255,0.95)', 'left', 600);
        });
      }
      ctx.restore();
    }
    // 3. 超空間光束
    if (tr.streaks.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const R = Math.hypot(vw, vh) * 0.6;
      const scx = bx + cell * 5, scy = by + cell * 10;
      ctx.lineCap = 'round';
      for (const st of tr.streaks) {
        const r0 = st.r * R, r1 = (st.r + 0.05 + st.r * 0.25) * R;
        const col = st.hue < 0.6 ? `rgba(255,255,255,${Math.min(1, st.r * 2.5)})` : rgb(mix(accent, [255, 255, 255], 0.3), Math.min(1, st.r * 2.5));
        ctx.strokeStyle = col; ctx.lineWidth = st.w * (0.5 + st.r * 2);
        ctx.beginPath();
        ctx.moveTo(scx + Math.cos(st.a) * r0, scy + Math.sin(st.a) * r0);
        ctx.lineTo(scx + Math.cos(st.a) * r1, scy + Math.sin(st.a) * r1);
        ctx.stroke();
      }
      // 中心光核
      const k = fade(TR_WARP, TR_ARRIVE, t) * (1 - fade(TR_ARRIVE, TR_ARRIVE + 0.4, t));
      if (k > 0) {
        const rg = ctx.createRadialGradient(scx, scy, 0, scx, scy, cell * (2 + k * 6));
        rg.addColorStop(0, `rgba(255,255,255,${k})`); rg.addColorStop(0.4, rgb(accent, k * 0.6)); rg.addColorStop(1, rgb(accent, 0));
        ctx.fillStyle = rg; ctx.fillRect(0, 0, vw, vh);
      }
      ctx.restore();
    }
    // 4. 光圈邊緣的光環
    if (t >= TR_ARRIVE && t < TR_ARRIVE + TR_IRIS) {
      const k = ease((t - TR_ARRIVE) / TR_IRIS);
      const r = k * Math.hypot(vw, vh);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; ctx.lineWidth = cell * 0.5 * (1 - k) + 2;
      ctx.beginPath(); ctx.arc(bx + cell * 5, by + cell * 10, r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 5. 新場景標題：旋轉光芒、逐字浮現、副標打字
    const a3 = fade(3.0, 3.3, t) * (1 - fade(4.85, 5.05, t));
    if (a3 > 0) {
      const th = THEMES[tr.to];
      const ty = cy - cell * 0.5;
      ctx.save();
      ctx.globalAlpha = a3;
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(cx, ty);
      ctx.rotate(t * 0.25);
      for (let i = 0; i < 14; i++) {
        ctx.rotate(Math.PI * 2 / 14);
        const gr = ctx.createLinearGradient(0, 0, cell * 9, 0);
        gr.addColorStop(0, rgb(accent, 0.28)); gr.addColorStop(1, rgb(accent, 0));
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cell * 9, -cell * 0.5); ctx.lineTo(cell * 9, cell * 0.5); ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = a3;
      label(`STAGE ${tr.level}`, cx, cy - cell * 2.7, cell * 0.55, rgb(accent), 'center', 700);
      const size = th.name.length > 3 ? cell * 1.6 : th.name.length > 2 ? cell * 1.9 : cell * 2.5;
      letters(th.name, cx, ty, size, `700 {s}px ${SERIF}`, '#fff', t, 3.1, 0.13, rgb(accent));
      const lw = cell * 8 * ease((t - 3.4) / 0.6);
      if (lw > 0) {
        const gr = ctx.createLinearGradient(cx - lw / 2, 0, cx + lw / 2, 0);
        gr.addColorStop(0, rgb(accent, 0)); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, rgb(accent, 0));
        ctx.fillStyle = gr; ctx.fillRect(cx - lw / 2, ty + size * 0.75, lw, 2);
      }
      const nChars = Math.max(0, Math.floor((t - 3.7) / 0.07));
      if (nChars > 0) {
        const sub = [...th.sub].slice(0, nChars).join('');
        ctx.font = `500 ${cell * 0.68}px ${SERIF}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = rgb(accent); ctx.shadowBlur = cell * 0.4;
        ctx.fillStyle = 'rgba(240,242,255,0.95)';
        ctx.fillText(sub, cx, ty + size * 0.75 + cell * 1.1);
      }
      ctx.restore();
    }
    // 6. READY → GO!
    if (t >= 5.0 && t < TR_LEN) {
      const isGo = t >= 5.45;
      const k = isGo ? (t - 5.45) / (TR_LEN - 5.45) : (t - 5.0) / 0.45;
      ctx.save();
      ctx.globalAlpha = isGo ? 1 - k * k : Math.min(1, k * 3);
      const sc = isGo ? 1 + k * 0.8 : 1.3 - ease(k) * 0.3;
      ctx.translate(cx, cy); ctx.scale(sc, sc);
      ctx.shadowColor = rgb(accent); ctx.shadowBlur = cell * 1.2;
      label(isGo ? 'GO!' : 'READY', 0, 0, cell * (isGo ? 2 : 1.4), isGo ? '#fff6c0' : '#fff', 'center', 900);
      ctx.restore();
    }
  }

  function finishGame() {
    const g = game;
    const best = getBest();
    const isNew = g.score > best && g.score > 0;
    if (isNew) setBest(g.score);
    const secs = g.time / 1000;
    $('over-stats').innerHTML = [
      ['分數', g.score.toLocaleString()], ['消除行數', g.lines], ['等級', g.level],
      ['方塊數', g.pieces], ['時間', `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`],
      ['每秒方塊', (g.pieces / Math.max(secs, 1)).toFixed(2)],
    ].map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('');
    $('over-new').classList.toggle('hidden', !isNew);
    showOverlay('gameover');
    touchEl.classList.add('hidden');
    releaseWake();
  }
  async function requestWake() {
    try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (_) { /* ignore */ }
  }
  function releaseWake() { try { if (wakeLock) wakeLock.release(); } catch (_) { /* ignore */ } wakeLock = null; }

  // ================= 繪圖 =================
  let beat = 0, midEnergy = 0, highEnergy = 0;
  let fftLast = 0, fftBass = 0, fftMid = 0, fftHigh = 0, beatSmooth = 0, midSmooth = 0, highSmooth = 0;
  let intensity = 0;
  // 3D 景深共感覺光粒宇宙繪製（改用預繪快取光暈貼圖，大幅減少每幀漸層分配並維持 60fps）
  const synCache = { key: '', imgs: null };
  function buildSynSprite(col) {
    const cv = document.createElement('canvas');
    cv.width = 48; cv.height = 48;
    const sg = cv.getContext('2d');
    const gr = sg.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.28, rgb(col, 0.78));
    gr.addColorStop(0.62, rgb(col, 0.24));
    gr.addColorStop(1, rgb(col, 0));
    sg.fillStyle = gr;
    sg.fillRect(0, 0, 48, 48);
    return cv;
  }
  function getSynSprites(acCol, hiCol, altCol) {
    const key = `${acCol[0] >> 3},${acCol[1] >> 3},${acCol[2] >> 3},${altCol[0] >> 3}`;
    if (synCache.key !== key) {
      synCache.key = key;
      synCache.imgs = [buildSynSprite(acCol), buildSynSprite(hiCol), buildSynSprite(altCol)];
    }
    return synCache.imgs;
  }
  function drawSynField(front) {
    if (!synField.init || !synField.pts.length) return;
    const g = ctx;
    const cx = game ? bx + cell * 5 : vw * 0.5;
    const cy = game ? by + cell * 10 : vh * 0.5;
    const focal = Math.min(vw, vh) * 0.62;
    const zK = zoneFx.on;
    const rush = synField.rush;
    const acCol = zK > 0.2 ? mix(accent, [170, 235, 255], zK * 0.85) : accent;
    const hiCol = mix(acCol, [255, 255, 255], 0.55);
    const altCol = zK > 0.2 ? [210, 170, 255] : [255, 215, 130];
    const sprites = getSynSprites(acCol, hiCol, altCol);

    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of synField.pts) {
      const isFront = p.z < 1.15;
      if (isFront !== front) continue;
      const invZ = 1 / Math.max(0.16, p.z);
      const sx = cx + p.x * focal * invZ - cam.x * (isFront ? 1.4 : 0.35);
      const sy = cy + p.y * focal * invZ;
      if (sx < -60 || sx > vw + 60 || sy < -60 || sy > vh + 60) { p.hasPrev = false; continue; }

      // 前景光粒經過棋盤正中央時柔和淡出，確保方塊 100% 清晰銳利
      let mask = 1;
      if (front && game) {
        const dx = Math.abs(sx - cx) / (cell * 5.8);
        const dy = Math.abs(sy - cy) / (cell * 10.6);
        const d = Math.max(dx, dy);
        if (d < 1.0) mask = Math.max(0.08, (d - 0.55) / 0.45);
      }

      const depthA = Math.min(1, (3.2 - p.z) / 2.2) * Math.min(1, (p.z - 0.16) / 0.35);
      const tw = 0.58 + 0.42 * Math.sin(p.ph);
      const alpha = depthA * tw * mask * (0.28 + beat * 0.24 + midEnergy * 0.16 + cam.fever * 0.25 + zK * 0.28 + rush * 0.18);
      if (alpha < 0.015) { p.px = sx; p.py = sy; p.hasPrev = true; continue; }

      const idx = p.tint < 0.55 ? 0 : p.tint < 0.85 ? 1 : 2;
      const col = idx === 0 ? acCol : idx === 1 ? hiCol : altCol;
      const rad = p.r * invZ * (1.25 + beat * 0.45 + zK * 0.35) * (Math.min(vw, vh) / 720);

      // 高速推進或 Zone 漩渦時繪製星光拖尾
      if (p.hasPrev && (rush > 0.18 || zK > 0.2 || cam.fever > 0.35)) {
        const ddx = sx - p.px, ddy = sy - p.py;
        const dlen = ddx * ddx + ddy * ddy;
        if (dlen > 1 && dlen < 12000) {
          g.globalAlpha = 1;
          g.strokeStyle = rgb(col, Math.min(0.68, alpha * 0.72));
          g.lineWidth = Math.max(0.8, Math.min(3.2, rad * 0.55));
          g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(sx, sy); g.stroke();
        }
      }

      const glowR = rad * (isFront ? 3.8 : 2.8);
      g.globalAlpha = Math.min(1, alpha * 1.12);
      g.drawImage(sprites[idx], sx - glowR, sy - glowR, glowR * 2, glowR * 2);

      p.px = sx; p.py = sy; p.hasPrev = true;
    }
    g.globalAlpha = 1;
    g.restore();
  }

  function drawBackground(t) {
    const B = boardInfo();
    if (tr && tr.prev && tr.t >= TR_ARRIVE) {
      tr.prev.draw(ctx, t, beat, B);
      const r = ease((tr.t - TR_ARRIVE) / TR_IRIS) * Math.hypot(vw, vh);
      ctx.save();
      ctx.beginPath(); ctx.arc(B.cx, B.cy, Math.max(1, r), 0, Math.PI * 2); ctx.clip();
      scene.draw(ctx, t, beat, B);
      ctx.restore();
    } else if (prevScene && sceneFade < 1) {
      prevScene.draw(ctx, t, beat, B);
      ctx.globalAlpha = sceneFade;
      scene.draw(ctx, t, beat, B);
      ctx.globalAlpha = 1;
    } else if (scene) {
      scene.draw(ctx, t, beat, B);
    }
    // 遠景 3D 共感覺光粒
    drawSynField(false);
    // 場地後方光暈（隨節拍、Fever 與中高頻呼吸）
    if (!game) return;
    const cx = B.cx, cy = B.cy;
    const rad = cell * (13.8 + fx.pulse * 5.8 + beat * 2.1 + midEnergy * 1.1 + cam.fever * 2.4);
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    rg.addColorStop(0, rgb(accent, 0.19 + fx.pulse * 0.26 + beat * 0.09 + cam.fever * 0.1));
    rg.addColorStop(0.55, rgb(accent, 0.07 + midEnergy * 0.05 + cam.fever * 0.05));
    rg.addColorStop(1, rgb(accent, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rg; ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawWell() {
    const g = ctx;
    const x = bx, y = by, w = cell * 10, h = cell * VIS;
    const isLight = !!THEMES[themeIdx].light;
    const rad = cell * 0.28;
    const now = performance.now();

    // 場地深色霧面玻璃底（在淺色水墨/竹林場景也維持極高方塊辨識度）
    g.save();
    rr(g, x, y, w, h, rad);
    const wellGr = g.createLinearGradient(x, y, x, y + h);
    if (isLight) {
      wellGr.addColorStop(0, 'rgba(10,13,24,0.84)');
      wellGr.addColorStop(1, 'rgba(18,22,36,0.90)');
    } else {
      wellGr.addColorStop(0, 'rgba(3,6,20,0.74)');
      wellGr.addColorStop(0.5, 'rgba(4,8,24,0.78)');
      wellGr.addColorStop(1, 'rgba(6,10,30,0.86)');
    }
    g.fillStyle = wellGr;
    g.fill();
    g.clip();

    // 細緻微光網格 + 聲波脈動交點星點（Tetris Effect 活體矩陣網格）
    g.strokeStyle = `rgba(255,255,255,${0.036 + beat * 0.022})`; g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < 10; i++) { g.moveTo(x + i * cell, y); g.lineTo(x + i * cell, y + h); }
    for (let j = 1; j < VIS; j++) { g.moveTo(x, y + j * cell); g.lineTo(x + w, y + j * cell); }
    g.stroke();

    const baseDotCol = mix(accent, [255, 255, 255], 0.55);
    const baseDotA = 0.14 + highEnergy * 0.16 + beat * 0.08;
    const hasRipples = fx.gridRipples.length > 0;
    for (let i = 1; i < 10; i++) {
      const gx = x + i * cell;
      for (let j = 1; j < VIS; j++) {
        const gy = y + j * cell;
        let boost = 0;
        if (hasRipples) {
          for (const rp of fx.gridRipples) {
            const k = rp.t / rp.life;
            const ringR = rp.rMax * k;
            const d = Math.hypot(gx - rp.x, gy - rp.y);
            const diff = Math.abs(d - ringR);
            if (diff < cell * 1.45) {
              boost = Math.max(boost, (1 - diff / (cell * 1.45)) * (1 - k));
            }
          }
        }
        const sz = 1.5 + boost * 3.0;
        g.fillStyle = rgb(boost > 0.15 ? [255, 255, 255] : baseDotCol, Math.min(0.95, baseDotA + boost * 0.8));
        g.fillRect(gx - sz * 0.5, gy - sz * 0.5, sz, sz);
      }
    }

    // 頂部危險區紅光警示（當堆疊高度接近頂部）
    let topUsed = H;
    const b = game.board;
    for (let ry = HIDDEN; ry < HIDDEN + 5; ry++) {
      for (let rx = 0; rx < W; rx++) { if (b[ry][rx]) { topUsed = ry; break; } }
      if (topUsed < H) break;
    }
    if (topUsed < HIDDEN + 5) {
      const danger = (1 - (topUsed - HIDDEN) / 5) * (0.45 + 0.55 * Math.sin(now / 160));
      const dg = g.createLinearGradient(0, y, 0, y + cell * 4.5);
      dg.addColorStop(0, `rgba(255,60,85,${0.34 * danger})`);
      dg.addColorStop(1, 'rgba(255,60,85,0)');
      g.fillStyle = dg; g.fillRect(x, y, w, cell * 4.5);
    }

    // 底部音樂能量反光條
    const eqH = cell * (0.72 + beat * 1.25 + midEnergy * 0.6 + cam.fever * 0.5);
    const eqG = g.createLinearGradient(0, y + h, 0, y + h - eqH);
    eqG.addColorStop(0, rgb(accent, 0.26 + beat * 0.28 + cam.fever * 0.16));
    eqG.addColorStop(1, rgb(accent, 0));
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = eqG; g.fillRect(x, y + h - eqH, w, eqH);
    g.globalCompositeOperation = 'source-over';
    g.restore();

    // Tetris Effect 雙側即時音訊光譜能量軌（緊貼棋盤左右外側脈動）
    if (fxLevel() !== 'low') {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const segH = h / SPEC_N;
      const feverMix = Math.min(1, cam.fever + zoneFx.on * 0.65);
      for (let i = 0; i < SPEC_N; i++) {
        const energy = specSmooth[i];
        if (energy < 0.03) continue;
        const barY = y + h - (i + 0.5) * segH;
        const barLen = cell * (0.12 + energy * (0.62 + cam.fever * 0.35 + zoneFx.on * 0.25));
        const barT = Math.max(2, segH * 0.42);
        let barCol = accent;
        if (zoneFx.on > 0.2) {
          barCol = mix(accent, [175, 240, 255], zoneFx.on * 0.85);
        } else if (feverMix > 0.25) {
          const hue = (now * 0.12 + i * 16) % 360;
          g.fillStyle = `hsla(${hue},95%,72%,${0.28 + energy * 0.56})`;
          g.fillRect(x - 3 - barLen, barY - barT / 2, barLen, barT);
          g.fillRect(x + w + 3, barY - barT / 2, barLen, barT);
          continue;
        }
        const alpha = 0.22 + energy * 0.58;
        const cHi = mix(barCol, [255, 255, 255], energy * 0.55);
        const lGr = g.createLinearGradient(x - 2, 0, x - 2 - barLen, 0);
        lGr.addColorStop(0, rgb(cHi, alpha));
        lGr.addColorStop(1, rgb(barCol, 0));
        g.fillStyle = lGr;
        g.fillRect(x - 2 - barLen, barY - barT / 2, barLen, barT);

        const rGr = g.createLinearGradient(x + w + 2, 0, x + w + 2 + barLen, 0);
        rGr.addColorStop(0, rgb(cHi, alpha));
        rGr.addColorStop(1, rgb(barCol, 0));
        g.fillStyle = rGr;
        g.fillRect(x + w + 2, barY - barT / 2, barLen, barT);
      }
      g.restore();
    }

    // 場地發光外框（連擊 Fever / Zone 時進階光環）
    const borderCol = zoneFx.on > 0.2
      ? mix(accent, [205, 245, 255], zoneFx.on * 0.9)
      : mix(accent, [255, 255, 255], beat * 0.38 + fx.pulse * 0.28 + cam.fever * 0.25);
    g.shadowColor = rgb(borderCol, 0.95);
    g.shadowBlur = cell * (0.48 + beat * 0.62 + fx.pulse * 0.72 + cam.fever * 0.45 + zoneFx.on * 0.55);
    g.strokeStyle = rgb(borderCol, 0.76 + beat * 0.24);
    g.lineWidth = 2 + cam.fever * 0.8 + zoneFx.on * 0.6;
    rr(g, x - 1, y - 1, w + 2, h + 2, rad); g.stroke();
    g.shadowBlur = 0;

    // 四角精緻光束括號
    const cl = cell * 0.74;
    g.strokeStyle = rgb(mix(borderCol, [255, 255, 255], 0.72), 0.94);
    g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - 1, y + cl); g.lineTo(x - 1, y - 1); g.lineTo(x + cl, y - 1);
    g.moveTo(x + w - cl, y - 1); g.lineTo(x + w + 1, y - 1); g.lineTo(x + w + 1, y + cl);
    g.moveTo(x - 1, y + h - cl); g.lineTo(x - 1, y + h + 1); g.lineTo(x + cl, y + h + 1);
    g.moveTo(x + w - cl, y + h + 1); g.lineTo(x + w + 1, y + h + 1); g.lineTo(x + w + 1, y + h - cl);
    g.stroke();
    g.lineCap = 'butt';
  }

  function drawBoard() {
    const b = game.board;
    const anim = fx.rowT < 1 && fx.rowOff;
    const ease = anim ? 1 - fx.rowT * fx.rowT : 0;
    for (let y = HIDDEN; y < H; y++) {
      const row = b[y];
      const dy = anim ? fx.rowOff[y] * ease : 0;
      for (let x = 0; x < W; x++) {
        const id = row[x];
        if (id) drawCell(ID_TYPE[id], bx + x * cell, by + (y - HIDDEN + dy) * cell, cell);
      }
    }
    // 方塊隨低音呼吸：再疊一層加亮（省電以上才有）
    if (fxLevel() !== 'low' && beat > 0.06) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = beat * 0.24;
      for (let y = HIDDEN; y < H; y++) {
        const row = b[y];
        for (let x = 0; x < W; x++) if (row[x] && row[x] !== 9) drawCell(ID_TYPE[row[x]], bx + x * cell, by + (y - HIDDEN) * cell, cell);
      }
      ctx.restore();
    }
    // Zone 累積行：珍珠白光脈動
    if (game.zoneRows) {
      const k = 0.38 + 0.25 * Math.sin(performance.now() / 170) + zoneFx.hit * 0.42;
      const top = by + (VIS - game.zoneRows) * cell;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createLinearGradient(0, top, 0, by + cell * VIS);
      gr.addColorStop(0, `rgba(235,244,255,${k * 0.56})`); gr.addColorStop(1, `rgba(160,210,255,${k * 0.22})`);
      ctx.fillStyle = gr; ctx.fillRect(bx, top, cell * 10, game.zoneRows * cell);
      ctx.restore();
    }
  }

  function drawPiece() {
    const p = game.cur;
    if (!p) return;
    const type = p.type;
    const col = hex(COLORS[type]);
    if (settings.ghost) {
      const gy = game.ghostY();
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
      // 柔和垂直落點導引光
      if (gy > p.y + 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const seenCol = new Set();
        for (const [cx, cy] of SHAPES[type][p.rot]) {
          const gx = p.x + cx;
          if (seenCol.has(gx)) continue;
          seenCol.add(gx);
          const x = bx + gx * cell;
          const y0 = Math.max(by, by + (p.y + cy - HIDDEN) * cell);
          const y1 = by + (gy + cy - HIDDEN) * cell;
          if (y1 > y0) {
            const beam = ctx.createLinearGradient(0, y0, 0, y1);
            beam.addColorStop(0, rgb(col, 0));
            beam.addColorStop(1, rgb(col, 0.08 + pulse * 0.04));
            ctx.fillStyle = beam;
            ctx.fillRect(x + cell * 0.14, y0, cell * 0.72, y1 - y0);
          }
        }
        ctx.restore();
      }
      ctx.fillStyle = rgb(col, 0.11 + pulse * 0.05);
      ctx.strokeStyle = rgb(mix(col, [255, 255, 255], 0.35), 0.72 + pulse * 0.2);
      ctx.lineWidth = 1.6;
      const bk = cell * 0.24;
      for (const [cx, cy] of SHAPES[type][p.rot]) {
        if (gy + cy < HIDDEN) continue;
        const x = bx + (p.x + cx) * cell, y = by + (gy + cy - HIDDEN) * cell;
        rr(ctx, x + 1.5, y + 1.5, cell - 3, cell - 3, cell * 0.18); ctx.fill(); ctx.stroke();
        // 四角高亮標記
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 2 + bk); ctx.lineTo(x + 2, y + 2); ctx.lineTo(x + 2 + bk, y + 2);
        ctx.moveTo(x + cell - 2 - bk, y + cell - 2); ctx.lineTo(x + cell - 2, y + cell - 2); ctx.lineTo(x + cell - 2, y + cell - 2 - bk);
        ctx.stroke();
        ctx.strokeStyle = rgb(mix(col, [255, 255, 255], 0.35), 0.72 + pulse * 0.2); ctx.lineWidth = 1.6;
      }
    }
    const grounded = game.grounded();
    const frac = grounded ? 0 : Math.min(game.gAcc, 0.999);
    const lockP = grounded ? Math.min(1, game.lockTimer / game.settings.lockDelay) : 0;
    for (const [cx, cy] of SHAPES[type][p.rot]) {
      const gy = p.y + cy;
      if (gy < HIDDEN - 1) continue;
      const x = bx + (p.x + cx) * cell, y = by + (gy - HIDDEN + frac) * cell;
      drawCell(type, x, y, cell);
      if (lockP > 0) {
        ctx.fillStyle = `rgba(255,255,255,${lockP * 0.42})`;
        rr(ctx, x + 1, y + 1, cell - 2, cell - 2, cell * 0.2); ctx.fill();
      }
    }
  }

  function drawPreview(type, cx, cy, s, alpha) {
    const cells = SHAPES[type][0];
    let minx = 9, maxx = -9, miny = 9, maxy = -9;
    for (const [x, y] of cells) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
    const w = (maxx - minx + 1) * s, h = (maxy - miny + 1) * s;
    for (const [x, y] of cells) drawCell(type, cx - w / 2 + (x - minx) * s, cy - h / 2 + (y - miny) * s, s, alpha);
  }

  function label(text, x, y, size, color, align, weight) {
    ctx.font = `${weight || 600} ${size}px system-ui, -apple-system, "Noto Sans TC", sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
  function fitLabel(text, x, y, maxW, size, color, align) {
    ctx.font = `700 ${size}px system-ui, -apple-system, "Noto Sans TC", sans-serif`;
    const w = ctx.measureText(text).width;
    label(text, x, y, w > maxW ? size * maxW / w : size, color, align, 700);
  }
  function panelBox(x, y, w, h) {
    const r = cell * 0.34;
    const isLight = !!THEMES[themeIdx].light;
    const gr = ctx.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, isLight ? 'rgba(12,16,30,0.84)' : 'rgba(8,12,28,0.78)');
    gr.addColorStop(1, isLight ? 'rgba(8,10,22,0.90)' : 'rgba(3,5,16,0.84)');
    ctx.fillStyle = gr;
    rr(ctx, x, y, w, h, r); ctx.fill();
    // 頂部玻璃微光邊
    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.clip();
    const topHi = ctx.createLinearGradient(x, y, x, y + cell * 0.9);
    topHi.addColorStop(0, 'rgba(255,255,255,0.13)');
    topHi.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = topHi; ctx.fillRect(x, y, w, cell * 0.9);
    ctx.restore();
    ctx.strokeStyle = rgb(mix(accent, [255, 255, 255], 0.25), 0.42 + beat * 0.16);
    ctx.lineWidth = 1.1;
    rr(ctx, x, y, w, h, r); ctx.stroke();
  }

  function drawHud() {
    const lx = bx - gap - sideW;
    const rx = bx + cell * 10 + gap;
    const dim = 'rgba(210,220,255,0.78)';
    panelBox(lx, by, sideW, cell * 3.2);
    label('HOLD', lx + sideW / 2, by + cell * 0.55, cell * 0.4, dim, 'center', 700);
    if (game.hold) drawPreview(game.hold, lx + sideW / 2, by + cell * 2.05, cell * 0.62, game.canHold ? 1 : 0.35);

    if (!vs) {
      // SCORE
      const y0 = by + cell * 3.9;
      panelBox(lx, y0, sideW, cell * 2.1);
      label('SCORE', lx + sideW / 2, y0 + cell * 0.48, cell * 0.36, dim, 'center', 700);
      fitLabel(game.score.toLocaleString(), lx + sideW / 2, y0 + cell * 1.32, sideW - cell * 0.36, cell * 0.84, '#fff', 'center');

      // LEVEL + 關卡名稱與進度條
      const y1 = by + cell * 6.4;
      panelBox(lx, y1, sideW, cell * 2.25);
      label(`LV.${game.level}`, lx + sideW / 2, y1 + cell * 0.46, cell * 0.38, rgb(mix(accent, [255, 255, 255], 0.45)), 'center', 800);
      fitLabel(THEMES[themeIdx].name, lx + sideW / 2, y1 + cell * 1.16, sideW - cell * 0.36, cell * 0.62, '#fff', 'center');
      const lpl = game.settings.linesPerLevel || 30;
      const prog = (game.lines % lpl) / lpl;
      const bw = sideW - cell * 0.56, bx0 = lx + cell * 0.28, by0 = y1 + cell * 1.78, bh = Math.max(3, cell * 0.16);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      rr(ctx, bx0, by0, bw, bh, bh / 2); ctx.fill();
      if (prog > 0) {
        ctx.fillStyle = rgb(mix(accent, [255, 255, 255], 0.35));
        rr(ctx, bx0, by0, Math.max(bh, bw * prog), bh, bh / 2); ctx.fill();
      }

      // LINES
      const y2 = by + cell * 9.05;
      panelBox(lx, y2, sideW, cell * 2.1);
      label('LINES', lx + sideW / 2, y2 + cell * 0.48, cell * 0.36, dim, 'center', 700);
      fitLabel(String(game.lines), lx + sideW / 2, y2 + cell * 1.32, sideW - cell * 0.36, cell * 0.84, '#fff', 'center');
    }

    panelBox(rx, by, sideW, cell * 12.4);
    label('NEXT', rx + sideW / 2, by + cell * 0.55, cell * 0.4, dim, 'center', 700);
    // 第一顆 NEXT 微光背景
    ctx.fillStyle = rgb(accent, 0.08 + beat * 0.05);
    rr(ctx, rx + cell * 0.2, by + cell * 0.95, sideW - cell * 0.4, cell * 2.1, cell * 0.24); ctx.fill();
    game.next(5).forEach((t, i) => {
      const s = i === 0 ? cell * 0.72 : cell * 0.54;
      const cy = by + cell * (1.98 + (i === 0 ? 0 : 0.48) + i * 2.2);
      drawPreview(t, rx + sideW / 2, cy, s, i === 0 ? 1 : 0.84);
    });
    let y = by + cell * 13;
    if (game.combo > 0) {
      ctx.save(); ctx.shadowColor = '#6ee7ff'; ctx.shadowBlur = cell * 0.45;
      label(`${game.combo} COMBO`, rx + sideW / 2, y + cell * 0.5, cell * 0.56, '#9cf0ff', 'center', 800);
      ctx.restore();
      y += cell * 1.25;
    }
    if (game.b2b) {
      ctx.save(); ctx.shadowColor = '#ffd866'; ctx.shadowBlur = cell * 0.45;
      label('B2B', rx + sideW / 2, y + cell * 0.5, cell * 0.56, '#ffe98a', 'center', 800);
      ctx.restore();
    }
    if (vs) drawVsHud(lx, rx);
    else drawZoneMeter(lx);
  }
  function drawZoneMeter(lx) {
    const y = by + cell * 13.7, h = cell * 2.7;
    const z = game.zone, m = z ? Math.max(0, z.t / z.max) : game.zoneMeter;
    const ready = !z && m >= 0.25;
    panelBox(lx, y, sideW, h);
    const cx = lx + sideW / 2, cy = y + h * 0.62, r = Math.min(sideW, h) * 0.27;
    ctx.lineWidth = cell * 0.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = z ? '#eef5ff' : ready ? rgb(mix(accent, [255, 255, 255], 0.55)) : rgb(accent, 0.82);
    if (ready || z) { ctx.shadowColor = z ? '#d8eeff' : rgb(accent); ctx.shadowBlur = cell * (0.45 + 0.35 * Math.sin(performance.now() / 190)); }
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * m); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.4;
    for (let q = 0; q < 4; q++) {
      const a = -Math.PI / 2 + q * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - cell * 0.12), cy + Math.sin(a) * (r - cell * 0.12));
      ctx.lineTo(cx + Math.cos(a) * (r + cell * 0.12), cy + Math.sin(a) * (r + cell * 0.12)); ctx.stroke();
    }
    label('ZONE', lx + sideW / 2, y + cell * 0.4, cell * 0.35, z || ready ? '#fff' : 'rgba(220,228,255,0.85)', 'center', 700);
    if (z) label(String(game.zoneRows), cx, cy, cell * 0.54, '#fff', 'center', 800);
    else if (ready) label('發動', cx, cy, cell * 0.34, '#fff', 'center', 700);
    zoneBtn.classList.toggle('ready', ready);
  }
  const TAU = Math.PI * 2;
  function drawZoneOverlay() {
    const z = game.zone;
    const k = zoneFx.on;
    if (k <= 0.01) return;
    const g = ctx;
    const now = performance.now() / 1000;
    const cx = bx + cell * 5, cy = by + cell * 10;

    // 凝時深藍宇宙壓暗層
    g.fillStyle = `rgba(4,9,28,${0.44 * k})`;
    g.fillRect(0, 0, vw, vh);

    // Tetris Effect 招牌 ZONE 超空間光環（緩慢旋轉的同心幾何星環與冰藍光芒）
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const r = cell * (8.5 + i * 4.4 + Math.sin(now * 1.4 + i) * 0.55);
      g.save();
      g.translate(cx, cy);
      g.rotate(now * (i % 2 === 0 ? 0.14 : -0.1) + i);
      g.strokeStyle = i === 1 ? `rgba(180,235,255,${0.26 * k})` : `rgba(150,185,255,${0.18 * k})`;
      g.lineWidth = (2.2 - i * 0.45);
      g.setLineDash([cell * (2.4 - i * 0.4), cell * (1.2 + i * 0.35)]);
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
      g.restore();
    }
    g.setLineDash([]);
    // 柔和外擴星白光暈
    const zrg = g.createRadialGradient(cx, cy, cell * 4, cx, cy, cell * 22);
    zrg.addColorStop(0, `rgba(185,238,255,${0.14 * k})`);
    zrg.addColorStop(0.55, `rgba(120,175,255,${0.08 * k})`);
    zrg.addColorStop(1, 'rgba(120,175,255,0)');
    g.fillStyle = zrg;
    g.fillRect(0, 0, vw, vh);
    g.restore();

    if (z) {
      const m = Math.max(0, z.t / z.max);
      const barH = cell * 0.22;
      const barY = by - cell * 0.52;
      const barW = Math.max(barH, cell * 10 * m);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      rr(g, bx, barY, cell * 10, barH, barH / 2); g.fill();
      g.save();
      g.shadowColor = m < 0.18 ? '#ffd27a' : '#bce8ff';
      g.shadowBlur = cell * 0.45;
      g.fillStyle = m < 0.18 ? '#ffd27a' : '#eef7ff';
      rr(g, bx, barY, barW, barH, barH / 2); g.fill();
      // 倒數條尾端亮星尖點
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(bx + barW - barH * 0.4, barY + barH * 0.5, barH * 0.9, 0, TAU); g.fill();
      g.restore();
    }
  }

  function drawEffects() {
    const g = ctx;

    // 1. 移動與旋轉殘影（微共感覺光影拖曳）
    if (fx.afterimages.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const aImg of fx.afterimages) {
        const k = 1 - aImg.t / aImg.life;
        const c = hex(COLORS[aImg.type]);
        g.fillStyle = rgb(c, k * k * 0.26);
        g.strokeStyle = rgb(mix(c, [255, 255, 255], 0.55), k * k * 0.42);
        g.lineWidth = 1.2;
        for (const [cx, cy] of SHAPES[aImg.type][aImg.rot]) {
          const gy = aImg.y + cy;
          if (gy < HIDDEN) continue;
          const [px, py] = cellPos(aImg.x + cx, gy);
          rr(g, px + 1.5, py + 1.5, cell - 3, cell - 3, cell * 0.2);
          g.fill(); g.stroke();
        }
      }
      g.restore();
    }

    // 2. Tetris Effect 招牌方塊鎖定輪廓發光（白心＋主題色霓虹邊框閃爍）
    for (const f of fx.lockFlash) {
      const k = f.t / f.life;
      const a = (1 - k) * (1 - k);
      const col = hex(f.color || '#ffffff');
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,255,255,${a * 0.52})`;
      g.strokeStyle = rgb(mix(col, [255, 255, 255], 0.55), a * 0.95);
      g.lineWidth = Math.max(1.5, cell * 0.11 * (1 - k * 0.5));
      g.shadowColor = rgb(col, 0.9);
      g.shadowBlur = cell * 0.55 * a;
      for (const [x, y] of f.cells) {
        if (y < HIDDEN) continue;
        const [px, py] = cellPos(x, y);
        const pad = 1 - k * cell * 0.08;
        rr(g, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.2);
        g.fill(); g.stroke();
      }
      g.restore();
    }

    g.globalCompositeOperation = 'lighter';

    // 3. 旋轉光環弧線
    for (const sr of fx.spinRings) {
      const k = sr.t / sr.life;
      const a = (1 - k) * (1 - k);
      const c = hex(sr.color);
      const r = cell * (0.95 + k * 1.85);
      const baseA = k * 3.2 * (sr.dir || 1);
      g.strokeStyle = rgb(mix(c, [255, 255, 255], 0.5), a * 0.85);
      g.lineWidth = Math.max(1.2, cell * 0.14 * (1 - k));
      g.lineCap = 'round';
      g.beginPath(); g.arc(sr.x, sr.y, r, baseA, baseA + Math.PI * 1.15); g.stroke();
      g.beginPath(); g.arc(sr.x, sr.y, r * 0.78, baseA + Math.PI, baseA + Math.PI * 1.9); g.stroke();
    }
    g.lineCap = 'butt';

    // 4. 硬降垂直光軌
    for (const s of fx.streaks) {
      const a = (1 - s.t / s.life);
      const a2 = a * a;
      const [px, py0] = cellPos(s.x, s.y0);
      const py1 = cellPos(s.x, s.y1)[1];
      const gr = g.createLinearGradient(0, py0, 0, py1);
      const c = hex(s.color);
      gr.addColorStop(0, rgb(c, 0));
      gr.addColorStop(0.72, rgb(c, 0.36 * a2));
      gr.addColorStop(1, rgb(mix(c, [255, 255, 255], 0.5), 0.75 * a2));
      g.fillStyle = gr;
      const w = cell * (0.58 + 0.34 * a);
      g.fillRect(px + (cell - w) / 2, py0, w, py1 - py0);
    }

    // 5. 硬降落地橫向光衝擊條
    for (const db of fx.dropBars) {
      const k = db.t / db.life;
      const a = (1 - k) * (1 - k);
      const c = hex(db.color);
      const hw = cell * (1.8 + k * 6.8);
      const hh = cell * (0.26 * (1 - k * 0.65));
      const gr = g.createLinearGradient(db.x - hw, 0, db.x + hw, 0);
      gr.addColorStop(0, rgb(c, 0));
      gr.addColorStop(0.35, rgb(c, a * 0.65));
      gr.addColorStop(0.5, `rgba(255,255,255,${a * 0.95})`);
      gr.addColorStop(0.65, rgb(c, a * 0.65));
      gr.addColorStop(1, rgb(c, 0));
      g.fillStyle = gr;
      g.fillRect(db.x - hw, db.y - hh, hw * 2, hh * 2);
    }

    // 6. 消行熾白光帶 + 全畫面電影變形鏡頭光矛（Anamorphic Flare）
    for (const f of fx.flashes) {
      const k = f.t / f.life;
      const a = (1 - k) * (1 - k);
      const y = by + (f.y - HIDDEN) * cell + cell / 2;
      const hh = cell * (0.68 + k * 1.9);
      const gr = g.createLinearGradient(0, y - hh, 0, y + hh);
      gr.addColorStop(0, rgb(accent, 0));
      gr.addColorStop(0.35, rgb(accent, a * 0.48));
      gr.addColorStop(0.5, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.65, rgb(accent, a * 0.48));
      gr.addColorStop(1, rgb(accent, 0));
      g.fillStyle = gr; g.fillRect(bx - cell * k * 1.6, y - hh, cell * 10 + cell * 3.2 * k, hh * 2);
    }
    for (const af of fx.anamorphic) {
      const k = af.t / af.life;
      const a = (1 - k) * (1 - k) * Math.min(1.2, af.power);
      const span = vw * (0.55 + k * 0.7);
      const cx = bx + cell * 5;
      const coreH = Math.max(1.5, cell * 0.18 * (1 - k * 0.65) * af.power);
      const haloH = cell * (0.95 + k * 1.3) * af.power;
      const col = zoneFx.on > 0.25 ? [190, 240, 255] : accent;
      // 寬幅光暈翼
      const hGr = g.createLinearGradient(cx - span, 0, cx + span, 0);
      hGr.addColorStop(0, rgb(col, 0));
      hGr.addColorStop(0.38, rgb(col, a * 0.26));
      hGr.addColorStop(0.5, `rgba(255,255,255,${a * 0.52})`);
      hGr.addColorStop(0.62, rgb(col, a * 0.26));
      hGr.addColorStop(1, rgb(col, 0));
      g.fillStyle = hGr;
      g.fillRect(cx - span, af.y - haloH, span * 2, haloH * 2);
      // 細銳白光矛心
      const cGr = g.createLinearGradient(cx - span * 0.88, 0, cx + span * 0.88, 0);
      cGr.addColorStop(0, 'rgba(255,255,255,0)');
      cGr.addColorStop(0.42, `rgba(255,255,255,${a * 0.85})`);
      cGr.addColorStop(0.5, `rgba(255,255,255,${Math.min(1, a * 1.1)})`);
      cGr.addColorStop(0.58, `rgba(255,255,255,${a * 0.85})`);
      cGr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cGr;
      g.fillRect(cx - span * 0.88, af.y - coreH, span * 1.76, coreH * 2);
    }

    // 7. 大消行徑向星光速度線
    if (fx.speedLines.length) {
      const cx = bx + cell * 5, cy = by + cell * 10;
      const maxR = Math.hypot(vw, vh) * 0.62;
      g.lineCap = 'round';
      for (const sl of fx.speedLines) {
        const k = sl.t / sl.life;
        const a = (1 - k) * (1 - k);
        const r0 = cell * 4.5 + maxR * k * 0.85;
        const r1 = r0 + maxR * sl.len * (1 - k * 0.45);
        g.strokeStyle = rgb(mix(accent, [255, 255, 255], 0.55), a * 0.62);
        g.lineWidth = sl.w * (1 - k * 0.5);
        g.beginPath();
        g.moveTo(cx + Math.cos(sl.a) * r0, cy + Math.sin(sl.a) * r0);
        g.lineTo(cx + Math.cos(sl.a) * r1, cy + Math.sin(sl.a) * r1);
        g.stroke();
      }
      g.lineCap = 'butt';
    }

    // 8. 衝擊光環
    for (const r of fx.rings) {
      const k = r.t / r.life;
      const cx = bx + cell * 5, cy = by + cell * 10;
      const rad = cell * (r.small ? 4 : 5) + cell * (r.small ? 11 : 24) * k * (2 - k);
      g.strokeStyle = rgb(mix(accent, [255, 255, 255], 0.4), (1 - k) * 0.94);
      g.lineWidth = cell * (r.small ? 0.24 : 0.72) * (1 - k) + 1;
      g.beginPath(); g.arc(cx, cy, rad, 0, 6.283); g.stroke();
    }

    // 9. 菱形星火＋十字閃耀粒子
    for (const p of fx.particles) {
      const a = Math.max(0, p.life / p.max);
      const c = hex(p.color);
      const r = p.size * (0.55 + a * 0.62);
      g.fillStyle = rgb(mix(c, [255, 255, 255], a * 0.5), Math.min(1, a * 1.15));
      g.beginPath();
      g.moveTo(p.x, p.y - r); g.lineTo(p.x + r * 0.72, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r * 0.72, p.y);
      g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';

    for (const p of fx.shards) {
      const a = Math.min(1, p.life / p.max * 1.6);
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      const sz = cell * p.s;
      drawCell(p.type, -sz / 2, -sz / 2, sz, a);
      ctx.restore();
    }
    for (const pop of fx.popups) {
      const k = pop.t / pop.life;
      const a = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.55) / 0.45);
      const sc = k < 0.12 ? 1.36 - ease(k / 0.12) * 0.36 : 1;
      const cx = bx + cell * 5, cy = by + cell * 7 - k * cell * 1.35;
      pop.lines.forEach((ln, i) => {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(cx, cy + (i ? cell * (0.55 + i) : 0));
        ctx.scale(sc, sc);
        const fsz = i === 0 ? cell * 1.22 : cell * 0.74;
        ctx.font = `800 ${fsz}px system-ui, -apple-system, "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(2, fsz * 0.14); ctx.strokeStyle = 'rgba(4,6,18,0.68)'; ctx.lineJoin = 'round';
        ctx.strokeText(ln, 0, 0);
        ctx.shadowColor = pop.color; ctx.shadowBlur = cell * 0.85;
        ctx.fillStyle = i === 0 ? pop.color : '#fff';
        ctx.fillText(ln, 0, 0);
        ctx.restore();
      });
    }
  }

  function drawCountdown() {
    const n = Math.ceil(countdown / 0.7);
    if (n !== lastCount) { lastCount = n; if (n >= 1 && n <= 3) Snd.play('count'); }
    const frac = (countdown % 0.7) / 0.7;
    ctx.save();
    ctx.translate(bx + cell * 5, by + cell * 9);
    ctx.globalAlpha = Math.min(1, frac * 1.6);
    ctx.scale(0.8 + frac * 0.6, 0.8 + frac * 0.6);
    ctx.shadowColor = rgb(accent); ctx.shadowBlur = cell;
    label(String(Math.max(1, n)), 0, 0, cell * 4, '#fff', 'center', 800);
    ctx.restore();
  }

  function render(t) {
    if (sdpr < dpr) {
      const main = ctx;
      ctx = sceneCtx;
      ctx.setTransform(sdpr, 0, 0, sdpr, 0, 0);
      drawBackground(t);
      ctx = main;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(sceneCanvas, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBackground(t);
    }
    if (settings.showFps) drawFps();
    if (!game) {
      drawSynField(true);
      return;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawZoneOverlay();
    ctx.save();
    if (fx.shake > 0.3) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);

    // 3D 活體運鏡：棋盤微傾、平移回彈、節拍與 Zone 呼吸縮放（HUD 維持清晰穩定）
    const boardCx = bx + cell * 5, boardCy = by + cell * 10;
    const zoneZoom = zoneFx.on * (0.028 + 0.006 * Math.sin(t / 700));
    const liveScale = 1 + cam.zoom + beat * 0.0055 + zoneZoom;
    ctx.save();
    ctx.translate(boardCx + cam.x, boardCy + Math.max(-cell * 0.25, Math.min(cell * 0.45, fx.impact)));
    if (Math.abs(cam.rot) > 0.0002) ctx.rotate(cam.rot);
    if (Math.abs(liveScale - 1) > 0.0002) ctx.scale(liveScale, liveScale);
    ctx.translate(-boardCx, -boardCy);
    drawWell();
    ctx.save();
    ctx.beginPath(); ctx.rect(bx - 2, by - cell * 1.5, cell * 10 + 4, cell * VIS + cell * 1.5 + 4); ctx.clip();
    drawBoard();
    if (mode !== 'countdown') drawPiece();
    ctx.restore();
    drawEffects();
    ctx.restore();

    // 近景 3D 共感覺光粒穿梭於棋盤兩側
    drawSynField(true);
    if (scene && scene.drawFront) scene.drawFront(ctx, t);
    drawHud();
    if (vs) { drawGarbageMeter(); drawMissiles(); }
    if (mode === 'countdown') drawCountdown();
    if (vs && mode === 'vsround' && vs.banner) drawRoundBanner();
    if (tr && (mode === 'transition' || mode === 'paused')) drawTransition();
    if (mode === 'over') {
      ctx.fillStyle = `rgba(30,0,10,${overFade * 0.55})`;
      ctx.fillRect(bx, by, cell * 10, cell * VIS);
    }
    ctx.restore();
  }

  // ================= 主迴圈 =================
  let last = performance.now();
  const fpsStat = { n: 0, acc: 0, work: 0, fps: 0, ms: 0 };
  function drawFps() {
    ctx.save();
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(4, 4, 112, 18);
    ctx.fillStyle = fpsStat.fps >= 55 ? '#8f8' : fpsStat.fps >= 40 ? '#ff8' : '#f88';
    ctx.fillText(`${fpsStat.fps} fps · ${fpsStat.ms.toFixed(1)} ms`, 8, 7);
    ctx.restore();
  }
  let perfAcc = 0, perfN = 0;
  function bloomScale() {
    const s1 = scene && scene.bloomScale != null ? scene.bloomScale : 1;
    if (!prevScene || sceneFade >= 1) return s1;
    const s0 = prevScene.bloomScale != null ? prevScene.bloomScale : 1;
    return s0 + (s1 - s0) * sceneFade;
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (powerSave() && ts - last < 1000 / 60 - 3) return;
    const t0 = performance.now();
    const dt = Math.min(50, ts - last); last = ts;
    fpsStat.n++; fpsStat.acc += dt;
    if (fpsStat.acc >= 1000) { fpsStat.fps = Math.round(fpsStat.n * 1000 / fpsStat.acc); fpsStat.ms = fpsStat.work / fpsStat.n; fpsStat.n = 0; fpsStat.acc = 0; fpsStat.work = 0; }
    input.poll();
    if (mode === 'countdown') {
      countdown -= dt / 1000;
      if (countdown <= 0) { mode = 'playing'; Snd.play('go'); }
    } else if (mode === 'playing') {
      game.update(dt);
    } else if (mode === 'transition') {
      updateTransition(dt);
    } else if (mode === 'over') {
      overDelay -= dt / 1000;
      if (overDelay <= 0 && !overShown) { overShown = true; finishGame(); }
    }
    updateVs(dt);
    const bi = Snd.beatInfo();
    if (fxLevel() !== 'low' && Snd.analyser && bi.playing) {
      if (ts - fftLast >= 15) {
        fftLast = ts;
        const e = Snd.energyLevels ? Snd.energyLevels() : { bass: Snd.bassLevel(), mid: 0, high: 0 };
        fftBass = e.bass; fftMid = e.mid; fftHigh = e.high;
        if (Snd.spectrumBars) {
          const bars = Snd.spectrumBars(SPEC_N);
          for (let i = 0; i < SPEC_N; i++) specSmooth[i] = Math.max(bars[i], specSmooth[i] * 0.78);
        }
      }
      beatSmooth = Math.max(fftBass, beatSmooth * Math.pow(0.004, dt / 1000));
      midSmooth = Math.max(fftMid, midSmooth * Math.pow(0.015, dt / 1000));
      highSmooth = Math.max(fftHigh, highSmooth * Math.pow(0.02, dt / 1000));
      beat = beatSmooth; midEnergy = midSmooth; highEnergy = highSmooth;
    } else {
      beat = bi.playing ? Math.exp(-bi.phase * 5) * (bi.drums ? 1 : 0.55) : 0;
      midEnergy = beat * 0.5; highEnergy = beat * 0.4;
      // 即使靜音或未播放，雙側光譜軌仍有柔和律動微光
      const decay = Math.pow(0.05, dt / 1000);
      for (let i = 0; i < SPEC_N; i++) {
        const wave = 0.08 + 0.14 * Math.max(0, Math.sin(ts / 380 - i * 0.34)) + beat * (1 - i / SPEC_N) * 0.65;
        specSmooth[i] = Math.max(wave, specSmooth[i] * decay);
      }
    }
    const zOn = game && game.zone ? 1 : 0;
    zoneFx.on += (zOn - zoneFx.on) * Math.min(1, dt / 250);
    zoneFx.hit *= Math.pow(0.05, dt / 1000);
    if (game && game.zone && game.zone.t < 1500 && !zoneFx.crescendo && mode === 'playing') { zoneFx.crescendo = true; Snd.zoneCrescendo(game.zone.t / 1000); }
    updateTheme(dt);
    const sdt = dt * (1 - 0.8 * zoneFx.on);
    if (scene) { if (scene.setIntensity) scene.setIntensity(game ? intensity : 1); scene.update(sdt); }
    if (game && THEMES[themeIdx].songs && (mode === 'playing' || mode === 'paused')) {
      const sp = Snd.songProgress && Snd.songProgress();
      if (sp && sp.len && sp.bars >= sp.len && THEMES[themeIdx].songs.includes(sp.name)) Snd.playSong(nextSong(themeIdx, true), musicStage(), musicRate());
    }
    if (prevScene) prevScene.update(sdt);
    if (tr && tr.prev) tr.prev.update(dt);
    updateSynField(dt);
    updateFx(dt);
    render(ts);
    if (post && mode === 'playing' && !window.__noPerfGuard) {
      perfAcc += dt; perfN++;
      if (perfAcc >= 3000) {
        if (perfAcc / perfN > 25) {
          if (!post.lightMode) { post.setLight(true); document.body.classList.remove('post-on'); document.body.classList.add('post-light'); }
          else { post = null; document.body.classList.remove('post-light'); }
          popup(['已切換省電顯示'], '#8be9ff');
        }
        perfAcc = 0; perfN = 0;
      }
    }
    if (post) {
      const ok = post.render(canvas, {
        bloom: (0.52 + beat * 0.3 + midEnergy * 0.12 + fx.pulse * 0.5 + cam.fever * 0.16 + zoneFx.on * 0.18) * bloomScale(),
        thr: 0.6,
        aberr: fx.aberr,
        vig: 0.42,
        flash: fx.flash,
        grain: 0.026,
        zone: zoneFx.on,
        fever: cam.fever,
        beat,
        accent: [accent[0] / 255, accent[1] / 255, accent[2] / 255],
        waves: fx.waves.slice(-3).map((w) => {
          const k = w.t / w.life;
          return { x: w.x, y: w.y, r: k * 1.1, s: w.s * (1 - k) };
        }),
      });
      if (!ok) { post = null; document.body.classList.remove('post-on'); document.body.classList.remove('post-light'); }
    }
    fpsStat.work += performance.now() - t0;
  }

  // ================= 設定介面 =================
  const keyName = (code) => ({
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '空白鍵', ShiftLeft: '左 Shift', ShiftRight: '右 Shift',
    ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace',
  }[code] || code.replace(/^Key/, '').replace(/^Digit/, ''));

  function buildSettings() {
    const body = $('settings-body');
    body.innerHTML = '';
    const mkSlider = (labelText, key, min, max, step, fmt) => {
      const row = document.createElement('div'); row.className = 'set-row';
      const lab = document.createElement('label');
      const span = document.createElement('span');
      lab.append(labelText, span);
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = settings[key];
      const show = () => { span.textContent = fmt(+inp.value); };
      show();
      inp.addEventListener('input', () => { settings[key] = +inp.value; show(); applySettings(); });
      row.append(lab, inp); body.append(row);
    };
    const mkSeg = (labelText, key, opts) => {
      const row = document.createElement('div'); row.className = 'set-row';
      const lab = document.createElement('label'); lab.append(labelText);
      const seg = document.createElement('div'); seg.className = 'seg';
      opts.forEach(([val, text]) => {
        const b = document.createElement('button');
        b.textContent = text; if (settings[key] === val) b.classList.add('on');
        b.addEventListener('click', () => { settings[key] = val; applySettings(key === 'fx'); buildSettings(); });
        seg.append(b);
      });
      row.append(lab, seg); body.append(row);
    };
    mkSlider('DAS 長按延遲', 'das', 40, 300, 5, (v) => `${v} ms`);
    mkSlider('ARR 連續移動間隔', 'arr', 0, 80, 1, (v) => (v === 0 ? '瞬間' : `${v} ms`));
    mkSlider('軟降速度', 'sdf', 5, 40, 1, (v) => (v >= 40 ? '瞬間' : `${v}×`));
    mkSlider('音樂音量', 'music', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    mkSlider('音效音量', 'sfx', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    mkSeg('難度曲線（下一局生效）', 'difficulty', [['relaxed', '輕鬆'], ['normal', '標準'], ['classic', '經典']]);
    mkSeg('過關過場', 'transitions', [[true, '開'], [false, '關']]);
    {
      const row = document.createElement('div'); row.className = 'set-row';
      const lab = document.createElement('label'); lab.append('按鍵位置');
      const seg = document.createElement('div'); seg.className = 'seg';
      const b1 = document.createElement('button'); b1.textContent = '自訂按鍵位置';
      b1.addEventListener('click', () => { Snd.play('ui'); openPadEditor(); });
      seg.append(b1);
      if (settings.customPad) {
        const b2 = document.createElement('button'); b2.textContent = '恢復預設位置';
        b2.addEventListener('click', () => { settings.customPad = null; applySettings(); buildSettings(); });
        seg.append(b2);
      }
      row.append(lab, seg); body.append(row);
    }
    mkSlider('按鍵整體大小', 'btnScale', 0.7, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`);
    mkSlider('起始等級（速度）', 'startLevel', 1, THEMES.length, 1, (v) => `${v}`);
    {
      const row = document.createElement('div'); row.className = 'set-row';
      const lab = document.createElement('label'); lab.append('指定關卡（下一局生效）');
      const sel = document.createElement('select'); sel.className = 'stage-sel';
      [[-1, '隨機（每關換場景）']].concat(THEMES.map((th, i) => [i, th.name])).forEach(([v, name]) => {
        const o = document.createElement('option'); o.value = String(v); o.textContent = name; if ((settings.stage | 0) === v || (v === -1 && !(settings.stage >= 0))) o.selected = true; sel.append(o);
      });
      sel.addEventListener('change', () => { settings.stage = +sel.value; applySettings(); });
      row.append(lab, sel); body.append(row);
    }
    mkSeg('觸控操作', 'controls', [['buttons', '螢幕按鍵'], ['gesture', '手勢'], ['off', '關閉']]);
    mkSeg('硬降按鈕', 'hdMode', [['release', '放開才落（防誤觸）'], ['press', '按下即落']]);
    mkSlider('硬降鍵與 ◀ 的距離', 'hdGap', 16, 96, 2, (v) => `${v} px`);
    mkSeg('顯示 180° 按鈕', 'show180', [[false, '隱藏'], [true, '顯示']]);
    mkSeg('震動回饋', 'haptics', [[true, '開'], [false, '關']]);
    mkSeg('落點提示', 'ghost', [[true, '開'], [false, '關']]);
    mkSeg('畫面品質', 'fx', [['high', '高（最耗電）'], ['balanced', '省電（建議）'], ['low', '最省電']]);
    mkSeg('顯示幀率', 'showFps', [[false, '關'], [true, '開']]);

    const h = document.createElement('h3'); h.textContent = '鍵盤按鍵（點擊後按新按鍵）'; h.style.textAlign = 'left';
    body.append(h);
    const list = document.createElement('div'); list.className = 'keys-list';
    ACTIONS.forEach((a) => {
      const name = document.createElement('div'); name.textContent = ACTION_LABEL[a];
      const b = document.createElement('button');
      b.textContent = (settings.keys[a] || []).map(keyName).join(' / ') || '未設定';
      b.addEventListener('click', () => {
        b.textContent = '請按下按鍵…（Esc 取消）';
        input.rebinding = (code) => {
          input.rebinding = null;
          if (code) { settings.keys[a] = [code]; saveSettings(); }
          buildSettings();
        };
      });
      list.append(name, b);
    });
    body.append(list);
    const gp = document.createElement('div'); gp.className = 'gp-status'; gp.id = 'gp-status';
    body.append(gp);
    updateGpStatus();
  }
  function updateGpStatus() {
    const el = $('gp-status'); if (!el) return;
    el.textContent = input.padConnected ? `🎮 已連接手把：${input.padConnected.slice(0, 40)}` : '🎮 未偵測到手把（連接後按任意鍵即可）';
  }
  setInterval(updateGpStatus, 1000);

  function applySettings(fxChanged) {
    saveSettings();
    Snd.setSfxVolume(settings.sfx);
    Snd.setMusicVolume(settings.music);
    input.settings = settings;
    if (game) { game.settings.das = settings.das; game.settings.arr = settings.arr; game.settings.sdf = settings.sdf; }
    touchEl.classList.toggle('mode-gesture', settings.controls === 'gesture');
    if (game && mode !== 'menu') touchEl.classList.toggle('hidden', settings.controls === 'off' || mode === 'over');
    layout();
    if (fxChanged) { rebuildScenes(); setupPost(); setSceneRes(); }
  }

  // ================= 事件綁定 =================
  function ui(fn) { return () => { ensureAudio(); Snd.play('ui'); fn(); }; }
  $('pe-smaller').addEventListener('click', () => resizeSel(0.9));
  $('pe-bigger').addEventListener('click', () => resizeSel(1.1));
  $('pe-reset').addEventListener('click', () => {
    settings.customPad = null; applyCustomPad();
    settings.customPad = capturePad(); applyCustomPad();
    syncSizeSliders();
  });
  $('pe-w').addEventListener('input', (e) => setSelSize(+e.target.value, null));
  $('pe-h').addEventListener('input', (e) => setSelSize(null, +e.target.value));
  $('pe-all').addEventListener('input', (e) => {
    settings.btnScale = +e.target.value / 100;
    layout(); applyCustomPad(); syncSizeSliders();
  });
  $('pe-done').addEventListener('click', () => { Snd.play('ui'); closePadEditor(); });
  // ===== 第一次玩：快速上手（只自動出現一次，操作說明裡可以再打開）=====
  function introSeen() { try { return localStorage.getItem('lumen.intro.v1') === '1'; } catch (_) { return true; } }
  function buildIntro() {
    const row = (keys, text) => `<div class="intro-row">${keys.map((k) => `<span class="kc">${k}</span>`).join('')}<span>${text}</span></div>`;
    let html;
    if (coarse && settings.controls === 'gesture') {
      html = row(['↔'], '左右拖曳：移動方塊') + row(['↓'], '往下拖：加速落下；快速下滑：直接落到底')
        + row(['點'], '點右半邊順時針、左半邊逆時針旋轉') + row(['↑'], '快速上滑：暫存（HOLD）');
    } else if (coarse) {
      html = row(['◀', '▶'], '左右移動') + row(['▼'], '加速落下（軟降）')
        + row(['⤓'], '直接落到底（放開才落下，手指滑出按鈕可取消）')
        + row(['↺', '↻'], '旋轉') + row(['HOLD'], '暫存目前的方塊，之後再拿出來用');
    } else {
      html = row(['←', '→'], '移動　' + '<span class="kc">↓</span> 軟降') + row(['空白鍵'], '直接落到底')
        + row(['↑', 'Z'], '順時針 / 逆時針旋轉') + row(['C'], '暫存（HOLD）　<span class="kc">Esc</span> 暫停');
    }
    html += row(['ZONE'], '消行集滿左邊量表 1/4 以上就能點它發動：時間暫停、一口氣累積大量消行');
    if (coarse) html += '<div class="intro-tip"><b>按鍵太小、位置不順手？</b><br>到「設定 → 自訂按鍵位置」，每顆按鍵都可以<b>拖曳到任何位置、個別調整大小</b>。也可以在設定裡把「觸控操作」改成手勢。</div>';
    html += '<div class="intro-tip"><b>小提醒</b>：每關消 30 行過關，音樂會越來越澎湃，建議戴耳機。這個說明之後可以在「操作說明」再打開。</div>';
    $('intro-body').innerHTML = html;
    $('intro-pad').classList.toggle('hidden', !coarse);
  }
  function openIntro() { buildIntro(); try { localStorage.setItem('lumen.intro.v1', '1'); } catch (_) { /* ignore */ } showOverlay('intro'); }
  $('btn-start').addEventListener('click', ui(() => { if (!introSeen()) openIntro(); else startGame(); }));
  $('intro-go').addEventListener('click', ui(() => startGame()));
  $('intro-pad').addEventListener('click', ui(() => { settingsReturn = 'menu'; buildSettings(); openPadEditor(); }));
  $('btn-help-intro').addEventListener('click', ui(openIntro));
  $('btn-versus').addEventListener('click', ui(openVersus));
  $('vs-name').addEventListener('input', (e) => { settings.name = e.target.value.trim().slice(0, 12); e.target.classList.remove('need'); saveSettings(); });
  for (const b of $('vs-rounds').children) {
    b.addEventListener('click', ui(() => { settings.vsRounds = +b.dataset.v; saveSettings(); for (const x of $('vs-rounds').children) x.classList.toggle('on', x === b); }));
  }
  for (const b of $('vs-cpu').children) b.addEventListener('click', ui(() => startCpu(b.dataset.cpu)));
  $('vs-create').addEventListener('click', ui(createRoom));
  $('vs-join').addEventListener('click', ui(() => joinRoom($('vs-code').value)));
  $('vs-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom($('vs-code').value); });
  $('vs-back').addEventListener('click', ui(() => showOverlay('menu')));
  $('room-share').addEventListener('click', ui(shareRoom));
  $('room-start').addEventListener('click', ui(() => { if (vs && vs.isHost && vs.net && vs.net.connected) beginMatch(); }));
  $('room-cancel').addEventListener('click', ui(openVersus));
  $('vr-again').addEventListener('click', ui(rematch));
  $('vr-quit').addEventListener('click', ui(toMenu));
  $('vq-stay').addEventListener('click', ui(toggleVsQuit));
  $('vq-leave').addEventListener('click', ui(toMenu));
  $('btn-settings').addEventListener('click', ui(() => { settingsReturn = 'menu'; buildSettings(); showOverlay('settings'); }));
  $('btn-pause-settings').addEventListener('click', ui(() => { settingsReturn = 'pause'; buildSettings(); showOverlay('settings'); }));
  $('btn-settings-back').addEventListener('click', ui(() => { input.rebinding = null; showOverlay(settingsReturn); }));
  $('btn-reset-settings').addEventListener('click', ui(() => {
    settings = JSON.parse(JSON.stringify(DEFAULTS)); input.settings = settings; applySettings(true); buildSettings();
  }));
  $('btn-help').addEventListener('click', ui(() => showOverlay('help')));
  $('btn-help-back').addEventListener('click', ui(() => showOverlay('menu')));
  $('btn-resume').addEventListener('click', ui(resumeGame));
  $('btn-restart').addEventListener('click', ui(() => { if (vs && vs.kind === 'cpu') beginMatch(); else startGame(); }));
  $('btn-quit').addEventListener('click', ui(toMenu));
  $('btn-again').addEventListener('click', ui(() => startGame()));
  $('btn-over-quit').addEventListener('click', ui(toMenu));
  zoneBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); ensureAudio(); input.press('zone', 'zbtn'); });
  pauseBtn.addEventListener('click', () => { ensureAudio(); if (vs && vs.kind === 'net') toggleVsQuit(); else pauseGame(); });
  $('btn-fs').addEventListener('click', ui(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {});
      }
    } catch (_) { /* 不支援 */ }
  }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (mode === 'playing' && !(vs && vs.kind === 'net')) pauseGame();
      if (!(vs && vs.kind === 'net' && vs.started && !vs.matchOver)) Snd.suspend();
      releaseWake();
    } else {
      if (audioStarted) Snd.resume();
      if (vs && vs.net && vs.net.keepAlive) vs.net.keepAlive(); // 從 LINE 切回來：立刻檢查房間是否還在
      if (mode === 'playing' || mode === 'countdown' || mode === 'paused') requestWake();
    }
  });
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 100));
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // ================= 啟動 =================
  Snd.musicVol = settings.music;
  Snd.sfxVol = settings.sfx;
  $('best-score').textContent = getBest().toLocaleString();
  $('ver').textContent = `版本 ${VERSION}`;
  setupPost();
  layout();
  setTheme(0, true);
  requestAnimationFrame((ts) => { last = ts; frame(ts); });

  // 邀請連結 ?room=1234：直接帶到對戰畫面並填好房號
  {
    const q = new URLSearchParams(location.search);
    const code = (q.get('room') || '').replace(/\D/g, '');
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('lumen.hostRoom') || 'null'); } catch (_) { /* ignore */ }
    if (code.length === 4) {
      openVersus();
      $('vs-code').value = code;
      q.delete('room');
      try { history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '')); } catch (_) { /* ignore */ }
    } else if (saved && saved.code && Date.now() - saved.t < 20 * 60 * 1000 && (settings.name || '').trim()) {
      // 房主切到別的 App 時手機把網頁關掉重載：自動用原來的房號重開房間
      openVersus();
      createRoom(String(saved.code));
    }
  }

  // 供自動測試使用
  window.__lumen = {
    get game() { return game; }, get mode() { return mode; }, get fpsStat() { return fpsStat; }, applySettings, startGame, settings: () => settings, get vs() { return vs; }, startCpu,
    setTheme: (i) => { setTheme(i, true); }, themeFor, get scene() { return scene; }, themes: THEMES, get themeIdx() { return themeIdx; }, get post() { return post; },
  };
})();
