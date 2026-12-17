'use strict';
/*
 * 狗狗哇沙米光律方塊 — 動態場景
 * 每個場景：resize(w, h) 預先畫好靜態層、update(dt) 推進動畫、draw(g, t, beat, board) 繪製、burst(d, board) 消行反應
 * beat：0~1 的節拍脈衝（拍點時最大）
 */
(function (root) {
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  function layer(w, h) {
    const cv = document.createElement('canvas');
    const s = Math.min(root.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.ceil(w * s));
    cv.height = Math.max(1, Math.ceil(h * s));
    const g = cv.getContext('2d');
    g.scale(s, s);
    return { cv, g, w, h };
  }
  function vgrad(g, h, stops) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [k, c] of stops) gr.addColorStop(k, c);
    return gr;
  }
  function glow(g, x, y, r, color, alpha) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${color},${alpha})`);
    gr.addColorStop(0.35, `rgba(${color},${alpha * 0.45})`);
    gr.addColorStop(0.7, `rgba(${color},${alpha * 0.12})`);
    gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 柔光點：中心亮、往外淡出
  function softDot(color) {
    const S = layer(32, 32);
    const gr = S.g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, `rgba(${color},0.92)`); gr.addColorStop(0.5, `rgba(${color},0.32)`); gr.addColorStop(1, `rgba(${color},0)`);
    S.g.fillStyle = gr; S.g.fillRect(0, 0, 32, 32);
    return S;
  }
  // 梅花：五瓣、花心有黃色花蕊
  function plumSprite() {
    const S = layer(40, 40);
    const g = S.g;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const px = 20 + Math.cos(a) * 8, py = 20 + Math.sin(a) * 8;
      const gr = g.createRadialGradient(px, py, 0, px, py, 9);
      gr.addColorStop(0, '#f6a0a8'); gr.addColorStop(0.6, '#d8313f'); gr.addColorStop(1, '#a3121f');
      g.fillStyle = gr;
      g.beginPath(); g.arc(px, py, 8.5, 0, TAU); g.fill();
    }
    g.fillStyle = '#7a0d16'; g.beginPath(); g.arc(20, 20, 4, 0, TAU); g.fill();
    g.strokeStyle = '#f2c84b'; g.lineWidth = 0.8;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.beginPath(); g.moveTo(20, 20); g.lineTo(20 + Math.cos(a) * 7, 20 + Math.sin(a) * 7); g.stroke(); }
    g.fillStyle = '#ffe07a';
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.beginPath(); g.arc(20 + Math.cos(a) * 7, 20 + Math.sin(a) * 7, 1, 0, TAU); g.fill(); }
    return S;
  }
  function petalSprite(c1, c2) {
    const S = layer(20, 14);
    const gr = S.g.createLinearGradient(0, 0, 20, 14);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    S.g.fillStyle = gr;
    S.g.beginPath(); S.g.ellipse(10, 7, 9, 6, 0, 0, TAU); S.g.fill();
    return S;
  }

  // 鏡頭失焦光斑：柔順散景光環
  function bokehSprite(color) {
    const S = layer(64, 64);
    const gr = S.g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${color},0.48)`);
    gr.addColorStop(0.65, `rgba(${color},0.36)`);
    gr.addColorStop(0.84, `rgba(${color},0.68)`);
    gr.addColorStop(0.94, `rgba(${color},0.22)`);
    gr.addColorStop(1, `rgba(${color},0)`);
    S.g.fillStyle = gr;
    S.g.fillRect(0, 0, 64, 64);
    return S;
  }

  // =========================================================
  // 共用：碎形山脊、體積雲
  // =========================================================
  function fbm1() {
    const ph = [], ph2 = [];
    for (let i = 0; i < 6; i++) { ph.push(rand(0, TAU)); ph2.push(rand(0, TAU)); }
    return (x) => {
      let v = 0, a = 1, f = 1, n = 0;
      for (let i = 0; i < 6; i++) { v += (Math.sin(x * f + ph[i]) + 0.5 * Math.sin(x * f * 1.37 + ph2[i])) * a; n += a * 1.5; a *= 0.52; f *= 2.07; }
      return v / n;
    };
  }
  // sharp=true：取絕對值做出尖峰（山）；false：圓滑起伏（沙丘、雲海）
  function ridgePts(w, base, amp, freq, sharp, step) {
    const f = fbm1(), pts = [];
    for (let x = -10; x <= w + 10; x += step || 3) {
      const v = f(x * freq);
      pts.push([x, base - amp * (sharp ? 1 - Math.abs(v) * 1.6 : (v + 1) / 2)]);
    }
    return pts;
  }
  function fillPts(g, pts, h, fill) {
    g.fillStyle = fill;
    g.beginPath(); g.moveTo(pts[0][0], h + 5);
    for (const [x, y] of pts) g.lineTo(x, y);
    g.lineTo(pts[pts.length - 1][0], h + 5); g.closePath(); g.fill();
  }
  // 體積雲：一團團柔羽化雲朵，上方受光、下方陰影、邊緣柔和透光
  function puffCloud(g, x, y, w, h, light, shade, rimCol, n) {
    const k = n || 14;
    const puffs = [];
    for (let i = 0; i < k; i++) {
      const u = (i / (k - 1)) * 2 - 1;
      const px = x + u * w * 0.52 + rand(-w, w) * 0.06;
      const r = h * (0.62 + 0.48 * Math.cos(u * Math.PI / 2)) * rand(0.8, 1.15);
      puffs.push([px, y - r * 0.28 + rand(-h, h) * 0.14, r]);
    }
    puffs.sort((a, b) => a[1] - b[1]);
    const setA = (c, mult) => c.replace(/([\d.]+)\)$/, (_, a) => `${Math.max(0, Math.min(1, parseFloat(a) * mult)).toFixed(3)})`);
    const clear = (c) => c.replace(/[\d.]+\)$/, '0)');
    // 柔邊橫向橢圓陰影底（大幅羽化消除圓球接縫）
    for (const [px, py, r] of puffs) {
      g.save();
      g.translate(px, py);
      g.scale(1.38, 0.86);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.25);
      gr.addColorStop(0, shade);
      gr.addColorStop(0.45, setA(shade, 0.72));
      gr.addColorStop(0.78, setA(shade, 0.24));
      gr.addColorStop(1, clear(shade));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.25, 0, TAU); g.fill();
      g.restore();
    }
    // 柔光受光雲頂
    for (const [px, py, r] of puffs) {
      g.save();
      g.translate(px - r * 0.08, py - r * 0.26);
      g.scale(1.32, 0.84);
      const gr = g.createRadialGradient(-r * 0.12, -r * 0.25, 0, 0, 0, r * 1.08);
      gr.addColorStop(0, light);
      gr.addColorStop(0.42, setA(light, 0.62));
      gr.addColorStop(0.76, setA(light, 0.18));
      gr.addColorStop(1, clear(light));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.08, 0, TAU); g.fill();
      g.restore();
    }
    if (rimCol) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [px, py, r] of puffs) {
        if (py > y - h * 0.16) continue;
        g.save();
        g.translate(px, py - r * 0.28);
        g.scale(1.3, 0.82);
        const gr = g.createRadialGradient(0, -r * 0.1, r * 0.2, 0, 0, r * 1.05);
        gr.addColorStop(0, clear(rimCol));
        gr.addColorStop(0.68, setA(rimCol, 0.55));
        gr.addColorStop(1, clear(rimCol));
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.05, Math.PI * 1.08, Math.PI * 1.92); g.fill();
        g.restore();
      }
      g.restore();
    }
  }

  // =========================================================
  // 共用：帶十字光芒的星星、流星（發光頭 + 長尾 + 碎屑）
  // =========================================================
  function starSprite(col) {
    const S = layer(64, 64);
    const g = S.g;
    g.globalCompositeOperation = 'lighter';
    const core = g.createRadialGradient(32, 32, 0, 32, 32, 14);
    core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.25, `rgba(${col},0.8)`); core.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = core; g.fillRect(0, 0, 64, 64);
    const spike = (ang, len, wd, a) => {
      g.save(); g.translate(32, 32); g.rotate(ang);
      const gr = g.createLinearGradient(-len, 0, len, 0);
      gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(-len, -wd / 2, len * 2, wd);
      g.restore();
    };
    spike(0, 31, 1.6, 0.9); spike(Math.PI / 2, 31, 1.6, 0.9);
    spike(Math.PI / 4, 16, 1, 0.45); spike(-Math.PI / 4, 16, 1, 0.45);
    return S;
  }

  class Meteors {
    constructor(sc) { this.sc = sc; this.list = []; this.bits = []; this.head = starSprite('200,225,255'); }
    spawn(x, y, ang, speed, len, col) {
      this.list.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, len, life: 0, max: rand(0.9, 1.6), col: col || '210,230,255' });
    }
    random(w, h, big) {
      const ang = rand(0.45, 0.85) + (Math.random() < 0.5 ? 0 : Math.PI / 2 - 0.2);
      const fromRight = Math.cos(ang) < 0;
      this.spawn(fromRight ? rand(0.4, 1.1) * w : rand(-0.1, 0.6) * w, rand(-0.05, 0.35) * h, ang, rand(500, 900) * this.sc * (big ? 1.3 : 1), rand(140, 260) * this.sc * (big ? 1.5 : 1),
        ['210,230,255', '255,220,180', '190,255,230', '255,190,230'][(Math.random() * 4) | 0]);
    }
    update(s) {
      for (const m of this.list) {
        m.life += s; m.x += m.vx * s; m.y += m.vy * s;
        if (Math.random() < 0.6) this.bits.push({ x: m.x, y: m.y, vx: m.vx * 0.05 + rand(-20, 20), vy: m.vy * 0.05 + rand(-10, 20), life: rand(0.3, 0.7), col: m.col });
      }
      this.list = this.list.filter((m) => m.life < m.max);
      for (const b of this.bits) { b.x += b.vx * s; b.y += b.vy * s; b.life -= s; }
      this.bits = this.bits.filter((b) => b.life > 0);
      if (this.bits.length > 400) this.bits.splice(0, this.bits.length - 400);
    }
    draw(g) {
      g.globalCompositeOperation = 'lighter';
      for (const b of this.bits) { g.fillStyle = `rgba(${b.col},${b.life})`; g.fillRect(b.x, b.y, 1.4, 1.4); }
      for (const m of this.list) {
        const k = m.life / m.max;
        const a = Math.sin(Math.min(1, k) * Math.PI);
        const sp = Math.hypot(m.vx, m.vy);
        const tx = m.x - (m.vx / sp) * m.len, ty = m.y - (m.vy / sp) * m.len;
        const gr = g.createLinearGradient(m.x, m.y, tx, ty);
        gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.15, `rgba(${m.col},${a * 0.7})`); gr.addColorStop(1, `rgba(${m.col},0)`);
        g.strokeStyle = gr; g.lineCap = 'round';
        g.lineWidth = 4 * this.sc; g.globalAlpha = 0.35;
        g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(tx, ty); g.stroke();
        g.lineWidth = 1.6 * this.sc; g.globalAlpha = 1;
        g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(tx, ty); g.stroke();
        const hs = 26 * this.sc * (0.6 + a * 0.4);
        g.globalAlpha = a;
        g.drawImage(this.head.cv, m.x - hs / 2, m.y - hs / 2, hs, hs);
        g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'source-over';
    }
  }

  // =========================================================
  // 0 星空：銀河帶、漂移的星雲、光芒星、曲速星場、流星與彗星
  // =========================================================
  class Starfield {
    constructor(low) { this.low = low; this.warp = 0; this.intensity = 0; this.flash = 0; this.comet = null; this.cometTimer = rand(12, 25); this.meteorTimer = 2; }
    setIntensity(v) { this.intensity = v; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#02030c'], [0.5, '#080a24'], [1, '#140a2e']]);
      g.fillRect(0, 0, w, h);
      // 銀河帶（對角）
      g.save();
      g.translate(w * 0.5, h * 0.45); g.rotate(-0.55);
      g.globalCompositeOperation = 'lighter';
      const D = Math.hypot(w, h);
      for (let i = 0; i < 26; i++) {
        const x = rand(-0.6, 0.6) * D, y = rand(-0.06, 0.06) * D;
        const r = rand(0.06, 0.16) * D;
        const c = ['120,140,255', '180,120,255', '255,160,200', '120,200,255'][i % 4];
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${c},0.2)`); gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < (this.low ? 1000 : 2400); i++) {
        const x = rand(-0.6, 0.6) * D, y = (Math.random() + Math.random() + Math.random() - 1.5) * 0.06 * D;
        g.fillStyle = `rgba(230,235,255,${rand(0.15, 0.7)})`;
        const s = rand(0.4, 1.2); g.fillRect(x, y, s, s);
      }
      // 暗塵帶
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 14; i++) {
        const x = rand(-0.5, 0.5) * D, y = rand(-0.015, 0.015) * D, r = rand(0.02, 0.06) * D;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(4,4,14,0.45)'); gr.addColorStop(1, 'rgba(4,4,14,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.restore();
      // 遠方星系
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        const x = rand(0.1, 0.9) * w, y = rand(0.1, 0.9) * h, r = rand(14, 26) * sc;
        g.save(); g.translate(x, y); g.rotate(rand(0, TAU)); g.scale(1, 0.4);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, 'rgba(255,240,220,0.7)'); gr.addColorStop(0.2, 'rgba(220,200,255,0.25)'); gr.addColorStop(1, 'rgba(160,140,255,0)');
        g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
      }
      // 背景小星（多種色溫）
      for (let i = 0; i < (this.low ? 300 : 650); i++) {
        const c = ['230,235,255', '200,215,255', '255,235,200', '255,210,180'][(Math.random() * 4) | 0];
        g.fillStyle = `rgba(${c},${rand(0.15, 0.7)})`;
        const s = rand(0.5, 1.5); g.fillRect(rand(0, w), rand(0, h), s, s);
      }
      g.globalCompositeOperation = 'source-over';
      // 星雲層（會緩慢漂移、呼吸）
      this.nebulae = [];
      for (const cols of [['110,80,255', '255,90,180'], ['60,170,255', '150,90,255']]) {
        const N = layer(w * 0.6, h * 0.6);
        const ng = N.g;
        ng.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) {
          const r = rand(0.05, 0.12) * w;
          const x = rand(0.25, 0.75) * w * 0.6, y = rand(0.25, 0.75) * h * 0.6;
          const gr = ng.createRadialGradient(x, y, 0, x, y, r);
          const c = cols[i % 2];
          gr.addColorStop(0, `rgba(${c},0.16)`); gr.addColorStop(0.5, `rgba(${c},0.06)`); gr.addColorStop(1, `rgba(${c},0)`);
          ng.fillStyle = gr; ng.fillRect(x - r, y - r, r * 2, r * 2);
        }
        this.nebulae.push({ L: N, x: rand(-0.2, 0.4) * w, y: rand(-0.2, 0.4) * h, vx: rand(-4, 4), vy: rand(-3, 3), ph: rand(0, TAU) });
      }
      this.sprites = ['255,255,255', '170,200,255', '255,220,170', '200,170,255'].map(starSprite);
      this.bright = [];
      for (let i = 0; i < (this.low ? 14 : 30); i++) this.bright.push({ x: rand(0, w), y: rand(0, h), s: rand(8, 22) * sc, k: (Math.random() * 4) | 0, ph: rand(0, TAU), sp: rand(0.6, 1.8) });
      this.stars = [];
      for (let i = 0; i < (this.low ? 50 : 110); i++) this.stars.push(this.newStar(Math.random()));
      this.meteors = new Meteors(sc);
    }
    newStar(r) {
      return { a: rand(0, TAU), r: r != null ? r : rand(0.01, 0.12), v: rand(0.012, 0.035), s: rand(0.8, 2.2), c: Math.random() < 0.25 ? '170,200,255' : Math.random() < 0.15 ? '255,200,240' : '255,255,255' };
    }
    update(dt) {
      const s = dt / 1000;
      this.warp *= Math.pow(0.22, s);
      this.flash *= Math.pow(0.1, s);
      const k = 1 + this.warp * 14 + this.intensity * 0.25;
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        st.pr = st.r;
        st.r += st.v * k * s * (0.4 + st.r);
        if (st.r > 1.2) this.stars[i] = this.newStar();
      }
      for (const n of this.nebulae) { n.x += n.vx * s; n.y += n.vy * s; n.ph += s * 0.3; if (n.x < -0.4 * this.w || n.x > 0.8 * this.w) n.vx = -n.vx; if (n.y < -0.4 * this.h || n.y > 0.8 * this.h) n.vy = -n.vy; }
      for (const b of this.bright) b.ph += s * b.sp * (1 + this.intensity * 0.2);
      // 流星：強度越高越頻繁，高潮時下流星雨
      this.meteorTimer -= s;
      if (this.meteorTimer <= 0) {
        const n = this.intensity >= 5 ? (this.low ? 2 : 4) : 1;
        for (let i = 0; i < n; i++) this.meteors.random(this.w, this.h, false);
        this.meteorTimer = this.intensity >= 5 ? rand(0.6, 1.5) : rand(2.5, 6) / (1 + this.intensity * 0.3);
      }
      this.meteors.update(s);
      // 彗星
      this.cometTimer -= s;
      if (!this.comet && this.cometTimer <= 0) {
        const fromLeft = Math.random() < 0.5;
        this.comet = { x: fromLeft ? -0.2 * this.w : 1.2 * this.w, y: rand(0.1, 0.4) * this.h, vx: (fromLeft ? 1 : -1) * rand(25, 40) * this.sc, vy: rand(4, 12) * this.sc };
      }
      if (this.comet) {
        this.comet.x += this.comet.vx * s; this.comet.y += this.comet.vy * s;
        if (this.comet.x < -0.4 * this.w || this.comet.x > 1.4 * this.w) { this.comet = null; this.cometTimer = rand(20, 40); }
      }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, ts = t / 1000;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const nb = 0.55 + this.intensity * 0.09 + beat * 0.15 + this.flash * 0.5;
      for (const n of this.nebulae) {
        g.globalAlpha = Math.min(1, nb * (0.75 + 0.25 * Math.sin(n.ph)));
        g.drawImage(n.L.cv, n.x, n.y, w * 1.4, h * 1.4);
      }
      g.globalAlpha = 1;
      // 光芒星
      for (const b of this.bright) {
        const tw = 0.55 + 0.45 * Math.sin(b.ph);
        const sz = b.s * (0.7 + 0.3 * tw) * (1 + beat * 0.25);
        g.globalAlpha = 0.5 + 0.5 * tw;
        g.drawImage(this.sprites[b.k].cv, b.x - sz, b.y - sz, sz * 2, sz * 2);
      }
      g.globalAlpha = 1;
      // 曲速星場
      const cx = B.cx, cy = B.cy;
      const R = Math.hypot(w, h) * 0.62;
      const bright = 0.7 + beat * 0.3;
      const streak = this.warp > 0.06;
      for (const st of this.stars) {
        const a = Math.min(1, st.r * 2.2) * bright;
        const x = cx + Math.cos(st.a) * st.r * R, y = cy + Math.sin(st.a) * st.r * R;
        if (streak) {
          const pr = Math.max(0, st.r - (st.r - st.pr) * 5 - this.warp * 0.05);
          g.strokeStyle = `rgba(${st.c},${a})`; g.lineWidth = st.s * (0.5 + st.r);
          g.beginPath(); g.moveTo(cx + Math.cos(st.a) * pr * R, cy + Math.sin(st.a) * pr * R); g.lineTo(x, y); g.stroke();
        } else {
          const sz = st.s * (0.5 + st.r * 1.4);
          g.fillStyle = `rgba(${st.c},${a})`;
          g.beginPath(); g.arc(x, y, sz * 0.6, 0, TAU); g.fill();
        }
      }
      // 彗星：白色塵埃尾（彎）＋藍色離子尾（直）
      if (this.comet) {
        const c = this.comet, sc = this.sc;
        const dir = Math.sign(c.vx);
        const ion = g.createLinearGradient(c.x, c.y, c.x - dir * 260 * sc, c.y - 40 * sc);
        ion.addColorStop(0, 'rgba(140,200,255,0.55)'); ion.addColorStop(1, 'rgba(140,200,255,0)');
        g.strokeStyle = ion; g.lineWidth = 3 * sc;
        g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x - dir * 260 * sc, c.y - 40 * sc); g.stroke();
        for (let i = 0; i < 6; i++) {
          const dust = g.createLinearGradient(c.x, c.y, c.x - dir * 200 * sc, c.y + 20 * sc);
          dust.addColorStop(0, 'rgba(255,240,220,0.18)'); dust.addColorStop(1, 'rgba(255,240,220,0)');
          g.strokeStyle = dust; g.lineWidth = (14 - i * 2) * sc;
          g.beginPath(); g.moveTo(c.x, c.y); g.quadraticCurveTo(c.x - dir * 100 * sc, c.y + (6 + i * 3) * sc, c.x - dir * (180 + i * 10) * sc, c.y + (24 + i * 6) * sc); g.stroke();
        }
        const hs = 34 * sc;
        g.drawImage(this.sprites[1].cv, c.x - hs, c.y - hs, hs * 2, hs * 2);
      }
      g.globalCompositeOperation = 'source-over';
      this.meteors.draw(g);
    }
    burst(d) {
      this.warp = Math.min(1.4, this.warp + 0.18 * d.lines + (d.lines >= 4 ? 0.5 : 0) + (d.tspin ? 0.3 : 0));
      this.flash = Math.min(1.2, this.flash + 0.2 * d.lines);
      const n = d.lines >= 4 ? 4 : d.lines >= 2 ? 1 : 0;
      for (let i = 0; i < n; i++) this.meteors.random(this.w, this.h, true);
    }
  }

  // =========================================================
  // 深海：水面光紋、搖曳光束、珊瑚礁、海藻、魚群、水母、氣泡
  // =========================================================
  class DeepSea {
    constructor(low) { this.low = low; this.kick = 0; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#1aa6c4'], [0.08, '#0b6f93'], [0.4, '#063a5c'], [0.75, '#04223c'], [1, '#020f1f']]);
      g.fillRect(0, 0, w, h);
      // 遠景礁岩輪廓
      fillPts(g, ridgePts(w, h * 0.86, h * 0.1, 0.012, false), h, 'rgba(10,50,80,0.6)');
      fillPts(g, ridgePts(w, h * 0.92, h * 0.08, 0.02, false), h, 'rgba(6,34,58,0.85)');
      // 沙地
      const sy = h * 0.95;
      g.fillStyle = vgrad(g, h, [[0.9, '#1d4f66'], [1, '#0c2a3a']]);
      g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, sy + Math.sin(x * 0.02) * 6 * sc); g.lineTo(w, h); g.fill();
      // 珊瑚：分枝珊瑚、腦珊瑚、扇珊瑚
      const branch = (x, y, ang, len, wd, d, col) => {
        const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
        g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
        if (d <= 0) { g.fillStyle = 'rgba(255,230,240,0.9)'; g.beginPath(); g.arc(x1, y1, wd * 0.6, 0, TAU); g.fill(); return; }
        branch(x1, y1, ang - rand(0.25, 0.6), len * 0.75, wd * 0.75, d - 1, col);
        branch(x1, y1, ang + rand(0.25, 0.6), len * 0.75, wd * 0.75, d - 1, col);
      };
      const brain = (x, y, r, c1, c2) => {
        const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r);
        gr.addColorStop(0, c1); gr.addColorStop(1, c2);
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, Math.PI, 0); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
        for (let k = 1; k < 5; k++) { g.beginPath(); g.ellipse(x, y, r * k / 5, r * 0.7 * k / 5, 0, Math.PI, 0); g.stroke(); }
      };
      const fan = (x, y, r, col) => {
        g.strokeStyle = col; g.lineWidth = 1.2;
        for (let k = 0; k < 14; k++) { const a = -Math.PI * 0.9 + k / 13 * Math.PI * 0.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.6, x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
        g.globalAlpha = 0.5;
        for (let k = 1; k < 5; k++) { g.beginPath(); g.arc(x, y, r * k / 5, -Math.PI * 0.9, -Math.PI * 0.1); g.stroke(); }
        g.globalAlpha = 1;
      };
      const cols = ['#ff6f91', '#ff9a5a', '#c46bff', '#ffd25a', '#58e0c0'];
      for (let i = 0; i < 9; i++) {
        const x = rand(0, w), y = sy + rand(-4, 6) * sc;
        const kind = i % 3;
        if (kind === 0) branch(x, y, -Math.PI / 2 + rand(-0.3, 0.3), rand(18, 30) * sc, 4 * sc, 4, cols[i % cols.length]);
        else if (kind === 1) brain(x, y, rand(16, 26) * sc, '#ffb08a', '#b0503a');
        else fan(x, y, rand(30, 46) * sc, 'rgba(200,110,255,0.75)');
      }
      for (let x = 0; x < w; x += 7 * sc) { g.fillStyle = `rgba(${rand(150, 255) | 0},${rand(100, 220) | 0},${rand(150, 255) | 0},0.7)`; g.beginPath(); g.arc(x + rand(-3, 3), sy + rand(2, 12) * sc, rand(1.5, 3.5) * sc, 0, TAU); g.fill(); }
      // 動態元素
      this.kelp = [];
      for (let i = 0; i < (this.low ? 6 : 12); i++) { const side = i % 2; this.kelp.push({ x: side ? w - rand(0, 0.16) * w : rand(0, 0.16) * w, len: rand(0.3, 0.48) * h, ph: rand(0, TAU), wd: rand(5, 9) * sc, col: Math.random() < 0.5 ? '40,140,90' : '70,160,80' }); }
      this.anem = [];
      for (let i = 0; i < 5; i++) this.anem.push({ x: rand(0.05, 0.95) * w, y: sy + rand(0, 6) * sc, r: rand(12, 18) * sc, ph: rand(0, TAU), col: ['255,120,170', '255,170,90', '170,140,255'][i % 3] });
      this.fish = [];
      const n = this.low ? 18 : 40;
      this.school = { x: w * 0.5, y: h * 0.78, ang: 0 };
      for (let i = 0; i < n; i++) this.fish.push({ ox: rand(-1, 1), oy: rand(-1, 1), ph: rand(0, TAU), s: rand(0.8, 1.2), vx: 0, vy: 0, dx: 0, dy: 0 });
      this.clown = [];
      for (let i = 0; i < 3; i++) this.clown.push({ x: rand(0, w), y: h * rand(0.66, 0.9), v: rand(14, 24) * sc * (i % 2 ? -1 : 1), ph: rand(0, TAU) });
      this.jellies = [];
      for (let i = 0; i < (this.low ? 3 : 5); i++) this.jellies.push({ x: [0.08, 0.92, 0.15, 0.85, 0.5][i] * w, y: h * rand(0.15, 0.9), r: rand(14, 24) * sc, ph: rand(0, TAU), col: ['140,220,255', '220,150,255', '255,160,215', '150,255,215', '180,200,255'][i] });
      this.bubbles = [];
      for (let i = 0; i < (this.low ? 15 : 35); i++) this.bubbles.push(this.newBubble(true));
      this.rayImg = layer(60, 600);
      const rg = this.rayImg.g.createLinearGradient(0, 0, 0, 600);
      rg.addColorStop(0, 'rgba(190,250,255,0.55)'); rg.addColorStop(1, 'rgba(190,250,255,0)');
      this.rayImg.g.fillStyle = rg; this.rayImg.g.beginPath(); this.rayImg.g.moveTo(20, 0); this.rayImg.g.lineTo(40, 0); this.rayImg.g.lineTo(60, 600); this.rayImg.g.lineTo(0, 600); this.rayImg.g.fill();
    }
    newBubble(any, x, y) { return { x: x != null ? x : rand(0, this.w), y: y != null ? y : any ? rand(0, this.h) : this.h + 10, r: rand(1.2, 4) * this.sc, v: rand(20, 50) * this.sc, ph: rand(0, TAU) }; }
    update(dt) {
      const s = dt / 1000, w = this.w, h = this.h;
      this.kick *= Math.pow(0.2, s);
      this.time = (this.time || 0) + s;
      const T = this.time;
      this.school.x = w * 0.5 + Math.cos(T * 0.25) * w * 0.42;
      this.school.y = h * 0.78 + Math.sin(T * 0.5) * h * 0.08;
      this.school.ang = Math.atan2(Math.cos(T * 0.5) * h * 0.04, -Math.sin(T * 0.25) * w * 0.105);
      for (const f of this.fish) {
        f.ph += s * 12;
        const tx = this.school.x + f.ox * 46 * this.sc + Math.sin(T * 1.3 + f.ph * 0.1) * 6 * this.sc, ty = this.school.y + f.oy * 26 * this.sc;
        f.vx += ((tx - (f.px ?? tx)) * 2.2 - f.vx) * Math.min(1, s * 3) + f.dx; f.vy += ((ty - (f.py ?? ty)) * 2.2 - f.vy) * Math.min(1, s * 3) + f.dy;
        f.dx *= 0.9; f.dy *= 0.9;
        f.px = (f.px ?? tx) + f.vx * s; f.py = (f.py ?? ty) + f.vy * s;
      }
      for (const c of this.clown) { c.x += c.v * s * (1 + this.kick); c.ph += s * 9; if (c.x > w + 30) c.x = -30; if (c.x < -30) c.x = w + 30; }
      for (const j of this.jellies) { j.ph += s * 1.6; j.y -= (6 + 10 * Math.max(0, Math.sin(j.ph))) * s * this.sc * (1 + this.kick); if (j.y < -60) j.y = h + 60; }
      for (const b of this.bubbles) { b.y -= b.v * s; b.ph += s * 3; }
      this.bubbles = this.bubbles.filter((b) => b.y > -10);
      while (this.bubbles.length < (this.low ? 15 : 35)) this.bubbles.push(this.newBubble(false));
    }
    drawJelly(g, j, t) {
      const r = j.r, pulse = 1 + Math.sin(j.ph) * 0.12;
      g.save(); g.translate(j.x, j.y);
      g.globalCompositeOperation = 'lighter';
      glow(g, 0, 0, r * 3, j.col, 0.18);
      // 觸手
      g.strokeStyle = `rgba(${j.col},0.35)`; g.lineWidth = 1.1 * this.sc;
      for (let k = 0; k < 7; k++) {
        const x0 = (k / 6 - 0.5) * r * 1.4 * pulse;
        g.beginPath(); g.moveTo(x0, 0);
        for (let q = 1; q <= 8; q++) g.lineTo(x0 + Math.sin(j.ph * 1.3 + q * 0.7 + k) * 3 * this.sc, q * r * 0.45);
        g.stroke();
      }
      g.strokeStyle = `rgba(${j.col},0.55)`; g.lineWidth = 2.2 * this.sc;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo((k - 1) * r * 0.25, 0); for (let q = 1; q <= 6; q++) g.lineTo((k - 1) * r * 0.25 + Math.sin(j.ph + q + k) * 5 * this.sc, q * r * 0.3); g.stroke(); }
      // 傘
      const bg = g.createRadialGradient(0, -r * 0.3, 0, 0, 0, r * pulse);
      bg.addColorStop(0, 'rgba(255,255,255,0.75)'); bg.addColorStop(0.5, `rgba(${j.col},0.45)`); bg.addColorStop(1, `rgba(${j.col},0.15)`);
      g.fillStyle = bg;
      g.beginPath(); g.ellipse(0, 0, r * pulse, r * 0.85 / pulse, 0, Math.PI, 0);
      g.quadraticCurveTo(r * 0.5, r * 0.25, 0, r * 0.12); g.quadraticCurveTo(-r * 0.5, r * 0.25, -r * pulse, 0); g.fill();
      g.strokeStyle = `rgba(${j.col},0.9)`; g.lineWidth = 1.4 * this.sc;
      g.beginPath(); g.ellipse(0, 0, r * pulse, r * 0.85 / pulse, 0, Math.PI, 0); g.stroke();
      g.restore();
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      // 水面光紋
      g.strokeStyle = 'rgba(200,255,255,0.35)'; g.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        for (let x = 0; x <= w; x += 10) { const y = h * 0.015 + k * 6 * sc + Math.sin(x * 0.04 + t / 600 + k * 2) * 3 * sc + Math.sin(x * 0.11 - t / 400) * 2 * sc; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      // 光束
      for (let i = 0; i < 7; i++) {
        g.save(); g.globalAlpha = (0.16 + 0.08 * Math.sin(t / 1500 + i * 1.7) + beat * 0.05);
        g.translate(w * (i / 6), -10); g.rotate(0.25 + Math.sin(t / 3000 + i) * 0.06);
        g.drawImage(this.rayImg.cv, -30 * (1 + i % 3 * 0.4), 0, 60 * (1 + i % 3 * 0.4), h * 1.05); g.restore();
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      // 海藻
      g.lineCap = 'round';
      for (const k of this.kelp) {
        const sway = (u) => Math.sin(t / 900 + k.ph + u * 3) * 14 * sc * u + this.kick * 12 * sc * u;
        g.strokeStyle = `rgba(${k.col},0.95)`; g.lineWidth = k.wd;
        g.beginPath(); g.moveTo(k.x, h);
        for (let q = 1; q <= 12; q++) { const u = q / 12; g.lineTo(k.x + sway(u), h - k.len * u); }
        g.stroke();
        g.fillStyle = `rgba(${k.col},0.9)`;
        for (let q = 2; q <= 11; q += 2) { const u = q / 12, x = k.x + sway(u), y = h - k.len * u; g.beginPath(); g.ellipse(x + (q % 4 ? 6 : -6) * sc, y, 7 * sc, 2.5 * sc, q % 4 ? 0.5 : -0.5, 0, TAU); g.fill(); }
      }
      // 海葵
      for (const a of this.anem) {
        for (let q = 0; q < 11; q++) {
          const ang = -Math.PI + (q / 10) * Math.PI;
          const sw = Math.sin(t / 500 + a.ph + q) * 0.25;
          g.strokeStyle = `rgba(${a.col},0.9)`; g.lineWidth = 2.6 * sc;
          g.beginPath(); g.moveTo(a.x, a.y);
          g.quadraticCurveTo(a.x + Math.cos(ang) * a.r * 0.5, a.y + Math.sin(ang) * a.r * 0.6, a.x + Math.cos(ang + sw) * a.r, a.y + Math.sin(ang + sw) * a.r);
          g.stroke();
        }
      }
      // 小丑魚
      for (const c of this.clown) {
        const dir = c.v > 0 ? 1 : -1, s2 = 1.2 * sc;
        g.save(); g.translate(c.x, c.y + Math.sin(c.ph * 0.3) * 4 * sc); g.scale(dir * s2, s2);
        g.fillStyle = '#ff7a1a'; g.beginPath(); g.ellipse(0, 0, 9, 5, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(-8, 0); g.lineTo(-14, -4 - Math.sin(c.ph)); g.lineTo(-14, 4 + Math.sin(c.ph)); g.fill();
        g.fillStyle = '#fff'; g.fillRect(-2, -5, 2.5, 10); g.fillRect(4, -4, 2, 8);
        g.fillStyle = '#111'; g.beginPath(); g.arc(6, -1.5, 1, 0, TAU); g.fill();
        g.restore();
      }
      // 魚群
      for (const f of this.fish) {
        if (f.px == null) continue;
        const ang = Math.atan2(f.vy, f.vx), s2 = sc * f.s;
        g.save(); g.translate(f.px, f.py); g.rotate(ang);
        g.fillStyle = 'rgba(200,230,245,0.85)';
        g.beginPath(); g.ellipse(0, 0, 5 * s2, 1.8 * s2, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(-4 * s2, 0); g.lineTo(-7.5 * s2, -2 * s2 - Math.sin(f.ph) * s2); g.lineTo(-7.5 * s2, 2 * s2 + Math.sin(f.ph) * s2); g.fill();
        g.restore();
      }
      for (const j of this.jellies) this.drawJelly(g, j, t);
      g.strokeStyle = 'rgba(210,250,255,0.6)'; g.lineWidth = 1;
      for (const b of this.bubbles) { g.beginPath(); g.arc(b.x + Math.sin(b.ph) * 3 * sc, b.y, b.r, 0, TAU); g.stroke(); }
    }
    burst(d, B) {
      this.kick = Math.min(2, this.kick + 0.4 * d.lines);
      for (const f of this.fish) { const a = rand(0, TAU); f.dx += Math.cos(a) * 30 * d.lines; f.dy += Math.sin(a) * 30 * d.lines; }
      const n = Math.min(this.low ? 15 : 40, d.lines * 10);
      for (let i = 0; i < n; i++) { const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18; const b = this.newBubble(false, B.x + rand(0, B.w), B.y + (row + 0.5) * B.c); b.v *= 2; this.bubbles.push(b); }
    }
  }

  // =========================================================
  // 極光：鮮豔的極光簾幕（上方與倒影）、雪山、結冰湖面、針葉林、小木屋
  // =========================================================
  class Aurora {
    constructor(low) { this.low = low; this.surge = 0; this.intensity = 1; }
    setIntensity(v) { this.intensity = v; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#020611'], [0.45, '#071a2a'], [0.66, '#0d3040'], [0.7, '#0a2232'], [1, '#030a12']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const r = Math.random() < 0.05 ? 1.4 : 0.8; g.fillStyle = `rgba(230,240,255,${rand(0.2, 0.85)})`; g.beginPath(); g.arc(rand(0, w), rand(0, h * 0.66), r, 0, TAU); g.fill(); }
      // 雪山（受極光照的綠色調）
      const horizon = (this.horizon = h * 0.74);
      const far = ridgePts(w, horizon, h * 0.12, 0.016, true);
      fillPts(g, far, h, vgrad(g, h, [[0.6, '#3a5c6a'], [0.74, '#1a2c38']]));
      // 山頂積雪：只在山脊以下一小段，往下漸淡
      g.save(); g.beginPath(); g.moveTo(far[0][0], h); for (const [x, y] of far) g.lineTo(x, y); g.lineTo(w + 10, h); g.clip();
      const top = Math.min(...far.map((p) => p[1]));
      const sg = g.createLinearGradient(0, top, 0, horizon - h * 0.02);
      sg.addColorStop(0, 'rgba(235,252,245,0.95)'); sg.addColorStop(0.45, 'rgba(190,225,230,0.55)'); sg.addColorStop(1, 'rgba(190,225,230,0)');
      g.fillStyle = sg; g.fillRect(0, top, w, horizon - top);
      g.restore();
      const near = ridgePts(w, horizon + h * 0.01, h * 0.05, 0.03, false);
      fillPts(g, near, h, '#0c1a24');
      // 冰湖
      const lake = (this.lake = horizon + h * 0.03);
      g.fillStyle = vgrad(g, h, [[lake / h, '#0a2a36'], [1, '#04121a']]);
      g.fillRect(0, lake, w, h - lake);
      g.strokeStyle = 'rgba(180,230,255,0.12)'; g.lineWidth = 1;
      for (let i = 0; i < 30; i++) { const y = lake + rand(0, h - lake); g.beginPath(); g.moveTo(rand(0, w), y); g.lineTo(rand(0, w), y + rand(-3, 3)); g.stroke(); }
      // 前景針葉林 + 小木屋（窗戶透出暖光）
      const pine = (x, y, s, col) => {
        g.fillStyle = col;
        g.fillRect(x - s * 0.04, y - s * 0.15, s * 0.08, s * 0.15);
        for (let k = 0; k < 5; k++) { const ww = s * (0.36 - k * 0.06), yy = y - s * 0.12 - k * s * 0.17; g.beginPath(); g.moveTo(x - ww, yy); g.lineTo(x, yy - s * 0.3); g.lineTo(x + ww, yy); g.fill(); }
        g.fillStyle = 'rgba(220,240,255,0.5)';
        for (let k = 0; k < 4; k++) { const ww = s * (0.3 - k * 0.06), yy = y - s * 0.14 - k * s * 0.17; g.fillRect(x - ww, yy - 1, ww * 1.4, 1.5); }
      };
      const shore = h * 0.9;
      g.fillStyle = '#050c12'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, shore + Math.sin(x * 0.03) * 8 * sc + Math.sin(x * 0.11) * 3 * sc); g.lineTo(w, h); g.fill();
      g.fillStyle = 'rgba(220,240,255,0.5)'; for (let x = 0; x <= w; x += 8) g.fillRect(x, shore + Math.sin(x * 0.03) * 8 * sc - 1, 8, 2);
      for (let i = 0; i < 26; i++) { const x = i % 2 ? rand(0, 0.3) * w : rand(0.7, 1) * w; pine(x, shore + rand(0, 20) * sc, rand(40, 80) * sc, '#071118'); }
      const cx = w * 0.78, cy = shore + 6 * sc, cw = 40 * sc, ch = 20 * sc;
      g.fillStyle = '#20140c'; g.fillRect(cx - cw / 2, cy - ch, cw, ch);
      g.fillStyle = '#e8f2ff'; g.beginPath(); g.moveTo(cx - cw * 0.65, cy - ch); g.lineTo(cx, cy - ch * 2); g.lineTo(cx + cw * 0.65, cy - ch); g.fill();
      g.fillStyle = '#ffc870'; g.fillRect(cx - cw * 0.3, cy - ch * 0.7, cw * 0.18, ch * 0.35); g.fillRect(cx + cw * 0.1, cy - ch * 0.7, cw * 0.18, ch * 0.35);
      glow(g, cx, cy - ch * 0.5, cw * 1.6, '255,180,90', 0.35);
      // 極光的低解析度緩衝區（放大後自然模糊）
      this.buf = layer(Math.ceil(w / 4), Math.ceil(h / 4));
      this.bands = [{ y: 0.06, amp: 0.05, col: [80, 255, 160], k: 1 }, { y: 0.14, amp: 0.06, col: [120, 220, 255], k: 0.7 }, { y: 0.03, amp: 0.03, col: [210, 110, 255], k: 0.6 }];
      // 每種顏色預先畫一條直向漸層光柱，繪製時只需拉伸與調透明度
      for (const b of this.bands) {
        const S = (b.spr = layer(4, 64));
        const [r, gg, bb] = b.col;
        const gr = S.g.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, `rgba(${r},${gg},${bb},0)`); gr.addColorStop(0.15, `rgba(${r},${gg},${bb},0.6)`); gr.addColorStop(0.5, `rgba(${(r + 255) / 2 | 0},${gg},${bb},0.28)`); gr.addColorStop(1, `rgba(${r},${gg},${bb},0)`);
        S.g.fillStyle = gr; S.g.fillRect(0, 0, 4, 64);
      }
    }
    update(dt) { this.surge *= Math.pow(0.3, dt / 1000); }
    renderAurora(t) {
      const B = this.buf, g = B.g, w = B.w, h = B.h;
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const T = t / 1000;
      const boost = 0.8 + Math.min(5, this.intensity) * 0.08 + this.surge * 0.4;
      const step = 1;
      for (const b of this.bands) {
        for (let x = 0; x < w; x += step) {
          const u = x / w;
          const yc = h * (b.y + b.amp * Math.sin(u * 4 + T * 0.35 + b.k * 3) + 0.015 * Math.sin(u * 9 - T * 0.8));
          const it = Math.max(0, 0.55 + 0.45 * Math.sin(u * 6 + T * 0.6 + b.k) * Math.sin(u * 2.3 - T * 0.25)) * b.k * boost;
          if (it < 0.03) continue;
          g.globalAlpha = Math.min(1, it);
          g.drawImage(b.spr.cv, x, yc, step + 0.5, h * (0.18 + 0.2 * it));
        }
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      this.renderAurora(t);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.9 + beat * 0.1;
      g.drawImage(this.buf.cv, 0, 0, w, h);
      // 結冰湖面的倒影：上下翻轉、壓扁、變淡
      g.save();
      g.beginPath(); g.rect(0, this.lake, w, h * 0.9 - this.lake); g.clip();
      g.globalAlpha = 0.45;
      g.translate(0, this.lake + this.horizon * 0.28); g.scale(1, -0.28); // 天空倒映：離地平線越遠，倒影越下面
      g.drawImage(this.buf.cv, 0, 0, w, h);
      g.restore();
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    burst(d) { this.surge = Math.min(2, this.surge + 0.35 * d.lines + (d.lines >= 4 ? 0.6 : 0)); }
  }

  // =========================================================
  // 霓虹都市（重製版）：賽博天際線、巨型分割夕陽、遠山剪影、空中車流光帶與透視霓虹大道
  // =========================================================
  class NeonCity {
    constructor(low) { this.low = low; this.scroll = 0; this.warp = 0; this.flash = 0; this.cars = []; this.bars = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const hy = (this.hy = h * 0.62);
      const L = (this.bg = layer(w, h));
      const g = L.g;

      // 1. 賽博暮空
      g.fillStyle = vgrad(g, hy, [[0, '#040114'], [0.35, '#180536'], [0.68, '#4e0d58'], [0.9, '#a61c6e'], [1, '#e84388']]);
      g.fillRect(0, 0, w, hy);
      for (let i = 0; i < (this.low ? 80 : 180); i++) {
        g.fillStyle = `rgba(245,220,255,${rand(0.12, 0.65)})`;
        const r = Math.random() < 0.12 ? 1.5 : 0.9;
        g.beginPath(); g.arc(rand(0, w), rand(0, hy * 0.65), r, 0, TAU); g.fill();
      }

      // 2. 巨型分割復古夕陽＋光暈
      const R = Math.min(w, h) * 0.25;
      const sx = w / 2, sy = hy - R * 0.22;
      glow(g, sx, sy, R * 2.8, '255,60,175', 0.42);
      glow(g, sx, sy, R * 1.6, '255,150,80', 0.35);
      const S = layer(R * 2 + 4, R * 2 + 4);
      const sg = S.g;
      const sgr = sg.createLinearGradient(0, 0, 0, R * 2);
      sgr.addColorStop(0, '#fff288'); sgr.addColorStop(0.42, '#ff9848'); sgr.addColorStop(0.75, '#ff3580'); sgr.addColorStop(1, '#c41684');
      sg.fillStyle = sgr;
      sg.beginPath(); sg.arc(R + 2, R + 2, R, 0, TAU); sg.fill();
      sg.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 8; i++) {
        const yy = R + 2 + R * (0.08 + i * 0.12);
        sg.fillRect(0, yy, R * 2 + 4, 1.5 + i * 1.25);
      }
      g.drawImage(S.cv, sx - R - 2, sy - R - 2, R * 2 + 4, R * 2 + 4);

      // 3. 遠景賽博山稜剪影
      const mpts = ridgePts(w, hy, h * 0.12, 0.014, true, 6);
      fillPts(g, mpts, hy + 2, '#1f0738');
      g.strokeStyle = 'rgba(255,110,220,0.45)'; g.lineWidth = 1.2;
      g.beginPath(); mpts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();

      // 4. 三層立體賽博天際線（遠景高塔 → 中景摩天樓 → 前景霓虹招牌大廈）
      this.bars = [];
      const skyline = (color, rimCol, minH, maxH, detail) => {
        let x = -12;
        while (x < w + 12) {
          const bw = rand(22, 54) * sc, bh = rand(minH, maxH) * h;
          const top = hy - bh;
          g.fillStyle = color; g.fillRect(x, top, bw, bh);
          // 建築斜頂或雙階天台＋尖塔
          if (Math.random() < 0.45) {
            g.fillRect(x + bw * 0.18, top - bh * 0.08, bw * 0.64, bh * 0.08);
            if (Math.random() < 0.6) {
              g.fillRect(x + bw * 0.47, top - bh * 0.24, Math.max(1.5, 2 * sc), bh * 0.24);
              glow(g, x + bw * 0.48, top - bh * 0.24, 9 * sc, '255,80,180', 0.85);
            }
          }
          // 建築霓虹邊線
          if (rimCol) {
            g.strokeStyle = rimCol; g.lineWidth = 1;
            g.beginPath(); g.moveTo(x, hy); g.lineTo(x, top); g.lineTo(x + bw, top); g.stroke();
          }
          if (detail) {
            const winCol = Math.random() < 0.5 ? '80,235,255' : '255,100,225';
            for (let wy = top + 7; wy < hy - 5; wy += 7.5 * sc) {
              if (Math.random() < 0.35) {
                g.fillStyle = `rgba(${winCol},${rand(0.45, 0.85)})`;
                g.fillRect(x + 4 * sc, wy, bw - 8 * sc, 2.2 * sc);
              } else {
                for (let wx = x + 4 * sc; wx < x + bw - 5 * sc; wx += 6 * sc) {
                  if (Math.random() < 0.36) {
                    g.fillStyle = Math.random() < 0.55 ? 'rgba(90,235,255,0.82)' : Math.random() < 0.5 ? 'rgba(255,110,230,0.8)' : 'rgba(255,215,110,0.75)';
                    g.fillRect(wx, wy, 2.6 * sc, 3.2 * sc);
                  }
                }
              }
            }
            // 直式霓虹招牌燈條（供節拍閃爍）
            if (Math.random() < 0.35 && bh > h * 0.08) {
              const nc = Math.random() < 0.5 ? '80,240,255' : '255,85,220';
              const bx0 = x + (Math.random() < 0.5 ? 2 : bw - 5 * sc);
              const bh0 = bh * rand(0.32, 0.62);
              this.bars.push({ x: bx0, y: top + 8 * sc, w: 3.2 * sc, h: bh0, col: nc, ph: rand(0, TAU) });
            }
          }
          x += bw + rand(2, 9) * sc;
        }
      };
      skyline('#240844', 'rgba(255,95,215,0.22)', 0.11, 0.27, false);
      skyline('#13042b', 'rgba(80,235,255,0.28)', 0.07, 0.21, true);
      skyline('#080216', 'rgba(255,115,235,0.45)', 0.04, 0.14, true);

      // 5. 深紫反光路面
      g.fillStyle = vgrad(g, h, [[0, '#000'], [hy / h, '#1e0438'], [0.78, '#0c011d'], [1, '#04000c']]);
      g.fillRect(0, hy, w, h - hy);
      // 夕陽在地面的垂直霓虹反光
      const refl = g.createLinearGradient(0, hy, 0, h);
      refl.addColorStop(0, 'rgba(255,95,185,0.42)'); refl.addColorStop(0.55, 'rgba(255,55,165,0.14)'); refl.addColorStop(1, 'rgba(120,40,220,0)');
      g.fillStyle = refl;
      g.beginPath(); g.moveTo(sx - R * 0.8, hy); g.lineTo(sx + R * 0.8, hy); g.lineTo(sx + R * 1.9, h); g.lineTo(sx - R * 1.9, h); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,140,240,0.95)'; g.fillRect(0, hy - 1.2, w, 2.4);

      // 空中飛行車流
      this.cars = [];
      for (let i = 0; i < (this.low ? 6 : 14); i++) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.cars.push({ x: rand(0, w), y: hy - rand(0.03, 0.34) * h, v: dir * rand(70, 190) * sc, len: rand(26, 68) * sc, col: dir > 0 ? '80,240,255' : '255,80,195' });
      }
    }
    update(dt) {
      const s = dt / 1000;
      this.warp *= Math.pow(0.2, s);
      this.flash *= Math.pow(0.1, s);
      this.scroll = (this.scroll + s * (0.4 + this.warp * 2.6)) % 1;
      for (const c of this.cars) {
        c.x += c.v * s * (1 + this.warp * 1.5);
        if (c.v > 0 && c.x - c.len > this.w) c.x = -c.len;
        else if (c.v < 0 && c.x + c.len < 0) c.x = this.w + c.len;
      }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, hy = this.hy, ts = t / 1000;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const vx = w / 2;
      const a0 = 0.38 + beat * 0.45 + this.flash * 0.55;

      // 閃爍霓虹看板與空中飛行車流
      for (const b of this.bars) {
        const fl = 0.55 + 0.45 * Math.sin(ts * 3.5 + b.ph) + beat * 0.35;
        g.fillStyle = `rgba(${b.col},${Math.min(0.95, fl * 0.72)})`;
        g.fillRect(b.x, b.y, b.w, b.h);
        glow(g, b.x + b.w / 2, b.y + b.h / 2, b.w * 5, b.col, 0.16 * fl);
      }
      for (const c of this.cars) {
        const x1 = c.x - Math.sign(c.v) * c.len;
        const gr = g.createLinearGradient(c.x, c.y, x1, c.y);
        gr.addColorStop(0, `rgba(255,255,255,0.9)`); gr.addColorStop(0.25, `rgba(${c.col},0.75)`); gr.addColorStop(1, `rgba(${c.col},0)`);
        g.strokeStyle = gr; g.lineWidth = 1.8 * this.sc;
        g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(x1, c.y); g.stroke();
      }

      // 透視霓虹網格橫線（雙重光暈）
      const N = this.low ? 11 : 18;
      for (let i = 0; i < N; i++) {
        const z = (i + this.scroll) / N;
        const y = hy + (h - hy) * Math.pow(z, 2.3);
        const a = a0 * z;
        g.fillStyle = `rgba(255,65,215,${a * 0.36})`; g.fillRect(0, y - 2.4, w, 4.8);
        g.fillStyle = `rgba(255,175,250,${a})`; g.fillRect(0, y - 0.6, w, 1.3);
      }
      // 透視縱線（中央雙色高速光帶）
      for (let k = -11; k <= 11; k++) {
        const bx = vx + k * w * 0.15;
        const center = Math.abs(k) <= 1;
        g.strokeStyle = center ? `rgba(255,110,235,${a0 * 0.85})` : `rgba(80,230,255,${a0 * 0.55})`;
        g.lineWidth = center ? 1.8 : 1.15;
        g.beginPath(); g.moveTo(vx + k * w * 0.011, hy); g.lineTo(bx, h); g.stroke();
      }
      glow(g, vx, hy, w * 0.62, '255,65,180', 0.15 + beat * 0.14 + this.flash * 0.24);
      g.globalCompositeOperation = 'source-over';
    }
    burst(d) {
      this.warp = Math.min(1.6, this.warp + 0.26 * d.lines + (d.lines >= 4 ? 0.65 : 0));
      this.flash = Math.min(1.6, this.flash + 0.32 * d.lines);
    }
  }

  // =========================================================
  // 櫻花：暮色富士山、五重塔、湖面倒影、滿開的櫻花樹、飄落花瓣
  // =========================================================
  class Sakura {
    constructor(low) { this.low = low; this.wind = 0; this.extra = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#2a2a5e'], [0.35, '#6a5a9a'], [0.58, '#e89ab8'], [0.7, '#ffd0c0'], [0.72, '#c58aa8'], [1, '#3a2a48']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,240,250,${rand(0.15, 0.5)})`; g.fillRect(rand(0, w), rand(0, h * 0.25), 1, 1); }
      // 富士山：微凹的山坡、鋸齒雪線
      const horizon = (this.horizon = h * 0.72);
      const fx = w * 0.5, ft = h * 0.56, fw = w * 0.75;
      const fuji = (yScale) => {
        g.beginPath(); g.moveTo(fx - fw, horizon);
        g.quadraticCurveTo(fx - fw * 0.35, horizon - (horizon - ft) * 0.35 * yScale, fx - fw * 0.09, horizon - (horizon - ft) * yScale);
        g.lineTo(fx + fw * 0.09, horizon - (horizon - ft) * yScale);
        g.quadraticCurveTo(fx + fw * 0.35, horizon - (horizon - ft) * 0.35 * yScale, fx + fw, horizon); g.closePath();
      };
      fuji(1);
      const mg = g.createLinearGradient(fx - fw, 0, fx + fw, 0);
      mg.addColorStop(0, '#6a6a9e'); mg.addColorStop(0.5, '#5a5a8a'); mg.addColorStop(1, '#3a3a66');
      g.fillStyle = mg; g.fill();
      g.save(); fuji(1); g.clip();
      g.fillStyle = '#f8f4ff';
      g.beginPath(); g.moveTo(fx - fw * 0.5, ft);
      const snowY = ft + (horizon - ft) * 0.32;
      for (let k = 0; k <= 14; k++) { const x = fx - fw * 0.3 + k * fw * 0.6 / 14; g.lineTo(x, snowY + (k % 2 ? 10 : -6) * sc + rand(-4, 4) * sc); }
      g.lineTo(fx + fw * 0.5, ft); g.closePath(); g.fill();
      g.fillStyle = 'rgba(120,110,170,0.45)'; g.fillRect(fx, ft, fw, snowY - ft + 12 * sc); // 背光側雪面
      g.restore();
      // 湖面與倒影
      const lake = horizon;
      g.fillStyle = vgrad(g, h, [[lake / h, '#b8789e'], [0.85, '#4a3a68'], [1, '#2a1e3a']]);
      g.fillRect(0, lake, w, h - lake);
      g.save(); g.globalAlpha = 0.35; g.translate(0, lake * 2); g.scale(1, -1); fuji(1); g.fillStyle = '#4a4a7a'; g.fill(); g.restore();
      g.strokeStyle = 'rgba(255,220,235,0.25)'; g.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const y = lake + rand(2, h * 0.2); g.beginPath(); g.moveTo(rand(0, w), y); g.lineTo(rand(0, w), y); g.stroke(); }
      // 五重塔（右側山丘）
      const tx = w * 0.84, tb = h * 0.73;
      g.fillStyle = '#2a1a2e'; g.beginPath(); g.ellipse(tx, tb + 10 * sc, w * 0.3, 20 * sc, 0, Math.PI, 0); g.fill();
      for (let k = 0; k < 5; k++) {
        const ww = (34 - k * 4) * sc, y = tb - k * 15 * sc;
        g.fillStyle = '#8a1e22'; g.fillRect(tx - ww * 0.3, y - 10 * sc, ww * 0.6, 10 * sc);
        g.fillStyle = '#ffcf8a'; g.fillRect(tx - ww * 0.18, y - 8 * sc, ww * 0.12, 5 * sc); g.fillRect(tx + ww * 0.06, y - 8 * sc, ww * 0.12, 5 * sc);
        g.fillStyle = '#2a1a22';
        g.beginPath(); g.moveTo(tx - ww * 0.62, y - 9 * sc); g.quadraticCurveTo(tx - ww * 0.3, y - 11 * sc, tx - ww * 0.22, y - 16 * sc); g.lineTo(tx + ww * 0.22, y - 16 * sc); g.quadraticCurveTo(tx + ww * 0.3, y - 11 * sc, tx + ww * 0.62, y - 9 * sc); g.fill();
      }
      g.strokeStyle = '#2a1a22'; g.lineWidth = 2 * sc; g.beginPath(); g.moveTo(tx, tb - 75 * sc); g.lineTo(tx, tb - 95 * sc); g.stroke();
      // 櫻花樹：樹幹 + 一團團粉紅花簇
      this.petalImgs = [petalSprite('#ffe1ee', '#ff9cc4'), petalSprite('#fff0f6', '#ffb6d3'), petalSprite('#ffd0e4', '#f07aa8')];
      const blossomCluster = (x, y, r) => {
        for (let k = 0; k < 26; k++) {
          const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r;
          const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.75;
          const rr = rand(3, 7) * sc;
          const gr = g.createRadialGradient(px - rr * 0.3, py - rr * 0.3, 0, px, py, rr);
          const lit = py < y ? 1 : 0.8;
          gr.addColorStop(0, `rgba(255,${(235 * lit) | 0},${(245 * lit) | 0},0.95)`); gr.addColorStop(1, `rgba(${(240 * lit) | 0},${(130 * lit) | 0},${(170 * lit) | 0},0.85)`);
          g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill();
        }
      };
      const tree = (x0, y0, ang, len, wd, d) => {
        const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
        g.strokeStyle = '#2e1a20'; g.lineWidth = wd; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + rand(-6, 6) * sc, (y0 + y1) / 2 + rand(-6, 6) * sc, x1, y1); g.stroke();
        if (d <= 0) { blossomCluster(x1, y1, rand(20, 30) * sc); return; }
        tree(x1, y1, ang + rand(0.2, 0.55), len * 0.74, wd * 0.66, d - 1);
        tree(x1, y1, ang - rand(0.2, 0.55), len * 0.74, wd * 0.66, d - 1);
        if (d >= 2 && Math.random() < 0.6) blossomCluster(x1, y1, rand(14, 22) * sc);
      };
      tree(-10, h * 0.98, -1.1, 110 * sc, 16 * sc, 4);
      tree(w + 10, h * 0.99, Math.PI + 1.15, 100 * sc, 15 * sc, 4);
      // 上方垂下的花枝
      tree(-6, -4, 0.7, 50 * sc, 7 * sc, 3);
      tree(w + 6, -4, Math.PI - 0.6, 46 * sc, 6 * sc, 3);
      this.petals = [];
      for (let i = 0; i < (this.low ? 20 : 45); i++) this.petals.push(this.newPetal(true));
    }
    newPetal(anywhere, x, y) {
      return { x: x != null ? x : rand(-0.2, 1) * this.w, y: y != null ? y : anywhere ? rand(0, this.h) : rand(-30, -10), vx: rand(8, 26), vy: rand(18, 40), rot: rand(0, TAU), vr: rand(-2, 2), flip: rand(0, TAU), vf: rand(2, 5), s: rand(4, 7) * this.sc, k: (Math.random() * 3) | 0 };
    }
    update(dt) {
      const s = dt / 1000;
      this.wind *= Math.pow(0.3, s);
      const upd = (p) => { p.x += (p.vx + this.wind + Math.sin(p.flip) * 10) * s; p.y += p.vy * s; p.rot += p.vr * s; p.flip += p.vf * s; };
      for (const p of this.petals) { upd(p); if (p.y > this.h + 20 || p.x > this.w + 30) Object.assign(p, this.newPetal(false)); }
      for (const p of this.extra) { upd(p); p.vy += 30 * s; }
      this.extra = this.extra.filter((p) => p.y < this.h + 20 && p.x < this.w + 40);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      glow(g, w * 0.5, this.horizon, w * 0.6, '255,190,210', 0.12 + beat * 0.06);
      g.globalCompositeOperation = 'source-over';
      const drawP = (p) => { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.flip)); g.drawImage(this.petalImgs[p.k].cv, -p.s, -p.s * 0.7, p.s * 2, p.s * 1.4); g.restore(); };
      for (const p of this.petals) drawP(p);
      for (const p of this.extra) drawP(p);
    }
    burst(d, B) {
      this.wind = Math.min(400, this.wind + 60 * d.lines + (d.lines >= 4 ? 140 : 0));
      const n = Math.min(this.low ? 15 : 40, d.lines * (this.low ? 4 : 10));
      for (let i = 0; i < n; i++) {
        const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18;
        const p = this.newPetal(false, B.x + rand(0, B.w), B.y + (row + 0.5) * B.c);
        p.vx = rand(-120, 160); p.vy = rand(-100, 10); this.extra.push(p);
      }
    }
  }

  // =========================================================
  // 夕陽雲海：金色體積雲、穿出雲海的山峰、夕陽光芒、高空卷雲、歸鳥
  // =========================================================
  class Sunset {
    constructor(low) { this.low = low; this.flash = 0; this.bloomScale = 0.45; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#2a2a6a'], [0.25, '#7a4a8a'], [0.5, '#f08a6a'], [0.64, '#ffc87a'], [0.7, '#ffe4a8'], [1, '#f2a070']]);
      g.fillRect(0, 0, w, h);
      // 高空卷雲（上方細長、被照成粉金色）
      for (let i = 0; i < 10; i++) {
        const y = h * rand(0.01, 0.2), x = rand(-0.2, 1) * w, len = rand(100, 220) * sc;
        const cg = g.createLinearGradient(x, 0, x + len, 0);
        cg.addColorStop(0, 'rgba(255,200,190,0)'); cg.addColorStop(0.5, 'rgba(255,190,180,0.45)'); cg.addColorStop(1, 'rgba(255,200,190,0)');
        g.fillStyle = cg; g.beginPath(); g.ellipse(x + len / 2, y, len / 2, rand(2, 5) * sc, rand(-0.05, 0.05), 0, TAU); g.fill();
      }
      this.sun = { x: w * 0.5, y: h * 0.69, r: 34 * sc };
      glow(g, this.sun.x, this.sun.y, w * 1.0, '255,170,100', 0.35);
      glow(g, this.sun.x, this.sun.y, this.sun.r * 2.5, '255,240,200', 0.6);
      g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(this.sun.x, this.sun.y, this.sun.r, 0, TAU); g.fill();
      // 穿出雲海的山峰（逆光剪影帶金邊）
      const peaks = ridgePts(w, h * 0.74, h * 0.14, 0.012, true);
      fillPts(g, peaks, h, vgrad(g, h, [[0.6, '#5a3a5a'], [0.78, '#8a5a6a']]));
      g.strokeStyle = 'rgba(255,220,160,0.7)'; g.lineWidth = 1.2;
      g.beginPath(); peaks.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      // 雲海：多層體積雲，越近越大、越亮
      for (let row = 0; row < 3; row++) {
        const y0 = h * (0.76 + row * 0.08), n = 3 + row;
        for (let i = 0; i <= n; i++) {
          const cx = (i / n) * w + rand(-20, 20) * sc;
          puffCloud(g, cx, y0 + rand(-6, 6) * sc, w * (0.5 + row * 0.1), (32 + row * 12) * sc,
            row === 0 ? 'rgba(250,190,160,1)' : row === 1 ? 'rgba(235,170,150,1)' : 'rgba(215,150,145,1)',
            row === 0 ? 'rgba(170,100,120,1)' : row === 1 ? 'rgba(140,80,110,1)' : 'rgba(110,62,96,1)', 'rgba(255,210,140,0.3)', 12);
        }
      }
      // 會飄動的前景雲朵素材
      this.drift = [];
      for (let i = 0; i < 4; i++) {
        const C = layer(240, 100);
        puffCloud(C.g, 120, 70, 200, 30, 'rgba(240,180,160,0.95)', 'rgba(150,85,110,0.92)', 'rgba(255,210,150,0.35)', 10);
        this.drift.push({ img: C, x: rand(0, w), y: h * rand(0.62, 0.75), s: rand(0.6, 1) * sc, v: rand(4, 9) * sc });
      }
      this.ray = layer(60, 600);
      const rg = this.ray.g.createLinearGradient(0, 0, 0, 600);
      rg.addColorStop(0, 'rgba(255,230,170,0.5)'); rg.addColorStop(1, 'rgba(255,230,170,0)');
      this.ray.g.fillStyle = rg; this.ray.g.beginPath(); this.ray.g.moveTo(28, 0); this.ray.g.lineTo(32, 0); this.ray.g.lineTo(60, 600); this.ray.g.lineTo(0, 600); this.ray.g.fill();
      this.birds = [];
      for (let i = 0; i < 6; i++) this.birds.push({ x: rand(0, w), y: h * rand(0.02, 0.1), v: rand(12, 20) * sc, ph: rand(0, TAU), s: rand(0.7, 1.1) });
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.2, s);
      for (const c of this.drift) { c.x += c.v * s * (1 + this.flash); if (c.x > this.w + 130 * c.s) c.x = -130 * c.s; }
      for (const b of this.birds) { b.x += b.v * s; b.ph += s * 6; if (b.x > this.w + 20) { b.x = -20; b.y = this.h * rand(0.02, 0.1); } }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      g.save(); g.translate(this.sun.x, this.sun.y);
      for (let i = 0; i < 12; i++) {
        g.save(); g.rotate(Math.PI + (i - 5.5) * 0.2 + Math.sin(t / 4000 + i) * 0.03);
        g.globalAlpha = (0.06 + beat * 0.03 + this.flash * 0.08) * (i % 2 ? 0.6 : 1);
        g.drawImage(this.ray.cv, -30, 0, 60, h * 0.8); g.restore();
      }
      g.restore(); g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      for (const c of this.drift) g.drawImage(c.img.cv, c.x - 120 * c.s, c.y - 50 * c.s, 240 * c.s, 100 * c.s);
      g.strokeStyle = 'rgba(60,30,50,0.8)'; g.lineWidth = 1.4 * sc;
      for (const b of this.birds) {
        const f = Math.sin(b.ph) * 4 * sc * b.s, s2 = 7 * sc * b.s;
        g.beginPath(); g.moveTo(b.x - s2, b.y - f); g.quadraticCurveTo(b.x - s2 * 0.4, b.y - f * 0.3 - 2 * sc, b.x, b.y); g.quadraticCurveTo(b.x + s2 * 0.4, b.y - f * 0.3 - 2 * sc, b.x + s2, b.y - f); g.stroke();
      }
    }
    burst(d) { this.flash = Math.min(2, this.flash + 0.35 * d.lines); }
  }

  // =========================================================
  // 水墨：宣紙、層層煙雲遠山、朱紅日、白鶴、紅梅；消行時墨跡暈開
  // =========================================================
  class InkWash {
    constructor(low) { this.low = low; this.splats = []; this.bloomScale = 0.12; this.mistOff = 0; }
    resize(w, h) {
      this.w = w; this.h = h;
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#f1ebdf'], [0.6, '#e8e0cf'], [1, '#d9cfba']]);
      g.fillRect(0, 0, w, h);
      // 紙紋
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = `rgba(110,90,60,${rand(0.015, 0.05)})`;
        g.fillRect(rand(0, w), rand(0, h), rand(0.5, 2), rand(0.5, 1.5));
      }
      g.strokeStyle = 'rgba(120,100,70,0.05)'; g.lineWidth = 0.6;
      for (let i = 0; i < 80; i++) {
        const x = rand(0, w), y = rand(0, h);
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rand(-20, 20), y + rand(-10, 10), x + rand(-40, 40), y + rand(-6, 6)); g.stroke();
      }
      // 朱紅日
      const sx = w * 0.76, sy = h * 0.13, sr = Math.min(w, h) * 0.075;
      glow(g, sx, sy, sr * 2.2, '200,55,45', 0.12);
      g.fillStyle = 'rgba(196,50,40,0.88)';
      g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
      // 遠山（越遠越淡、山腳被雲霧吃掉）
      const mountains = [
        { base: 0.42, amp: 0.16, a: 0.16, seed: 1.7 },
        { base: 0.55, amp: 0.17, a: 0.28, seed: 4.2 },
        { base: 0.7, amp: 0.15, a: 0.48, seed: 7.9 },
        { base: 0.86, amp: 0.13, a: 0.75, seed: 2.3 },
      ];
      for (const m of mountains) {
        const base = m.base * h, amp = m.amp * h;
        const pts = [];
        let top = h;
        for (let x = -10; x <= w + 10; x += 6) {
          const y = base - amp * (0.55 * Math.pow(Math.abs(Math.sin(x * 0.0065 + m.seed)), 1.6)
            + 0.3 * Math.abs(Math.sin(x * 0.017 + m.seed * 3)) + 0.15 * Math.sin(x * 0.047 + m.seed));
          pts.push([x, y]); top = Math.min(top, y);
        }
        const gr = g.createLinearGradient(0, top, 0, base + h * 0.12);
        gr.addColorStop(0, `rgba(25,28,34,${m.a})`);
        gr.addColorStop(0.55, `rgba(40,44,50,${m.a * 0.55})`);
        gr.addColorStop(1, 'rgba(60,60,60,0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(-10, h);
        for (const [x, y] of pts) g.lineTo(x, y);
        g.lineTo(w + 10, h); g.closePath(); g.fill();
        // 乾筆皴擦
        g.strokeStyle = `rgba(20,20,26,${m.a * 0.5})`; g.lineWidth = 1;
        for (let i = 0; i < pts.length; i += 3) {
          const [x, y] = pts[i];
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-3, 3), y + rand(6, 22) * (0.5 + m.a)); g.stroke();
        }
      }
      // 近景松樹（左下）
      const tx = w * 0.06, ty = h;
      g.strokeStyle = 'rgba(18,18,22,0.85)'; g.lineCap = 'round';
      g.lineWidth = 7; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + w * 0.08, h * 0.86, tx + w * 0.02, h * 0.74); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(tx + w * 0.04, h * 0.82); g.quadraticCurveTo(tx + w * 0.12, h * 0.79, tx + w * 0.18, h * 0.8); g.stroke();
      g.fillStyle = 'rgba(18,22,20,0.8)';
      for (const [cx, cy, rx] of [[tx + w * 0.02, h * 0.73, 0.07], [tx + w * 0.18, h * 0.79, 0.06], [tx + w * 0.08, h * 0.77, 0.05]]) {
        for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx + rand(-8, 8), cy + rand(-3, 3), rx * w * rand(0.5, 1), 4, rand(-0.15, 0.15), 0, TAU); g.fill(); }
      }
      // 扁舟
      const bxp = w * 0.8, byp = h * 0.93;
      g.fillStyle = 'rgba(20,20,24,0.8)';
      g.beginPath(); g.moveTo(bxp - 22, byp); g.quadraticCurveTo(bxp, byp + 8, bxp + 22, byp); g.lineTo(bxp + 16, byp + 3); g.lineTo(bxp - 16, byp + 3); g.fill();
      g.fillRect(bxp - 2, byp - 12, 2, 12);
      g.strokeStyle = 'rgba(30,30,36,0.35)'; g.lineWidth = 1;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(bxp - 30 + i * 6, byp + 7 + i * 3); g.lineTo(bxp + 20 - i * 4, byp + 7 + i * 3); g.stroke(); }
      // 動態元素
      this.mists = [];
      for (let i = 0; i < (this.low ? 3 : 5); i++) this.mists.push({ y: rand(0.4, 0.95) * h, w: rand(0.6, 1.2) * w, h: rand(0.05, 0.1) * h, x: rand(0, w), v: rand(4, 12), a: rand(0.35, 0.6) });
      this.cranes = [];
      for (let i = 0; i < 3; i++) this.cranes.push({ x: rand(0, w), y: rand(0.12, 0.35) * h, v: rand(14, 26), ph: rand(0, TAU), s: rand(0.8, 1.3) });
      this.petals = [];
      this.plum = plumSprite(); this.plumPetal = petalSprite('#f4a6ae', '#c42a37');
      const psc = Math.min(w, h) / 412;
      for (let i = 0; i < (this.low ? 10 : 20); i++) this.petals.push({ x: rand(0, w), y: rand(0, h), vx: rand(8, 22), vy: rand(14, 30), r: (Math.random() < 0.35 ? rand(13, 18) : rand(7, 10)) * psc, ph: rand(0, TAU), rot: rand(0, TAU), vr: rand(-1.5, 1.5) });
    }
    update(dt) {
      const s = dt / 1000;
      for (const m of this.mists) { m.x += m.v * s; if (m.x - m.w > this.w) m.x = -m.w * 0.5; }
      for (const c of this.cranes) { c.x += c.v * s; c.ph += s * 3.2; if (c.x > this.w + 40) { c.x = -40; c.y = rand(0.12, 0.35) * this.h; } }
      for (const p of this.petals) { p.x += p.vx * s; p.y += p.vy * s; p.ph += s * 2; if (p.y > this.h || p.x > this.w + 10) { p.x = rand(-0.2, 0.9) * this.w; p.y = -10; } }
      for (const sp of this.splats) sp.t += s;
      this.splats = this.splats.filter((sp) => sp.t < sp.life);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      // 墨跡暈開
      for (const sp of this.splats) {
        const k = sp.t / sp.life;
        const r = sp.r * (1 - Math.pow(1 - Math.min(1, k * 3), 3));
        const a = sp.a * (1 - k);
        for (const [ox, oy, rr] of sp.blobs) {
          const gr = g.createRadialGradient(sp.x + ox * r, sp.y + oy * r, 0, sp.x + ox * r, sp.y + oy * r, r * rr);
          gr.addColorStop(0, `rgba(15,15,20,${a})`); gr.addColorStop(0.7, `rgba(15,15,20,${a * 0.6})`); gr.addColorStop(1, 'rgba(15,15,20,0)');
          g.fillStyle = gr;
          g.beginPath(); g.arc(sp.x + ox * r, sp.y + oy * r, r * rr, 0, TAU); g.fill();
        }
      }
      // 雲霧
      for (const m of this.mists) {
        const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.w * 0.5);
        gr.addColorStop(0, `rgba(245,240,230,${m.a})`); gr.addColorStop(1, 'rgba(245,240,230,0)');
        g.save(); g.translate(m.x, m.y); g.scale(1, m.h / (m.w * 0.5)); g.translate(-m.x, -m.y);
        g.fillStyle = gr; g.fillRect(m.x - m.w * 0.5, m.y - m.w * 0.5, m.w, m.w);
        g.restore();
      }
      // 白鶴（墨線）
      g.strokeStyle = 'rgba(20,20,25,0.8)'; g.lineCap = 'round'; g.lineWidth = 1.6;
      for (const c of this.cranes) {
        const f = Math.sin(c.ph) * 7 * c.s;
        g.beginPath();
        g.moveTo(c.x - 12 * c.s, c.y - f); g.quadraticCurveTo(c.x - 5 * c.s, c.y - f * 0.3 - 2, c.x, c.y);
        g.quadraticCurveTo(c.x + 5 * c.s, c.y - f * 0.3 - 2, c.x + 12 * c.s, c.y - f);
        g.moveTo(c.x, c.y); g.lineTo(c.x + 9 * c.s, c.y + 1); g.stroke();
        g.fillStyle = 'rgba(190,40,35,0.9)'; g.fillRect(c.x + 9 * c.s, c.y - 0.5, 2, 2);
      }
      // 紅梅：整朵梅花與單片花瓣
      for (const p of this.petals) {
        g.save();
        g.translate(p.x + Math.sin(p.ph) * 5, p.y); g.rotate(p.rot + p.ph * 0.5 * p.vr);
        g.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.ph)));
        const img = p.r > 12 * (Math.min(w, h) / 412) ? this.plum.cv : this.plumPetal.cv;
        const sz = p.r;
        if (img === this.plum.cv) g.drawImage(img, -sz, -sz, sz * 2, sz * 2);
        else g.drawImage(img, -sz, -sz * 0.7, sz * 2, sz * 1.4);
        g.restore();
      }
      // 節拍：朱日微微發亮
      g.fillStyle = `rgba(210,60,45,${beat * 0.18})`;
      g.beginPath(); g.arc(w * 0.76, h * 0.13, Math.min(w, h) * 0.085, 0, TAU); g.fill();
    }
    burst(d, B) {
      const n = Math.min(6, d.lines + (d.lines >= 4 ? 2 : 0));
      for (let i = 0; i < n; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const blobs = [];
        for (let k = 0; k < 5; k++) blobs.push([rand(-0.5, 0.5), rand(-0.5, 0.5), rand(0.35, 0.8)]);
        this.splats.push({
          x: B.cx + side * (B.w * 0.5 + rand(10, Math.max(20, (this.w - B.w) * 0.5))) * rand(0.6, 1),
          y: B.y + rand(0.1, 0.95) * B.h, r: rand(40, 90) * (d.lines >= 4 ? 1.4 : 1), a: 0.55, t: 0, life: 2.4, blobs,
        });
      }
      if (this.splats.length > 14) this.splats.splice(0, this.splats.length - 14);
    }
  }

  // =========================================================
  // 燈節：夜空、宮殿飛簷、宮燈（透光漸層、竹骨、金帽、流蘇）、天燈、煙火
  // =========================================================
  function lanternSprite() {
    // 以 2 倍解析度繪製 60×78 的宮燈
    const S = layer(120, 156);
    const g = S.g;
    g.scale(2, 2);
    const cx = 30, cy = 40, rx = 27, ry = 28;
    // 吊鉤
    g.strokeStyle = '#d8a84a'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, 7); g.stroke();
    const cap = (y) => {
      const gr = g.createLinearGradient(cx - 13, 0, cx + 13, 0);
      gr.addColorStop(0, '#5e3509'); gr.addColorStop(0.3, '#f6d685'); gr.addColorStop(0.55, '#b98326'); gr.addColorStop(0.8, '#f3cf7a'); gr.addColorStop(1, '#5e3509');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(cx - 13, y); g.lineTo(cx + 13, y); g.lineTo(cx + 11, y + 6); g.lineTo(cx - 11, y + 6); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,240,190,0.5)'; g.fillRect(cx - 12, y + 1, 24, 0.8);
    };
    // 燈身：內部透光
    const body = g.createRadialGradient(cx, cy + 2, 0, cx, cy, ry);
    body.addColorStop(0, '#fff6c8'); body.addColorStop(0.2, '#ffd06a'); body.addColorStop(0.45, '#ff6a32');
    body.addColorStop(0.75, '#cf1d1d'); body.addColorStop(1, '#6e0a12');
    g.fillStyle = body;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.fill();
    g.save();
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.clip();
    // 竹骨
    for (let k = -3; k <= 3; k++) {
      g.strokeStyle = 'rgba(110,10,15,0.45)'; g.lineWidth = 0.9;
      g.beginPath(); g.ellipse(cx, cy, Math.abs(k) / 3.4 * rx + 0.01, ry, 0, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,190,130,0.14)'; g.lineWidth = 0.6;
      g.beginPath(); g.ellipse(cx - 0.8, cy, Math.abs(k) / 3.4 * rx + 0.01, ry, 0, 0, TAU); g.stroke();
    }
    // 左右邊緣變暗，做出立體感
    const side = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
    side.addColorStop(0, 'rgba(50,0,5,0.55)'); side.addColorStop(0.28, 'rgba(50,0,5,0)'); side.addColorStop(0.72, 'rgba(50,0,5,0)'); side.addColorStop(1, 'rgba(50,0,5,0.6)');
    g.fillStyle = side; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    // 福字
    g.font = '700 17px "Noto Serif TC", "Songti TC", serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,214,120,0.9)';
    g.fillText('福', cx, cy + 1);
    // 高光
    const hl = g.createRadialGradient(cx - 9, cy - 13, 0, cx - 9, cy - 13, 11);
    hl.addColorStop(0, 'rgba(255,255,255,0.4)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.fillRect(cx - 22, cy - 26, 26, 26);
    g.restore();
    g.strokeStyle = 'rgba(90,5,10,0.65)'; g.lineWidth = 1;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.stroke();
    cap(7); cap(66);
    return S;
  }

  class Lantern {
    constructor(low) { this.low = low; this.fw = []; this.fwTimer = 2; }
    resize(w, h) {
      this.w = w; this.h = h;
      this.sc = Math.min(w, h) / 412;
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#06051a'], [0.45, '#1a0a31'], [0.78, '#55142d'], [0.86, '#86282a'], [1, '#110408']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        g.fillStyle = `rgba(255,235,210,${rand(0.08, 0.45)})`;
        g.fillRect(rand(0, w), rand(0, h * 0.5), 1, 1);
      }
      glow(g, w * 0.5, h * 0.9, w * 0.85, '255,120,60', 0.28);
      // 宮殿剪影（飛簷、斗拱的層次）
      const roof = (cx, baseY, width, height, tiers, color) => {
        let y = baseY;
        for (let k = 0; k < tiers; k++) {
          const ww = width * (1 - k * 0.22), hh = height;
          g.fillStyle = color;
          g.fillRect(cx - ww * 0.36, y - hh * 0.9, ww * 0.72, hh * 0.9);
          for (let wx = cx - ww * 0.32; wx < cx + ww * 0.32; wx += 8) {
            if (Math.random() < 0.55) {
              const wg = g.createLinearGradient(0, y - hh * 0.62, 0, y - hh * 0.2);
              wg.addColorStop(0, `rgba(255,${rand(170, 210) | 0},110,0.85)`); wg.addColorStop(1, 'rgba(255,120,40,0.5)');
              g.fillStyle = wg; g.fillRect(wx, y - hh * 0.62, 4, hh * 0.42);
            }
          }
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(cx - ww * 0.64, y - hh * 0.98);
          g.quadraticCurveTo(cx - ww * 0.46, y - hh * 1.02, cx - ww * 0.3, y - hh * 1.48);
          g.lineTo(cx + ww * 0.3, y - hh * 1.48);
          g.quadraticCurveTo(cx + ww * 0.46, y - hh * 1.02, cx + ww * 0.64, y - hh * 0.98);
          g.lineTo(cx + ww * 0.6, y - hh * 0.86); g.lineTo(cx - ww * 0.6, y - hh * 0.86); g.fill();
          g.strokeStyle = 'rgba(255,150,80,0.25)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(cx - ww * 0.62, y - hh * 0.97); g.quadraticCurveTo(cx - ww * 0.46, y - hh * 1.0, cx - ww * 0.3, y - hh * 1.46); g.stroke();
          y -= hh * 1.38;
        }
      };
      const gy = h * 0.93;
      roof(w * 0.12, gy - h * 0.03, w * 0.32, h * 0.035, 1, '#1d0610');
      roof(w * 0.9, gy - h * 0.025, w * 0.28, h * 0.03, 2, '#1d0610');
      roof(w * 0.2, gy, w * 0.42, h * 0.05, 2, '#0f0308');
      roof(w * 0.78, gy, w * 0.36, h * 0.045, 4, '#0f0308');
      roof(w * 0.5, gy + 4, w * 0.5, h * 0.035, 1, '#0f0308');
      g.fillStyle = '#0a0205'; g.fillRect(0, gy, w, h - gy);
      this.lantern = lanternSprite();
      // 天燈
      const K = (this.sky = layer(28, 36));
      const kg = K.g;
      const kgr = kg.createLinearGradient(0, 0, 0, 36);
      kgr.addColorStop(0, 'rgba(255,226,160,0.95)'); kgr.addColorStop(0.7, 'rgba(255,150,70,0.95)'); kgr.addColorStop(1, 'rgba(230,90,40,0.9)');
      kg.fillStyle = kgr; kg.beginPath(); kg.moveTo(4, 2); kg.quadraticCurveTo(14, -1, 24, 2); kg.lineTo(21, 32); kg.lineTo(7, 32); kg.closePath(); kg.fill();
      kg.strokeStyle = 'rgba(160,60,20,0.35)'; kg.lineWidth = 0.6;
      for (const x of [9, 14, 19]) { kg.beginPath(); kg.moveTo(x, 2); kg.lineTo(x + (x - 14) * 0.2, 32); kg.stroke(); }
      const fl = kg.createRadialGradient(14, 30, 0, 14, 30, 8);
      fl.addColorStop(0, 'rgba(255,255,220,1)'); fl.addColorStop(1, 'rgba(255,200,100,0)');
      kg.fillStyle = fl; kg.fillRect(4, 22, 20, 14);
      this.bokehImg = bokehSprite('255,150,70');
      this.bokehImg2 = bokehSprite('255,90,60');
      this.bokeh = [];
      for (let i = 0; i < (this.low ? 10 : 24); i++) this.bokeh.push({ x: rand(0, w), y: rand(0.15, 0.85) * h, r: rand(6, 22) * this.sc, a: rand(0.12, 0.35), ph: rand(0, TAU), k: Math.random() < 0.5 });
      this.strings = [{ y0: 0.02, y1: 0.035, sag: 0.03, n: 9 }];
      this.skies = [];
      for (let i = 0; i < (this.low ? 7 : 16); i++) this.skies.push({ x: rand(0, w), y: rand(0.2, 1.1) * h, z: rand(0.35, 1), ph: rand(0, TAU) });
    }
    firework(x, y, big) {
      const n = Math.round((this.low ? 26 : 64) * (big ? 1.4 : 1));
      const cols = ['255,210,90', '255,90,70', '255,150,200', '255,240,190', '140,220,255'];
      const col = cols[(Math.random() * cols.length) | 0];
      const sp = rand(70, 120) * (big ? 1.5 : 1) * this.sc;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.05, 0.05);
        const v = sp * rand(0.75, 1);
        this.fw.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(1.2, 1.7), max: 1.7, col, tw: rand(0, TAU) });
      }
      this.fw.push({ flash: true, x, y, life: 0.25, max: 0.25, r: sp * 0.9 });
    }
    update(dt) {
      const s = dt / 1000;
      for (const k of this.skies) { k.y -= (9 + 14 * k.z) * s; k.ph += s; if (k.y < -40) { k.y = this.h + 20; k.x = rand(0, this.w); } }
      for (const b of this.bokeh) b.ph += s * 0.8;
      for (const p of this.fw) {
        p.life -= s;
        if (p.flash) continue;
        p.px = p.x; p.py = p.y;
        p.vx *= Math.pow(0.35, s); p.vy = p.vy * Math.pow(0.35, s) + 38 * s * this.sc;
        p.x += p.vx * s; p.y += p.vy * s;
      }
      this.fw = this.fw.filter((p) => p.life > 0);
      this.fwTimer -= s;
      if (this.fwTimer <= 0) { this.fwTimer = rand(2.5, 5); this.firework(rand(0.1, 0.9) * this.w, rand(0.12, 0.4) * this.h, false); }
    }
    drawTassel(g, x, y, sway, t, i) {
      g.fillStyle = '#e8b24a';
      g.beginPath(); g.arc(x, y + 2, 2.2, 0, TAU); g.fill();
      g.lineWidth = 0.9;
      for (let k = 0; k < 9; k++) {
        const dx = (k - 4) * 0.8;
        const wv = Math.sin(t / 500 + k * 0.6 + i) * 1.4 - sway * 40;
        g.strokeStyle = k % 4 === 0 ? 'rgba(240,190,90,0.9)' : 'rgba(200,20,35,0.9)';
        g.beginPath(); g.moveTo(x + dx * 0.4, y + 4); g.quadraticCurveTo(x + dx + wv * 0.5, y + 14, x + dx + wv, y + 24); g.stroke();
      }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (const b of this.bokeh) {
        g.globalAlpha = b.a * (0.75 + 0.25 * Math.sin(b.ph));
        g.drawImage((b.k ? this.bokehImg : this.bokehImg2).cv, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      g.globalAlpha = 1;
      for (const k of this.skies) {
        const sx = k.x + Math.sin(k.ph) * 6, sz = (0.5 + k.z * 0.7) * this.sc;
        const fl = 0.85 + 0.15 * Math.sin(t / 120 + k.ph * 7);
        glow(g, sx, k.y + 26 * sz, 30 * sz, '255,150,60', 0.28 * k.z * fl);
        g.globalAlpha = 0.45 + k.z * 0.55;
        g.drawImage(this.sky.cv, sx - 14 * sz, k.y, 28 * sz, 36 * sz);
        g.globalAlpha = 1;
      }
      // 煙火（帶尾跡）
      g.lineCap = 'round';
      for (const p of this.fw) {
        const k = p.life / p.max;
        if (p.flash) { glow(g, p.x, p.y, p.r, '255,240,210', 0.5 * k); continue; }
        const tw = k < 0.35 ? 0.5 + 0.5 * Math.sin(t / 40 + p.tw) : 1;
        g.strokeStyle = `rgba(${k > 0.75 ? '255,250,230' : p.col},${Math.min(1, k * 1.5) * tw})`;
        g.lineWidth = 1.6 * this.sc;
        g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(p.x, p.y); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      // 宮燈串
      const ls = this.sc * 0.95;
      for (let si = 0; si < this.strings.length; si++) {
        const st = this.strings[si];
        const y0 = st.y0 * h, y1 = st.y1 * h, sag = st.sag * h;
        const yAt = (x) => { const k = x / w; return y0 + (y1 - y0) * k + sag * 4 * k * (1 - k); };
        g.strokeStyle = 'rgba(20,5,8,0.95)'; g.lineWidth = 1.6;
        g.beginPath(); for (let x = 0; x <= w; x += 8) (x ? g.lineTo(x, yAt(x)) : g.moveTo(x, yAt(x))); g.stroke();
        for (let i = 0; i < st.n; i++) {
          const x = (i + 0.5) / st.n * w, y = yAt(x);
          if (x > B.x - 18 * ls && x < B.x + B.w + 18 * ls) continue; // 場地正後方不掛，避免干擾判讀
          const sway = Math.sin(t / 1100 + i * 1.3 + si) * 0.06 + beat * 0.05 * (i % 2 ? 1 : -1);
          const fl = 0.9 + 0.1 * Math.sin(t / 90 + i * 3.1);
          g.save(); g.translate(x, y); g.rotate(sway); g.scale(ls, ls);
          g.globalCompositeOperation = 'lighter';
          glow(g, 0, 40, 62, '255,100,40', (0.32 + beat * 0.2) * fl);
          glow(g, 0, 40, 26, '255,200,120', 0.25 * fl);
          g.globalCompositeOperation = 'source-over';
          g.drawImage(this.lantern.cv, -30, 0, 60, 78);
          this.drawTassel(g, 0, 72, sway, t, i);
          g.restore();
        }
      }
    }
    burst(d) {
      const n = Math.min(5, d.lines + (d.lines >= 4 ? 2 : 0) + (d.tspin ? 1 : 0));
      for (let i = 0; i < n; i++) this.firework(rand(0.1, 0.9) * this.w, rand(0.1, 0.4) * this.h, d.lines >= 4);
    }
  }

  // =========================================================
  // 竹林：晨霧、斜射陽光、三層竹子、飄落竹葉、光中浮塵
  // =========================================================
  function leafSprite(c1, c2) {
    const S = layer(30, 10);
    const g = S.g;
    const gr = g.createLinearGradient(0, 0, 30, 10);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 5); g.quadraticCurveTo(12, -1, 30, 5); g.quadraticCurveTo(12, 11, 0, 5); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 0.5;
    g.beginPath(); g.moveTo(1, 5); g.lineTo(28, 5); g.stroke();
    return S;
  }
  class Bamboo {
    constructor(low) { this.low = low; this.wind = 0; this.extra = []; this.bloomScale = 0.6; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#d6e8cf'], [0.35, '#9cc39a'], [0.7, '#4f7d55'], [1, '#1d3523']]);
      g.fillRect(0, 0, w, h);
      glow(g, w * 0.15, -h * 0.05, w * 0.9, '255,250,220', 0.5);
      const stalk = (x, wd, top, color, node, lean) => {
        g.fillStyle = color;
        g.save(); g.translate(x, h); g.rotate(lean);
        g.fillRect(-wd / 2, -h - 20, wd, h + 20);
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(-wd / 2, -h - 20, wd * 0.25, h + 20);
        for (let y = -rand(30, 80); y > -h - 20; y -= rand(50, 90) * sc) {
          g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(-wd / 2 - 1, y, wd + 2, Math.max(1.5, wd * 0.12));
          g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-wd / 2, y + Math.max(1.5, wd * 0.12), wd, 1);
        }
        g.restore();
        // 葉叢
        for (let k = 0; k < 3; k++) {
          const ly = top + rand(0, h * 0.4);
          for (let q = 0; q < 6; q++) {
            g.save(); g.translate(x + Math.sin(lean) * (h - ly), ly); g.rotate(rand(-0.6, 0.6) + (Math.random() < 0.5 ? Math.PI : 0));
            g.fillStyle = color;
            g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(10 * sc, -3 * sc, 26 * sc, 0); g.quadraticCurveTo(10 * sc, 3 * sc, 0, 0); g.fill();
            g.restore();
          }
        }
      };
      for (let i = 0; i < 14; i++) stalk(rand(0, w), rand(4, 7) * sc, rand(0, h * 0.3), `rgba(120,160,120,${rand(0.25, 0.4)})`, true, rand(-0.04, 0.04));
      // 霧
      for (let i = 0; i < 4; i++) glow(g, rand(0, w), rand(0.5, 0.9) * h, w * 0.5, '230,240,225', 0.35);
      for (let i = 0; i < 9; i++) stalk(rand(0, w), rand(8, 12) * sc, rand(0, h * 0.2), `rgba(55,95,60,${rand(0.6, 0.8)})`, true, rand(-0.05, 0.05));
      for (let i = 0; i < 3; i++) glow(g, rand(0, w), rand(0.75, 1) * h, w * 0.6, '200,225,195', 0.3);
      // 光束
      const R = (this.ray = layer(80, 600));
      const rg = R.g.createLinearGradient(0, 0, 0, 600);
      rg.addColorStop(0, 'rgba(255,250,220,0.55)'); rg.addColorStop(1, 'rgba(255,250,220,0)');
      R.g.fillStyle = rg; R.g.beginPath(); R.g.moveTo(30, 0); R.g.lineTo(50, 0); R.g.lineTo(80, 600); R.g.lineTo(0, 600); R.g.fill();
      this.rays = [];
      for (let i = 0; i < 5; i++) this.rays.push({ x: rand(-0.1, 0.8), w: rand(0.6, 1.5), a: rand(0.1, 0.22), ph: rand(0, TAU) });
      // 近景竹（每幀繪製、會搖曳）
      this.near = [];
      for (let i = 0; i < 5; i++) this.near.push({ x: [0.03, 0.12, 0.88, 0.97, 0.5][i] * w + rand(-10, 10), wd: rand(14, 20) * sc, ph: rand(0, TAU), nodes: Array.from({ length: 14 }, () => rand(60, 95) * sc) });
      this.leafImg = leafSprite('#7fb36a', '#2f5e30');
      this.leaves = [];
      for (let i = 0; i < (this.low ? 10 : 22); i++) this.leaves.push(this.newLeaf(true));
      this.motes = [];
      for (let i = 0; i < (this.low ? 15 : 40); i++) this.motes.push({ x: rand(0, w), y: rand(0, h), v: rand(3, 10), ph: rand(0, TAU) });
    }
    newLeaf(anywhere, x, y) {
      return { x: x != null ? x : rand(-0.2, 1) * this.w, y: y != null ? y : anywhere ? rand(0, this.h) : rand(-30, -10), vx: rand(10, 30), vy: rand(25, 50), rot: rand(0, TAU), vr: rand(-2, 2), flip: rand(0, TAU), vf: rand(2, 4), s: rand(0.6, 1.1) * this.sc };
    }
    update(dt) {
      const s = dt / 1000;
      this.wind *= Math.pow(0.3, s);
      const upd = (p) => { p.x += (p.vx + this.wind) * s; p.y += p.vy * s; p.rot += p.vr * s; p.flip += p.vf * s; };
      for (const p of this.leaves) { upd(p); if (p.y > this.h + 20 || p.x > this.w + 30) Object.assign(p, this.newLeaf(false)); }
      for (const p of this.extra) { upd(p); p.vy += 40 * s; }
      this.extra = this.extra.filter((p) => p.y < this.h + 20 && p.x < this.w + 40);
      for (const m of this.motes) { m.y -= m.v * s; m.ph += s; if (m.y < -5) { m.y = this.h + 5; m.x = rand(0, this.w); } }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (const r of this.rays) {
        g.save();
        g.globalAlpha = r.a * (0.75 + 0.25 * Math.sin(t / 2000 + r.ph));
        g.translate(r.x * w, -20); g.rotate(-0.35);
        g.drawImage(this.ray.cv, -40 * r.w, 0, 80 * r.w, h * 1.3);
        g.restore();
      }
      g.globalAlpha = 1;
      if (!this.dot) this.dot = softDot('255,245,200');
      for (const m of this.motes) {
        const r = 4 * this.sc * (1 + 0.3 * Math.sin(m.ph * 3));
        g.globalAlpha = 0.35 + 0.3 * Math.sin(m.ph * 2);
        g.drawImage(this.dot.cv, m.x + Math.sin(m.ph) * 6 - r, m.y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      // 近景竹
      for (const n of this.near) {
        const sway = Math.sin(t / 1600 + n.ph) * 0.018 + this.wind * 0.00015;
        g.save(); g.translate(n.x, h + 10); g.rotate(sway);
        const gr = g.createLinearGradient(-n.wd / 2, 0, n.wd / 2, 0);
        gr.addColorStop(0, '#15301a'); gr.addColorStop(0.35, '#5c8f52'); gr.addColorStop(0.6, '#3a6a3a'); gr.addColorStop(1, '#10240f');
        g.fillStyle = gr;
        g.fillRect(-n.wd / 2, -h - 40, n.wd, h + 40);
        let y = -20;
        for (const step of n.nodes) {
          y -= step;
          if (y < -h - 40) break;
          g.fillStyle = 'rgba(10,25,10,0.6)'; g.fillRect(-n.wd / 2 - 1.5, y, n.wd + 3, 3);
          g.fillStyle = 'rgba(200,230,170,0.35)'; g.fillRect(-n.wd / 2, y + 3, n.wd, 1.2);
        }
        g.restore();
      }
      const img = this.leafImg.cv;
      const drawLeaf = (p) => {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(p.s, p.s * Math.cos(p.flip));
        g.drawImage(img, -15, -5, 30, 10); g.restore();
      };
      for (const p of this.leaves) drawLeaf(p);
      for (const p of this.extra) drawLeaf(p);
    }
    burst(d, B) {
      this.wind = Math.min(500, this.wind + 70 * d.lines + (d.lines >= 4 ? 150 : 0));
      const n = Math.min(this.low ? 10 : 30, d.lines * (this.low ? 3 : 8));
      for (let i = 0; i < n; i++) {
        const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18;
        const p = this.newLeaf(false, B.x + rand(0, B.w), B.y + (row + 0.5) * B.c);
        p.vx = rand(60, 220); p.vy = rand(-90, 10);
        this.extra.push(p);
      }
    }
  }

  // =========================================================
  // 敦煌：鳴沙山的沙丘稜線、月牙泉與樓閣、駝隊剪影、飛天彩帶、風沙
  // =========================================================
  class Dunhuang {
    constructor(low) { this.low = low; this.wind = 0; this.sand = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#1d1a46'], [0.3, '#5b3a6e'], [0.5, '#c4605a'], [0.6, '#f2a35e'], [0.66, '#ffd18a'], [1, '#8a4a2a']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,240,220,${rand(0.15, 0.5)})`; g.fillRect(rand(0, w), rand(0, h * 0.3), 1, 1); }
      this.sun = { x: w * 0.25, y: h * 0.635, r: 30 * sc };
      glow(g, this.sun.x, this.sun.y, w, '255,170,90', 0.4);
      glow(g, this.sun.x, this.sun.y, this.sun.r * 3, '255,230,170', 0.6);
      g.fillStyle = '#fff0c8'; g.beginPath(); g.arc(this.sun.x, this.sun.y, this.sun.r, 0, TAU); g.fill();
      // 沙丘：亮面 / 暗面以尖銳稜線分開
      const dune = (base, amp, freq, lit, dark, rim) => {
        // 沙丘：少數幾道銳利的沙脊（1-|sin| 在稜線處形成尖角）
        const p1 = rand(0, TAU), p2 = rand(0, TAU), pts = [];
        for (let x = -10; x <= w + 10; x += 4) {
          const v = 0.7 * Math.pow(1 - Math.abs(Math.sin(x * freq + p1)), 1.4) + 0.3 * Math.pow(1 - Math.abs(Math.sin(x * freq * 2.3 + p2)), 1.4);
          pts.push([x, base - amp * v]);
        }
        fillPts(g, pts, h, dark);
        // 向光面：每段「谷→峰」的上坡（面向左邊的夕陽）畫成一整塊平滑的亮面
        g.save(); g.beginPath(); g.moveTo(pts[0][0], h); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(w + 10, h); g.clip();
        let v = 0;
        for (let i = 1; i < pts.length - 1; i++) {
          const peak = pts[i][1] < pts[i - 1][1] && pts[i][1] <= pts[i + 1][1];
          const valley = pts[i][1] > pts[i - 1][1] && pts[i][1] >= pts[i + 1][1];
          if (valley) v = i;
          if (peak && i > v) {
            const [px, py] = pts[i], [vx] = pts[v];
            const gr = g.createLinearGradient(vx, py, px, py);
            gr.addColorStop(0, dark); gr.addColorStop(1, lit);
            g.fillStyle = gr;
            g.beginPath(); g.moveTo(pts[v][0], pts[v][1]);
            for (let k = v + 1; k <= i; k++) g.lineTo(pts[k][0], pts[k][1]);
            g.quadraticCurveTo(px + (px - vx) * 0.15, py + (h - py) * 0.5, px + (px - vx) * 0.1, h);
            g.lineTo(vx - 20 * sc, h); g.closePath(); g.fill();
          }
        }
        g.restore();
        g.strokeStyle = rim; g.lineWidth = 1.2;
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        return pts;
      };
      dune(h * 0.67, h * 0.06, 0.01, 'rgba(240,170,110,0.9)', 'rgba(170,90,80,0.95)', 'rgba(255,220,170,0.6)');
      this.ridge = dune(h * 0.74, h * 0.08, 0.008, 'rgba(250,180,110,1)', 'rgba(150,72,60,1)', 'rgba(255,230,180,0.8)');
      // 月牙泉與樓閣
      const lx = w * 0.62, ly = h * 0.8;
      g.save(); g.translate(lx, ly);
      const lg = g.createLinearGradient(0, -12 * sc, 0, 12 * sc);
      lg.addColorStop(0, '#5ac0c8'); lg.addColorStop(1, '#2a6c8a');
      g.fillStyle = lg;
      g.beginPath(); g.ellipse(0, 0, 70 * sc, 14 * sc, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(150,72,60,1)'; g.beginPath(); g.ellipse(14 * sc, -5 * sc, 64 * sc, 11 * sc, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,220,160,0.45)'; g.fillRect(-60 * sc, 3 * sc, 40 * sc, 1.5);
      g.restore();
      g.fillStyle = '#3e6a3a'; for (let i = 0; i < 18; i++) { g.beginPath(); g.ellipse(lx - 70 * sc + i * 8 * sc, ly + 10 * sc, 5 * sc, 2.5 * sc, 0, 0, TAU); g.fill(); }
      const px = lx + 30 * sc, py = ly - 4 * sc;
      g.fillStyle = '#4a2018'; g.fillRect(px - 14 * sc, py - 22 * sc, 28 * sc, 22 * sc);
      g.fillStyle = '#ffcc80'; for (let k = 0; k < 3; k++) g.fillRect(px - 10 * sc + k * 8 * sc, py - 16 * sc, 4 * sc, 8 * sc);
      for (const [yy, ww] of [[-22, 46], [-38, 34]]) {
        g.fillStyle = '#2a120e';
        g.beginPath(); g.moveTo(px - ww / 2 * sc, py + yy * sc); g.quadraticCurveTo(px - ww * 0.3 * sc, py + (yy - 3) * sc, px - ww * 0.18 * sc, py + (yy - 10) * sc); g.lineTo(px + ww * 0.18 * sc, py + (yy - 10) * sc); g.quadraticCurveTo(px + ww * 0.3 * sc, py + (yy - 3) * sc, px + ww / 2 * sc, py + yy * sc); g.fill();
      }
      g.fillStyle = '#4a2018'; g.fillRect(px - 9 * sc, py - 38 * sc, 18 * sc, 6 * sc);
      // 近景沙丘
      dune(h * 0.9, h * 0.07, 0.012, 'rgba(255,190,120,1)', 'rgba(130,60,50,1)', 'rgba(255,235,190,0.9)');
      // 沙紋
      g.strokeStyle = 'rgba(120,50,40,0.25)'; g.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const y = h * rand(0.92, 1), x = rand(0, w); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20 * sc, y - 3 * sc, x + 40 * sc, y); g.stroke(); }
      this.caravan = { x: rand(0, w), v: 8 * sc };
      // 飛天：兩位，帶著長長的彩帶
      this.apsaras = [{ x: 0.1, y: 0.06, dir: 1, ph: 0 }, { x: 0.9, y: 0.12, dir: -1, ph: 2 }];
      for (let i = 0; i < (this.low ? 30 : 70); i++) this.sand.push({ x: rand(0, w), y: h * rand(0.6, 1), v: rand(30, 70) * sc, a: rand(0.2, 0.6) });
    }
    update(dt) {
      const s = dt / 1000;
      this.wind *= Math.pow(0.3, s);
      this.caravan.x += this.caravan.v * s; if (this.caravan.x > this.w + 120 * this.sc) this.caravan.x = -120 * this.sc;
      for (const p of this.sand) { p.x += (p.v + this.wind) * s; p.y += Math.sin(p.x * 0.05) * 6 * s; if (p.x > this.w + 5) { p.x = -5; p.y = this.h * rand(0.6, 1); } }
    }
    ridgeY(x) { const pts = this.ridge; const i = Math.max(0, Math.min(pts.length - 1, Math.round((x + 10) / 4))); return pts[i][1]; }
    drawApsara(g, a, t) {
      const w = this.w, h = this.h, sc = this.sc;
      const x = a.x * w + Math.sin(t / 2400 + a.ph) * 14 * sc, y = a.y * h + Math.sin(t / 1700 + a.ph) * 8 * sc;
      g.save(); g.translate(x, y); g.scale(a.dir * sc * 1.1, sc * 1.1);
      // 飄帶（多條、波動）
      const cols = ['#3fb0a0', '#d8413a', '#f0c050', '#6a5cd0'];
      for (let r = 0; r < 4; r++) {
        g.strokeStyle = cols[r]; g.lineWidth = 3.2 - r * 0.4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-2, 2 + r * 2);
        for (let q = 1; q <= 18; q++) g.lineTo(-q * 6, 2 + r * 3 + Math.sin(t / 500 + q * 0.5 + r + a.ph) * (q * 0.9) + q * (r - 1.5) * 0.6);
        g.stroke();
      }
      // 身形：上身、頭、髮髻、長裙
      g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(8, -10, 4.5, 0, TAU); g.fill();
      g.fillStyle = '#1a1010'; g.beginPath(); g.arc(9, -14, 3, 0, TAU); g.fill();
      g.fillStyle = '#c03a30'; g.beginPath(); g.moveTo(4, -6); g.lineTo(12, -6); g.lineTo(8, 4); g.fill();
      g.fillStyle = '#2f8a80'; g.beginPath(); g.moveTo(6, 2); g.quadraticCurveTo(0, 10, -16, 12); g.quadraticCurveTo(-6, 4, 6, 2); g.fill();
      g.strokeStyle = '#f2c9a0'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, -5); g.quadraticCurveTo(18, -10, 20, -18); g.stroke();
      g.restore();
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      // 駝隊沿著沙丘稜線走
      g.fillStyle = '#3a1810';
      for (let i = 0; i < 4; i++) {
        const x = this.caravan.x - i * 26 * sc, y = this.ridgeY(x) - 1;
        const bob = Math.sin(t / 300 + i) * 1 * sc, s2 = sc * 0.9;
        g.save(); g.translate(x, y + bob); g.scale(s2, s2);
        g.beginPath(); g.ellipse(0, -14, 10, 5, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(-2, -19, 4, 4, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(8, -15); g.quadraticCurveTo(14, -18, 14, -26); g.lineTo(18, -26); g.lineTo(16, -23); g.lineTo(11, -14); g.fill();
        for (const lx2 of [-7, -4, 4, 7]) g.fillRect(lx2 + Math.sin(t / 200 + lx2) * 1, -10, 1.6, 10);
        if (i === 0) { g.fillRect(-2, -26, 3, 7); g.beginPath(); g.arc(-0.5, -27, 2, 0, TAU); g.fill(); }
        g.restore();
      }
      // 風沙
      for (const p of this.sand) { g.fillStyle = `rgba(255,220,170,${p.a})`; g.fillRect(p.x, p.y, 2 * sc, 0.8 * sc); }
      for (const a of this.apsaras) this.drawApsara(g, a, t);
      g.globalCompositeOperation = 'lighter';
      glow(g, this.sun.x, this.sun.y, this.sun.r * 2.5, '255,220,150', 0.15 + beat * 0.08);
      g.globalCompositeOperation = 'source-over';
    }
    burst(d) { this.wind = Math.min(400, this.wind + 60 * d.lines + (d.lines >= 4 ? 150 : 0)); }
  }

  // =========================================================
  // 螢火森林：彎月迷霧、四層古木樹冠、月光溪流、發光蘑菇叢、拖尾螢火蟲
  // =========================================================
  class Firefly {
    constructor(low) { this.low = low; this.flash = 0; this.swarm = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      // 深邃藍綠月夜天幕
      g.fillStyle = vgrad(g, h, [
        [0, '#020814'],
        [0.24, '#051727'],
        [0.52, '#082c36'],
        [0.78, '#051d21'],
        [1, '#020a0b'],
      ]);
      g.fillRect(0, 0, w, h);

      // 林間微星
      for (let i = 0; i < (this.low ? 22 : 55); i++) {
        const sx = rand(0, w), sy = rand(0, h * 0.42), sr = rand(0.5, 1.4) * sc;
        g.fillStyle = `rgba(205,245,255,${rand(0.18, 0.58)})`;
        g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
      }

      // 淡金彎月與月暈薄霧
      const mx = (this.mx = w * 0.72), my = (this.my = h * 0.14), mr = 22 * sc;
      glow(g, mx, my, w * 0.52, '140,225,240', 0.2);
      glow(g, mx, my, mr * 4.2, '220,250,235', 0.34);
      g.save();
      g.fillStyle = '#f2fae6';
      g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      g.fillStyle = '#051727';
      g.beginPath(); g.arc(mx + mr * 0.42, my - mr * 0.18, mr * 0.88, 0, TAU); g.fill();
      g.restore();

      // 遠山與薄霧山谷
      fillPts(g, ridgePts(w, h * 0.64, h * 0.11, 0.0055, false, 6), h, 'rgba(10,44,54,0.68)');
      glow(g, w * 0.5, h * 0.58, w * 0.65, '80,185,190', 0.16);

      // 繪製有機曲線古木（帶樹冠與垂蔓）
      const drawTree = (x, baseY, tw, lean, col, rimCol, canopyCol, moss) => {
        const topX = x + lean;
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x - tw * 0.85, baseY + 12);
        g.quadraticCurveTo(x - tw * 0.48 + lean * 0.25, baseY * 0.55, topX - tw * 0.32, -10);
        g.lineTo(topX + tw * 0.32, -10);
        g.quadraticCurveTo(x + tw * 0.45 + lean * 0.25, baseY * 0.55, x + tw * 0.95, baseY + 12);
        g.closePath();
        g.fill();

        // 月光樹幹側邊反光
        if (rimCol) {
          const dir = x < mx ? 1 : -1;
          g.strokeStyle = rimCol;
          g.lineWidth = Math.max(1, tw * 0.14);
          g.beginPath();
          g.moveTo(x + dir * tw * 0.42, baseY * 0.92);
          g.quadraticCurveTo(x + dir * tw * 0.34 + lean * 0.25, baseY * 0.5, topX + dir * tw * 0.26, h * 0.04);
          g.stroke();
        }

        // 伸展古枝與層次葉團
        for (let k = 0; k < 4; k++) {
          const tY = rand(0.08, 0.52) * baseY;
          const frac = 1 - tY / baseY;
          const bx = x + lean * frac;
          const dir = (k % 2 === 0 ? 1 : -1) * (Math.random() < 0.8 ? 1 : -1);
          const blen = tw * rand(2.4, 5.2);
          const ex = bx + dir * blen, ey = tY - rand(0.1, 0.55) * blen;
          g.strokeStyle = col;
          g.lineCap = 'round';
          g.lineWidth = Math.max(1.2, tw * rand(0.16, 0.32));
          g.beginPath();
          g.moveTo(bx, tY);
          g.quadraticCurveTo(bx + dir * blen * 0.52, tY - blen * 0.12, ex, ey);
          g.stroke();

          if (canopyCol) {
            g.fillStyle = canopyCol;
            for (let c = 0; c < 4; c++) {
              const cx = bx + dir * blen * rand(0.45, 1.1), cy = ey + rand(-tw * 1.1, tw * 0.9);
              g.beginPath();
              g.ellipse(cx, cy, tw * rand(1.1, 2.3), tw * rand(0.55, 1.15), rand(-0.3, 0.3), 0, TAU);
              g.fill();
            }
          }
          // 垂吊螢光青苔藤蔓
          if (moss && Math.random() < 0.65) {
            const vx = bx + dir * blen * rand(0.45, 0.92);
            const vy = ey + tw * 0.4;
            const vlen = rand(22, 68) * sc;
            g.strokeStyle = 'rgba(70,190,170,0.28)';
            g.lineWidth = Math.max(0.8, 1.1 * sc);
            g.beginPath();
            g.moveTo(vx, vy);
            g.quadraticCurveTo(vx + rand(-8, 8) * sc, vy + vlen * 0.5, vx + rand(-5, 5) * sc, vy + vlen);
            g.stroke();
          }
        }
      };

      // 第 1 層：遠景薄霧林帶
      const farN = this.low ? 9 : 14;
      for (let i = 0; i < farN; i++) {
        drawTree((i + rand(0.1, 0.9)) / farN * w, h * 0.88, rand(7, 13) * sc, rand(-14, 14) * sc, 'rgba(13,48,58,0.62)', null, 'rgba(14,56,66,0.42)', false);
      }
      for (let i = 0; i < 5; i++) glow(g, (i + 0.5) * w / 5, h * rand(0.56, 0.78), w * 0.36, '85,180,185', 0.17);

      // 第 2 層：中景古木群
      const midN = this.low ? 6 : 9;
      for (let i = 0; i < midN; i++) {
        const x = (i + rand(0.15, 0.85)) / midN * w;
        if (Math.abs(x - w * 0.5) < w * 0.14) continue; // 中央略留透氣月谷
        drawTree(x, h * 0.92, rand(13, 21) * sc, rand(-22, 22) * sc, 'rgba(7,27,34,0.88)', 'rgba(110,210,215,0.16)', 'rgba(8,33,40,0.72)', true);
      }
      for (let i = 0; i < 4; i++) glow(g, rand(0.08, 0.92) * w, h * rand(0.68, 0.86), w * 0.38, '60,165,165', 0.16);

      // 第 3 層：前景左右巨木框景（寬螢幕與手機皆穩健構圖）
      drawTree(w * 0.04, h, 34 * sc, 24 * sc, '#030d10', 'rgba(120,235,220,0.22)', 'rgba(3,14,17,0.9)', true);
      drawTree(w * 0.14, h * 0.98, 22 * sc, 12 * sc, '#041216', 'rgba(110,220,210,0.18)', 'rgba(4,18,22,0.82)', true);
      drawTree(w * 0.96, h, 36 * sc, -26 * sc, '#030d10', 'rgba(135,245,230,0.24)', 'rgba(3,14,17,0.9)', true);
      drawTree(w * 0.86, h * 0.98, 23 * sc, -14 * sc, '#041216', 'rgba(120,230,220,0.18)', 'rgba(4,18,22,0.82)', true);

      // 上方樹冠剪影拱門
      g.fillStyle = '#020b0e';
      for (let i = 0; i < 12; i++) {
        const cx = (i / 11) * w;
        const distC = Math.abs(cx - w * 0.5) / (w * 0.5);
        const ry = (16 + distC * 42) * sc;
        g.beginPath(); g.ellipse(cx, -4, w * 0.13, ry, 0, 0, TAU); g.fill();
      }

      // 蜿蜒月光森林溪流（中央倒映月光）
      const streamY = (this.streamY = h * 0.81);
      const sg = g.createLinearGradient(0, streamY, 0, h);
      sg.addColorStop(0, '#0a333f');
      sg.addColorStop(0.45, '#0e4956');
      sg.addColorStop(1, '#041920');
      g.fillStyle = sg;
      g.beginPath();
      g.moveTo(w * 0.36, streamY);
      g.bezierCurveTo(w * 0.45, h * 0.87, w * 0.32, h * 0.93, w * 0.24, h);
      g.lineTo(w * 0.78, h);
      g.bezierCurveTo(w * 0.68, h * 0.92, w * 0.58, h * 0.86, w * 0.64, streamY);
      g.closePath();
      g.fill();
      glow(g, w * 0.52, h * 0.9, w * 0.28, '140,245,240', 0.24);

      // 兩側苔蘚林岸與羊齒剪影
      const bank = (left) => {
        const bg = g.createLinearGradient(0, h * 0.78, 0, h);
        bg.addColorStop(0, '#072222');
        bg.addColorStop(0.5, '#041415');
        bg.addColorStop(1, '#020909');
        g.fillStyle = bg;
        g.beginPath();
        if (left) {
          g.moveTo(0, h); g.lineTo(0, h * 0.81);
          g.bezierCurveTo(w * 0.16, h * 0.78, w * 0.3, h * 0.82, w * 0.41, h * 0.85);
          g.bezierCurveTo(w * 0.35, h * 0.92, w * 0.28, h * 0.96, w * 0.26, h);
        } else {
          g.moveTo(w, h); g.lineTo(w, h * 0.8);
          g.bezierCurveTo(w * 0.84, h * 0.78, w * 0.7, h * 0.82, w * 0.59, h * 0.85);
          g.bezierCurveTo(w * 0.66, h * 0.92, w * 0.74, h * 0.96, w * 0.76, h);
        }
        g.closePath(); g.fill();
      };
      bank(true); bank(false);

      // 苔蘚林岸發光蘑菇叢（多尺寸、傘蓋光點、彎曲菌柄）
      this.mush = [];
      const addMushCluster = (cx, cy, count, col) => {
        for (let k = 0; k < count; k++) {
          const x = cx + rand(-22, 22) * sc;
          const y = cy + rand(-6, 10) * sc;
          const r = rand(4.5, 11.5) * sc * (k === 0 ? 1.25 : 0.85);
          const stemH = r * rand(1.15, 1.8);
          const bend = rand(-r * 0.45, r * 0.45);
          this.mush.push({ x: x + bend * 0.5, y: y - stemH, r, ph: rand(0, TAU), col });
          // 菌柄
          g.strokeStyle = 'rgba(205,245,235,0.68)';
          g.lineWidth = Math.max(1.2, r * 0.26);
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + bend * 0.2, y - stemH * 0.55, x + bend * 0.5, y - stemH);
          g.stroke();
          // 傘蓋
          const capX = x + bend * 0.5, capY = y - stemH;
          const mg = g.createRadialGradient(capX - r * 0.2, capY - r * 0.35, 0, capX, capY, r * 1.1);
          mg.addColorStop(0, 'rgba(245,255,250,0.98)');
          mg.addColorStop(0.55, `rgba(${col},0.92)`);
          mg.addColorStop(1, `rgba(${col},0.55)`);
          g.fillStyle = mg;
          g.beginPath();
          g.ellipse(capX, capY, r * 1.05, r * 0.58, bend * 0.03, Math.PI, 0);
          g.quadraticCurveTo(capX, capY + r * 0.24, capX - r * 1.05, capY);
          g.fill();
          // 傘蓋斑點
          g.fillStyle = 'rgba(255,255,255,0.75)';
          for (let s = 0; s < 3; s++) {
            g.beginPath();
            g.arc(capX + rand(-0.55, 0.55) * r, capY - rand(0.15, 0.42) * r, Math.max(0.7, r * 0.11), 0, TAU);
            g.fill();
          }
        }
      };
      addMushCluster(w * 0.09, h * 0.89, 4, '80,255,220');
      addMushCluster(w * 0.22, h * 0.87, 3, '175,255,120');
      addMushCluster(w * 0.31, h * 0.94, 3, '165,135,255');
      addMushCluster(w * 0.72, h * 0.93, 3, '90,255,225');
      addMushCluster(w * 0.82, h * 0.87, 4, '180,140,255');
      addMushCluster(w * 0.92, h * 0.9, 3, '185,255,125');

      // 月光斜射光束貼圖
      this.beam = layer(96, 520);
      const bg = this.beam.g.createLinearGradient(0, 0, 0, 520);
      bg.addColorStop(0, 'rgba(185,245,245,0.34)');
      bg.addColorStop(0.6, 'rgba(110,225,220,0.12)');
      bg.addColorStop(1, 'rgba(80,210,200,0)');
      this.beam.g.fillStyle = bg;
      this.beam.g.beginPath();
      this.beam.g.moveTo(34, 0); this.beam.g.lineTo(62, 0); this.beam.g.lineTo(96, 520); this.beam.g.lineTo(0, 520);
      this.beam.g.fill();

      this.glowImg = bokehSprite('215,255,120');
      this.cyanGlow = bokehSprite('95,255,225');
      this.flies = [];
      for (let i = 0; i < (this.low ? 22 : 52); i++) {
        this.flies.push({
          bx: rand(0.04, 0.96) * w,
          by: rand(0.18, 0.92) * h,
          ph: rand(0, TAU),
          sp: rand(0.32, 0.78),
          blink: rand(0, TAU),
          bsp: rand(1.4, 2.8),
          r: rand(2.6, 5.8) * sc,
          ax: rand(18, 62) * sc,
          ay: rand(10, 34) * sc,
          cyan: Math.random() < 0.28,
          trail: [],
        });
      }
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.22, s);
      for (const f of this.flies) {
        f.ph += s * f.sp;
        f.blink += s * f.bsp;
        const x = f.bx + Math.sin(f.ph) * f.ax;
        const y = f.by + Math.sin(f.ph * 1.65 + 0.7) * f.ay;
        f.x = x; f.y = y;
        if (!this.low) {
          f.trail.push([x, y]);
          if (f.trail.length > 6) f.trail.shift();
        }
      }
      for (const p of this.swarm) {
        p.x += p.vx * s; p.y += p.vy * s;
        p.vx *= Math.pow(0.5, s);
        p.vy -= 14 * s;
        p.life -= s;
      }
      this.swarm = this.swarm.filter((p) => p.life > 0);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);

      g.globalCompositeOperation = 'lighter';
      // 穿透古木林冠的斜射月光束
      for (let i = 0; i < 4; i++) {
        g.save();
        g.globalAlpha = 0.085 + 0.04 * Math.sin(t / 2400 + i * 1.4) + beat * 0.035 + this.flash * 0.05;
        g.translate(w * (0.28 + i * 0.16), -12);
        g.rotate(0.24 - i * 0.04);
        g.drawImage(this.beam.cv, -56 * sc, 0, 112 * sc, h * 1.05);
        g.restore();
      }
      g.globalAlpha = 1;

      // 溪流水面動態月光漣漪
      for (let i = 0; i < 9; i++) {
        const fy = this.streamY + (i + 0.5) * (h - this.streamY) / 9;
        const spread = 1 + (i / 9) * 1.25;
        const fx = w * 0.5 + Math.sin(t / 1300 + i * 1.7) * 26 * sc * spread;
        const rw = (22 + i * 7) * sc * (0.85 + 0.25 * Math.sin(t / 900 + i));
        g.fillStyle = `rgba(165,248,242,${0.09 + 0.07 * Math.sin(t / 700 + i * 2) + beat * 0.04})`;
        g.beginPath(); g.ellipse(fx, fy, rw, 1.5 * sc, 0, 0, TAU); g.fill();
      }

      // 蘑菇脈動光暈
      for (const m of this.mush) {
        const p = 0.24 + 0.12 * Math.sin(t / 720 + m.ph) + beat * 0.08 + this.flash * 0.26;
        glow(g, m.x, m.y, m.r * (3.8 + beat * 1.4), m.col, p);
      }

      // 螢火蟲拖尾與柔光核心（含溪面微弱倒影）
      const goldImg = this.glowImg.cv, cyanImg = this.cyanGlow.cv;
      for (const f of this.flies) {
        const x = f.x != null ? f.x : f.bx, y = f.y != null ? f.y : f.by;
        const pulse = Math.pow(Math.max(0, Math.sin(f.blink) * 0.5 + 0.5), 1.6);
        const a = Math.min(1, pulse * (0.68 + this.flash * 0.55));
        if (a < 0.04) continue;
        // 淡出光軌
        if (f.trail.length > 2) {
          g.strokeStyle = f.cyan ? `rgba(110,255,230,${a * 0.28})` : `rgba(220,255,130,${a * 0.3})`;
          g.lineWidth = Math.max(1, f.r * 0.26);
          g.beginPath();
          for (let i = 0; i < f.trail.length; i++) {
            const [tx, ty] = f.trail[i];
            if (i === 0) g.moveTo(tx, ty); else g.lineTo(tx, ty);
          }
          g.stroke();
        }
        const r = f.r * (2.6 + beat * 0.9);
        g.globalAlpha = a;
        g.drawImage(f.cyan ? cyanImg : goldImg, x - r, y - r, r * 2, r * 2);
        g.fillStyle = '#fbffe0';
        g.beginPath(); g.arc(x, y, Math.max(1.1, f.r * 0.28), 0, TAU); g.fill();
        // 若位於溪流上方，投射淡淡倒影
        if (y > h * 0.55 && y < this.streamY && x > w * 0.25 && x < w * 0.75) {
          const ry = this.streamY + (this.streamY - y) * 0.45;
          if (ry < h) {
            g.globalAlpha = a * 0.22;
            g.drawImage(f.cyan ? cyanImg : goldImg, x - r * 0.8, ry - r * 0.35, r * 1.6, r * 0.7);
          }
        }
      }
      for (const p of this.swarm) {
        const r = p.r * 2.8;
        g.globalAlpha = Math.min(1, p.life * 0.85);
        g.drawImage(p.cyan ? cyanImg : goldImg, p.x - r, p.y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    burst(d, B) {
      this.flash = Math.min(1.6, this.flash + 0.28 * d.lines);
      const n = Math.min(this.low ? 14 : 44, d.lines * (this.low ? 4 : 11));
      for (let i = 0; i < n; i++) {
        const side = Math.random() < 0.5 ? B.x - 6 : B.x + B.w + 6;
        const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18;
        this.swarm.push({
          x: side,
          y: B.y + (row + 0.5) * B.c,
          vx: (side < B.cx ? -1 : 1) * rand(28, 105),
          vy: rand(-85, -18),
          life: rand(1.4, 2.5),
          r: rand(3, 6.2) * this.sc,
          cyan: Math.random() < 0.35,
        });
      }
    }
  }

  // =========================================================
  // 冰晶洞窟：極光天窗拱頂、冰凍飛瀑、六角透光水晶巨柱、鏡面冰湖與星芒碎冰
  // =========================================================
  class IceCave {
    constructor(low) { this.low = low; this.glowK = 0; this.motes = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      // 冰川深殿背景漸層
      g.fillStyle = vgrad(g, h, [
        [0, '#040e22'],
        [0.26, '#082246'],
        [0.58, '#0c3560'],
        [0.82, '#092444'],
        [1, '#030d1e'],
      ]);
      g.fillRect(0, 0, w, h);

      // 頂部冰穹天窗極光暈
      glow(g, w * 0.5, h * 0.04, w * 0.58, '105,235,255', 0.32);
      glow(g, w * 0.42, h * 0.14, w * 0.42, '145,115,255', 0.18);

      // 遠景洞窟冰拱與層次冰岩山壁
      const arch = (insetX, archY, col, rim) => {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h);
        g.lineTo(w - insetX, h);
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const ang = u * Math.PI;
          const px = w * 0.5 + Math.cos(ang) * (w * 0.5 - insetX) + Math.sin(i * 2.3) * 10 * sc;
          const py = h * 0.84 - Math.sin(ang) * (h * 0.84 - archY) + Math.cos(i * 3.1) * 8 * sc;
          g.lineTo(px, py);
        }
        g.lineTo(insetX, h); g.lineTo(0, h);
        g.closePath();
        g.fill();
        if (rim) {
          g.strokeStyle = rim;
          g.lineWidth = 1.6 * sc;
          g.beginPath();
          for (let i = 0; i <= 14; i++) {
            const u = i / 14;
            const ang = u * Math.PI;
            const px = w * 0.5 + Math.cos(ang) * (w * 0.5 - insetX) + Math.sin(i * 2.3) * 10 * sc;
            const py = h * 0.84 - Math.sin(ang) * (h * 0.84 - archY) + Math.cos(i * 3.1) * 8 * sc;
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.stroke();
        }
      };
      arch(w * 0.24, h * 0.13, 'rgba(9,32,62,0.52)', 'rgba(130,225,255,0.2)');
      arch(w * 0.13, h * 0.05, 'rgba(6,22,46,0.78)', 'rgba(165,240,255,0.34)');

      // 兩側冰岩壁立體切面
      const wall = (side) => {
        const x0 = side ? w : 0;
        g.beginPath();
        g.moveTo(x0, 0);
        for (let y = 0; y <= h; y += 14) {
          const d = (0.09 + 0.065 * Math.sin(y * 0.011 + side * 2.1) + 0.028 * Math.sin(y * 0.042)) * w;
          g.lineTo(side ? w - d : d, y);
        }
        g.lineTo(x0, h); g.closePath();
        const gr = g.createLinearGradient(x0, 0, side ? w * 0.78 : w * 0.22, 0);
        gr.addColorStop(0, '#041024');
        gr.addColorStop(0.65, '#0c2c52');
        gr.addColorStop(1, '#1d5685');
        g.fillStyle = gr; g.fill();
      };
      wall(0); wall(1);

      // 左側分層冰凍飛瀑（自洞頂冰崖自然垂瀉，帶透光冰簾紋理）
      const fx = w * 0.11, fw = Math.min(w * 0.095, 72 * sc);
      const fg = g.createLinearGradient(fx - fw, 0, fx + fw, 0);
      fg.addColorStop(0, 'rgba(120,225,255,0)');
      fg.addColorStop(0.32, 'rgba(175,240,255,0.34)');
      fg.addColorStop(0.55, 'rgba(230,252,255,0.62)');
      fg.addColorStop(1, 'rgba(120,225,255,0)');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(fx - fw * 0.45, 0);
      g.lineTo(fx + fw * 0.45, 0);
      g.quadraticCurveTo(fx + fw * 0.85, h * 0.32, fx + fw * 1.12, h * 0.84);
      g.lineTo(fx - fw * 1.12, h * 0.84);
      g.quadraticCurveTo(fx - fw * 0.85, h * 0.32, fx - fw * 0.45, 0);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(235,252,255,0.42)';
      g.lineWidth = Math.max(0.9, 1.1 * sc);
      for (let i = 0; i < 18; i++) {
        const u = rand(-0.75, 0.75);
        g.beginPath();
        g.moveTo(fx + u * fw * 0.42, 0);
        g.quadraticCurveTo(fx + u * fw * 0.85 + rand(-5, 5) * sc, h * 0.42, fx + u * fw * 1.04, h * 0.84);
        g.stroke();
      }
      glow(g, fx, h * 0.04, fw * 1.3, '160,240,255', 0.24);
      glow(g, fx, h * 0.83, fw * 1.8, '150,242,255', 0.3);

      // 鏡面冰湖（底部 0.83h~h）
      const lakeY = (this.lakeY = h * 0.835);
      const lg = g.createLinearGradient(0, lakeY, 0, h);
      lg.addColorStop(0, '#14446f');
      lg.addColorStop(0.35, '#0b2b4e');
      lg.addColorStop(1, '#041328');
      g.fillStyle = lg;
      g.fillRect(0, lakeY, w, h - lakeY);
      // 冰湖微裂紋與水平高光
      g.strokeStyle = 'rgba(180,242,255,0.22)';
      g.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const y = lakeY + rand(4, (h - lakeY) * 0.85);
        g.beginPath(); g.moveTo(rand(0, w * 0.4), y); g.lineTo(rand(w * 0.55, w), y + rand(-3, 3)); g.stroke();
      }

      // 六角多面透光水晶柱繪製器（含內部漸層、高光棱線、鏡湖倒影）
      this.glows = [];
      const crystal = (x, y, len, wd, ang, hue, reflect) => {
        const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
        const tip = [x + dx * len, y + dy * len];
        const sh = [x + dx * len * 0.76, y + dy * len * 0.76];
        const L1 = [x + nx * wd, y + ny * wd], R1 = [x - nx * wd, y - ny * wd];
        const L2 = [sh[0] + nx * wd * 0.88, sh[1] + ny * wd * 0.88];
        const R2 = [sh[0] - nx * wd * 0.88, sh[1] - ny * wd * 0.88];
        const M1 = [x + nx * wd * 0.14, y + ny * wd * 0.14];
        const M2 = [sh[0] + nx * wd * 0.12, sh[1] + ny * wd * 0.12];

        const drawFace = (pts, lTop, lBot, alpha) => {
          const gr = g.createLinearGradient(tip[0], tip[1], x, y);
          gr.addColorStop(0, `hsla(${hue},95%,${lTop}%,${alpha})`);
          gr.addColorStop(1, `hsla(${hue + 10},82%,${lBot}%,${alpha * 0.92})`);
          g.fillStyle = gr;
          g.beginPath();
          pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
          g.closePath();
          g.fill();
        };
        drawFace([L1, L2, M2, M1], 84, 52, 0.9);
        drawFace([M1, M2, R2, R1], 62, 30, 0.92);
        drawFace([L2, tip, M2], 94, 72, 0.95);
        drawFace([M2, tip, R2], 74, 48, 0.92);

        // 銳利晶體棱線高光
        g.strokeStyle = 'rgba(245,255,255,0.88)';
        g.lineWidth = Math.max(0.9, wd * 0.08);
        g.beginPath();
        g.moveTo(M1[0], M1[1]); g.lineTo(M2[0], M2[1]); g.lineTo(tip[0], tip[1]);
        g.moveTo(L2[0], L2[1]); g.lineTo(tip[0], tip[1]); g.lineTo(R2[0], R2[1]);
        g.stroke();

        // 冰湖微弱倒影
        if (reflect && y >= lakeY - 18 * sc) {
          const rgr = g.createLinearGradient(x, lakeY, x, Math.min(h, lakeY + len * 0.65));
          rgr.addColorStop(0, `hsla(${hue},95%,75%,0.22)`);
          rgr.addColorStop(1, `hsla(${hue},95%,60%,0)`);
          g.fillStyle = rgr;
          g.beginPath();
          g.moveTo(x - wd * 1.1, lakeY);
          g.lineTo(x + wd * 1.1, lakeY);
          g.lineTo(x + dx * len * 0.35 + wd * 0.4, Math.min(h, lakeY + len * 0.65));
          g.lineTo(x + dx * len * 0.35 - wd * 0.4, Math.min(h, lakeY + len * 0.65));
          g.closePath();
          g.fill();
        }
        this.glows.push([tip[0], tip[1], Math.max(10 * sc, wd * 3.2), hue, Math.random() < 0.45]);
      };

      const cluster = (cx, cy, up, n, size, hue, reflect) => {
        for (let k = 0; k < n; k++) {
          const frac = n > 1 ? k / (n - 1) - 0.5 : 0;
          const ang = (up ? -Math.PI / 2 : Math.PI / 2) + frac * 1.15 + rand(-0.16, 0.16);
          const len = (1 - Math.abs(frac) * 0.65) * rand(0.7, 1.05) * size;
          const wd = len * rand(0.11, 0.17);
          crystal(cx + frac * size * 0.48, cy + Math.abs(frac) * 10 * sc, len, wd, ang, hue + rand(-14, 14), reflect);
        }
      };

      // 兩側與前景透光水晶巨簇（青冰與紫晶交織）
      cluster(w * 0.11, h * 0.93, true, 8, 138 * sc, 192, true);
      cluster(w * 0.25, h * 0.96, true, 5, 82 * sc, 212, true);
      cluster(w * 0.89, h * 0.92, true, 8, 145 * sc, 266, true);
      cluster(w * 0.75, h * 0.96, true, 5, 86 * sc, 195, true);
      cluster(w * 0.5, h * 0.99, true, 5, 58 * sc, 182, true);
      cluster(w * 0.08, -4, false, 6, 92 * sc, 198, false);
      cluster(w * 0.92, -4, false, 6, 88 * sc, 272, false);

      // 洞頂透光冰柱群
      for (let x = 0; x < w; x += rand(11, 22) * sc) {
        const edgeBoost = 1 + Math.abs(x / w - 0.5) * 1.4;
        const len = rand(12, 42) * sc * edgeBoost;
        const ig = g.createLinearGradient(0, 0, 0, len);
        ig.addColorStop(0, 'rgba(215,246,255,0.92)');
        ig.addColorStop(0.65, 'rgba(130,215,250,0.42)');
        ig.addColorStop(1, 'rgba(180,240,255,0.05)');
        g.fillStyle = ig;
        g.beginPath(); g.moveTo(x - 4.2 * sc, 0); g.lineTo(x, len); g.lineTo(x + 4.2 * sc, 0); g.fill();
      }

      // 天窗極光光束貼圖
      this.rayCyan = layer(76, 520);
      const rc = this.rayCyan.g.createLinearGradient(0, 0, 0, 520);
      rc.addColorStop(0, 'rgba(170,248,255,0.52)');
      rc.addColorStop(0.55, 'rgba(95,215,255,0.16)');
      rc.addColorStop(1, 'rgba(95,215,255,0)');
      this.rayCyan.g.fillStyle = rc;
      this.rayCyan.g.beginPath();
      this.rayCyan.g.moveTo(26, 0); this.rayCyan.g.lineTo(50, 0); this.rayCyan.g.lineTo(76, 520); this.rayCyan.g.lineTo(0, 520);
      this.rayCyan.g.fill();

      this.rayViolet = layer(76, 520);
      const rv = this.rayViolet.g.createLinearGradient(0, 0, 0, 520);
      rv.addColorStop(0, 'rgba(205,165,255,0.44)');
      rv.addColorStop(0.55, 'rgba(145,120,255,0.14)');
      rv.addColorStop(1, 'rgba(145,120,255,0)');
      this.rayViolet.g.fillStyle = rv;
      this.rayViolet.g.beginPath();
      this.rayViolet.g.moveTo(26, 0); this.rayViolet.g.lineTo(50, 0); this.rayViolet.g.lineTo(76, 520); this.rayViolet.g.lineTo(0, 520);
      this.rayViolet.g.fill();

      this.glint = starSprite('185,245,255');
      this.motes = [];
      for (let i = 0; i < (this.low ? 24 : 58); i++) {
        this.motes.push({
          x: rand(0, w), y: rand(0, h),
          v: rand(5, 16) * sc,
          ph: rand(0, TAU),
          r: rand(0.9, 2.4) * sc,
          sparkle: Math.random() < 0.25,
        });
      }
    }
    update(dt) {
      const s = dt / 1000;
      this.glowK *= Math.pow(0.24, s);
      for (const m of this.motes) {
        m.y -= m.v * s * (1 + this.glowK * 2.2);
        m.ph += s * 2.1;
        m.x += Math.sin(m.ph) * 6 * s;
        if (m.y < -6) { m.y = this.h + 6; m.x = rand(0, this.w); }
      }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);

      g.globalCompositeOperation = 'lighter';
      // 傾瀉而下的極光冰窟光幕
      for (let i = 0; i < 5; i++) {
        g.save();
        g.globalAlpha = 0.13 + 0.06 * Math.sin(t / 1900 + i * 1.3) + beat * 0.045 + this.glowK * 0.07;
        g.translate(w * (0.28 + i * 0.11), -12);
        g.rotate(-0.18 + i * 0.09 + Math.sin(t / 3400 + i) * 0.03);
        const rayImg = i % 2 === 0 ? this.rayCyan.cv : this.rayViolet.cv;
        g.drawImage(rayImg, -46 * sc, 0, 92 * sc, h * 1.06);
        g.restore();
      }
      g.globalAlpha = 1;

      // 冰湖極光倒影帶
      glow(g, w * 0.5 + Math.sin(t / 2400) * w * 0.06, this.lakeY + (h - this.lakeY) * 0.4, w * 0.34, '115,235,255', 0.16 + beat * 0.06 + this.glowK * 0.12);

      // 水晶尖端內光與星芒折射
      const glintImg = this.glint.cv;
      for (const [x, y, r, hue, hasStar] of this.glows) {
        const k = 0.34 + 0.24 * Math.sin(t / 680 + x * 0.03) + beat * 0.16 + this.glowK * 0.45;
        const rr = r * (1.05 + this.glowK * 0.65);
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, `hsla(${hue},100%,84%,${0.58 * k})`);
        gr.addColorStop(0.5, `hsla(${hue},95%,68%,${0.18 * k})`);
        gr.addColorStop(1, `hsla(${hue},95%,60%,0)`);
        g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
        if (hasStar) {
          const sr = (8 + 5 * Math.sin(t / 520 + x) + beat * 6 + this.glowK * 9) * sc;
          g.globalAlpha = Math.min(1, 0.32 + 0.35 * Math.sin(t / 520 + x) + this.glowK * 0.45);
          g.drawImage(glintImg, x - sr, y - sr, sr * 2, sr * 2);
        }
      }
      g.globalAlpha = 1;

      // 飄浮鑽石冰塵
      for (const m of this.motes) {
        const a = 0.35 + 0.45 * Math.sin(m.ph * 2.8);
        if (m.sparkle) {
          const sr = m.r * 4.5;
          g.globalAlpha = a * 0.7;
          g.drawImage(glintImg, m.x - sr, m.y - sr, sr * 2, sr * 2);
        } else {
          g.fillStyle = `rgba(215,248,255,${a})`;
          g.beginPath(); g.arc(m.x, m.y, m.r, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    burst(d) { this.glowK = Math.min(1.6, this.glowK + 0.32 * d.lines + (d.lines >= 4 ? 0.55 : 0)); }
  }

  // =========================================================
  // 熔岩：雙峰噴發火山口、焚天灰燼雲海、柱狀玄武岩發光裂脈、岩漿瀑布與滾燙熔岩河
  // =========================================================
  class Lava {
    constructor(low) { this.low = low; this.erupt = 0; this.bombs = []; this.embers = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      // 煉獄赤黑天幕
      g.fillStyle = vgrad(g, h, [
        [0, '#070204'],
        [0.22, '#1c0607'],
        [0.46, '#4a1009'],
        [0.64, '#7d240d'],
        [0.74, '#360b07'],
        [1, '#090202'],
      ]);
      g.fillRect(0, 0, w, h);

      // 底部火光映照的層層火山灰燼雲海
      for (let i = 0; i < (this.low ? 8 : 13); i++) {
        puffCloud(
          g,
          (i / (this.low ? 7 : 12)) * w + rand(-30, 30) * sc,
          h * rand(0.05, 0.34),
          rand(155, 280) * sc,
          rand(28, 50) * sc,
          'rgba(52,24,24,0.92)',
          'rgba(128,38,20,0.95)',
          'rgba(255,130,45,0.28)',
          11
        );
      }

      // 遠景火山群峰剪影
      fillPts(g, ridgePts(w, h * 0.68, h * 0.14, 0.0065, true, 5), h, '#1a0605');
      glow(g, w * 0.5, h * 0.62, w * 0.55, '255,95,25', 0.28);

      // 副火山峰（左後）與主噴發火山口（中央偏右）
      const vx = (this.vx = w * 0.54), vt = (this.vt = h * 0.49), base = h * 0.76;
      const v2x = w * 0.25, v2t = h * 0.56;

      // 副峰
      g.fillStyle = '#150504';
      g.beginPath();
      g.moveTo(v2x - w * 0.36, base);
      g.quadraticCurveTo(v2x - w * 0.14, base - (base - v2t) * 0.45, v2x - w * 0.035, v2t);
      g.lineTo(v2x + w * 0.035, v2t + 4 * sc);
      g.quadraticCurveTo(v2x + w * 0.14, base - (base - v2t) * 0.45, v2x + w * 0.34, base);
      g.closePath();
      g.fill();

      // 主火山（鋸齒山脊與灼熱火山口邊緣）
      const vGrad = g.createLinearGradient(vx, vt, vx, base);
      vGrad.addColorStop(0, '#2a0b07');
      vGrad.addColorStop(0.5, '#190605');
      vGrad.addColorStop(1, '#100403');
      g.fillStyle = vGrad;
      g.beginPath();
      g.moveTo(vx - w * 0.52, base);
      g.quadraticCurveTo(vx - w * 0.2, base - (base - vt) * 0.42, vx - w * 0.075, vt);
      g.lineTo(vx - w * 0.03, vt + 8 * sc);
      g.lineTo(vx + w * 0.03, vt + 6 * sc);
      g.lineTo(vx + w * 0.075, vt - 2 * sc);
      g.quadraticCurveTo(vx + w * 0.2, base - (base - vt) * 0.42, vx + w * 0.52, base);
      g.closePath();
      g.fill();

      // 山坡分叉熔岩流（發光金橘核心 + 外暈）
      g.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        let x = vx + rand(-0.06, 0.06) * w, y = vt + 4 * sc;
        const pts = [[x, y]];
        while (y < base) {
          x += rand(-8, 8) * sc + (x - vx) * 0.065;
          y += rand(7, 14) * sc;
          pts.push([x, y]);
        }
        g.strokeStyle = 'rgba(255,95,20,0.55)';
        g.lineWidth = rand(3.5, 6.2) * sc;
        g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
        g.strokeStyle = 'rgba(255,220,115,0.92)';
        g.lineWidth = rand(1.1, 2.2) * sc;
        g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
      }
      glow(g, vx, vt, w * 0.32, '255,115,30', 0.52);

      // 兩側柱狀玄武岩懸崖與發光脈絡（存下脈絡座標供節拍脈動）
      this.veins = [];
      this.falls = [];
      const cliff = (side) => {
        const xEdge = side ? w : 0;
        const dir = side ? -1 : 1;
        // 階梯狀玄武岩柱
        const cols = 6;
        for (let i = 0; i < cols; i++) {
          const cw = (0.042 + rand(-0.006, 0.008)) * w;
          const x = side ? w - (i + 1) * cw * 0.85 : i * cw * 0.85;
          const topY = h * (0.48 + i * 0.058 + rand(-0.02, 0.02));
          const cGrad = g.createLinearGradient(x, topY, x + cw, h);
          cGrad.addColorStop(0, '#1e0907');
          cGrad.addColorStop(0.55, '#120504');
          cGrad.addColorStop(1, '#090202');
          g.fillStyle = cGrad;
          g.fillRect(x, topY, cw + 2, h - topY);
          // 面對熔岩河那一側的紅橘邊光
          g.fillStyle = 'rgba(255,105,30,0.22)';
          g.fillRect(side ? x : x + cw - 2.5 * sc, topY, 2.5 * sc, h - topY);
        }
        // 懸崖岩漿瀑布位置
        const fx = side ? w * 0.87 : w * 0.13;
        const fy = h * 0.67;
        this.falls.push({ x: fx, y: fy, w: rand(6, 10) * sc });

        // 發光裂縫脈絡
        for (let k = 0; k < 6; k++) {
          let x = xEdge + dir * rand(0.015, 0.16) * w, y = h * rand(0.56, 0.9);
          const pts = [[x, y]];
          for (let q = 0; q < 6; q++) {
            x += rand(-13, 13) * sc;
            y += rand(-10, 12) * sc;
            pts.push([x, y]);
          }
          this.veins.push(pts);
          g.strokeStyle = 'rgba(255,105,22,0.72)';
          g.lineWidth = 1.4 * sc;
          g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
        }
      };
      cliff(0); cliff(1);

      // 滾燙熔岩河流動貼圖（無縫拼接）
      this.riverY = h * 0.8;
      this.riverH = h * 0.13;
      this.flowImg = layer(256, 80);
      const fg = this.flowImg.g;
      fg.fillStyle = '#e8480a';
      fg.fillRect(0, 0, 256, 80);
      for (let i = 0; i < 110; i++) {
        const x = rand(0, 256), y = rand(0, 80), rx = rand(8, 28), ry = rand(3, 10);
        const bright = Math.random() < 0.56;
        const gr = fg.createRadialGradient(x, y, 0, x, y, rx);
        gr.addColorStop(0, bright ? 'rgba(255,242,145,0.95)' : 'rgba(65,12,6,0.88)');
        gr.addColorStop(0.6, bright ? 'rgba(255,155,35,0.45)' : 'rgba(35,6,4,0.45)');
        gr.addColorStop(1, bright ? 'rgba(255,120,20,0)' : 'rgba(25,4,2,0)');
        fg.fillStyle = gr;
        for (const dx of [-256, 0, 256]) {
          fg.save(); fg.translate(x + dx, y); fg.scale(1, ry / rx);
          fg.beginPath(); fg.arc(0, 0, rx, 0, TAU); fg.fill();
          fg.restore();
        }
      }

      this.emberImg = softDot('255,150,45');
      this.embers = [];
      for (let i = 0; i < (this.low ? 32 : 76); i++) this.embers.push(this.newEmber(true));
    }
    newEmber(any, x, y) {
      return {
        x: x != null ? x : rand(0, this.w),
        y: y != null ? y : any ? rand(0, this.h) : this.h + 5,
        vx: rand(-14, 14),
        vy: -rand(34, 92) * this.sc,
        life: rand(1.8, 4.8),
        r: rand(1.1, 2.8) * this.sc,
      };
    }
    update(dt) {
      const s = dt / 1000;
      this.T = (this.T || 0) + s;
      this.erupt *= Math.pow(0.28, s);
      if (Math.random() < s * (1.8 + this.erupt * 12)) {
        const cnt = this.low ? 2 : 3;
        for (let i = 0; i < cnt; i++) {
          this.bombs.push({
            x: this.vx + rand(-12, 12) * this.sc,
            y: this.vt,
            vx: rand(-85, 85) * this.sc,
            vy: -rand(95, 210) * this.sc * (1 + this.erupt * 0.45),
            life: rand(1.1, 2.2),
            trail: [],
          });
        }
      }
      for (const b of this.bombs) {
        b.life -= s;
        b.vy += 145 * this.sc * s;
        b.x += b.vx * s;
        b.y += b.vy * s;
        b.trail.push([b.x, b.y]);
        if (b.trail.length > 7) b.trail.shift();
      }
      this.bombs = this.bombs.filter((b) => b.life > 0);
      for (const e of this.embers) {
        e.life -= s;
        e.x += (e.vx + Math.sin(this.T * 1.6 + e.y * 0.018) * 16) * s;
        e.y += e.vy * s;
      }
      this.embers = this.embers.filter((e) => e.life > 0 && e.y > -12);
      while (this.embers.length < (this.low ? 32 : 76)) this.embers.push(this.newEmber(false));
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc, T = this.T || 0;
      g.drawImage(this.bg.cv, 0, 0, w, h);

      // 火山口灼熱爆發光暈與拋物線火山彈
      g.globalCompositeOperation = 'lighter';
      glow(g, this.vx, this.vt, (75 + this.erupt * 75 + beat * 26) * sc, '255,135,35', 0.56 + this.erupt * 0.34);
      glow(g, this.vx, this.vt - 14 * sc, (34 + this.erupt * 36 + beat * 12) * sc, '255,235,140', 0.42 + this.erupt * 0.25);

      // 玄武岩脈動裂紋加強發光
      const veinA = 0.24 + beat * 0.3 + this.erupt * 0.32;
      g.strokeStyle = `rgba(255,190,70,${Math.min(0.95, veinA)})`;
      g.lineWidth = 1.6 * sc;
      for (const pts of this.veins) {
        g.beginPath();
        pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
        g.stroke();
      }

      // 兩側熔岩瀑布傾瀉動畫（由崖壁熾熱裂口湧出，曲線漸寬傾瀉）
      for (const f of this.falls) {
        const fy2 = this.riverY + 14 * sc;
        const wob = Math.sin(T * 7 + f.x) * 1.4 * sc;
        // 崖壁噴口炙熱岩漿池
        glow(g, f.x, f.y, 18 * sc * (1 + beat * 0.2), '255,190,65', 0.62 + beat * 0.14);
        const fg = g.createLinearGradient(f.x, f.y, f.x, fy2);
        fg.addColorStop(0, 'rgba(255,245,165,0.95)');
        fg.addColorStop(0.45, 'rgba(255,130,30,0.88)');
        fg.addColorStop(1, 'rgba(255,80,15,0.65)');
        g.fillStyle = fg;
        g.beginPath();
        g.moveTo(f.x - f.w * 0.26, f.y);
        g.quadraticCurveTo(f.x - f.w * 0.55 + wob, (f.y + fy2) * 0.5, f.x - f.w * 0.68, fy2);
        g.lineTo(f.x + f.w * 0.68, fy2);
        g.quadraticCurveTo(f.x + f.w * 0.55 + wob, (f.y + fy2) * 0.5, f.x + f.w * 0.26, f.y);
        g.closePath();
        g.fill();
        // 內部白熱核心細流
        g.fillStyle = 'rgba(255,248,195,0.72)';
        g.beginPath();
        g.moveTo(f.x - f.w * 0.1, f.y + 1 * sc);
        g.quadraticCurveTo(f.x + wob * 0.8, (f.y + fy2) * 0.5, f.x - f.w * 0.22, fy2);
        g.lineTo(f.x + f.w * 0.22, fy2);
        g.quadraticCurveTo(f.x + wob * 0.8, (f.y + fy2) * 0.5, f.x + f.w * 0.1, f.y + 1 * sc);
        g.closePath();
        g.fill();
        glow(g, f.x, fy2, 28 * sc * (1 + beat * 0.25), '255,145,40', 0.52 + beat * 0.16);
      }

      // 火山彈拖尾
      for (const b of this.bombs) {
        if (b.trail.length > 1) {
          g.strokeStyle = `rgba(255,165,50,${Math.min(0.85, b.life * 0.7)})`;
          g.lineWidth = 2.4 * sc;
          g.beginPath();
          b.trail.forEach(([tx, ty], i) => (i ? g.lineTo(tx, ty) : g.moveTo(tx, ty)));
          g.stroke();
        }
        glow(g, b.x, b.y, 8 * sc, '255,215,95', 0.92);
      }
      g.globalCompositeOperation = 'source-over';

      // 滾燙熔岩河（雙層錯速流動 + 焦黑冷卻熔岩島）
      const ry = this.riverY, rh = this.riverH;
      const off1 = (T * 36 * sc) % (256 * sc);
      const off2 = (T * 58 * sc) % (256 * sc);
      g.save();
      g.beginPath();
      g.moveTo(0, ry);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, ry + Math.sin(x * 0.012 + 0.5) * 9 * sc);
      g.lineTo(w, ry + rh);
      for (let x = w; x >= 0; x -= 10) g.lineTo(x, ry + rh + Math.sin(x * 0.018 + 1.4) * 7 * sc);
      g.closePath();
      g.clip();
      for (let x = -256 * sc + off1; x < w; x += 256 * sc) g.drawImage(this.flowImg.cv, x, ry - 12 * sc, 256 * sc, rh + 24 * sc);
      g.globalAlpha = 0.45;
      g.globalCompositeOperation = 'lighter';
      for (let x = -256 * sc + off2; x < w; x += 256 * sc) g.drawImage(this.flowImg.cv, x, ry - 6 * sc, 256 * sc, rh + 12 * sc);
      g.restore();

      // 熔岩河強烈上照赤光與升騰火星
      g.globalCompositeOperation = 'lighter';
      glow(g, w * 0.5, ry + rh * 0.4, w * 0.72, '255,95,22', 0.3 + beat * 0.12 + this.erupt * 0.24);
      const eImg = this.emberImg.cv;
      for (const e of this.embers) {
        const a = Math.min(1, e.life / 1.4);
        const er = e.r * 3.4;
        g.globalAlpha = a * 0.9;
        g.drawImage(eImg, e.x - er, e.y - er, er * 2, er * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';

      // 前景焦黑火山岩岸剪影
      g.fillStyle = '#080202';
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, ry + rh + 6 * sc + Math.sin(x * 0.026) * 7 * sc + Math.sin(x * 0.07) * 3 * sc);
      g.lineTo(w, h);
      g.closePath();
      g.fill();
    }
    burst(d, B) {
      this.erupt = Math.min(2.2, this.erupt + 0.34 * d.lines + (d.lines >= 4 ? 0.65 : 0));
      const n = Math.min(this.low ? 16 : 46, d.lines * 11);
      for (let i = 0; i < n; i++) {
        const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18;
        const e = this.newEmber(false, B.x + rand(0, B.w), B.y + (row + 0.5) * B.c);
        e.vy *= 2.1; e.vx = rand(-95, 95);
        this.embers.push(e);
      }
    }
  }

  // =========================================================
  // 雨夜：失焦的城市燈光、直式霓虹招牌、雨絲、濕路倒影、閃電
  // =========================================================
  class RainyCity {
    constructor(low) { this.low = low; this.lightning = 0; this.ripples = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#04060d'], [0.6, '#0b1322'], [0.82, '#101a2c'], [1, '#05070c']]);
      g.fillRect(0, 0, w, h);
      // 樓影
      for (let i = 0; i < 12; i++) {
        const bw = rand(30, 70) * sc, bh = rand(0.25, 0.6) * h, x = rand(-20, w);
        g.fillStyle = `rgba(${rand(10, 20) | 0},${rand(14, 24) | 0},${rand(28, 40) | 0},0.9)`;
        g.fillRect(x, h * 0.82 - bh, bw, bh);
        for (let wy = h * 0.82 - bh + 8; wy < h * 0.8; wy += 9) for (let wx = x + 5; wx < x + bw - 5; wx += 8) {
          if (Math.random() < 0.18) { g.fillStyle = `rgba(255,${rand(180, 230) | 0},150,${rand(0.2, 0.5)})`; g.fillRect(wx, wy, 3, 4); }
        }
      }
      // 失焦光斑
      const cols = ['255,90,170', '90,200,255', '255,190,90', '160,120,255', '255,255,220'];
      const bimgs = cols.map((c) => bokehSprite(c));
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 45; i++) {
        const r = rand(6, 26) * sc;
        g.globalAlpha = rand(0.15, 0.45);
        g.drawImage(bimgs[(Math.random() * cols.length) | 0].cv, rand(0, w) - r, rand(0.35, 0.8) * h - r, r * 2, r * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      // 直式霓虹招牌
      this.signs = [
        { x: w * 0.06, y: h * 0.42, text: '麵', col: '255,80,150' },
        { x: w * 0.9, y: h * 0.36, text: '茶館', col: '90,220,255' },
        { x: w * 0.2, y: h * 0.62, text: '書店', col: '255,190,80' },
        { x: w * 0.8, y: h * 0.6, text: '夜市', col: '190,120,255' },
      ];
      // 濕路面
      g.fillStyle = vgrad(g, h, [[0, 'rgba(0,0,0,0)'], [0.82, 'rgba(8,12,22,0.9)'], [1, 'rgba(4,6,12,1)']]);
      g.fillRect(0, h * 0.82, w, h * 0.18);
      this.drops = [];
      for (let i = 0; i < (this.low ? 60 : 150); i++) this.drops.push({ x: rand(0, w * 1.2), y: rand(0, h), v: rand(600, 900) * sc, l: rand(10, 22) * sc, a: rand(0.15, 0.4) });
    }
    update(dt) {
      const s = dt / 1000;
      this.lightning *= Math.pow(0.02, s);
      for (const d of this.drops) {
        d.y += d.v * s; d.x -= d.v * 0.15 * s;
        if (d.y > this.h * rand(0.85, 1)) {
          if (Math.random() < 0.3 && this.ripples.length < 30) this.ripples.push({ x: d.x, y: d.y, t: 0 });
          d.y = rand(-40, 0); d.x = rand(0, this.w * 1.2);
        }
      }
      for (const r of this.ripples) r.t += s;
      this.ripples = this.ripples.filter((r) => r.t < 0.6);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      // 招牌與倒影
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.signs.length; i++) {
        const sg = this.signs[i];
        const flick = Math.sin(t / 53 + i * 9) > 0.97 ? 0.3 : 1;
        const a = (0.75 + beat * 0.25) * flick;
        const fs = 20 * this.sc;
        const chars = sg.text.split('');
        const hgt = chars.length * fs * 1.15 + fs * 0.4;
        glow(g, sg.x, sg.y + hgt / 2, fs * 2.5, sg.col, 0.25 * a);
        g.strokeStyle = `rgba(${sg.col},${0.8 * a})`; g.lineWidth = 1.5;
        g.strokeRect(sg.x - fs * 0.7, sg.y, fs * 1.4, hgt);
        g.font = `700 ${fs}px "Noto Serif TC", "Songti TC", serif`;
        g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillStyle = `rgba(${sg.col},${a})`;
        chars.forEach((c, k) => g.fillText(c, sg.x, sg.y + fs * 0.3 + k * fs * 1.15));
        // 倒影
        const ry = h * 0.84 + (h * 0.82 - sg.y) * 0.08;
        const rg = g.createLinearGradient(0, ry, 0, ry + hgt * 0.8);
        rg.addColorStop(0, `rgba(${sg.col},${0.25 * a})`); rg.addColorStop(1, `rgba(${sg.col},0)`);
        g.fillStyle = rg;
        g.fillRect(sg.x - fs * 0.5 + Math.sin(t / 300 + i) * 2, ry, fs, hgt * 0.8);
      }
      // 雨
      g.strokeStyle = 'rgba(180,200,255,0.35)'; g.lineWidth = 1;
      g.beginPath();
      for (const d of this.drops) { g.moveTo(d.x, d.y); g.lineTo(d.x + d.l * 0.15, d.y - d.l); }
      g.stroke();
      g.strokeStyle = 'rgba(180,200,255,0.3)';
      for (const r of this.ripples) {
        const k = r.t / 0.6;
        g.globalAlpha = 1 - k;
        g.beginPath(); g.ellipse(r.x, r.y, 2 + k * 10 * this.sc, 1 + k * 3 * this.sc, 0, 0, TAU); g.stroke();
      }
      g.globalAlpha = 1;
      if (this.lightning > 0.02) { g.fillStyle = `rgba(200,215,255,${this.lightning * 0.35})`; g.fillRect(0, 0, w, h); }
      g.globalCompositeOperation = 'source-over';
    }
    burst(d) {
      if (d.lines >= 3 || d.tspin) this.lightning = 1;
      for (let i = 0; i < d.lines * 6; i++) this.ripples.push({ x: rand(0, this.w), y: this.h * rand(0.85, 1), t: 0 });
    }
  }

  // =========================================================
  // 長城：日出、層層山脊與雲霧、蜿蜒城牆與烽火台、人字雁陣
  // =========================================================
  class GreatWall {
    constructor(low) { this.low = low; this.flash = 0; this.fires = []; this.smoke = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      // 黃昏天空：上深藍、中段紫、地平線金橘
      g.fillStyle = vgrad(g, h, [[0, '#0e1638'], [0.22, '#2b2a5e'], [0.42, '#7a4a78'], [0.55, '#e0805a'], [0.63, '#ffc277'], [0.7, '#f39a5a'], [1, '#2a1622']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,240,220,${rand(0.1, 0.5)})`; g.fillRect(rand(0, w), rand(0, h * 0.25), 1, 1); }
      // 落日在右側地平線，光暈很大
      this.sun = { x: w * 0.78, y: h * 0.6, r: 24 * sc };
      glow(g, this.sun.x, this.sun.y, w * 1.1, '255,160,90', 0.32);
      glow(g, this.sun.x, this.sun.y, this.sun.r * 4, '255,235,190', 0.45);
      g.fillStyle = '#fff2cf'; g.beginPath(); g.arc(this.sun.x, this.sun.y, this.sun.r, 0, TAU); g.fill();
      // 雲帶：底部被夕陽照亮的長條雲
      for (let i = 0; i < 9; i++) {
        const cy = h * rand(0.08, 0.48), cx = rand(-0.1, 1.1) * w, cw = rand(120, 260) * sc, ch = rand(5, 11) * sc;
        const lit = 1 - Math.abs(cy / h - 0.5) * 1.5;
        const cg = g.createLinearGradient(0, cy - ch, 0, cy + ch);
        cg.addColorStop(0, `rgba(60,45,90,${0.55})`); cg.addColorStop(0.6, `rgba(120,70,110,0.5)`); cg.addColorStop(1, `rgba(255,${(150 + lit * 60) | 0},110,${0.35 + lit * 0.4})`);
        g.fillStyle = cg;
        g.beginPath(); g.ellipse(cx, cy, cw, ch, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(cx + cw * 0.3, cy - ch * 0.6, cw * 0.5, ch * 0.8, 0, 0, TAU); g.fill();
      }
      // 崎嶇山脊：多層正弦 + 隨機起伏
      const ridge = (base, amp, seed, rough) => {
        const ph = [rand(0, TAU), rand(0, TAU), rand(0, TAU), rand(0, TAU)];
        const pts = [];
        for (let x = -20; x <= w + 20; x += 4) {
          let y = Math.sin(x * 0.006 + ph[0]) * 0.5 + Math.sin(x * 0.013 + ph[1]) * 0.3 + Math.sin(x * 0.031 + ph[2]) * 0.14 * rough + Math.sin(x * 0.07 + ph[3]) * 0.06 * rough;
          pts.push([x, base - amp * (0.55 + y * 0.7)]);
        }
        return pts;
      };
      const mount = (pts, top, bot, base, shade) => {
        const gr = g.createLinearGradient(0, Math.min(...pts.map((p) => p[1])), 0, base + h * 0.1);
        gr.addColorStop(0, top); gr.addColorStop(1, bot);
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(-20, h); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(w + 20, h); g.closePath(); g.fill();
        // 背光面：坡往右下的地方加深，做出山體立體感
        if (shade) {
          g.fillStyle = shade;
          for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
            if (y1 > y0) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x1 + (y1 - y0) * 3, base + h * 0.06); g.lineTo(x0 + (y1 - y0) * 3, base + h * 0.06); g.fill(); }
          }
        }
        // 向陽稜線
        g.strokeStyle = 'rgba(255,190,130,0.35)'; g.lineWidth = 1;
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      };
      const mist = (y, a) => {
        const mg = g.createLinearGradient(0, y - h * 0.04, 0, y + h * 0.04);
        mg.addColorStop(0, 'rgba(255,200,170,0)'); mg.addColorStop(0.5, `rgba(255,200,170,${a})`); mg.addColorStop(1, 'rgba(255,200,170,0)');
        g.fillStyle = mg; g.fillRect(0, y - h * 0.04, w, h * 0.08);
      };
      this.towers = [];
      // 城牆：側面陰影 + 向陽頂面 + 垛口 + 敵樓
      const wall = (pts, thick, lit, face, dark, towerEvery, depth) => {
        const top = pts.map(([x, y]) => [x, y - thick * 0.9]);
        // 牆身（側面）
        const fg = g.createLinearGradient(0, Math.min(...top.map((p) => p[1])), 0, Math.max(...pts.map((p) => p[1])) + thick);
        fg.addColorStop(0, face); fg.addColorStop(1, dark);
        g.fillStyle = fg;
        g.beginPath(); top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1] + thick * 0.4);
        g.fill();
        // 磚縫
        if (thick > 8 * sc) {
          g.strokeStyle = 'rgba(40,20,20,0.25)'; g.lineWidth = 0.7;
          for (let k = 1; k < 4; k++) { g.beginPath(); top.forEach(([x, y], i) => (i ? g.lineTo(x, y + thick * 0.3 * k) : g.moveTo(x, y + thick * 0.3 * k))); g.stroke(); }
        }
        // 頂面走道
        g.strokeStyle = lit; g.lineWidth = Math.max(1.2, thick * 0.28); g.lineJoin = 'round';
        g.beginPath(); top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        // 垛口
        let acc = 0;
        const step = Math.max(2.5, thick * 0.55);
        for (let i = 1; i < top.length; i++) {
          const [x0, y0] = top[i - 1], [x1, y1] = top[i];
          acc += Math.hypot(x1 - x0, y1 - y0);
          if (acc >= step) {
            acc = 0;
            g.fillStyle = face; g.fillRect(x1 - thick * 0.16, y1 - thick * 0.42, thick * 0.32, thick * 0.42);
            g.fillStyle = lit; g.fillRect(x1 - thick * 0.16, y1 - thick * 0.42, thick * 0.1, thick * 0.42);
          }
        }
        // 敵樓：放在局部高點附近
        let last = -999;
        for (let i = 4; i < pts.length - 4; i++) {
          const [x, y] = top[i];
          if (x < 0 || x > w) continue;
          if (x - last < towerEvery) continue;
          if (!(y <= top[i - 4][1] && y <= top[i + 4][1])) continue;
          last = x;
          const tw = thick * 2.6, th = thick * 2.2;
          const tx = x - tw / 2, ty = y - th;
          g.fillStyle = face; g.fillRect(tx, ty, tw, th + thick * 0.3);
          g.fillStyle = dark; g.fillRect(tx + tw * 0.62, ty, tw * 0.38, th + thick * 0.3); // 背光側
          g.fillStyle = lit; g.fillRect(tx, ty, tw, Math.max(1, thick * 0.18));
          // 拱窗
          g.fillStyle = 'rgba(25,10,15,0.9)';
          for (const k of [0.22, 0.48]) { const ax = tx + tw * k, aw = tw * 0.13, ah = th * 0.36; g.beginPath(); g.moveTo(ax, ty + th * 0.75); g.lineTo(ax, ty + th * 0.75 - ah); g.arc(ax + aw / 2, ty + th * 0.75 - ah, aw / 2, Math.PI, 0); g.lineTo(ax + aw, ty + th * 0.75); g.fill(); }
          // 頂上垛口 / 近處的樓閣屋頂
          if (depth >= 2) {
            g.fillStyle = dark;
            g.beginPath(); g.moveTo(tx - tw * 0.15, ty); g.quadraticCurveTo(tx + tw * 0.1, ty - th * 0.05, tx + tw * 0.2, ty - th * 0.38); g.lineTo(tx + tw * 0.8, ty - th * 0.38); g.quadraticCurveTo(tx + tw * 0.9, ty - th * 0.05, tx + tw * 1.15, ty); g.fill();
            g.strokeStyle = lit; g.lineWidth = 1; g.beginPath(); g.moveTo(tx - tw * 0.15, ty); g.quadraticCurveTo(tx + tw * 0.1, ty - th * 0.05, tx + tw * 0.2, ty - th * 0.38); g.stroke();
          } else {
            g.fillStyle = face;
            for (let k = 0; k < 4; k++) g.fillRect(tx + k * tw / 3.3, ty - thick * 0.4, tw / 6, thick * 0.4);
          }
          this.towers.push({ x: x, y: ty - (depth >= 2 ? th * 0.38 : thick * 0.4), s: thick, depth });
        }
      };
      const r0 = ridge(h * 0.6, h * 0.08, 1, 0.6);
      mount(r0, 'rgba(120,80,120,0.85)', 'rgba(230,140,110,0.5)', h * 0.6);
      wall(r0, 3.2 * sc, 'rgba(255,200,160,0.7)', 'rgba(110,70,100,1)', 'rgba(90,55,85,1)', 90 * sc, 0);
      mist(h * 0.64, 0.22);
      const r1 = ridge(h * 0.7, h * 0.14, 2, 1.5);
      mount(r1, 'rgba(80,50,85,1)', 'rgba(120,62,80,1)', h * 0.7);
      wall(r1, 7 * sc, 'rgba(255,190,140,0.85)', 'rgba(95,60,80,1)', 'rgba(55,32,52,1)', 110 * sc, 1);
      mist(h * 0.75, 0.18);
      const r2 = ridge(h * 0.83, h * 0.15, 3, 1.7);
      mount(r2, 'rgba(48,28,50,1)', 'rgba(62,32,50,1)', h * 0.83);
      wall(r2, 14 * sc, 'rgba(255,185,130,0.95)', 'rgba(110,70,75,1)', 'rgba(40,22,35,1)', 150 * sc, 2);
      mist(h * 0.88, 0.1);
      // 前景：深色山坡與松樹剪影
      const r3 = ridge(h * 0.97, h * 0.08, 4, 1.5);
      mount(r3, 'rgba(22,12,24,1)', 'rgba(12,6,14,1)', h * 0.97);
      const pine = (x, y, s) => {
        g.fillStyle = '#0d070f';
        g.fillRect(x - s * 0.06, y - s * 0.3, s * 0.12, s * 0.3);
        for (let k = 0; k < 4; k++) { const ww = s * (0.5 - k * 0.1), yy = y - s * 0.25 - k * s * 0.2; g.beginPath(); g.moveTo(x - ww, yy); g.lineTo(x, yy - s * 0.32); g.lineTo(x + ww, yy); g.fill(); }
      };
      for (let i = 0; i < r3.length; i += 3) if (Math.random() < 0.5) pine(r3[i][0], r3[i][1] + 4, rand(18, 34) * sc);
      // 光束素材
      const R = (this.ray = layer(60, 500));
      const rg = R.g.createLinearGradient(0, 0, 0, 500);
      rg.addColorStop(0, 'rgba(255,220,160,0.55)'); rg.addColorStop(1, 'rgba(255,220,160,0)');
      R.g.fillStyle = rg; R.g.beginPath(); R.g.moveTo(28, 0); R.g.lineTo(32, 0); R.g.lineTo(60, 500); R.g.lineTo(0, 500); R.g.fill();
      this.geese = [];
      for (let i = 0; i < 9; i++) {
        const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
        this.geese.push({ dx: -Math.abs(k) * 15 * sc, dy: k * 8 * sc, ph: rand(0, TAU) });
      }
      this.flock = { x: rand(0.1, 0.4) * w, y: h * rand(0.03, 0.07), v: 16 * sc };
      this.mists = [];
      for (let i = 0; i < (this.low ? 3 : 6); i++) this.mists.push({ x: rand(0, w), y: h * rand(0.64, 0.9), r: w * rand(0.25, 0.45), v: rand(4, 10) * sc });
      // 每座敵樓一盞烽火：平時微弱，消行時點燃
      this.fires = this.towers.map((tw) => ({ x: tw.x, y: tw.y, s: tw.s, depth: tw.depth, heat: 0.15, ph: rand(0, TAU) }));
      this.smoke = [];
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.15, s);
      this.flock.x += this.flock.v * s * (1 + this.flash);
      if (this.flock.x > this.w + 200 * this.sc) { this.flock.x = -60 * this.sc; this.flock.y = this.h * rand(0.02, 0.07); }
      for (const gs of this.geese) gs.ph += s * 6;
      for (const m of this.mists) { m.x += m.v * s; if (m.x - m.r > this.w) m.x = -m.r; }
      for (const f of this.fires) {
        f.heat = Math.max(0.15, f.heat - s * 0.12);
        f.ph += s * 9;
        if (f.heat > 0.4 && Math.random() < s * 6 * f.heat && this.smoke.length < (this.low ? 30 : 80)) this.smoke.push({ x: f.x, y: f.y - f.s, r: f.s * rand(0.6, 1), a: 0.35 * f.heat, vx: rand(4, 10) * this.sc, vy: -rand(10, 18) * this.sc * (0.5 + f.depth * 0.3), life: rand(2, 3.5), max: 3.5 });
      }
      for (const p of this.smoke) { p.life -= s; p.x += p.vx * s; p.y += p.vy * s; p.r += s * 5 * this.sc; }
      this.smoke = this.smoke.filter((p) => p.life > 0);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      g.save(); g.translate(this.sun.x, this.sun.y);
      for (let i = 0; i < 9; i++) {
        g.save(); g.rotate(Math.PI / 2 + 0.55 + (i - 4) * 0.2 + Math.sin(t / 3000 + i) * 0.03);
        g.globalAlpha = (0.08 + beat * 0.05 + this.flash * 0.12) * (i % 2 ? 0.6 : 1);
        g.drawImage(this.ray.cv, -30, 0, 60, h * 0.9);
        g.restore();
      }
      g.restore(); g.globalAlpha = 1;
      for (const m of this.mists) glow(g, m.x, m.y, m.r, '255,210,190', 0.05);
      // 烽火
      for (const f of this.fires) {
        const fl = f.heat * (0.8 + 0.2 * Math.sin(f.ph) + 0.1 * Math.sin(f.ph * 2.3));
        glow(g, f.x, f.y - f.s * 0.6, f.s * (2.5 + fl * 2.5), '255,120,40', 0.22 * fl + beat * 0.03);
        glow(g, f.x, f.y - f.s * 0.5, f.s * (0.6 + fl * 0.9), '255,220,140', 0.55 * fl);
      }
      g.globalCompositeOperation = 'source-over';
      for (const p of this.smoke) {
        const k = p.life / p.max;
        const sg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        sg.addColorStop(0, `rgba(120,100,110,${p.a * k * 0.6})`); sg.addColorStop(1, 'rgba(120,100,110,0)');
        g.fillStyle = sg; g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      // 人字雁陣
      g.fillStyle = 'rgba(30,20,40,0.85)';
      const k = this.sc * 1.2;
      for (const gs of this.geese) {
        const x = this.flock.x + gs.dx, y = this.flock.y + gs.dy;
        const f = Math.sin(gs.ph) * 5 * k;
        g.beginPath();
        g.moveTo(x - 9 * k, y - f); g.quadraticCurveTo(x - 4 * k, y - f * 0.3 - 1.5 * k, x, y);
        g.lineTo(x + 5 * k, y - 0.6 * k); g.lineTo(x, y + 1.2 * k);
        g.quadraticCurveTo(x - 4 * k, y - f * 0.2 + 1 * k, x - 9 * k, y - f); g.fill();
      }
    }
    burst(d) {
      this.flash = Math.min(1.5, this.flash + 0.25 * d.lines + (d.lines >= 4 ? 0.5 : 0));
      // 點燃烽火：消越多行點越多座，Tetris 全線點亮
      const n = d.lines >= 4 ? this.fires.length : Math.min(this.fires.length, d.lines * 2);
      const order = this.fires.slice().sort(() => Math.random() - 0.5);
      for (let i = 0; i < n; i++) order[i].heat = Math.min(1.2, order[i].heat + 0.8 + (d.lines >= 4 ? 0.3 : 0));
    }
  }

  // =========================================================
  // 荷塘月色：月夜池塘、荷葉、會擺動的荷花、悠游的錦鯉、漣漪
  // =========================================================
  class LotusPond {
    constructor(low) { this.low = low; this.ripples = []; this.flash = 0; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#050b1c'], [0.18, '#0b1d33'], [0.22, '#0a2a33'], [1, '#03141a']]);
      g.fillRect(0, 0, w, h);
      // 月亮與倒影
      const mx = w * 0.78, my = h * 0.08, mr = 22 * sc;
      glow(g, mx, my, mr * 5, '230,240,255', 0.25);
      g.fillStyle = '#f4f6ff'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      this.moonX = mx;
      // 遠岸柳樹剪影
      g.fillStyle = '#020910';
      g.beginPath(); g.moveTo(0, h * 0.21);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, h * 0.2 - Math.abs(Math.sin(x * 0.03)) * 6 * sc - (x < w * 0.3 ? 18 * sc * Math.sin(x / (w * 0.3) * Math.PI) : 0));
      g.lineTo(w, h * 0.22); g.lineTo(0, h * 0.22); g.fill();
      g.strokeStyle = 'rgba(2,9,16,0.9)'; g.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const x = rand(0, w * 0.35), y = h * 0.16; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3, y + 20 * sc, x + rand(-2, 4), y + rand(25, 45) * sc); g.stroke(); }
      // 荷葉（俯視的圓葉、放射葉脈、缺口）
      this.pads = [];
      const pad = (x, y, r, tone) => {
        const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
        gr.addColorStop(0, `rgba(${70 + tone},${130 + tone},${80 + tone * 0.5},1)`);
        gr.addColorStop(1, `rgba(${20 + tone * 0.3},${60 + tone * 0.5},${35},1)`);
        g.fillStyle = gr;
        const notch = rand(0, TAU);
        g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, notch + 0.06, notch + TAU - 0.06); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(160,220,150,0.25)'; g.lineWidth = 0.8;
        for (let k = 0; k < 14; k++) { const a = notch + 0.3 + (k / 14) * (TAU - 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); g.stroke(); }
        g.strokeStyle = 'rgba(200,255,200,0.15)'; g.beginPath(); g.arc(x, y, r * 0.97, notch + 0.2, notch + TAU - 0.2); g.stroke();
      };
      for (let i = 0; i < 22; i++) {
        const y = h * rand(0.25, 1), r = rand(16, 34) * sc * (0.6 + (y / h) * 0.6);
        const x = rand(0, w);
        pad(x, y, r, rand(-10, 20) | 0);
        if (Math.random() < 0.35) this.pads.push({ x, y: y - r * 0.2, r });
      }
      // 月光倒影
      for (let i = 0; i < 26; i++) {
        g.fillStyle = `rgba(220,235,255,${rand(0.05, 0.18)})`;
        g.fillRect(mx - rand(4, 30) * sc, h * 0.24 + i * h * 0.02, rand(8, 60) * sc, 1.5);
      }
      // 荷花素材（側視、粉色多層花瓣）
      const F = (this.flower = layer(60, 60));
      const fg = F.g;
      const petal = (ang, len, wd, c1, c2) => {
        fg.save(); fg.translate(30, 44); fg.rotate(ang);
        const gr = fg.createLinearGradient(0, 0, 0, -len);
        gr.addColorStop(0, c2); gr.addColorStop(1, c1);
        fg.fillStyle = gr;
        fg.beginPath(); fg.moveTo(0, 0); fg.quadraticCurveTo(-wd, -len * 0.5, 0, -len); fg.quadraticCurveTo(wd, -len * 0.5, 0, 0); fg.fill();
        fg.restore();
      };
      for (const a of [-1.1, 1.1, -0.7, 0.7]) petal(a, 22, 9, '#ffd6e6', '#d4507e');
      for (const a of [-0.35, 0.35, 0]) petal(a, 28, 10, '#fff0f6', '#e0608c');
      fg.fillStyle = '#f2d36a'; fg.beginPath(); fg.ellipse(30, 30, 4, 2.5, 0, 0, TAU); fg.fill();
      this.glowDot = softDot('255,180,210');
      // 錦鯉
      this.koi = [];
      const kcols = [['255,120,40', '255,250,240'], ['255,250,245', '230,60,40'], ['255,180,60', '255,255,255'], ['30,30,30', '255,140,60']];
      for (let i = 0; i < (this.low ? 3 : 5); i++) this.koi.push({ x: rand(0, w), y: h * rand(0.3, 0.95), a: rand(0, TAU), v: rand(18, 34) * sc, turn: rand(-0.4, 0.4), ph: rand(0, TAU), len: rand(40, 58) * sc, col: kcols[i % kcols.length] });
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.2, s);
      for (const k of this.koi) {
        k.ph += s * (5 + this.flash * 6);
        if (Math.random() < s * 0.4) k.turn = rand(-0.6, 0.6);
        k.a += k.turn * s;
        const sp = k.v * (1 + this.flash * 1.5);
        k.x += Math.cos(k.a) * sp * s; k.y += Math.sin(k.a) * sp * s;
        if (k.x < -40) k.x = this.w + 40; if (k.x > this.w + 40) k.x = -40;
        if (k.y < this.h * 0.26) k.a = Math.abs(k.a); if (k.y > this.h + 30) k.a = -Math.abs(k.a);
        if (Math.random() < s * 0.15 && this.ripples.length < 25) this.ripples.push({ x: k.x, y: k.y, t: 0, max: 1.6 });
      }
      for (const r of this.ripples) r.t += s;
      this.ripples = this.ripples.filter((r) => r.t < r.max);
    }
    drawKoi(g, k) {
      const L = k.len;
      g.save(); g.translate(k.x, k.y); g.rotate(k.a);
      const sw = Math.sin(k.ph) * 0.35;
      // 尾鰭
      g.save(); g.translate(-L * 0.5, 0); g.rotate(sw);
      g.fillStyle = `rgba(${k.col[0]},0.75)`;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-L * 0.25, -L * 0.25, -L * 0.42, -L * 0.18); g.quadraticCurveTo(-L * 0.3, 0, -L * 0.42, L * 0.18); g.quadraticCurveTo(-L * 0.25, L * 0.25, 0, 0); g.fill();
      g.restore();
      // 身體
      const gr = g.createLinearGradient(0, -L * 0.15, 0, L * 0.15);
      gr.addColorStop(0, `rgba(${k.col[0]},1)`); gr.addColorStop(0.5, `rgba(${k.col[0]},0.95)`); gr.addColorStop(1, `rgba(${k.col[0]},0.8)`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(L * 0.5, 0);
      g.bezierCurveTo(L * 0.45, -L * 0.17, -L * 0.1, -L * 0.18, -L * 0.52, Math.sin(k.ph) * L * 0.03);
      g.bezierCurveTo(-L * 0.1, L * 0.18, L * 0.45, L * 0.17, L * 0.5, 0);
      g.fill();
      // 斑紋
      g.fillStyle = `rgba(${k.col[1]},0.9)`;
      g.beginPath(); g.ellipse(L * 0.1, -L * 0.03, L * 0.13, L * 0.07, 0.3, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(-L * 0.2, L * 0.03, L * 0.09, L * 0.05, -0.2, 0, TAU); g.fill();
      // 胸鰭
      g.fillStyle = `rgba(${k.col[0]},0.55)`;
      g.beginPath(); g.ellipse(L * 0.2, -L * 0.17, L * 0.1, L * 0.04, -0.8 + sw, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(L * 0.2, L * 0.17, L * 0.1, L * 0.04, 0.8 - sw, 0, TAU); g.fill();
      g.restore();
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      for (const k of this.koi) this.drawKoi(g, k);
      g.strokeStyle = 'rgba(200,230,255,0.35)'; g.lineWidth = 1;
      for (const r of this.ripples) {
        const k = r.t / r.max;
        g.globalAlpha = (1 - k) * 0.8;
        g.beginPath(); g.ellipse(r.x, r.y, 4 + k * 40 * this.sc, 2 + k * 16 * this.sc, 0, 0, TAU); g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < this.pads.length; i++) {
        const p = this.pads[i];
        const sway = Math.sin(t / 1400 + i) * 0.06;
        const sz = p.r * 1.3;
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.4 + beat * 0.3 + this.flash * 0.3;
        g.drawImage(this.glowDot.cv, p.x - sz, p.y - sz * 1.1, sz * 2, sz * 2);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        g.save(); g.translate(p.x, p.y); g.rotate(sway);
        g.drawImage(this.flower.cv, -sz * 0.5, -sz * 0.73, sz, sz);
        g.restore();
      }
    }
    burst(d, B) {
      this.flash = Math.min(1.5, this.flash + 0.3 * d.lines);
      for (let i = 0; i < d.lines * 4; i++) this.ripples.push({ x: rand(0, this.w), y: this.h * rand(0.3, 1), t: 0, max: 1.8 });
    }
  }

  // =========================================================
  // 仙山：張家界般的石柱群（岩紋、松樹、層層雲霧）、雲海、亭台、仙鶴
  // =========================================================
  class FairyPeaks {
    constructor(low) { this.low = low; this.flash = 0; this.bloomScale = 0.5; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#cfe4ea'], [0.4, '#eef3ea'], [0.7, '#f6efe0'], [1, '#e8eee8']]);
      g.fillRect(0, 0, w, h);
      glow(g, w * 0.7, h * 0.15, w * 0.6, '255,245,220', 0.6);
      // 石柱：不規則邊緣、垂直岩紋、頂端松樹
      const pillar = (x, top, wd, col, edge, depth) => {
        const left = [], right = [];
        for (let y = top; y <= h; y += 6) {
          const k = (y - top) / (h - top);
          left.push([x - wd * (0.5 + 0.08 * Math.sin(y * 0.05 + x) + k * 0.15) + rand(-1, 1) * depth, y]);
          right.push([x + wd * (0.5 + 0.08 * Math.sin(y * 0.04 + x * 2) + k * 0.15) + rand(-1, 1) * depth, y]);
        }
        g.beginPath(); g.moveTo(left[0][0], top + wd * 0.1);
        g.quadraticCurveTo(x, top - wd * 0.15, right[0][0], top + wd * 0.1);
        for (const p of right) g.lineTo(p[0], p[1]);
        for (let i = left.length - 1; i >= 0; i--) g.lineTo(left[i][0], left[i][1]);
        g.closePath();
        const pg = g.createLinearGradient(x - wd / 2, 0, x + wd / 2, 0);
        pg.addColorStop(0, edge); pg.addColorStop(0.35, col); pg.addColorStop(1, edge);
        g.fillStyle = pg; g.fill();
        if (depth > 0.5) {
          g.strokeStyle = 'rgba(40,50,45,0.25)'; g.lineWidth = 1;
          for (let k = 0; k < 6; k++) { const xx = x + rand(-0.4, 0.4) * wd; g.beginPath(); g.moveTo(xx, top + rand(5, 30) * sc); g.lineTo(xx + rand(-3, 3), top + rand(60, 200) * sc); g.stroke(); }
          g.strokeStyle = 'rgba(40,50,45,0.18)';
          for (let k = 0; k < 5; k++) { const yy = top + rand(10, 200) * sc; g.beginPath(); g.moveTo(x - wd * 0.45, yy); g.lineTo(x + wd * 0.4, yy + rand(-3, 3)); g.stroke(); }
        }
        // 松樹（頂端與岩縫）
        const pine = (px, py, s) => {
          g.fillStyle = depth > 0.5 ? '#24402e' : 'rgba(70,95,85,0.8)';
          g.fillRect(px - s * 0.04, py - s * 0.3, s * 0.08, s * 0.3);
          for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(px + (k - 1) * s * 0.25, py - s * (0.3 + k * 0.12), s * 0.32, s * 0.11, (k - 1) * 0.2, 0, TAU); g.fill(); }
        };
        for (let k = 0; k < 3; k++) pine(x + rand(-0.35, 0.35) * wd, top + 2, rand(14, 22) * sc * (0.6 + depth * 0.5));
        if (depth > 0.5) pine(x - wd * 0.55, top + rand(40, 90) * sc, 14 * sc);
      };
      const mist = (y, a) => {
        const mg = g.createLinearGradient(0, y - h * 0.05, 0, y + h * 0.05);
        mg.addColorStop(0, 'rgba(250,250,245,0)'); mg.addColorStop(0.5, `rgba(250,250,245,${a})`); mg.addColorStop(1, 'rgba(250,250,245,0)');
        g.fillStyle = mg; g.fillRect(0, y - h * 0.05, w, h * 0.1);
      };
      // 遠層（淡藍灰）→ 中層 → 近層（深綠灰）
      for (let i = 0; i < 9; i++) pillar(rand(0, w), h * rand(0.45, 0.6), rand(20, 34) * sc, '#b6c6c8', '#9aaeb2', 0.2);
      mist(h * 0.66, 0.85);
      for (let i = 0; i < 6; i++) pillar(rand(-0.05, 1.05) * w, h * rand(0.55, 0.68), rand(30, 46) * sc, '#8a9c96', '#6a7e78', 0.5);
      mist(h * 0.78, 0.8);
      pillar(w * 0.06, h * 0.6, 58 * sc, '#5e6e64', '#3a4a42', 1);
      pillar(w * 0.94, h * 0.64, 54 * sc, '#5e6e64', '#3a4a42', 1);
      // 亭台（右側石柱頂）
      const tx = w * 0.94, ty = h * 0.64 - 4 * sc;
      g.fillStyle = '#7a2a22'; g.fillRect(tx - 10 * sc, ty - 14 * sc, 3 * sc, 14 * sc); g.fillRect(tx + 7 * sc, ty - 14 * sc, 3 * sc, 14 * sc);
      g.fillStyle = '#2a2a30';
      g.beginPath(); g.moveTo(tx - 20 * sc, ty - 12 * sc); g.quadraticCurveTo(tx - 8 * sc, ty - 15 * sc, tx, ty - 28 * sc); g.quadraticCurveTo(tx + 8 * sc, ty - 15 * sc, tx + 20 * sc, ty - 12 * sc); g.fill();
      // 雲海
      for (let i = 0; i < 7; i++) puffCloud(g, w * (i / 6), h * rand(0.9, 0.97), w * 0.42, 34 * sc, 'rgba(255,255,252,1)', 'rgba(225,232,232,1)', null, 10);
      this.clouds = [];
      for (let i = 0; i < 4; i++) {
        const C = layer(220, 90);
        puffCloud(C.g, 110, 62, 190, 26, 'rgba(255,255,255,0.95)', 'rgba(228,234,236,0.9)', null, 9);
        this.clouds.push({ img: C, x: rand(0, w), y: h * rand(0.62, 0.85), s: rand(0.7, 1.1) * sc, v: rand(4, 9) * sc });
      }
      this.cranes = [];
      for (let i = 0; i < 3; i++) this.cranes.push({ x: rand(0, w), y: h * rand(0.02, 0.08), v: rand(14, 22) * sc, ph: rand(0, TAU) });
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.2, s);
      for (const c of this.clouds) { c.x += c.v * s * (1 + this.flash); if (c.x > this.w + 120 * c.s) c.x = -120 * c.s; }
      for (const c of this.cranes) { c.x += c.v * s; c.ph += s * 4; if (c.x > this.w + 40) { c.x = -40; c.y = this.h * rand(0.02, 0.08); } }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      for (const c of this.clouds) { g.globalAlpha = 0.9; g.drawImage(c.img.cv, c.x - 110 * c.s, c.y - 45 * c.s, 220 * c.s, 90 * c.s); }
      g.globalAlpha = 1;
      // 仙鶴
      for (const c of this.cranes) {
        const f = Math.sin(c.ph) * 8 * sc;
        g.save(); g.translate(c.x, c.y);
        g.strokeStyle = '#2a2a2a'; g.lineWidth = 1.2 * sc;
        g.beginPath(); g.moveTo(-14 * sc, 2 * sc); g.lineTo(12 * sc, 0); g.stroke();
        g.fillStyle = '#fafafa';
        g.beginPath(); g.moveTo(-4 * sc, 0); g.quadraticCurveTo(-2 * sc, -f - 6 * sc, -16 * sc, -f); g.quadraticCurveTo(-8 * sc, -1 * sc, 4 * sc, 1 * sc); g.fill();
        g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(-16 * sc, -f); g.lineTo(-12 * sc, -f * 0.9); g.lineTo(-13 * sc, -f + 2 * sc); g.fill();
        g.fillStyle = '#d02020'; g.beginPath(); g.arc(12 * sc, -0.5 * sc, 1.3 * sc, 0, TAU); g.fill();
        g.restore();
      }
    }
    burst(d) { this.flash = Math.min(2, this.flash + 0.4 * d.lines); }
  }

  // =========================================================
  // 土星環：巨大環狀行星（前後環遮擋）、衛星、小行星帶、流星
  // =========================================================
  class Saturn {
    constructor(low) { this.low = low; this.flash = 0; this.intensity = 0; this.meteorTimer = 3; }
    setIntensity(v) { this.intensity = v; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#03040c'], [0.6, '#0a0c1e'], [1, '#141024']]);
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) glow(g, rand(0, w), rand(0, h), rand(0.3, 0.5) * w, ['40,90,140', '140,80,60', '90,60,140'][i % 3], 0.12);
      for (let i = 0; i < (this.low ? 300 : 700); i++) {
        g.fillStyle = `rgba(${['230,235,255', '255,230,200', '200,215,255'][(Math.random() * 3) | 0]},${rand(0.15, 0.8)})`;
        const s = rand(0.5, 1.6); g.fillRect(rand(0, w), rand(0, h), s, s);
      }
      g.globalCompositeOperation = 'source-over';
      // 行星
      const px = (this.px = w * 0.72), py = (this.py = h * 0.72), pr = (this.pr = Math.min(w, h) * 0.34);
      const ring = (front) => {
        g.save(); g.translate(px, py); g.rotate(-0.38); g.scale(1, 0.24);
        const bands = [[1.25, 1.42, 'rgba(220,190,150,0.55)'], [1.44, 1.62, 'rgba(240,215,175,0.75)'], [1.66, 1.72, 'rgba(180,150,120,0.35)'], [1.74, 1.98, 'rgba(230,200,160,0.6)'], [2.02, 2.12, 'rgba(200,170,140,0.3)']];
        for (const [r0, r1, c] of bands) {
          g.strokeStyle = c; g.lineWidth = (r1 - r0) * pr;
          g.beginPath();
          if (front) g.arc(0, 0, (r0 + r1) / 2 * pr, 0, Math.PI);
          else g.arc(0, 0, (r0 + r1) / 2 * pr, Math.PI, TAU);
          g.stroke();
        }
        g.restore();
      };
      ring(false);
      const pg = g.createRadialGradient(px - pr * 0.35, py - pr * 0.4, pr * 0.1, px, py, pr);
      pg.addColorStop(0, '#f6dcae'); pg.addColorStop(0.5, '#d2a46c'); pg.addColorStop(0.85, '#7a5634'); pg.addColorStop(1, '#2a1a10');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
      g.translate(px, py); g.rotate(-0.38);
      for (let i = -8; i <= 8; i++) {
        g.fillStyle = `rgba(${i % 2 ? '120,80,40' : '255,235,200'},${0.06 + Math.abs(Math.sin(i * 1.7)) * 0.08})`;
        g.fillRect(-pr * 1.2, i * pr * 0.11, pr * 2.4, pr * 0.07);
      }
      g.restore();
      // 夜面陰影
      const sh = g.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.55, 'rgba(0,0,0,0.1)'); sh.addColorStop(1, 'rgba(0,0,10,0.75)');
      g.fillStyle = sh; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
      ring(true);
      glow(g, px, py, pr * 1.4, '255,210,160', 0.08);
      this.sprites = ['255,240,220', '180,210,255'].map(starSprite);
      this.bright = [];
      for (let i = 0; i < (this.low ? 10 : 22); i++) this.bright.push({ x: rand(0, w), y: rand(0, h * 0.6), s: rand(6, 16) * sc, k: i % 2, ph: rand(0, TAU) });
      this.rocks = [];
      for (let i = 0; i < (this.low ? 12 : 26); i++) {
        const pts = []; const n = 7;
        for (let k = 0; k < n; k++) pts.push([Math.cos(k / n * TAU) * rand(0.6, 1), Math.sin(k / n * TAU) * rand(0.6, 1)]);
        this.rocks.push({ x: rand(0, w), y: rand(0, h), r: rand(2, 7) * sc, vx: rand(-8, -2) * sc, vy: rand(1, 4) * sc, rot: rand(0, TAU), vr: rand(-1, 1), pts });
      }
      this.moons = [{ a: 0.5, r: 2.45, s: 9 * sc, v: 0.12, c: '#cfd6e6' }, { a: 3.2, r: 2.9, s: 6 * sc, v: 0.08, c: '#e8c9a0' }];
      this.meteors = new Meteors(sc);
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.15, s);
      for (const r of this.rocks) { r.x += r.vx * s; r.y += r.vy * s; r.rot += r.vr * s; if (r.x < -20) { r.x = this.w + 20; r.y = rand(0, this.h); } if (r.y > this.h + 20) r.y = -20; }
      for (const m of this.moons) m.a += m.v * s;
      for (const b of this.bright) b.ph += s * 1.3;
      this.meteorTimer -= s;
      if (this.meteorTimer <= 0) { this.meteors.random(this.w, this.h * 0.6, false); this.meteorTimer = rand(3, 7) / (1 + this.intensity * 0.3); }
      this.meteors.update(s);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (const b of this.bright) { g.globalAlpha = 0.5 + 0.5 * Math.sin(b.ph); g.drawImage(this.sprites[b.k].cv, b.x - b.s, b.y - b.s, b.s * 2, b.s * 2); }
      g.globalAlpha = 1;
      glow(g, this.px, this.py, this.pr * 1.6, '255,200,150', 0.06 + beat * 0.08 + this.flash * 0.2);
      g.globalCompositeOperation = 'source-over';
      // 衛星：繞到行星後方時隱藏
      for (const m of this.moons) {
        const ex = Math.cos(m.a) * this.pr * m.r, ey = Math.sin(m.a) * this.pr * m.r * 0.24;
        const x = this.px + ex * Math.cos(-0.38) - ey * Math.sin(-0.38), y = this.py + ex * Math.sin(-0.38) + ey * Math.cos(-0.38);
        if (Math.sin(m.a) < 0 && Math.hypot(x - this.px, y - this.py) < this.pr) continue;
        const mg = g.createRadialGradient(x - m.s * 0.4, y - m.s * 0.4, 0, x, y, m.s);
        mg.addColorStop(0, m.c); mg.addColorStop(1, '#202430');
        g.fillStyle = mg; g.beginPath(); g.arc(x, y, m.s, 0, TAU); g.fill();
      }
      g.fillStyle = '#6b5a4c';
      for (const r of this.rocks) {
        g.save(); g.translate(r.x, r.y); g.rotate(r.rot);
        const rg = g.createLinearGradient(-r.r, -r.r, r.r, r.r);
        rg.addColorStop(0, '#b8a08a'); rg.addColorStop(1, '#2a2420');
        g.fillStyle = rg;
        g.beginPath(); r.pts.forEach(([px, py], i) => (i ? g.lineTo(px * r.r, py * r.r) : g.moveTo(px * r.r, py * r.r))); g.closePath(); g.fill();
        g.restore();
      }
      this.meteors.draw(g);
    }
    burst(d) {
      this.flash = Math.min(1.5, this.flash + 0.3 * d.lines);
      for (let i = 0; i < (d.lines >= 4 ? 3 : d.lines >= 2 ? 1 : 0); i++) this.meteors.random(this.w, this.h * 0.6, true);
    }
  }

  // =========================================================
  // 楓紅：中式庭園白牆、月洞門、灰瓦、楓樹、飄落楓葉、金色斜陽
  // =========================================================
  function mapleSprite(c1, c2) {
    const S = layer(40, 40);
    const g = S.g;
    const gr = g.createRadialGradient(20, 24, 2, 20, 20, 20);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath();
    const lobes = [[-90, 18], [-150, 15], [-30, 15], [160, 11], [20, 11]];
    g.moveTo(20, 24);
    for (const [deg, len] of lobes) {
      const a = deg * Math.PI / 180;
      g.lineTo(20 + Math.cos(a - 0.35) * len * 0.5, 22 + Math.sin(a - 0.35) * len * 0.5);
      g.lineTo(20 + Math.cos(a) * len, 22 + Math.sin(a) * len);
      g.lineTo(20 + Math.cos(a + 0.35) * len * 0.5, 22 + Math.sin(a + 0.35) * len * 0.5);
      g.lineTo(20, 24);
    }
    g.fill();
    g.strokeStyle = 'rgba(90,20,10,0.5)'; g.lineWidth = 0.8;
    for (const [deg, len] of lobes) { const a = deg * Math.PI / 180; g.beginPath(); g.moveTo(20, 24); g.lineTo(20 + Math.cos(a) * len * 0.85, 22 + Math.sin(a) * len * 0.85); g.stroke(); }
    g.beginPath(); g.moveTo(20, 24); g.lineTo(20, 36); g.stroke();
    return S;
  }
  class Maple {
    constructor(low) { this.low = low; this.wind = 0; this.extra = []; this.bloomScale = 0.45; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#f3b86c'], [0.35, '#f7d18e'], [0.55, '#fde9c2'], [1, '#e9ddc8']]);
      g.fillRect(0, 0, w, h);
      glow(g, w * 0.3, h * 0.3, w * 0.7, '255,220,150', 0.5);
      // 白牆（下半部），上有灰瓦
      const wallTop = (this.wallTop = h * 0.58);
      const wg = g.createLinearGradient(0, wallTop, 0, h);
      wg.addColorStop(0, '#f6f1e8'); wg.addColorStop(1, '#d8d0c2');
      g.fillStyle = wg; g.fillRect(0, wallTop, w, h - wallTop);
      g.fillStyle = '#4c4f58'; g.fillRect(0, wallTop - 10 * sc, w, 12 * sc);
      g.fillStyle = '#5d616b';
      for (let x = 0; x < w; x += 9 * sc) { g.beginPath(); g.arc(x + 4 * sc, wallTop - 10 * sc, 4.5 * sc, Math.PI, 0); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, wallTop + 2 * sc, w, 6 * sc);
      // 月洞門：透出遠方的寶塔與夕照
      const gx = (this.gx = w * 0.5), gy = (this.gy = wallTop + (h - wallTop) * 0.52), gr2 = (this.gr = Math.min(w * 0.3, (h - wallTop) * 0.42));
      g.save(); g.beginPath(); g.arc(gx, gy, gr2, 0, TAU); g.clip();
      g.fillStyle = vgrad(g, h, [[wallTop / h, '#f5b36a'], [1, '#c8743e']]); g.fillRect(gx - gr2, gy - gr2, gr2 * 2, gr2 * 2);
      glow(g, gx + gr2 * 0.2, gy, gr2, '255,230,170', 0.6);
      g.fillStyle = 'rgba(110,60,40,0.75)';
      const tx = gx - gr2 * 0.25;
      for (let k = 0; k < 5; k++) {
        const ww = gr2 * (0.34 - k * 0.05), yy = gy + gr2 * 0.4 - k * gr2 * 0.22;
        g.fillRect(tx - ww * 0.35, yy - gr2 * 0.14, ww * 0.7, gr2 * 0.14);
        g.beginPath(); g.moveTo(tx - ww * 0.65, yy - gr2 * 0.12); g.quadraticCurveTo(tx, yy - gr2 * 0.24, tx + ww * 0.65, yy - gr2 * 0.12); g.lineTo(tx, yy - gr2 * 0.18); g.fill();
      }
      g.fillStyle = 'rgba(80,50,40,0.6)';
      g.beginPath(); g.moveTo(gx - gr2, gy + gr2 * 0.6); g.quadraticCurveTo(gx, gy + gr2 * 0.35, gx + gr2, gy + gr2 * 0.55); g.lineTo(gx + gr2, gy + gr2); g.lineTo(gx - gr2, gy + gr2); g.fill();
      g.restore();
      g.strokeStyle = '#9a9488'; g.lineWidth = 6 * sc; g.beginPath(); g.arc(gx, gy, gr2 + 3 * sc, 0, TAU); g.stroke();
      g.strokeStyle = '#efe9de'; g.lineWidth = 2 * sc; g.beginPath(); g.arc(gx, gy, gr2 + 6 * sc, 0, TAU); g.stroke();
      // 楓樹：枝幹 + 一團團紅黃葉叢
      this.leafImgs = [mapleSprite('#ffcf5a', '#e8641c'), mapleSprite('#ff7a3a', '#b8180f'), mapleSprite('#ffb04a', '#d23a12')];
      const tree = (x0, y0, ang, len, wd, d) => {
        if (d <= 0) {
          for (let k = 0; k < 9; k++) {
            const img = this.leafImgs[(Math.random() * 3) | 0];
            const s = rand(10, 18) * sc;
            g.save(); g.translate(x0 + rand(-18, 18) * sc, y0 + rand(-14, 14) * sc); g.rotate(rand(0, TAU));
            g.drawImage(img.cv, -s, -s, s * 2, s * 2); g.restore();
          }
          return;
        }
        const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
        g.strokeStyle = '#3a2418'; g.lineWidth = wd; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + rand(-8, 8), (y0 + y1) / 2 + rand(-8, 8), x1, y1); g.stroke();
        tree(x1, y1, ang + rand(0.25, 0.6), len * 0.72, wd * 0.65, d - 1);
        tree(x1, y1, ang - rand(0.25, 0.6), len * 0.72, wd * 0.65, d - 1);
      };
      tree(-10, h * 0.62, -0.75, 90 * sc, 12 * sc, 5);
      tree(w + 10, h * 0.6, Math.PI + 0.7, 80 * sc, 11 * sc, 5);
      // 斜陽光束
      const R = (this.ray = layer(60, 500));
      const rg = R.g.createLinearGradient(0, 0, 0, 500);
      rg.addColorStop(0, 'rgba(255,230,170,0.5)'); rg.addColorStop(1, 'rgba(255,230,170,0)');
      R.g.fillStyle = rg; R.g.beginPath(); R.g.moveTo(22, 0); R.g.lineTo(38, 0); R.g.lineTo(60, 500); R.g.lineTo(0, 500); R.g.fill();
      this.leaves = [];
      for (let i = 0; i < (this.low ? 12 : 26); i++) this.leaves.push(this.newLeaf(true));
    }
    newLeaf(anywhere, x, y) {
      return { x: x != null ? x : rand(-0.2, 1) * this.w, y: y != null ? y : anywhere ? rand(0, this.h) : rand(-30, -10), vx: rand(10, 30), vy: rand(25, 50), rot: rand(0, TAU), vr: rand(-2, 2), flip: rand(0, TAU), vf: rand(2, 4), s: rand(9, 15) * this.sc, k: (Math.random() * 3) | 0 };
    }
    update(dt) {
      const s = dt / 1000;
      this.wind *= Math.pow(0.3, s);
      const upd = (p) => { p.x += (p.vx + this.wind) * s; p.y += p.vy * s; p.rot += p.vr * s; p.flip += p.vf * s; };
      for (const p of this.leaves) { upd(p); if (p.y > this.h + 20 || p.x > this.w + 30) Object.assign(p, this.newLeaf(false)); }
      for (const p of this.extra) { upd(p); p.vy += 40 * s; }
      this.extra = this.extra.filter((p) => p.y < this.h + 20 && p.x < this.w + 40);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        g.save(); g.globalAlpha = 0.12 + 0.06 * Math.sin(t / 1800 + i) + beat * 0.05;
        g.translate(w * (0.05 + i * 0.12), -20); g.rotate(-0.5);
        g.drawImage(this.ray.cv, -30, 0, 60 * (1 + i * 0.2), h * 1.3); g.restore();
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      const drawL = (p) => {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.flip));
        g.drawImage(this.leafImgs[p.k].cv, -p.s, -p.s, p.s * 2, p.s * 2); g.restore();
      };
      for (const p of this.leaves) drawL(p);
      for (const p of this.extra) drawL(p);
    }
    burst(d, B) {
      this.wind = Math.min(500, this.wind + 70 * d.lines + (d.lines >= 4 ? 150 : 0));
      const n = Math.min(this.low ? 10 : 30, d.lines * (this.low ? 3 : 8));
      for (let i = 0; i < n; i++) {
        const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18;
        const p = this.newLeaf(false, B.x + rand(0, B.w), B.y + (row + 0.5) * B.c);
        p.vx = rand(60, 220); p.vy = rand(-90, 10);
        this.extra.push(p);
      }
    }
  }

  // =========================================================
  // 海上風暴：翻滾雷雲、分岔閃電、斜雨、層層巨浪與浪花、懸崖燈塔旋轉光束、顛簸的帆船
  // =========================================================
  class Storm {
    constructor(low) { this.low = low; this.flash = 0; this.bolts = []; this.boltTimer = 3; this.intensity = 0; this.spray = []; }
    setIntensity(v) { this.intensity = v; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#0a0f1c'], [0.4, '#1c2638'], [0.66, '#2e3c50'], [0.7, '#1a2636'], [1, '#060a12']]);
      g.fillRect(0, 0, w, h);
      // 雷雲（預先畫好兩層，繪製時緩慢平移）
      this.cloudL = [];
      for (let k = 0; k < 2; k++) {
        const C = layer(w * 1.5, h * 0.3);
        for (let i = 0; i < 9; i++) puffCloud(C.g, rand(0, w * 1.5), rand(0.25, 0.85) * h * 0.3, rand(140, 240) * sc, rand(26, 44) * sc, k ? 'rgba(80,92,112,1)' : 'rgba(60,70,90,1)', k ? 'rgba(30,36,50,1)' : 'rgba(22,26,38,1)', 'rgba(170,190,230,0.15)', 11);
        this.cloudL.push({ img: C, x: 0, v: (k ? 9 : 5) * sc, y: k ? h * 0.0 : -h * 0.05 });
      }
      // 右側懸崖與燈塔
      const cx = (this.lx = w * 0.86), base = h * 0.8;
      g.fillStyle = '#0a0e14';
      g.beginPath(); g.moveTo(w * 0.62, h); g.lineTo(w * 0.7, base + 10 * sc); g.lineTo(w * 0.78, base - 20 * sc); g.lineTo(w * 0.95, base - 26 * sc); g.lineTo(w + 5, base - 10 * sc); g.lineTo(w + 5, h); g.fill();
      const tb = base - 24 * sc, th = 70 * sc;
      this.ly = tb - th + 4 * sc;
      const lg = g.createLinearGradient(cx - 9 * sc, 0, cx + 9 * sc, 0);
      lg.addColorStop(0, '#9aa4b0'); lg.addColorStop(0.4, '#e8ecf0'); lg.addColorStop(1, '#6a7480');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(cx - 10 * sc, tb); g.lineTo(cx - 6 * sc, tb - th); g.lineTo(cx + 6 * sc, tb - th); g.lineTo(cx + 10 * sc, tb); g.fill();
      g.fillStyle = '#b02a2a';
      for (let k = 0; k < 3; k++) { const y = tb - th * (0.2 + k * 0.28); g.fillRect(cx - 9 * sc + k * 1.2 * sc, y, 18 * sc - k * 2.4 * sc, 7 * sc); }
      g.fillStyle = '#1a1e24'; g.fillRect(cx - 9 * sc, tb - th - 4 * sc, 18 * sc, 4 * sc);
      g.fillStyle = '#fff4c0'; g.fillRect(cx - 5 * sc, tb - th - 14 * sc, 10 * sc, 10 * sc);
      g.fillStyle = '#1a1e24'; g.beginPath(); g.moveTo(cx - 8 * sc, tb - th - 14 * sc); g.lineTo(cx, tb - th - 22 * sc); g.lineTo(cx + 8 * sc, tb - th - 14 * sc); g.fill();
      this.ly = tb - th - 9 * sc;
      this.beamImg = layer(400, 60);
      const bg = this.beamImg.g.createLinearGradient(0, 0, 400, 0);
      bg.addColorStop(0, 'rgba(255,245,200,0.8)'); bg.addColorStop(1, 'rgba(255,245,200,0)');
      this.beamImg.g.fillStyle = bg; this.beamImg.g.beginPath(); this.beamImg.g.moveTo(0, 26); this.beamImg.g.lineTo(400, 0); this.beamImg.g.lineTo(400, 60); this.beamImg.g.lineTo(0, 34); this.beamImg.g.fill();
      this.rain = [];
      for (let i = 0; i < (this.low ? 70 : 160); i++) this.rain.push({ x: rand(0, w), y: rand(0, h), v: rand(600, 900) * sc, l: rand(10, 22) * sc });
      this.waves = [
        { y: 0.7, amp: 10, len: 140, sp: 0.6, col: ['#4a6a86', '#1c2c40'], foam: 0.45 },
        { y: 0.77, amp: 16, len: 180, sp: 0.9, col: ['#3e6280', '#14243a'], foam: 0.6 },
        { y: 0.86, amp: 24, len: 220, sp: 1.2, col: ['#2e5474', '#0c1a2c'], foam: 0.75 },
        { y: 0.95, amp: 30, len: 260, sp: 1.6, col: ['#22466a', '#071220'], foam: 0.85 },
      ];
      this.ship = { x: w * 0.25 };
    }
    waveY(wv, x, t) {
      const sc = this.sc, k = 1 + Math.min(5, this.intensity) * 0.12 + this.flash * 0.2;
      return this.h * wv.y - wv.amp * sc * k * (Math.sin(x / (wv.len * sc) * TAU + t * wv.sp) * 0.7 + Math.sin(x / (wv.len * sc * 0.43) * TAU - t * wv.sp * 1.3) * 0.3);
    }
    bolt() {
      const w = this.w, h = this.h;
      const pts = [[rand(0.05, 0.95) * w, 0]];
      let x = pts[0][0], y = 0;
      const end = h * rand(0.45, 0.7);
      const branches = [];
      while (y < end) { x += rand(-25, 25) * this.sc; y += rand(15, 30) * this.sc; pts.push([x, y]); if (Math.random() < 0.18) branches.push([[x, y], [x + rand(-60, 60) * this.sc, y + rand(30, 70) * this.sc]]); }
      this.bolts.push({ pts, branches, life: 0.4 });
      this.flash = Math.max(this.flash, 1);
    }
    update(dt) {
      const s = dt / 1000;
      this.T = (this.T || 0) + s;
      this.flash *= Math.pow(0.02, s);
      for (const b of this.bolts) b.life -= s;
      this.bolts = this.bolts.filter((b) => b.life > 0);
      this.boltTimer -= s * (1 + this.intensity * 0.3);
      if (this.boltTimer <= 0) { this.boltTimer = rand(3, 7); this.bolt(); }
      for (const c of this.cloudL) { c.x -= c.v * s; if (c.x < -this.w * 0.5) c.x += this.w * 0.5; }
      for (const r of this.rain) { r.y += r.v * s; r.x -= r.v * 0.35 * s; if (r.y > this.h) { r.y = -r.l; r.x = rand(0, this.w * 1.3); } }
      for (const p of this.spray) { p.life -= s; p.vy += 300 * this.sc * s; p.x += p.vx * s; p.y += p.vy * s; }
      this.spray = this.spray.filter((p) => p.life > 0);
      // 浪頭濺起水花
      if (Math.random() < s * 8) { const x = rand(0, this.w), wv = this.waves[2 + ((Math.random() * 2) | 0)]; const y = this.waveY(wv, x, this.T); for (let i = 0; i < 6; i++) this.spray.push({ x, y, vx: rand(-60, 60) * this.sc, vy: -rand(80, 180) * this.sc, life: rand(0.5, 0.9), r: rand(1, 2.5) * this.sc }); }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc, T = this.T || 0;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      for (const c of this.cloudL) { g.drawImage(c.img.cv, c.x, c.y, w * 1.5, h * 0.3); }
      if (this.flash > 0.02) { g.fillStyle = `rgba(200,215,255,${this.flash * 0.35})`; g.fillRect(0, 0, w, h); }
      g.lineCap = 'round';
      for (const b of this.bolts) {
        const a = b.life / 0.4;
        g.strokeStyle = `rgba(230,240,255,${a})`; g.lineWidth = 2.5 * sc; g.shadowColor = 'rgba(160,190,255,1)'; g.shadowBlur = 14 * sc;
        g.beginPath(); b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        g.lineWidth = 1.2 * sc;
        for (const [p0, p1] of b.branches) { g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); }
        g.shadowBlur = 0;
      }
      // 燈塔光束（旋轉；朝向畫面時最亮）
      const ang = T * 1.1;
      const toward = Math.cos(ang);
      g.globalCompositeOperation = 'lighter';
      g.save(); g.translate(this.lx, this.ly); g.scale(toward >= 0 ? -1 : 1, 1);
      g.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(ang));
      g.drawImage(this.beamImg.cv, 0, -30 * sc * (0.4 + Math.abs(toward)), w * 0.9, 60 * sc * (0.4 + Math.abs(toward)));
      g.restore(); g.globalAlpha = 1;
      glow(g, this.lx, this.ly, 30 * sc, '255,240,190', 0.8);
      g.globalCompositeOperation = 'source-over';
      // 浪：由遠到近，最後一層之前畫船
      this.waves.forEach((wv, idx) => {
        const top = h * wv.y - wv.amp * sc * 1.5;
        const wg = g.createLinearGradient(0, top, 0, top + h * 0.12);
        wg.addColorStop(0, wv.col[0]); wg.addColorStop(1, wv.col[1]);
        g.fillStyle = wg;
        g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, this.waveY(wv, x, T));
        g.lineTo(w, h); g.closePath(); g.fill();
        // 浪頭白沫：只在浪峰附近
        g.strokeStyle = `rgba(225,240,250,${wv.foam})`; g.lineWidth = (2 + idx * 1.5) * sc;
        g.beginPath();
        let on = false;
        for (let x = 0; x <= w + 8; x += 6) {
          const y = this.waveY(wv, x, T), y2 = this.waveY(wv, x + 6, T);
          const crest = y < this.h * wv.y - wv.amp * sc * 0.25;
          if (crest) { on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } else on = false;
          void y2;
        }
        g.stroke();
        if (idx === 1) {
          // 帆船：隨浪起伏、傾斜
          const sx = this.ship.x, sy = this.waveY(wv, sx, T), tilt = Math.atan2(this.waveY(wv, sx + 10, T) - this.waveY(wv, sx - 10, T), 20);
          g.save(); g.translate(sx, sy - 2 * sc); g.rotate(tilt); g.scale(sc, sc);
          g.fillStyle = '#1a0e0a'; g.beginPath(); g.moveTo(-22, 0); g.lineTo(22, 0); g.lineTo(16, 8); g.lineTo(-16, 8); g.fill();
          g.fillRect(-1, -40, 2, 40);
          g.fillStyle = 'rgba(220,210,190,0.9)'; g.beginPath(); g.moveTo(1, -38); g.quadraticCurveTo(18, -20, 1, -4); g.fill();
          g.beginPath(); g.moveTo(-1, -34); g.quadraticCurveTo(-14, -18, -1, -6); g.fill();
          g.fillStyle = '#ffd27a'; g.fillRect(-8, 2, 3, 3);
          g.restore();
        }
      });
      g.fillStyle = 'rgba(230,240,250,0.8)';
      for (const p of this.spray) { g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(180,200,230,0.35)'; g.lineWidth = 1;
      g.beginPath();
      for (const r of this.rain) { g.moveTo(r.x, r.y); g.lineTo(r.x + r.l * 0.35, r.y - r.l); }
      g.stroke();
    }
    burst(d) { this.flash = Math.min(1.5, this.flash + 0.3 * d.lines); if (d.lines >= 3) this.bolt(); }
  }

  // ============ 東方神龍（重製版：赤金鱗光、灼目龍瞳與火焰鬃毛）============
  const ED_RED = { hi: '#ff8a5c', mid: '#e2262f', lo: '#7d0a1a', edge: '#3e040c', belly: '#fff0c8', belly2: '#f2b860', horn0: '#fff8e8', horn1: '#ffd49c', horn2: '#e88a4a', mane0: '#9e101c', mane1: '#ff6e28', mane2: '#ffe270', spike0: '#fff4c8', spike1: '#f5a638', whisk: '#ffea98', eye0: '#ffffff', eye1: '#ffbb1c' };
  const ED_GOLD = { hi: '#fff0a0', mid: '#f0b030', lo: '#a86010', edge: '#5a3008', belly: '#fff6d8', belly2: '#f4d890', horn0: '#fff8e8', horn1: '#ffd8a0', horn2: '#e89050', mane0: '#a04010', mane1: '#ff9030', mane2: '#fff0a0', spike0: '#fff8e0', spike1: '#e8a040', whisk: '#fff0c0', eye0: '#e0f8ff', eye1: '#30a0d0' };

  function edBez(p0, p1, p2, p3, t) { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; }
  // 沿點列畫一條由粗到細的實心管（填多邊形）
  function edTaper(g, pts, w0, w1, fill, stroke) {
    const n = pts.length, L = [], R = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
      L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
    }
    g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = n - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.closePath();
    g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }
  const edCurve = (p0, p1, p2, p3, n) => { const o = []; for (let i = 0; i <= (n || 14); i++) o.push(edBez(p0, p1, p2, p3, i / (n || 14))); return o; };

  // —— 龍頭（朝右，局部座標；長度約 150）——
  function edHead(g, S, t, P, open) {
    open = open == null ? 0.3 : open;
    g.save(); g.scale(S, S); g.lineJoin = 'round'; g.lineCap = 'round';
    const wob = (k, a) => Math.sin(t * 2.2 + k) * a;
    // 1. 鬃毛：火焰狀，往後飄
    for (let k = 0; k < 8; k++) {
      const a0 = Math.PI + (k - 3.5) * 0.2, len = 78 + (k % 3) * 22, bx = -26 + k * 2, by = -34 + k * 7;
      const tx = bx + Math.cos(a0) * len + wob(k, 6), ty = by + Math.sin(a0) * len * 0.7 + wob(k + 2, 8) - 10;
      const pts = edCurve([bx, by], [bx - 22, by - 14 + wob(k, 5)], [tx + 26, ty + 10], [tx, ty], 12);
      const gr = g.createLinearGradient(bx, by, tx, ty); gr.addColorStop(0, P.mane0); gr.addColorStop(0.55, P.mane1); gr.addColorStop(1, P.mane2);
      edTaper(g, pts, 17, 1.5, gr);
    }
    // 2. 角：像鹿角，主幹 + 兩個分叉，奶白漸層到粉紅
    const horn = (sx, sy, flip) => {
      const f = flip || 1;
      const main = edCurve([sx, sy], [sx - 36, sy - 38 * f], [sx - 82, sy - 30 * f], [sx - 118, sy - 62 * f], 18);
      const gr = g.createLinearGradient(sx, sy, sx - 118, sy - 62 * f); gr.addColorStop(0, P.horn0); gr.addColorStop(0.6, P.horn1); gr.addColorStop(1, P.horn2);
      edTaper(g, main, 15, 2.5, gr, 'rgba(120,40,40,0.5)');
      for (const [ti, dx, dy, w] of [[0.5, -12, -34, 8], [0.78, -6, -28, 6]]) {
        const [bx, by] = main[Math.round(ti * 18)];
        const br = edCurve([bx, by], [bx - 6, by - 14 * f], [bx + dx * 0.5, by + dy * f * 0.7], [bx + dx, by + dy * f], 10);
        edTaper(g, br, w, 1.5, gr, 'rgba(120,40,40,0.5)');
      }
      // 角上的節紋
      g.strokeStyle = 'rgba(150,60,60,0.35)'; g.lineWidth = 1.2;
      for (let i = 3; i < 15; i += 3) { const [px, py] = main[i], [qx, qy] = main[i + 1]; const nx = -(qy - py), ny = qx - px, l = Math.hypot(nx, ny) || 1; g.beginPath(); g.moveTo(px - nx / l * 6, py - ny / l * 6); g.lineTo(px + nx / l * 6, py + ny / l * 6); g.stroke(); }
    };
    horn(-12, -36, 1);
    // 3. 臉頰鰭
    for (const [tx, ty, w] of [[-52, 2, 14], [-60, 24, 14], [-48, 46, 12]]) {
      const pts = edCurve([-4, 12 + (ty - 2) * 0.3], [-20, 10 + ty * 0.4], [tx + 18, ty - 6], [tx, ty], 10);
      const gr = g.createLinearGradient(-4, 12, tx, ty); gr.addColorStop(0, P.lo); gr.addColorStop(0.5, P.mane1); gr.addColorStop(1, P.mane2);
      edTaper(g, pts, w, 1.5, gr);
    }
    // 4. 下顎（張開）
    g.save(); g.translate(4, 10); g.rotate(open); g.translate(-4, -10);
    const jaw = new Path2D(); jaw.moveTo(4, 10); jaw.lineTo(88, 10); jaw.bezierCurveTo(96, 10, 102, 12, 100, 16); jaw.bezierCurveTo(100, 22, 94, 26, 84, 27); jaw.bezierCurveTo(66, 32, 40, 38, 20, 36); jaw.bezierCurveTo(6, 34, -6, 30, -8, 22); jaw.closePath();
    const jg = g.createLinearGradient(0, 8, 0, 38); jg.addColorStop(0, P.mid); jg.addColorStop(0.6, P.lo); jg.addColorStop(1, P.lo);
    g.fillStyle = jg; g.fill(jaw); g.strokeStyle = P.edge; g.lineWidth = 1.5; g.stroke(jaw);
    g.strokeStyle = P.belly; g.lineWidth = 5; g.beginPath(); g.moveTo(24, 33); g.bezierCurveTo(44, 34, 66, 30, 84, 24); g.stroke();
    g.strokeStyle = 'rgba(160,100,40,0.5)'; g.lineWidth = 1; for (let x = 30; x < 84; x += 8) { g.beginPath(); g.moveTo(x, 30 - (x - 30) * 0.1); g.lineTo(x, 36 - (x - 30) * 0.1); g.stroke(); }
    // 舌頭
    g.fillStyle = '#ff7a8a'; g.beginPath(); g.moveTo(12, 10); g.quadraticCurveTo(40, 2 + wob(1, 2), 66, 8); g.quadraticCurveTo(40, 14, 12, 14); g.fill();
    // 下排獠牙
    g.fillStyle = P.belly; for (const x of [58, 78]) { g.beginPath(); g.moveTo(x - 4, 10); g.lineTo(x + 1, -6); g.lineTo(x + 5, 10); g.closePath(); g.fill(); g.strokeStyle = 'rgba(120,60,40,0.5)'; g.lineWidth = 0.8; g.stroke(); }
    g.restore();
    // 嘴內暗部
    g.fillStyle = '#4a0610'; g.beginPath(); g.moveTo(2, 8); g.lineTo(90, -6); g.lineTo(98, 14 + open * 30); g.lineTo(6, 14 + open * 8); g.closePath(); g.fill();
    // 5. 上顎／頭顱
    const head = new Path2D();
    head.moveTo(-42, 8); head.bezierCurveTo(-46, -10, -44, -26, -34, -30); head.bezierCurveTo(-26, -40, -12, -44, 0, -42);
    head.bezierCurveTo(12, -40, 24, -42, 34, -36); head.bezierCurveTo(46, -30, 58, -26, 70, -26);
    head.bezierCurveTo(84, -26, 94, -26, 100, -34); head.bezierCurveTo(108, -34, 108, -24, 104, -18);
    head.bezierCurveTo(102, -12, 96, -8, 88, -6); head.bezierCurveTo(70, 0, 40, 6, 12, 10); head.bezierCurveTo(-8, 14, -30, 14, -42, 8); head.closePath();
    const hg = g.createLinearGradient(0, -44, 0, 14); hg.addColorStop(0, P.hi); hg.addColorStop(0.35, P.mid); hg.addColorStop(1, P.lo);
    g.fillStyle = hg; g.fill(head);
    g.save(); g.clip(head);
    // 立體感：上方亮面、下方暗面、吻部高光
    const sh = g.createRadialGradient(34, -30, 2, 34, -28, 60); sh.addColorStop(0, 'rgba(255,230,210,0.5)'); sh.addColorStop(1, 'rgba(255,230,210,0)'); g.fillStyle = sh; g.fillRect(-60, -60, 180, 90);
    const sh2 = g.createRadialGradient(82, -24, 1, 82, -22, 18); sh2.addColorStop(0, 'rgba(255,240,230,0.6)'); sh2.addColorStop(1, 'rgba(255,240,230,0)'); g.fillStyle = sh2; g.fillRect(60, -50, 60, 50);
    const sd = g.createLinearGradient(0, -4, 0, 14); sd.addColorStop(0, 'rgba(60,0,10,0)'); sd.addColorStop(1, 'rgba(60,0,10,0.45)'); g.fillStyle = sd; g.fillRect(-50, -4, 160, 24);
    // 鱗片
    g.strokeStyle = 'rgba(100,0,14,0.38)'; g.lineWidth = 1;
    for (let row = 0; row < 7; row++) for (let col = 0; col < 14; col++) {
      const x = -40 + col * 9 + (row % 2) * 4.5, y = -36 + row * 7;
      if (x > 56 + row * 2) continue;
      g.beginPath(); g.arc(x, y, 4.2, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
    }
    g.restore();
    g.strokeStyle = P.edge; g.lineWidth = 1.6; g.stroke(head);
    // 6. 頭頂小尖刺（沿著中線）
    for (let i = 0; i < 5; i++) { const x = -32 + i * 9, y = -34 - (i < 2 ? i * 1.5 : (4 - i) * 1.5) - 3; g.fillStyle = P.spike0; g.beginPath(); g.moveTo(x - 4, y + 5); g.lineTo(x - 1, y - 11 + i); g.lineTo(x + 4, y + 5); g.closePath(); g.fill(); g.strokeStyle = 'rgba(120,40,30,0.5)'; g.lineWidth = 0.8; g.stroke(); }
    // 7. 上排獠牙
    g.fillStyle = P.belly; g.strokeStyle = 'rgba(120,60,40,0.55)'; g.lineWidth = 0.9;
    for (const [x, y, h2, w2] of [[86, -6, 22, 7], [60, -1, 12, 5], [38, 3, 9, 4.5], [18, 7, 8, 4]]) { g.beginPath(); g.moveTo(x - w2 / 2, y); g.quadraticCurveTo(x + 1, y + h2 * 0.4, x + 1.5, y + h2); g.quadraticCurveTo(x + w2 * 0.6, y + h2 * 0.3, x + w2 / 2, y); g.closePath(); g.fill(); g.stroke(); }
    // 8. 鼻孔與鼻頭
    g.fillStyle = '#4a0610'; g.beginPath(); g.ellipse(93, -22, 5.2, 3.4, -0.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,200,170,0.7)'; g.lineWidth = 1.5; g.beginPath(); g.arc(94, -24, 7.5, 3.5, 5.2); g.stroke();
    // 9. 眉骨與眼睛
    g.fillStyle = P.lo; g.beginPath(); g.moveTo(2, -26); g.quadraticCurveTo(18, -40, 42, -28); g.quadraticCurveTo(24, -26, 2, -26); g.fill();
    g.strokeStyle = P.edge; g.lineWidth = 1.2; g.stroke();
    const eg = g.createRadialGradient(22, -17, 1, 22, -16, 11); eg.addColorStop(0, P.eye0); eg.addColorStop(1, P.eye1);
    g.fillStyle = '#fff2e0'; g.beginPath(); g.ellipse(22, -16, 12.5, 8.6, -0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = eg; g.beginPath(); g.ellipse(23, -16, 8.8, 8, -0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a0408'; g.beginPath(); g.ellipse(24, -16, 2.6, 7, -0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(19.5, -19.5, 2.6, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(27, -12.5, 1.3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = P.edge; g.lineWidth = 1.8; g.beginPath(); g.ellipse(22, -16, 12.5, 8.6, -0.2, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    // 10. 長鬚（兩條），隨時間飄動
    for (const [k, pp, wv] of [[0, [[92, -12], [118, -70], [40, -112], [-34, -84]], 1], [1, [[84, 34], [112, 76], [60, 108], [-10, 84]], -1]]) {
      const pts = edCurve(pp[0], pp[1], pp[2], pp[3], 20).map((p, i, A) => { const u = i / 20; return [p[0], p[1] + Math.sin(u * 9 + t * 3 + k) * 5 * u * wv]; });
      edTaper(g, pts, 4.2, 0.8, P.whisk, 'rgba(160,100,40,0.4)');
      const e = pts[pts.length - 1]; g.fillStyle = P.mane2; g.beginPath(); g.arc(e[0], e[1], 3.2, 0, Math.PI * 2); g.fill();
    }
    // 11. 下巴鬍鬚
    for (let k = 0; k < 4; k++) { const bx = 50 - k * 8, by = 36; const pts = edCurve([bx, by], [bx - 6, by + 14], [bx - 22 + wob(k, 3), by + 20], [bx - 36 + wob(k + 1, 5), by + 18 + k * 4], 10); edTaper(g, pts, 5, 0.8, P.whisk, 'rgba(160,100,40,0.35)'); }
    g.restore();
  }

  // —— 龍身：沿著脊線，管狀 + 光影 + 鱗片 + 背刺 + 腹甲 ——
  function edBody(g, spine, widthAt, P, opts) {
    opts = opts || {};
    const n = spine.length;
    const off = (i, k) => { const a = spine[Math.max(0, i - 1)], b = spine[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; return [-dy * k, dx * k, dx, dy]; };
    // 背刺（背在行進方向左側），畫在身體後面
    for (let i = 2; i < n - 3; i += 2) {
      const w = widthAt(i), [ox, oy, dx, dy] = off(i, 1); const h = w * 0.62 * (1 - i / n * 0.5);
      const bx = spine[i][0] + ox * w * 0.46, by = spine[i][1] + oy * w * 0.46;
      const gr = g.createLinearGradient(bx, by, bx + ox * h, by + oy * h); gr.addColorStop(0, P.spike1); gr.addColorStop(1, P.spike0);
      g.fillStyle = gr; g.strokeStyle = 'rgba(100,30,20,0.55)'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(bx + dx * w * 0.3, by + dy * w * 0.3); g.lineTo(bx + ox * h - dx * w * 0.25, by + oy * h - dy * w * 0.25); g.lineTo(bx - dx * w * 0.3, by - dy * w * 0.3); g.closePath(); g.fill(); g.stroke();
    }
    const stroke = (shiftX, shiftY, wk, col, dash) => {
      g.beginPath(); for (let i = 0; i < n; i++) { const x = spine[i][0] + shiftX * widthAt(i), y = spine[i][1] + shiftY * widthAt(i); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
      // 逐段畫，線寬隨位置改變
      for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(spine[i - 1][0] + shiftX * widthAt(i - 1), spine[i - 1][1] + shiftY * widthAt(i - 1)); g.lineTo(spine[i][0] + shiftX * widthAt(i), spine[i][1] + shiftY * widthAt(i)); g.lineWidth = widthAt(i) * wk; g.stroke(); }
    };
    stroke(0, 0, 1.12, P.edge);
    stroke(0, 0, 1.0, P.mid);
    // 下半部暗面（光從左上來：暗面在右下）
    stroke(0.14, 0.2, 0.7, P.lo);
    stroke(0, 0, 0.62, P.mid);
    stroke(-0.1, -0.16, 0.42, P.hi);
    stroke(-0.14, -0.22, 0.14, 'rgba(255,225,205,0.7)');
    // 腹甲：身體右下側的奶油色橫紋
    g.save();
    for (let i = 1; i < n - 1; i++) {
      const w = widthAt(i), [ox, oy] = off(i, 1);
      const bx = spine[i][0] - ox * w * 0.36, by = spine[i][1] - oy * w * 0.36;
      const gr = g.createLinearGradient(bx, by, bx - ox * w * 0.2, by - oy * w * 0.2); gr.addColorStop(0, P.belly); gr.addColorStop(1, P.belly2);
      g.strokeStyle = gr; g.lineWidth = Math.max(1, w * 0.1);
      g.beginPath(); g.moveTo(bx + ox * w * 0.1, by + oy * w * 0.1); g.lineTo(bx - ox * w * 0.14, by - oy * w * 0.14); g.stroke();
    }
    g.restore();
    // 鱗片：交錯的小弧線，帶高光
    for (let i = 2; i < n - 1; i++) {
      const w = widthAt(i), [ox, oy, dx, dy] = off(i, 1);
      for (const k of [-0.28, 0, 0.28]) {
        const cx = spine[i][0] + ox * w * k * (i % 2 ? 1 : 0.6) + dx * (i % 2) * w * 0.12, cy = spine[i][1] + oy * w * k * (i % 2 ? 1 : 0.6) + dy * (i % 2) * w * 0.12;
        const ang = Math.atan2(dy, dx); const r = w * 0.17;
        g.strokeStyle = 'rgba(90,0,14,0.4)'; g.lineWidth = Math.max(0.8, w * 0.025); g.beginPath(); g.arc(cx, cy, r, ang - Math.PI * 0.48, ang + Math.PI * 0.48); g.stroke();
        g.strokeStyle = 'rgba(255,170,140,0.26)'; g.beginPath(); g.arc(cx - dx * 1, cy - dy * 1, r * 0.8, ang + Math.PI * 0.62, ang + Math.PI * 1.38); g.stroke();
      }
    }
  }

  // —— 腿爪（四根爪）——
  function edLeg(g, x, y, ang, S, P, t) {
    g.save(); g.translate(x, y); g.rotate(ang); g.scale(S, S); g.lineCap = 'round'; g.lineJoin = 'round';
    const up = edCurve([0, 0], [10, 12], [24, 14], [34, 26 + Math.sin(t * 2) * 2], 8);
    const lo = edCurve([34, 26], [40, 36], [52, 38], [64, 44], 8);
    edTaper(g, up, 16, 11, P.mid, P.edge); edTaper(g, lo, 11, 8, P.mid, P.edge);
    // 肘毛（火焰）
    for (let k = 0; k < 3; k++) { const pts = edCurve([32, 26], [26 - k * 5, 38 + k * 4], [14 - k * 7, 44 + k * 7], [4 - k * 9, 48 + k * 9 + Math.sin(t * 3 + k) * 3], 8); edTaper(g, pts, 9, 1, P.mane1); }
    // 爪
    g.fillStyle = P.mid; g.strokeStyle = P.edge; g.lineWidth = 1; g.beginPath(); g.ellipse(66, 46, 9, 7, 0.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = P.belly; for (const [dx, dy, a] of [[-3, -8, -0.5], [6, -9, 0], [14, -4, 0.5], [16, 5, 1.1]]) { g.save(); g.translate(66 + dx, 46 + dy); g.rotate(a + 0.2); g.beginPath(); g.moveTo(-2.6, 0); g.quadraticCurveTo(0, -12, 7, -14); g.quadraticCurveTo(3, -6, 2.6, 0); g.closePath(); g.fill(); g.strokeStyle = 'rgba(100,50,30,0.6)'; g.lineWidth = 0.8; g.stroke(); g.restore(); }
    g.restore();
  }

  // —— 組合：依脊線畫整條龍 ——
  function edDragon(g, spine, o) {
    const P = o.palette || ED_RED, n = spine.length, size = o.size || 24, t = o.time || 0;
    const widthAt = (i) => { const u = i / (n - 1); return size * 1.9 * Math.max(0.1, Math.sin(Math.min(1, u * 1.2 + 0.18) * Math.PI * 0.5) * (1 - u * 0.86)) * (u < 0.06 ? 0.85 : 1); };
    // 尾端火焰
    const tl = spine[n - 1], t2 = spine[n - 4]; const tang = Math.atan2(tl[1] - t2[1], tl[0] - t2[0]);
    for (let k = -1; k <= 1; k++) { const a = tang + k * 0.5 + Math.sin(t * 3 + k) * 0.15, len = size * (1.6 - Math.abs(k) * 0.4); const pts = edCurve([tl[0], tl[1]], [tl[0] + Math.cos(a) * len * 0.4, tl[1] + Math.sin(a) * len * 0.4], [tl[0] + Math.cos(a + 0.4) * len * 0.8, tl[1] + Math.sin(a + 0.4) * len * 0.8], [tl[0] + Math.cos(a) * len, tl[1] + Math.sin(a) * len], 10); edTaper(g, pts, size * 0.35, 1, P.mane1); }
    // 後腿 / 前腿（在身體後面）
    if (o.legs !== false) for (const [i, side] of [[Math.floor(n * 0.22), 1], [Math.floor(n * 0.5), 1], [Math.floor(n * 0.5), -1]]) { const p = spine[i], q = spine[i + 1]; const a = Math.atan2(q[1] - p[1], q[0] - p[0]); edLeg(g, p[0], p[1], a + (side > 0 ? Math.PI / 2 - 0.5 : -Math.PI / 2 + 0.5), size / 28 * (side > 0 ? 1 : 0.8), P, t); }
    edBody(g, spine, widthAt, P, o);
    // 頭
    const h0 = spine[0], h1 = spine[3]; const ang = Math.atan2(h0[1] - h1[1], h0[0] - h1[0]);
    g.save(); g.translate(h0[0], h0[1]); g.rotate(ang); const flip = Math.cos(ang) < 0 ? -1 : 1; if (flip < 0) g.scale(1, -1);
    edHead(g, size / 20 * (o.headScale || 1), t, P, o.open);
    g.restore();
  }

  // =========================================================
  // 飛龍（重製版）：赤金巨月、雲海仙峰古塔、雷電穿雲、赤金神龍騰雲逐珠
  // =========================================================
  class Dragon {
    constructor(low) {
      this.low = low; this.flash = 0; this.t = 0; this.speed = 1;
      this.bloomScale = 0.72; this.intensity = 1;
      this.bolts = []; this.boltT = rand(3, 6); this.embers = [];
    }
    setIntensity(v) { this.intensity = v; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;

      // 1. 壯闊玄夜赤金蒼穹
      g.fillStyle = vgrad(g, h, [
        [0, '#050616'], [0.28, '#131032'], [0.56, '#3b153c'], [0.78, '#7a222f'], [0.92, '#c8502c'], [1, '#f09440'],
      ]);
      g.fillRect(0, 0, w, h);

      // 星塵
      for (let i = 0; i < (this.low ? 90 : 210); i++) {
        g.fillStyle = `rgba(255,236,205,${rand(0.15, 0.7)})`;
        const r = Math.random() < 0.12 ? 1.5 : 0.85;
        g.beginPath(); g.arc(rand(0, w), rand(0, h * 0.56), r, 0, TAU); g.fill();
      }

      // 2. 血金巨月與日冕光環（居中略偏右上，營造神話張力）
      const mx = (this.mx = w * 0.72), my = (this.my = h * 0.24), mr = (this.mr = Math.min(w, h) * 0.16);
      glow(g, mx, my, mr * 3.6, '255,120,45', 0.28);
      glow(g, mx, my, mr * 1.9, '255,200,90', 0.45);
      const mg = g.createRadialGradient(mx - mr * 0.25, my - mr * 0.25, mr * 0.1, mx, my, mr);
      mg.addColorStop(0, '#fff9de'); mg.addColorStop(0.55, '#ffd478'); mg.addColorStop(0.9, '#ea7b34'); mg.addColorStop(1, '#c44222');
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      // 月面微妙暗紋
      g.save(); g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.clip();
      g.fillStyle = 'rgba(170,60,25,0.12)';
      for (const [dx, dy, r] of [[-0.25, 0.15, 0.34], [0.22, -0.18, 0.28], [0.1, 0.32, 0.25]]) {
        g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill();
      }
      g.restore();

      // 3. 層疊劍峰山脊（遠中近三層，山緣染金）
      const drawRidge = (base, amp, freq, cTop, cBot, rim) => {
        const pts = ridgePts(w, h * base, h * amp, freq, true, 4);
        fillPts(g, pts, h, vgrad(g, h, [[base - amp, cTop], [base + 0.12, cBot]]));
        if (rim) {
          g.strokeStyle = rim; g.lineWidth = 1.4 * sc;
          g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        }
        return pts;
      };
      drawRidge(0.72, 0.16, 0.011, '#2b132b', '#190b1e', 'rgba(255,180,95,0.28)');
      const midPts = drawRidge(0.82, 0.15, 0.016, '#1f0d1c', '#0e050d', 'rgba(255,155,70,0.42)');
      // 左側山峰上的仙俠剪影古塔（亮著點點暖光）
      let bestP = midPts[Math.floor(midPts.length * 0.14)];
      for (let i = Math.floor(midPts.length * 0.08); i < Math.floor(midPts.length * 0.22); i++) {
        if (midPts[i] && midPts[i][1] < bestP[1]) bestP = midPts[i];
      }
      if (bestP) {
        const [px, py] = bestP;
        const ps = 0.85 * sc;
        g.fillStyle = '#0e050c';
        for (let tier = 0; tier < 4; tier++) {
          const ty = py - tier * 11 * ps;
          const tw = (22 - tier * 3.2) * ps;
          g.fillRect(px - tw * 0.45, ty - 8 * ps, tw * 0.9, 9 * ps);
          // 飛簷
          g.beginPath();
          g.moveTo(px - tw * 0.85, ty - 8 * ps);
          g.quadraticCurveTo(px, ty - 13 * ps, px + tw * 0.85, ty - 8 * ps);
          g.lineTo(px + tw * 0.55, ty - 5 * ps); g.lineTo(px - tw * 0.55, ty - 5 * ps); g.closePath(); g.fill();
          // 暖金窗燈
          g.fillStyle = 'rgba(255,210,110,0.9)';
          g.fillRect(px - 1.4 * ps, ty - 5.5 * ps, 2.8 * ps, 3.6 * ps);
          g.fillStyle = '#0e050c';
        }
        g.strokeStyle = '#ffd27a'; g.lineWidth = 1.2 * ps;
        g.beginPath(); g.moveTo(px, py - 44 * ps); g.lineTo(px, py - 56 * ps); g.stroke();
        glow(g, px, py - 24 * ps, 38 * ps, '255,180,80', 0.24);
      }

      // 4. 壯闊底層金色翻騰雲海
      for (let row = 0; row < 2; row++) {
        const y0 = h * (0.85 + row * 0.09);
        const cnt = 5 + row;
        for (let i = 0; i <= cnt; i++) {
          puffCloud(g, (i / cnt) * w + rand(-25, 25) * sc, y0 + rand(-8, 8) * sc,
            w * 0.42, (28 + row * 12) * sc,
            row ? 'rgba(245,165,98,0.85)' : 'rgba(180,75,78,0.72)',
            row ? 'rgba(62,22,38,0.88)' : 'rgba(38,14,34,0.85)',
            'rgba(255,218,125,0.45)', 10);
        }
      }

      // 5. 動態體積祥雲素材（分前後景，讓神龍在雲霧間穿梭）
      this.clouds = [];
      for (let i = 0; i < (this.low ? 5 : 9); i++) {
        const C = layer(240, 100);
        const front = i < 3;
        puffCloud(C.g, 120, 62, 180, 32,
          front ? 'rgba(255,210,145,0.75)' : 'rgba(220,120,96,0.65)',
          front ? 'rgba(84,26,42,0.7)' : 'rgba(42,16,38,0.7)',
          'rgba(255,220,130,0.42)', 10);
        this.clouds.push({
          img: C, x: rand(0, w), y: rand(front ? 0.42 : 0.12, front ? 0.9 : 0.72) * h,
          s: rand(0.65, 1.35) * sc, a: front ? rand(0.32, 0.56) : rand(0.45, 0.72),
          v: rand(7, 18) * sc, front,
        });
      }

      this.pearl = softDot('255,165,55');
      this.segN = this.low ? 42 : 58;
      this.spacing = 12.5 * sc;
      this.maxW = 24 * sc;
      this.embers = [];
      for (let i = 0; i < (this.low ? 16 : 42); i++) {
        this.embers.push({ x: rand(0, w), y: rand(0, h), vx: rand(-12, 16) * sc, vy: -rand(14, 42) * sc, r: rand(1.2, 3) * sc, life: rand(0.5, 2.5), max: 2.5 });
      }
    }
    headPos(t) {
      const w = this.w, h = this.h;
      const a = t * 0.34;
      // 華麗八字迴旋＋大橢圓盤旋，神龍頻頻在左右兩翼與高空現身並保留邊距
      return [
        w * 0.5 + Math.cos(a) * w * 0.37 + Math.sin(a * 2.1) * w * 0.035,
        h * 0.44 + Math.sin(a) * h * 0.33 + Math.cos(a * 1.8) * h * 0.035,
      ];
    }
    spawnBolt(x0) {
      const pts = [[x0 != null ? x0 : rand(0.12, 0.88) * this.w, rand(-0.02, 0.14) * this.h]];
      const steps = 11;
      for (let i = 1; i <= steps; i++) {
        const [px, py] = pts[i - 1];
        pts.push([px + rand(-28, 28) * this.sc, py + (this.h * 0.58) / steps]);
      }
      this.bolts.push({ pts, life: 0.36, max: 0.36 });
    }
    update(dt) {
      const s = dt / 1000;
      this.flash *= Math.pow(0.18, s);
      this.speed = 1 + this.flash * 1.15 + this.intensity * 0.06;
      this.t += s * this.speed;
      for (const c of this.clouds) {
        c.x += c.v * s * (1 + this.flash * 0.6);
        if (c.x > this.w + 150 * c.s) c.x = -150 * c.s;
      }
      this.boltT -= s * (1 + this.intensity * 0.25);
      if (this.boltT <= 0) {
        this.spawnBolt();
        this.boltT = rand(3.5, 7.5);
      }
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].life -= s;
        if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
      }
      // 龍尾與周身灑落的赤金火星
      const hpos = this.headPos(this.t - 0.15);
      for (const e of this.embers) {
        e.life -= s;
        e.x += (e.vx + Math.sin(this.t * 2 + e.y * 0.02) * 14 * this.sc) * s;
        e.y += e.vy * s;
        if (e.life <= 0 || e.y < -15) {
          const fromDragon = Math.random() < 0.65;
          e.x = fromDragon ? hpos[0] + rand(-40, 40) * this.sc : rand(0, this.w);
          e.y = fromDragon ? hpos[1] + rand(-30, 30) * this.sc : this.h + 10;
          e.vx = rand(-22, 26) * this.sc; e.vy = -rand(18, 52) * this.sc;
          e.life = e.max = rand(1.1, 2.6);
        }
      }
    }
    spine() {
      const segs = [this.headPos(this.t)];
      let tt = this.t;
      for (let i = 1; i < this.segN; i++) {
        const [px, py] = segs[i - 1];
        let p = null;
        for (let k = 0; k < 300; k++) {
          tt -= 0.002;
          const q = this.headPos(tt);
          if (Math.hypot(q[0] - px, q[1] - py) >= this.spacing) { p = q; break; }
        }
        segs.push(p || this.headPos(tt));
      }
      const out = [];
      for (let i = 0; i < segs.length; i++) {
        const a = segs[Math.max(0, i - 1)], b = segs[Math.min(segs.length - 1, i + 1)];
        const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1;
        const wig = Math.sin(i * 0.34 - this.t * 3.6) * this.maxW * 0.58 * Math.min(1, i / 5);
        out.push([segs[i][0] + (dy / l) * wig, segs[i][1] - (dx / l) * wig]);
      }
      return out;
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);

      // 巨月隨節拍微脈動 + 閃電照亮雲層
      g.globalCompositeOperation = 'lighter';
      glow(g, this.mx, this.my, this.mr * (2.2 + beat * 0.5 + this.flash * 0.5), '255,165,70', 0.14 + beat * 0.12 + this.flash * 0.16);
      for (const b of this.bolts) {
        const a = b.life / b.max;
        glow(g, b.pts[0][0], b.pts[2][1], 170 * sc, '255,195,95', a * 0.36);
        g.strokeStyle = `rgba(255,215,120,${a * 0.55})`; g.lineWidth = 5 * sc; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        g.strokeStyle = `rgba(255,252,230,${a * 0.95})`; g.lineWidth = 1.8 * sc; g.stroke();
      }
      g.globalCompositeOperation = 'source-over';

      // 背景祥雲
      const drawCloud = (c) => { g.globalAlpha = c.a; g.drawImage(c.img.cv, c.x - 120 * c.s, c.y - 50 * c.s, 240 * c.s, 100 * c.s); };
      for (const c of this.clouds) if (!c.front) drawCloud(c);
      g.globalAlpha = 1;

      const segs = this.spine();

      // 沿著龍身的赤金氣焰光暈 + 灼熱龍珠
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < segs.length; i += 4) {
        const u = 1 - i / segs.length;
        glow(g, segs[i][0], segs[i][1], this.maxW * (2.2 + beat * 0.6) * (0.4 + 0.6 * u), i < 8 ? '255,205,95' : '255,95,45', (0.1 + beat * 0.08 + this.flash * 0.12) * u);
      }

      // 龍珠：旋轉金色符環＋熾烈寶珠＋流火尾跡
      const ph = this.headPos(this.t + 0.44);
      const pr = (14 + beat * 6 + this.flash * 9) * sc;
      g.drawImage(this.pearl.cv, ph[0] - pr * 3.1, ph[1] - pr * 3.1, pr * 6.2, pr * 6.2);
      glow(g, ph[0], ph[1], pr * 1.4, '255,252,225', 0.95);
      g.strokeStyle = 'rgba(255,212,105,0.78)'; g.lineWidth = 1.8 * sc;
      for (let q = 0; q < 3; q++) {
        g.beginPath(); g.arc(ph[0], ph[1], pr * (1.35 + q * 0.42), t / 280 * (q % 2 ? -1 : 1) + q * 2.1, t / 280 * (q % 2 ? -1 : 1) + q * 2.1 + 1.85); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';

      // 赤金神龍本體（加大氣勢龍首與更生動的張口咆哮）
      edDragon(g, segs, { size: this.maxW * 1.72, time: t / 1000, palette: ED_RED, headScale: 0.68, open: 0.24 + beat * 0.12 + this.flash * 0.26 });

      // 神龍赤金流火粒子
      g.globalCompositeOperation = 'lighter';
      for (const e of this.embers) {
        const a = Math.min(1, e.life / e.max * 1.5) * (0.65 + beat * 0.35);
        g.fillStyle = `rgba(255,${e.r > 2 * sc ? 220 : 155},75,${a})`;
        g.beginPath(); g.arc(e.x, e.y, e.r, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';

      // 前景透光雲霧（讓神龍真正穿行雲海之間）
      for (const c of this.clouds) if (c.front) drawCloud(c);
      g.globalAlpha = 1;
    }
    burst(d) {
      this.flash = Math.min(1.6, this.flash + 0.32 * d.lines + (d.lines >= 4 ? 0.55 : 0));
      if (d.lines >= 2 || d.tspin) this.spawnBolt();
      if (d.lines >= 4) this.spawnBolt(rand(0.15, 0.85) * this.w);
    }
  }

  // =========================================================
  // 韓風共用
  // =========================================================
  // 青紗燈籠（청사초롱）：上紅下藍的絲燈，金色框架
  function chorongSprite() {
    const S = layer(64, 104);
    const g = S.g;
    g.scale(2, 2);
    const cx = 16, top = 8, bot = 44, rw = 12;
    g.strokeStyle = '#c99a45'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, top); g.stroke();
    const body = (y0, y1, c0, c1) => {
      const gr = g.createLinearGradient(cx - rw, 0, cx + rw, 0);
      gr.addColorStop(0, c1); gr.addColorStop(0.35, c0); gr.addColorStop(0.65, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(cx - rw, y0); g.lineTo(cx + rw, y0); g.quadraticCurveTo(cx + rw + 2, (y0 + y1) / 2, cx + rw, y1); g.lineTo(cx - rw, y1); g.quadraticCurveTo(cx - rw - 2, (y0 + y1) / 2, cx - rw, y0); g.fill();
    };
    body(top + 2, top + 22, '#ff5a4a', '#8e1420');
    body(top + 22, bot - 2, '#4a7dff', '#142a7a');
    // 內部燭光
    const fl = g.createRadialGradient(cx, top + 21, 0, cx, top + 21, 15);
    fl.addColorStop(0, 'rgba(255,240,200,0.85)'); fl.addColorStop(0.5, 'rgba(255,200,120,0.25)'); fl.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = fl; g.fillRect(cx - rw, top + 2, rw * 2, bot - top - 4);
    // 金框
    g.fillStyle = '#d9ad55';
    g.fillRect(cx - rw - 1.5, top, rw * 2 + 3, 2.4); g.fillRect(cx - rw - 1.5, bot - 2.4, rw * 2 + 3, 2.4);
    g.strokeStyle = 'rgba(217,173,85,0.8)'; g.lineWidth = 0.7;
    for (const x of [cx - rw * 0.55, cx, cx + rw * 0.55]) { g.beginPath(); g.moveTo(x, top + 2); g.lineTo(x, bot - 2); g.stroke(); }
    // 流蘇
    g.strokeStyle = '#ff6a55'; g.lineWidth = 0.8;
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * 0.8, bot); g.lineTo(cx + k * 1.4, bot + 7); g.stroke(); }
    return S;
  }
  // 蓮花燈（연등）：粉嫩花瓣層層包住燭光
  function lotusLampSprite(c1, c2) {
    const S = layer(56, 56);
    const g = S.g;
    const cx = 28, cy = 32;
    const glowG = g.createRadialGradient(cx, cy - 4, 0, cx, cy - 4, 26);
    glowG.addColorStop(0, 'rgba(255,240,200,0.6)'); glowG.addColorStop(1, 'rgba(255,200,150,0)');
    g.fillStyle = glowG; g.fillRect(0, 0, 56, 56);
    const petal = (ang, len, wd, col) => {
      g.save(); g.translate(cx, cy); g.rotate(ang);
      const gr = g.createLinearGradient(0, 0, 0, -len);
      gr.addColorStop(0, c2); gr.addColorStop(0.7, col); gr.addColorStop(1, '#fff4f6');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(wd, -len * 0.55, 0, -len); g.quadraticCurveTo(-wd, -len * 0.55, 0, 0); g.fill();
      g.restore();
    };
    for (const a of [-1.25, 1.25, -0.85, 0.85]) petal(a, 17, 7, c1);
    for (const a of [-0.45, 0.45, 0]) petal(a, 20, 7.5, c1);
    g.fillStyle = '#3c8a4a';
    g.beginPath(); g.ellipse(cx, cy + 3, 14, 4, 0, 0, TAU); g.fill();
    return S;
  }
  // 韓式屋頂：中間平、兩端優雅上翹（처마）
  function hanokRoof(g, cx, y, w, hgt, col, lift) {
    const l = lift == null ? 0.55 : lift;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(cx - w * 0.5, y - hgt * l);
    g.quadraticCurveTo(cx - w * 0.36, y + hgt * 0.05, cx - w * 0.12, y);
    g.lineTo(cx + w * 0.12, y);
    g.quadraticCurveTo(cx + w * 0.36, y + hgt * 0.05, cx + w * 0.5, y - hgt * l);
    g.quadraticCurveTo(cx + w * 0.34, y - hgt * 0.35, cx + w * 0.22, y - hgt);
    g.lineTo(cx - w * 0.22, y - hgt);
    g.quadraticCurveTo(cx - w * 0.34, y - hgt * 0.35, cx - w * 0.5, y - hgt * l);
    g.fill();
  }

  // =========================================================
  // 景福宮：月下宮殿、丹青屋簷、青紗燈籠、緩緩升起的蓮花燈
  // =========================================================
  class Gyeongbokgung {
    constructor(low) { this.low = low; this.lamps = []; this.glowK = 0; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#050a24'], [0.4, '#121a48'], [0.68, '#2c2560'], [0.8, '#5a2f5c'], [0.9, '#2a1830'], [1, '#0b0710']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(230,235,255,${rand(0.1, 0.6)})`; const r = rand(0.4, 1.3); g.beginPath(); g.arc(rand(0, w), rand(0, h * 0.6), r, 0, TAU); g.fill(); }
      // 滿月
      const mx = (this.mx = w * 0.5), my = (this.my = h * 0.032), mr = 21 * sc;
      glow(g, mx, my, mr * 5, '200,210,255', 0.18);
      const mg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 0, mx, my, mr);
      mg.addColorStop(0, '#fffef4'); mg.addColorStop(0.7, '#f1ecd6'); mg.addColorStop(1, '#d8d2bd');
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      g.fillStyle = 'rgba(170,160,140,0.25)';
      for (const [dx, dy, r] of [[-0.3, -0.1, 0.22], [0.25, 0.2, 0.16], [0.05, -0.35, 0.12], [0.35, -0.2, 0.09]]) { g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill(); }
      // 北岳山
      g.fillStyle = '#141a3a';
      g.beginPath(); g.moveTo(0, h * 0.66);
      for (let x = 0; x <= w; x += 6) g.lineTo(x, h * 0.66 - Math.sin(x / w * Math.PI) * h * 0.06 - Math.sin(x / 37) * 4 * sc - Math.sin(x / 13) * 2 * sc);
      g.lineTo(w, h); g.lineTo(0, h); g.fill();
      glow(g, w * 0.5, h * 0.8, w * 0.75, '255,150,80', 0.3);
      // 勤政殿：兩層屋頂、丹青、紅柱、石台
      const cx = w * 0.5, base = h * 0.87;
      const bw = Math.min(w * 0.82, 360 * sc);
      // 石台（月台）
      g.fillStyle = '#6e6a72'; g.fillRect(cx - bw * 0.56, base, bw * 1.12, h * 0.02);
      g.fillStyle = '#8c8790'; g.fillRect(cx - bw * 0.5, base - h * 0.012, bw, h * 0.014);
      g.fillStyle = 'rgba(255,220,170,0.35)'; g.fillRect(cx - bw * 0.56, base, bw * 1.12, 1.5);
      const floor = (y, ww, hh, tier) => {
        // 柱間透出暖光
        const colTop = y - hh * 0.62;
        g.fillStyle = '#2a0b0e'; g.fillRect(cx - ww * 0.4, colTop, ww * 0.8, hh * 0.62);
        const n = 7;
        for (let i = 0; i < n; i++) {
          const x0 = cx - ww * 0.4 + (i + 0.12) * ww * 0.8 / n, x1w = ww * 0.8 / n * 0.76;
          const lg = g.createLinearGradient(0, colTop, 0, y);
          lg.addColorStop(0, `rgba(255,${(175 + Math.random() * 40) | 0},100,0.85)`); lg.addColorStop(1, 'rgba(255,120,50,0.6)');
          g.fillStyle = lg; g.fillRect(x0, colTop + hh * 0.08, x1w, hh * 0.54);
          g.strokeStyle = 'rgba(120,50,30,0.6)'; g.lineWidth = 0.6;
          for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x0, colTop + hh * 0.08 + k * hh * 0.135); g.lineTo(x0 + x1w, colTop + hh * 0.08 + k * hh * 0.135); g.stroke(); }
        }
        g.fillStyle = '#a3252a';
        for (let i = 0; i <= n; i++) g.fillRect(cx - ww * 0.4 + i * ww * 0.8 / n - 1.6 * sc, colTop, 3.2 * sc, hh * 0.62);
        // 丹青：綠藍紅的彩繪帶
        const dy = colTop - hh * 0.16;
        const band = [['#2f8a6d', 0.06], ['#1f4f9a', 0.05], ['#2f8a6d', 0.05]];
        let yy = dy;
        for (const [c, k] of band) { g.fillStyle = c; g.fillRect(cx - ww * 0.44, yy, ww * 0.88, hh * k); yy += hh * k; }
        for (let x = cx - ww * 0.43; x < cx + ww * 0.43; x += 7 * sc) {
          g.fillStyle = '#e45a4c'; g.beginPath(); g.arc(x, dy + hh * 0.08, 1.6 * sc, 0, TAU); g.fill();
          g.fillStyle = '#f2d36b'; g.beginPath(); g.arc(x + 3.5 * sc, dy + hh * 0.08, 1 * sc, 0, TAU); g.fill();
        }
        // 屋頂
        const rg = g.createLinearGradient(0, dy - hh * 0.72, 0, dy);
        rg.addColorStop(0, '#3a3a52'); rg.addColorStop(1, '#14121c');
        hanokRoof(g, cx, dy, ww * 1.12, hh * (tier ? 0.62 : 0.72), rg, 0.7);
        g.fillStyle = 'rgba(200,210,255,0.25)'; g.fillRect(cx - ww * 0.25, dy - hh * (tier ? 0.62 : 0.72), ww * 0.5, 1.5); // 屋脊月光
        g.strokeStyle = 'rgba(160,170,210,0.35)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx - ww * 0.56, dy - hh * (tier ? 0.62 : 0.72) * 0.7); g.quadraticCurveTo(cx - ww * 0.4, dy + 1, cx - ww * 0.12, dy); g.lineTo(cx + ww * 0.12, dy); g.quadraticCurveTo(cx + ww * 0.4, dy + 1, cx + ww * 0.56, dy - hh * (tier ? 0.62 : 0.72) * 0.7); g.stroke();
        return dy - hh * (tier ? 0.62 : 0.72);
      };
      const hh = h * 0.07;
      const y1 = floor(base - h * 0.012, bw * 0.78, hh, 0);
      floor(y1 + hh * 0.18, bw * 0.55, hh * 0.85, 1);
      // 兩側迴廊
      for (const sx of [-1, 1]) {
        const x0 = cx + sx * bw * 0.62, ww = w * 0.5;
        g.fillStyle = '#120d16'; g.fillRect(Math.min(x0, x0 + sx * ww), base - h * 0.028, ww, h * 0.05);
        for (let x = 0; x < ww; x += 11 * sc) { g.fillStyle = 'rgba(255,170,90,0.55)'; g.fillRect(x0 + sx * x - 3 * sc, base - h * 0.022, 6 * sc, h * 0.016); }
        g.fillStyle = '#16141d';
        g.fillRect(Math.min(x0, x0 + sx * ww), base - h * 0.04, ww, h * 0.014);
      }
      g.fillStyle = '#07050a'; g.fillRect(0, base + h * 0.02, w, h);
      this.chorong = chorongSprite();
      this.lampImgs = [lotusLampSprite('#ff9cc0', '#e04d82'), lotusLampSprite('#ffd27a', '#e08a2a'), lotusLampSprite('#a8e8b8', '#3aa070')];
      this.lamps = [];
      for (let i = 0; i < (this.low ? 8 : 18); i++) this.lamps.push(this.newLamp(true));
    }
    newLamp(anywhere, x) {
      return { x: x != null ? x : rand(0, this.w), y: anywhere ? rand(0.1, 1) * this.h : this.h + rand(10, 60), vy: rand(10, 22), z: rand(0.45, 1), ph: rand(0, TAU), k: (Math.random() * 3) | 0 };
    }
    update(dt) {
      const s = dt / 1000;
      this.glowK *= Math.pow(0.2, s);
      for (const l of this.lamps) { l.y -= l.vy * l.z * s * (1 + this.glowK); l.ph += s * 0.9; }
      this.lamps = this.lamps.filter((l) => l.y > -50);
      while (this.lamps.length < (this.low ? 8 : 18)) this.lamps.push(this.newLamp(false));
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      // 月光雲
      g.globalCompositeOperation = 'lighter';
      glow(g, this.mx, this.my, 60 * sc, '220,225,255', 0.12 + beat * 0.06);
      for (const l of this.lamps) {
        const s = 22 * l.z * sc, sx = l.x + Math.sin(l.ph) * 8 * sc;
        glow(g, sx, l.y, s * 2.2, '255,170,120', (0.18 + this.glowK * 0.2) * l.z);
        g.globalAlpha = 0.5 + 0.5 * l.z;
        g.drawImage(this.lampImgs[l.k].cv, sx - s, l.y - s, s * 2, s * 2);
        g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'source-over';
      // 頂部一串青紗燈籠
      const y0 = h * 0.012, sag = h * 0.028, n = 8, ls = 0.9 * sc;
      const yAt = (x) => { const k = x / w; return y0 + sag * 4 * k * (1 - k); };
      g.strokeStyle = 'rgba(10,8,20,0.95)'; g.lineWidth = 1.4;
      g.beginPath(); for (let x = 0; x <= w; x += 8) (x ? g.lineTo(x, yAt(x)) : g.moveTo(x, yAt(x))); g.stroke();
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n * w, y = yAt(x);
        if (x > B.x - 16 * ls && x < B.x + B.w + 16 * ls) continue;
        const sway = Math.sin(t / 1300 + i * 1.7) * 0.07 + beat * 0.04 * (i % 2 ? 1 : -1);
        g.save(); g.translate(x, y); g.rotate(sway); g.scale(ls, ls);
        g.globalCompositeOperation = 'lighter';
        glow(g, 0, 28, 48, '255,140,90', 0.3 + beat * 0.2 + this.glowK * 0.3);
        glow(g, 0, 36, 30, '120,150,255', 0.18);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(this.chorong.cv, -16, 0, 32, 52);
        g.restore();
      }
    }
    burst(d, B) {
      this.glowK = Math.min(1.5, this.glowK + 0.3 * d.lines);
      const n = Math.min(this.low ? 4 : 10, d.lines * 2 + (d.lines >= 4 ? 4 : 0));
      for (let i = 0; i < n; i++) { const l = this.newLamp(false, rand(0.05, 0.95) * this.w); l.y = this.h * rand(0.85, 1); l.vy = rand(30, 50); this.lamps.push(l); }
    }
  }

  // =========================================================
  // 韓屋月夜：中秋大月亮、雲影掠過、北村韓屋屋瓦、柿子樹、銀杏葉與芒草
  // =========================================================
  function ginkgoSprite() {
    const S = layer(32, 32);
    const g = S.g;
    const gr = g.createRadialGradient(16, 22, 2, 16, 14, 16);
    gr.addColorStop(0, '#fff2a0'); gr.addColorStop(0.6, '#f6c93a'); gr.addColorStop(1, '#d8941a');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(16, 26); g.lineTo(3, 9); g.quadraticCurveTo(16, 0, 29, 9); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(160,100,20,0.45)'; g.lineWidth = 0.6;
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(16, 26); g.lineTo(16 + k * 3.6, 6); g.stroke(); }
    g.strokeStyle = '#b8801c'; g.lineWidth = 1; g.beginPath(); g.moveTo(16, 26); g.lineTo(16, 31); g.stroke();
    return S;
  }
  class HanokMoon {
    constructor(low) { this.low = low; this.wind = 0; this.extra = []; this.moonK = 0; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#071528'], [0.45, '#0f2c44'], [0.75, '#1d4a5c'], [1, '#0a1820']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(230,240,255,${rand(0.08, 0.4)})`; g.fillRect(rand(0, w), rand(0, h * 0.55), 1, 1); }
      // 大月亮放在上方：場地外最醒目的位置
      const mx = (this.mx = w * 0.5), my = (this.my = h * 0.02), mr = (this.mr = Math.min(w * 0.36, 150 * sc));
      glow(g, mx, my, mr * 2.6, '255,220,150', 0.3);
      const mg = g.createRadialGradient(mx - mr * 0.25, my - mr * 0.25, 0, mx, my, mr);
      mg.addColorStop(0, '#fffbe6'); mg.addColorStop(0.6, '#ffe7a8'); mg.addColorStop(1, '#f2c26a');
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      g.fillStyle = 'rgba(200,150,70,0.22)';
      for (const [dx, dy, r] of [[-0.35, 0.3, 0.2], [0.3, 0.45, 0.15], [0.05, 0.6, 0.1], [-0.1, 0.15, 0.08], [0.45, 0.15, 0.09]]) { g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill(); }
      // 月兔搗年糕（淡淡的剪影）
      g.fillStyle = 'rgba(190,140,60,0.28)';
      const rx = mx - mr * 0.42, ry = my + mr * 0.62, rs = mr * 0.16;
      g.beginPath(); g.ellipse(rx, ry, rs, rs * 0.75, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(rx + rs * 0.7, ry - rs * 0.7, rs * 0.45, rs * 0.4, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(rx + rs * 0.6, ry - rs * 1.4, rs * 0.12, rs * 0.45, -0.3, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(rx + rs * 0.9, ry - rs * 1.35, rs * 0.12, rs * 0.45, 0.2, 0, TAU); g.fill();
      g.fillRect(rx + rs * 1.6, ry - rs * 0.2, rs * 0.7, rs * 0.9);
      // 北村：三層韓屋屋瓦往下堆疊
      const rows = [[0.7, '#16323f', 0.85], [0.79, '#0f2430', 1], [0.88, '#08151d', 1.25]];
      for (const [ky, col, z] of rows) {
        const y = h * ky;
        let x = -rand(0, 40) * sc;
        while (x < w + 40) {
          const rw = rand(70, 120) * sc * z, rh = rand(16, 22) * sc * z;
          // 牆與窗紙透光
          g.fillStyle = col; g.fillRect(x + rw * 0.14, y - rh * 0.1, rw * 0.72, h - y);
          if (Math.random() < 0.65) {
            const wx = x + rw * rand(0.25, 0.55), ww = rw * 0.18, wy = y + rh * 0.35, wh = rh * 0.9;
            const lg = g.createLinearGradient(0, wy, 0, wy + wh);
            lg.addColorStop(0, 'rgba(255,214,140,0.9)'); lg.addColorStop(1, 'rgba(255,170,90,0.75)');
            g.fillStyle = lg; g.fillRect(wx, wy, ww, wh);
            g.strokeStyle = 'rgba(70,40,20,0.7)'; g.lineWidth = 0.7;
            for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(wx + ww * k / 3, wy); g.lineTo(wx + ww * k / 3, wy + wh); g.stroke(); }
            for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(wx, wy + wh * k / 4); g.lineTo(wx + ww, wy + wh * k / 4); g.stroke(); }
            glow(g, wx + ww / 2, wy + wh / 2, ww * 2.2, '255,180,90', 0.18);
          }
          hanokRoof(g, x + rw / 2, y, rw, rh, col, 0.55);
          // 瓦片縱紋
          g.strokeStyle = 'rgba(160,200,220,0.12)'; g.lineWidth = 1;
          for (let tx = x + rw * 0.2; tx < x + rw * 0.8; tx += 4 * sc) { g.beginPath(); g.moveTo(tx, y - rh * 0.95); g.lineTo(tx + (tx - x - rw / 2) * 0.12, y - 1); g.stroke(); }
          g.strokeStyle = 'rgba(255,230,170,0.22)'; g.beginPath(); g.moveTo(x + rw * 0.28, y - rh); g.lineTo(x + rw * 0.72, y - rh); g.stroke();
          x += rw * rand(0.85, 1.05);
        }
      }
      // 柿子樹：右上角伸出的枝幹與橘色柿子
      const persimmon = (x, y, r) => {
        const pg = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
        pg.addColorStop(0, '#ffd27a'); pg.addColorStop(0.5, '#ff8a2a'); pg.addColorStop(1, '#c84b10');
        g.fillStyle = pg; g.beginPath(); g.ellipse(x, y, r, r * 0.88, 0, 0, TAU); g.fill();
        g.fillStyle = '#3e5a2a';
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.25, y - r * 0.8 + Math.sin(a) * r * 0.15, r * 0.28, r * 0.12, a, 0, TAU); g.fill(); }
      };
      const branch = (x0, y0, ang, len, wd, d) => {
        const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
        g.strokeStyle = '#1a1210'; g.lineWidth = wd; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + rand(-6, 6) * sc, (y0 + y1) / 2 + rand(-6, 6) * sc, x1, y1); g.stroke();
        if (d <= 0) { if (Math.random() < 0.85) persimmon(x1, y1 + 6 * sc, rand(6, 8.5) * sc); return; }
        branch(x1, y1, ang + rand(0.2, 0.55), len * 0.72, wd * 0.62, d - 1);
        branch(x1, y1, ang - rand(0.2, 0.55), len * 0.72, wd * 0.62, d - 1);
      };
      branch(w + 6, h * 0.035, Math.PI - 0.35, 30 * sc, 7 * sc, 3);
      branch(-6, h * 0.05, 0.3, 26 * sc, 6 * sc, 3);
      this.leafImg = ginkgoSprite();
      this.leaves = [];
      for (let i = 0; i < (this.low ? 10 : 22); i++) this.leaves.push(this.newLeaf(true));
      this.clouds = [];
      for (let i = 0; i < 4; i++) this.clouds.push({ x: rand(-0.3, 1) * w, y: my + rand(0.3, 1.1) * mr, wd: rand(110, 200) * sc, v: rand(6, 12) * sc, a: rand(0.25, 0.45) });
      this.grass = [];
      for (let i = 0; i < (this.low ? 8 : 16); i++) { const side = i % 2; this.grass.push({ x: side ? w - rand(0, 0.2) * w : rand(0, 0.2) * w, len: rand(90, 150) * sc, ph: rand(0, TAU), lean: side ? -1 : 1 }); }
    }
    newLeaf(anywhere, x, y) {
      return { x: x != null ? x : rand(-0.1, 1.1) * this.w, y: y != null ? y : anywhere ? rand(0, this.h) : rand(-30, -10), vx: rand(-8, 12), vy: rand(22, 40), rot: rand(0, TAU), vr: rand(-1.5, 1.5), flip: rand(0, TAU), vf: rand(1.5, 3.5), s: rand(7, 11) * this.sc };
    }
    update(dt) {
      const s = dt / 1000;
      this.wind *= Math.pow(0.3, s);
      this.moonK *= Math.pow(0.25, s);
      const upd = (p) => { p.x += (p.vx + this.wind) * s; p.y += p.vy * s; p.rot += p.vr * s; p.flip += p.vf * s; };
      for (const p of this.leaves) { upd(p); if (p.y > this.h + 20 || p.x > this.w + 30) Object.assign(p, this.newLeaf(false)); }
      for (const p of this.extra) { upd(p); p.vy += 30 * s; }
      this.extra = this.extra.filter((p) => p.y < this.h + 20 && p.x < this.w + 40);
      for (const c of this.clouds) { c.x += c.v * s; if (c.x - c.wd > this.w) c.x = -c.wd; }
      for (const gg of this.grass) gg.ph += s * (1 + this.wind / 120);
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      glow(g, this.mx, this.my, this.mr * 1.7, '255,220,150', 0.08 + beat * 0.05 + this.moonK * 0.25);
      g.globalCompositeOperation = 'source-over';
      // 雲影掠過月亮
      for (const c of this.clouds) {
        g.fillStyle = `rgba(30,50,70,${c.a})`;
        g.beginPath(); g.ellipse(c.x, c.y, c.wd * 0.5, c.wd * 0.07, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(c.x + c.wd * 0.15, c.y - c.wd * 0.05, c.wd * 0.28, c.wd * 0.06, 0, 0, TAU); g.fill();
        g.fillStyle = `rgba(255,220,160,${c.a * 0.25})`;
        g.fillRect(c.x - c.wd * 0.3, c.y - c.wd * 0.075, c.wd * 0.6, 1);
      }
      // 芒草隨風搖
      g.lineCap = 'round';
      for (const gg of this.grass) {
        const sway = Math.sin(gg.ph) * 0.12 + this.wind * 0.0015 + gg.lean * 0.12;
        const tipX = gg.x + Math.sin(sway) * gg.len, tipY = h - Math.cos(sway) * gg.len;
        g.strokeStyle = 'rgba(12,22,26,0.95)'; g.lineWidth = 1.8 * sc;
        g.beginPath(); g.moveTo(gg.x, h); g.quadraticCurveTo(gg.x, h - gg.len * 0.5, tipX, tipY); g.stroke();
        // 蓬鬆的芒草穗：被月光照亮的柔軟羽狀
        g.save(); g.translate(tipX, tipY); g.rotate(sway + gg.lean * 0.5);
        const pg = g.createLinearGradient(0, 0, 0, -26 * sc);
        pg.addColorStop(0, 'rgba(220,200,160,0.15)'); pg.addColorStop(1, 'rgba(255,240,205,0.6)');
        g.fillStyle = pg;
        g.beginPath(); g.ellipse(0, -13 * sc, 4.5 * sc, 14 * sc, 0, 0, TAU); g.fill();
        g.restore();
      }
      const drawL = (p) => {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.flip));
        g.drawImage(this.leafImg.cv, -p.s, -p.s, p.s * 2, p.s * 2); g.restore();
      };
      for (const p of this.leaves) drawL(p);
      for (const p of this.extra) drawL(p);
    }
    burst(d, B) {
      this.wind = Math.min(400, this.wind + 60 * d.lines + (d.lines >= 4 ? 120 : 0));
      this.moonK = Math.min(1.2, this.moonK + 0.25 * d.lines);
      const n = Math.min(this.low ? 10 : 26, d.lines * (this.low ? 3 : 7));
      for (let i = 0; i < n; i++) {
        const row = d.rows && d.rows.length ? d.rows[i % d.rows.length].vy : 18;
        const p = this.newLeaf(false, B.x + rand(0, B.w), B.y + (row + 0.5) * B.c);
        p.vx = rand(50, 200) * (Math.random() < 0.5 ? -1 : 1); p.vy = rand(-90, 0);
        this.extra.push(p);
      }
    }
  }

  // =========================================================
  // 首爾夜光：南山塔、城市天際線與霓虹招牌、漢江倒影、盤浦大橋月光彩虹噴泉
  // =========================================================
  class SeoulNight {
    constructor(low) { this.low = low; this.drops = []; this.surge = 0; this.fw = []; }
    resize(w, h) {
      this.w = w; this.h = h;
      const sc = (this.sc = Math.min(w, h) / 412);
      const L = (this.bg = layer(w, h));
      const g = L.g;
      g.fillStyle = vgrad(g, h, [[0, '#0a0620'], [0.4, '#1b0f3e'], [0.62, '#3e1a5c'], [0.7, '#7a2a6e'], [0.74, '#2a1238'], [1, '#05030c']]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,235,255,${rand(0.08, 0.4)})`; g.fillRect(rand(0, w), rand(0, h * 0.45), 1, 1); }
      // 南山與 N 首爾塔（左上，避開場地）
      const tx = (this.tx = w * 0.13);
      g.fillStyle = '#140c26';
      g.beginPath(); g.moveTo(-20, h * 0.66); g.quadraticCurveTo(tx, h * 0.53, w * 0.42, h * 0.66); g.fill();
      const tb = h * 0.565, tt = (this.tt = h * 0.39);
      g.fillStyle = '#d8d4e8';
      g.beginPath(); g.moveTo(tx - 4 * sc, tb); g.lineTo(tx - 2 * sc, tt + h * 0.05); g.lineTo(tx + 2 * sc, tt + h * 0.05); g.lineTo(tx + 4 * sc, tb); g.fill();
      g.fillStyle = '#ece8f8'; g.beginPath(); g.ellipse(tx, tt + h * 0.05, 10 * sc, 5 * sc, 0, 0, TAU); g.fill();
      g.fillRect(tx - 7 * sc, tt + h * 0.035, 14 * sc, h * 0.015);
      g.fillStyle = '#cfcbe0'; g.fillRect(tx - 1 * sc, tt, 2 * sc, h * 0.035);
      // 天際線：兩層大樓、點點窗燈
      const skyline = (base, hmin, hmax, col, winA) => {
        let x = 0;
        while (x < w) {
          const bw = rand(16, 34) * sc, bh = rand(hmin, hmax) * h;
          g.fillStyle = col; g.fillRect(x, base - bh, bw - 1, bh);
          for (let wy = base - bh + 4 * sc; wy < base - 3 * sc; wy += 5 * sc) for (let wx = x + 3 * sc; wx < x + bw - 4 * sc; wx += 4 * sc) {
            if (Math.random() < winA) { g.fillStyle = `rgba(255,${(200 + Math.random() * 50) | 0},${(150 + Math.random() * 90) | 0},${rand(0.4, 0.9)})`; g.fillRect(wx, wy, 1.6 * sc, 2.2 * sc); }
          }
          x += bw;
        }
      };
      const base = (this.base = h * 0.74);
      skyline(base, 0.05, 0.11, '#1c1236', 0.18);
      skyline(base, 0.02, 0.07, '#110a22', 0.3);
      // 霓虹招牌（韓文）
      this.signs = [];
      const words = ['서울', '노래방', '치킨', '카페', '한강'];
      const cols = ['255,80,180', '80,220,255', '255,200,80', '160,120,255', '120,255,180'];
      const spots = [[0.12, 0.05], [0.88, 0.07], [0.35, 0.03], [0.66, 0.045], [0.93, 0.02]];
      spots.forEach(([kx, ky], i) => this.signs.push({ x: kx * w, y: base - ky * h, word: words[i], col: cols[i], ph: rand(0, TAU), s: rand(10, 12) * sc }));
      // 漢江
      g.fillStyle = vgrad(g, h, [[base / h, '#1a0c30'], [1, '#04030a']]);
      g.fillRect(0, base, w, h - base);
      // 盤浦大橋（橋面在河上）
      const by = (this.bridgeY = base + h * 0.06);
      g.fillStyle = '#0c0818'; g.fillRect(0, by - 6 * sc, w, 7 * sc);
      for (let x = 0; x < w; x += 46 * sc) g.fillRect(x, by, 6 * sc, h * 0.05);
      g.fillStyle = 'rgba(255,220,150,0.7)';
      for (let x = 0; x < w; x += 9 * sc) g.fillRect(x, by - 7 * sc, 2 * sc, 1.5 * sc);
      // 倒影用的柔光條
      this.refl = [];
      for (let i = 0; i < (this.low ? 14 : 30); i++) this.refl.push({ x: rand(0, w), y: rand(base + 2, h), wd: rand(10, 30) * sc, col: cols[(Math.random() * cols.length) | 0], ph: rand(0, TAU) });
      this.nozzles = [];
      for (let x = 6 * sc; x < w; x += 7 * sc) this.nozzles.push(x);
    }
    update(dt) {
      const s = dt / 1000;
      this.surge *= Math.pow(0.25, s);
      for (const r of this.refl) r.ph += s * 1.5;
      for (const p of this.fw) { p.life -= s; if (p.flash) continue; p.px = p.x; p.py = p.y; p.vx *= Math.pow(0.4, s); p.vy = p.vy * Math.pow(0.4, s) + 40 * s * this.sc; p.x += p.vx * s; p.y += p.vy * s; }
      this.fw = this.fw.filter((p) => p.life > 0);
    }
    firework(x, y, big) {
      const n = (this.low ? 24 : 54) * (big ? 1.4 : 1);
      const cols = ['255,90,200', '90,220,255', '255,230,120', '180,140,255'];
      const col = cols[(Math.random() * cols.length) | 0];
      const sp = rand(60, 110) * this.sc * (big ? 1.4 : 1);
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; this.fw.push({ x, y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(1, 1.5), max: 1.5, col }); }
      this.fw.push({ flash: true, x, y, life: 0.25, max: 0.25, r: sp });
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc;
      g.drawImage(this.bg.cv, 0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      // 塔頂燈隨節拍換色
      const hue = (t / 40) % 360;
      const tc = `hsla(${hue},90%,65%,`;
      const tgx = this.tx, tgy = this.tt + h * 0.05;
      const gr = g.createRadialGradient(tgx, tgy, 0, tgx, tgy, 40 * sc * (1 + beat * 0.4));
      gr.addColorStop(0, tc + '0.6)'); gr.addColorStop(1, tc + '0)');
      g.fillStyle = gr; g.fillRect(tgx - 60 * sc, tgy - 60 * sc, 120 * sc, 120 * sc);
      // 霓虹招牌
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const sg of this.signs) {
        const on = 0.75 + 0.25 * Math.sin(t / 300 + sg.ph) + beat * 0.2;
        g.font = `700 ${sg.s}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif`;
        g.shadowColor = `rgba(${sg.col},1)`; g.shadowBlur = 10 * sc;
        g.fillStyle = `rgba(${sg.col},${Math.min(1, on)})`;
        g.fillText(sg.word, sg.x, sg.y);
      }
      g.shadowBlur = 0;
      // 河面倒影
      for (const r of this.refl) {
        const a = 0.12 + 0.1 * Math.sin(r.ph);
        g.fillStyle = `rgba(${r.col},${a})`;
        g.fillRect(r.x + Math.sin(r.ph * 0.7) * 4, r.y, r.wd, 1.5);
      }
      // 月光彩虹噴泉：橋邊一排水柱拋物線落入河中，顏色沿橋流動
      const by = this.bridgeY - 3 * sc;
      const power = 1 + this.surge;
      g.lineWidth = 1.6 * sc;
      for (let i = 0; i < this.nozzles.length; i++) {
        const x0 = this.nozzles[i];
        if (x0 > B.x && x0 < B.x + B.w && by < B.y + B.h) continue;
        const hh = (360 * i / this.nozzles.length + t / 25) % 360;
        const reach = (26 + 8 * Math.sin(t / 700 + i * 0.4)) * sc * power;
        const fall = (h - by) * 0.55;
        g.strokeStyle = `hsla(${hh},95%,65%,${0.45 + beat * 0.2})`;
        g.beginPath(); g.moveTo(x0, by); g.quadraticCurveTo(x0 + reach * 0.6, by - 6 * sc * power, x0 + reach, by + fall); g.stroke();
        if (!this.low && i % 3 === 0) {
          const k = (t / 600 + i * 0.37) % 1;
          const px = x0 + reach * k, py = by + (by + fall - by) * k * k - 6 * sc * power * 4 * k * (1 - k);
          g.fillStyle = `hsla(${hh},100%,80%,0.8)`; g.fillRect(px, py, 2 * sc, 2 * sc);
        }
      }
      // 煙火
      g.lineCap = 'round';
      for (const p of this.fw) {
        const k = p.life / p.max;
        if (p.flash) { glow(g, p.x, p.y, p.r, '255,240,255', 0.45 * k); continue; }
        g.strokeStyle = `rgba(${p.col},${Math.min(1, k * 1.5)})`; g.lineWidth = 1.5 * sc;
        g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(p.x, p.y); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    burst(d) {
      this.surge = Math.min(2, this.surge + 0.35 * d.lines);
      const n = Math.min(4, d.lines - 1 + (d.lines >= 4 ? 2 : 0) + (d.tspin ? 1 : 0));
      for (let i = 0; i < n; i++) this.firework(rand(0.1, 0.9) * this.w, rand(0.05, 0.3) * this.h, d.lines >= 4);
    }
  }

  // =========================================================
  // 主場應援（旗艦重製版）：城市夜景天際線、巨蛋懸臂頂棚與記分燈翼、
  // 雙層看台紅海與發光 LED 燈帶、重繪雙人動態啦啦隊與精修紅龍吉祥物、噴火煙火全壘打特效
  // =========================================================
  // 閃亮金屬彩球（多層放射金屬絲＋光核）
  function drawPom(g, x, y, r, col1, col2, t) {
    g.save();
    g.translate(x, y);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.sin(t * 6 + i) * 0.08;
      const len = r * (0.82 + (i % 3) * 0.14);
      g.save();
      g.rotate(a);
      g.fillStyle = i % 3 === 0 ? '#fff7d6' : i % 2 === 0 ? col1 : col2;
      g.beginPath();
      g.moveTo(0, -r * 0.18);
      g.lineTo(len, 0);
      g.lineTo(0, r * 0.18);
      g.closePath();
      g.fill();
      g.restore();
    }
    const gr = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r * 0.68);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.45, col2);
    gr.addColorStop(1, col1);
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, r * 0.52, 0, TAU); g.fill();
    g.restore();
  }

  // 重繪動態啦啦隊（日系／職棒插畫風小龍女：表情、飄逸馬尾／雙馬尾、紅白球衣百褶裙、高舉金屬彩球舞動）
  function stadiumCheerleader(g, x, foot, s, t, cheer, opt) {
    t = t || 0; cheer = cheer == null ? 0.5 : cheer; opt = opt || {};
    const ph = opt.phase || 0;
    const RED = '#e61e36', RED_D = '#940b1e', RED_L = '#ff5a6c';
    const GOLD = '#ffd44c', WHITE = '#fffcf8', SKIN = '#ffe7d6', SKIN_S = '#f0bfa4', INK = '#3a1420';
    const hair = opt.hair || '#3a221c';
    const hairHi = opt.hairHi || '#7c4e40';
    const hairDark = opt.hairDark || '#1f100e';
    const twin = !!opt.twin;
    const line = (w) => { g.strokeStyle = INK; g.lineWidth = w || 1.85; g.lineJoin = 'round'; g.lineCap = 'round'; };

    const beatBounce = Math.abs(Math.sin(t * 4.5 + ph)) * (3.5 + cheer * 4.2);
    const sway = Math.sin(t * 2.25 + ph) * 3.0;
    const tilt = Math.sin(t * 2.25 + ph) * 0.055;
    const joy = cheer > 0.78;

    g.save();
    g.translate(x, foot);
    g.scale(s, s);

    // 腳底舞台投影
    g.fillStyle = 'rgba(18,5,12,0.36)';
    g.beginPath(); g.ellipse(0, 2, 26 - beatBounce * 0.35, 6.5, 0, 0, TAU); g.fill();

    g.translate(sway * 0.45, -beatBounce);
    g.rotate(tilt);

    // ---- 1. 後髮（高馬尾或雙馬尾，隨節拍飄揚）
    const hairLag = Math.sin(t * 4.5 + ph - 0.7) * 6;
    g.save();
    g.translate(0, -118);
    line(1.85);
    if (twin) {
      for (const sx of [-1, 1]) {
        const hg = g.createLinearGradient(sx * 16, -8, sx * 42, 42);
        hg.addColorStop(0, hairHi); hg.addColorStop(0.55, hair); hg.addColorStop(1, hairDark);
        g.fillStyle = hg;
        g.beginPath();
        g.moveTo(sx * 18, -10);
        g.bezierCurveTo(sx * 38, -8 + hairLag * 0.3, sx * 44 + hairLag * 0.5, 18, sx * 30 + hairLag * 0.8, 44);
        g.quadraticCurveTo(sx * 22 + hairLag * 0.4, 30, sx * 24 + hairLag * 0.2, 16);
        g.quadraticCurveTo(sx * 18, 4, sx * 15, -2);
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = RED;
        g.beginPath(); g.ellipse(sx * 21, -8, 6.5, 3.8, sx * 0.35, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = GOLD; g.beginPath(); g.arc(sx * 19.5, -8, 2.3, 0, TAU); g.fill();
      }
    } else {
      const sx = opt.flipHair ? -1 : 1;
      const hg = g.createLinearGradient(sx * 10, -24, sx * 44, 38);
      hg.addColorStop(0, hairHi); hg.addColorStop(0.5, hair); hg.addColorStop(1, hairDark);
      g.fillStyle = hg;
      g.beginPath();
      g.moveTo(sx * 12, -20);
      g.bezierCurveTo(sx * 38, -26 + hairLag * 0.4, sx * 48 + hairLag * 0.6, 10, sx * 36 + hairLag, 46);
      g.quadraticCurveTo(sx * 24 + hairLag * 0.5, 28, sx * 26 + hairLag * 0.25, 10);
      g.quadraticCurveTo(sx * 20, -6, sx * 10, -10);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = RED;
      g.beginPath(); g.ellipse(sx * 16, -20, 8, 4.5, sx * 0.45, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(sx * 22, -14, 7.5, 4, -sx * 0.3, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = GOLD; g.beginPath(); g.arc(sx * 17.5, -17.5, 2.8, 0, TAU); g.fill();
    }
    g.restore();

    // ---- 2. 雙腿（柔和曲線）、中筒白紅運動襪與球鞋
    for (const sx of [-1, 1]) {
      const stepY = Math.max(0, Math.sin(t * 4.5 + ph + (sx > 0 ? Math.PI : 0))) * (2.5 + cheer * 2.5);
      const lx = sx * 9.2 + sway * 0.14;
      g.save();
      g.translate(0, -stepY);
      line(1.8);
      const lg = g.createLinearGradient(lx - 5, -54, lx + 5, -12);
      lg.addColorStop(0, SKIN); lg.addColorStop(1, SKIN_S);
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(lx - 5.2, -52); g.lineTo(lx + 5.2, -52);
      g.quadraticCurveTo(lx + 5.0, -34, lx + 4.1, -13);
      g.lineTo(lx - 4.1, -13);
      g.quadraticCurveTo(lx - 5.0, -34, lx - 5.2, -52);
      g.closePath(); g.fill(); g.stroke();
      // 白襪＋雙紅條紋
      g.fillStyle = WHITE;
      g.beginPath(); g.roundRect(lx - 4.5, -31, 9.0, 19, 3); g.fill(); g.stroke();
      g.fillStyle = RED;
      g.fillRect(lx - 4.0, -28, 8.0, 2.1);
      g.fillRect(lx - 4.0, -24.2, 8.0, 2.1);
      // 紅白運動球鞋
      const sg = g.createLinearGradient(lx - 7, -14, lx + 9, -2);
      sg.addColorStop(0, RED_L); sg.addColorStop(0.65, RED); sg.addColorStop(1, RED_D);
      g.fillStyle = sg; line(1.9);
      g.beginPath();
      g.ellipse(lx + sx * 2.0, -6.5, 9.5, 5.4, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = WHITE;
      g.beginPath(); g.ellipse(lx + sx * 2.2, -3.3, 8.2, 2.3, 0, 0, TAU); g.fill();
      g.fillStyle = GOLD; g.fillRect(lx + sx * 1 - 2.4, -8.8, 4.8, 1.9);
      g.restore();
    }

    // ---- 3. 紅白百褶啦啦隊短裙（俏皮微張）
    g.save();
    line(1.85);
    const skSw = sway * 0.55;
    const skGr = g.createLinearGradient(-22, -66, 22, -42);
    skGr.addColorStop(0, RED_L); skGr.addColorStop(0.45, RED); skGr.addColorStop(1, RED_D);
    g.fillStyle = skGr;
    g.beginPath();
    g.moveTo(-12.5, -67);
    g.lineTo(12.5, -67);
    g.quadraticCurveTo(21, -55, 25.5 + skSw, -44);
    g.quadraticCurveTo(0 + skSw * 0.6, -40, -25.5 + skSw, -44);
    g.quadraticCurveTo(-21, -55, -12.5, -67);
    g.closePath(); g.fill();
    g.save(); g.clip();
    g.fillStyle = WHITE;
    for (const px of [-13, 0, 13]) {
      g.beginPath();
      g.moveTo(px - 2, -66); g.lineTo(px + 2, -66);
      g.lineTo(px + 5.5 + skSw * 0.7, -40); g.lineTo(px - 5.5 + skSw * 0.7, -40);
      g.closePath(); g.fill();
    }
    g.strokeStyle = GOLD; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-28, -45); g.quadraticCurveTo(0, -41.5, 28, -45); g.stroke();
    g.restore();
    line(1.85); g.stroke();
    g.restore();

    // ---- 4. 啦啦隊紅白短版球衣上衣
    g.save();
    line(1.85);
    g.fillStyle = SKIN;
    g.fillRect(-10, -72, 20, 7);
    const topGr = g.createLinearGradient(-15, -98, 15, -68);
    topGr.addColorStop(0, RED_L); topGr.addColorStop(0.48, RED); topGr.addColorStop(1, RED_D);
    g.fillStyle = topGr;
    g.beginPath();
    g.moveTo(-14, -96);
    g.quadraticCurveTo(0, -101, 14, -96);
    g.lineTo(12, -69);
    g.quadraticCurveTo(0, -66, -12, -69);
    g.closePath(); g.fill();
    g.save(); g.clip();
    g.fillStyle = WHITE;
    g.beginPath(); g.moveTo(-16, -77); g.lineTo(16, -88); g.lineTo(16, -81); g.lineTo(-16, -70); g.closePath(); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-16, -77); g.lineTo(16, -88); g.stroke();
    g.restore();
    line(1.85); g.stroke();
    g.fillStyle = SKIN;
    g.beginPath(); g.moveTo(-6.8, -97); g.lineTo(0, -87.5); g.lineTo(6.8, -97); g.closePath(); g.fill();
    g.strokeStyle = WHITE; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-7.2, -97); g.lineTo(0, -87.5); g.lineTo(7.2, -97); g.stroke();
    g.restore();

    // ---- 5. 雙臂向外高舉成活力 V 字舞動＋大顆閃亮金屬彩球！
    const armDance = (sx) => {
      // sx=-1 (左臂) 順時針 (+2.3 rad) 向左上舉起；sx=+1 (右臂) 逆時針 (-2.3 rad) 向右上舉起
      const baseA = -sx * (2.15 + cheer * 0.42);
      const waveA = Math.sin(t * 5.2 + ph + (sx > 0 ? 0.5 : 2.6)) * (0.28 + cheer * 0.22);
      const ang = baseA + waveA;
      g.save();
      g.translate(sx * 13.5, -91);
      g.rotate(ang);
      line(1.8);
      g.fillStyle = SKIN;
      g.beginPath(); g.roundRect(-3.8, -2, 7.6, 26, 3.8); g.fill(); g.stroke();
      // 白紅護腕
      g.fillStyle = WHITE; g.beginPath(); g.roundRect(-4.3, 16, 8.6, 5.2, 2); g.fill(); g.stroke();
      g.fillStyle = RED; g.fillRect(-3.9, 17.8, 7.8, 1.7);
      // 閃亮大彩球
      const pCol1 = sx < 0 ? (opt.pomA || '#ff243c') : (opt.pomB || '#ffaa18');
      const pCol2 = sx < 0 ? '#ff8594' : '#ffea80';
      drawPom(g, 0, 29, 15.5 + cheer * 2.4, pCol1, pCol2, t + ph + sx);
      g.restore();
    };
    armDance(-1);
    armDance(1);

    // ---- 6. 頸部與精緻日系臉蛋
    g.save();
    g.translate(0, -118);
    g.rotate(Math.sin(t * 2.25 + ph) * 0.055);
    line(1.7); g.fillStyle = SKIN_S; g.beginPath(); g.roundRect(-4.2, 16, 8.4, 10, 3); g.fill(); g.stroke();
    const fg = g.createRadialGradient(-5, -6, 4, 0, 2, 24);
    fg.addColorStop(0, '#fff5ee'); fg.addColorStop(0.75, SKIN); fg.addColorStop(1, SKIN_S);
    g.fillStyle = fg; line(1.9);
    g.beginPath();
    g.moveTo(-20, -4);
    g.bezierCurveTo(-21, -24, 21, -24, 20, -4);
    g.bezierCurveTo(20, 12, 10, 20.5, 0, 21.5);
    g.bezierCurveTo(-10, 20.5, -20, 12, -20, -4);
    g.closePath(); g.fill(); g.stroke();

    // 粉嫩腮紅
    g.fillStyle = 'rgba(255,108,136,0.38)';
    g.beginPath(); g.ellipse(-12.5, 6.5, 5.0, 2.8, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(12.5, 6.5, 5.0, 2.8, 0, 0, TAU); g.fill();

    // 閃亮大眼
    for (const sx of [-1, 1]) {
      const ex = sx * 8.4, ey = 0.5;
      const winkThis = (opt.wink && sx === 1 && Math.sin(t * 1.4 + ph) > 0.35) || joy;
      if (winkThis) {
        g.strokeStyle = INK; g.lineWidth = 2.4; g.lineCap = 'round';
        g.beginPath(); g.arc(ex, ey + 2.5, 5.4, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      } else {
        g.fillStyle = '#ffffff';
        g.beginPath(); g.ellipse(ex, ey, 5.9, 6.8, 0, 0, TAU); g.fill();
        const ig = g.createRadialGradient(ex, ey - 1.5, 0.8, ex, ey + 1, 5.6);
        ig.addColorStop(0, opt.eyeHi || '#d4865a');
        ig.addColorStop(0.55, opt.eye || '#5e2c22');
        ig.addColorStop(1, '#261014');
        g.fillStyle = ig;
        g.beginPath(); g.ellipse(ex, ey + 0.6, 4.5, 5.5, 0, 0, TAU); g.fill();
        g.fillStyle = '#14080c'; g.beginPath(); g.arc(ex, ey + 1, 2.2, 0, TAU); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(ex - 1.7, ey - 2.2, 1.9, 0, TAU); g.fill();
        g.beginPath(); g.arc(ex + 1.9, ey + 2.3, 0.95, 0, TAU); g.fill();
        g.strokeStyle = INK; g.lineWidth = 2.3; g.lineCap = 'round';
        g.beginPath(); g.arc(ex, ey + 0.8, 6.0, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      }
    }

    // 燦爛開口微笑
    g.fillStyle = '#d43652'; line(1.5);
    g.beginPath();
    g.moveTo(-5.6, 10.5);
    g.quadraticCurveTo(0, 12.2, 5.6, 10.5);
    g.quadraticCurveTo(4.2, 16.8 + (joy ? 1.5 : 0), 0, 16.8 + (joy ? 1.5 : 0));
    g.quadraticCurveTo(-4.2, 16.8 + (joy ? 1.5 : 0), -5.6, 10.5);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ff92a4'; g.beginPath(); g.ellipse(0, 15, 2.9, 1.5, 0, 0, TAU); g.fill();

    // ---- 7. 層次瀏海、側鬢與天使光環高光
    const topH = g.createLinearGradient(0, -28, 0, 8);
    topH.addColorStop(0, hairHi); topH.addColorStop(0.6, hair); topH.addColorStop(1, hairDark);
    g.fillStyle = topH; line(1.9);
    g.beginPath();
    g.moveTo(-22, -2);
    g.bezierCurveTo(-24, -29, 24, -29, 22, -2);
    g.lineTo(19, 10);
    g.quadraticCurveTo(15, 2, 15, -7);
    g.lineTo(10, -2); g.lineTo(6, -9); g.lineTo(1, -1);
    g.lineTo(-4, -9); g.lineTo(-9, -2); g.lineTo(-15, -8);
    g.quadraticCurveTo(-15, 2, -19, 10);
    g.closePath(); g.fill(); g.stroke();

    g.strokeStyle = 'rgba(255,246,232,0.48)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.arc(0, -4, 15.5, Math.PI * 1.18, Math.PI * 1.44); g.stroke();
    g.beginPath(); g.arc(0, -4, 15.5, Math.PI * 1.56, Math.PI * 1.82); g.stroke();

    g.fillStyle = GOLD; line(1.2);
    g.beginPath(); g.roundRect(10, -14, 7, 3, 1.5); g.fill(); g.stroke();

    g.restore();
    g.restore();
  }

  // 全新精繪紅龍吉祥物（職棒動漫立體賽璐璐風：生動表情、金角金鬃、細條紋球衣 #85、揮舞應援棒與小龍旗）
  function stadiumMascot(g, x, foot, s, t, cheer) {
    t = t || 0; cheer = cheer == null ? 1 : cheer;
    const RED = '#e21d32', RED_D = '#8b0a1a', RED_L = '#ff5a62', INK = '#26080f';
    const GOLD = '#ffd340', GOLD_D = '#be760a', WHITE = '#fffbf6', CREAM = '#fff2e4', BLUE = '#2694ff';
    const line = (w) => { g.strokeStyle = INK; g.lineWidth = w || 2.3; g.lineJoin = 'round'; g.lineCap = 'round'; };
    const rg = (x0, y0, r, c0, c1) => {
      const q = g.createRadialGradient(x0 - r * 0.34, y0 - r * 0.4, r * 0.08, x0, y0, r);
      q.addColorStop(0, c0); q.addColorStop(1, c1); return q;
    };

    const bob = Math.abs(Math.sin(t * 4.2)) * (3.5 + cheer * 3.8);
    const tilt = Math.sin(t * 2.1) * 0.055;
    const happyEyes = cheer > 0.92;

    g.save(); g.translate(x, foot); g.scale(s, s);

    // 腳底舞台投影
    g.fillStyle = 'rgba(20,6,12,0.38)';
    g.beginPath(); g.ellipse(0, 2, 36 - bob * 0.4, 8.5, 0, 0, TAU); g.fill();
    g.translate(0, -bob); g.rotate(tilt);

    // ---- 1. 流線紅龍尾＋金色背棘與火焰尾簇
    g.save(); line(2.2);
    const tailWag = Math.sin(t * 4.4) * 6.5;
    const tg = g.createLinearGradient(14, -50, 58, -90);
    tg.addColorStop(0, RED_D); tg.addColorStop(0.55, RED); tg.addColorStop(1, RED_L);
    g.fillStyle = tg;
    g.beginPath();
    g.moveTo(14, -46);
    g.bezierCurveTo(44, -42, 60, -62, 54 + tailWag, -88);
    g.bezierCurveTo(45 + tailWag * 0.5, -74, 34, -64, 15, -66);
    g.closePath(); g.fill(); g.stroke();
    // 尾巴金色背棘
    g.fillStyle = GOLD;
    for (const [tx, ty, a] of [[34, -60, -0.5], [44 + tailWag * 0.35, -71, -0.85]]) {
      g.save(); g.translate(tx, ty); g.rotate(a);
      g.beginPath(); g.moveTo(-4, 0); g.lineTo(0, -8); g.lineTo(4, 0); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    // 燃燒金焰尾簇
    const fg0 = g.createLinearGradient(46 + tailWag, -84, 68 + tailWag, -106);
    fg0.addColorStop(0, '#ff8618'); fg0.addColorStop(0.55, GOLD); fg0.addColorStop(1, '#fff8c4');
    g.fillStyle = fg0;
    g.beginPath();
    g.moveTo(50 + tailWag, -82);
    g.quadraticCurveTo(56 + tailWag, -104, 65 + tailWag, -105);
    g.quadraticCurveTo(60 + tailWag, -92, 69 + tailWag, -91);
    g.quadraticCurveTo(58 + tailWag, -82, 64 + tailWag, -76);
    g.quadraticCurveTo(52 + tailWag, -76, 48 + tailWag, -78);
    g.closePath(); g.fill(); g.stroke();
    g.restore();

    // ---- 2. 雙腿棒球褲與高筒紅白金釘鞋
    for (const sx of [-1, 1]) {
      const lx = sx * 14;
      line(2.2); g.fillStyle = WHITE;
      g.beginPath(); g.roundRect(lx - 9.5, -42, 19, 28, 7); g.fill(); g.stroke();
      g.strokeStyle = RED; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(lx + sx * 7.5, -40); g.lineTo(lx + sx * 7.5, -16); g.stroke();
      // 球鞋
      line(2.3); g.fillStyle = rg(lx + sx * 2, -8, 17, RED_L, RED_D);
      g.beginPath(); g.ellipse(lx + sx * 2, -7.5, 15.5, 8.6, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = WHITE; g.beginPath(); g.ellipse(lx + sx * 3, -3.2, 11.5, 2.9, 0, 0, TAU); g.fill();
      g.fillStyle = GOLD; g.beginPath(); g.roundRect(lx - 3, -12.5, 8, 3.2, 1.5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.42)'; g.beginPath(); g.ellipse(lx, -11.5, 5.5, 2.1, -0.2, 0, TAU); g.fill();
    }

    // ---- 3. 英雄比例細條紋棒球衣（紅肩插肩袖、金領線、斜飄帶與 #85）
    g.save(); line(2.4);
    g.beginPath();
    g.moveTo(-25, -88); g.quadraticCurveTo(-32, -60, -24, -36);
    g.quadraticCurveTo(0, -30, 24, -36); g.quadraticCurveTo(32, -60, 25, -88);
    g.quadraticCurveTo(0, -96, -25, -88); g.closePath();
    g.fillStyle = WHITE; g.fill();
    g.save(); g.clip();
    // 細紅直條紋
    g.strokeStyle = 'rgba(218,30,48,0.38)'; g.lineWidth = 1.15;
    for (let k = -30; k <= 30; k += 5.8) { g.beginPath(); g.moveTo(k, -98); g.lineTo(k, -28); g.stroke(); }
    // 插肩紅肩片
    g.fillStyle = RED;
    g.beginPath(); g.ellipse(-26, -86, 15, 12, 0.35, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(26, -86, 15, 12, -0.35, 0, TAU); g.fill();
    // 立體陰影
    const sh = g.createLinearGradient(-32, 0, 32, 0);
    sh.addColorStop(0, 'rgba(80,25,45,0.28)'); sh.addColorStop(0.32, 'rgba(255,255,255,0.12)');
    sh.addColorStop(0.68, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(80,25,45,0.32)');
    g.fillStyle = sh; g.fillRect(-34, -98, 68, 72);
    // 胸前金邊紅飄帶＋背號 85
    g.fillStyle = RED;
    g.beginPath(); g.moveTo(-22, -61); g.quadraticCurveTo(-2, -67, 22, -81); g.lineTo(22, -73); g.quadraticCurveTo(0, -58, -22, -55); g.closePath(); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 1.4; g.stroke();
    g.fillStyle = RED_D; g.font = '900 13.5px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('85', 0, -45);
    // 深紅皮帶與金扣
    g.fillStyle = RED_D; g.fillRect(-34, -43, 68, 5.8);
    g.fillStyle = GOLD; g.beginPath(); g.roundRect(-6, -44, 12, 7.6, 2); g.fill();
    g.fillStyle = RED_D; g.fillRect(-2.5, -42, 5, 3.6);
    g.restore();
    line(2.4); g.stroke();
    // V 領紅金飾線
    g.fillStyle = RED_D; g.beginPath(); g.moveTo(-9, -90); g.lineTo(0, -78); g.lineTo(9, -90); g.closePath(); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-10, -90); g.lineTo(0, -77); g.lineTo(10, -90); g.stroke();
    g.restore();

    // ---- 4. 雙臂（左手熱血揮旗／右手高舉應援棒）
    const arm = (sx, ang, prop) => {
      g.save(); g.translate(sx * 24, -84); g.rotate(ang);
      line(2.2);
      g.fillStyle = rg(0, 6, 11, RED_L, RED_D); g.beginPath(); g.roundRect(-7.5, -3, 15, 16, 6); g.fill(); g.stroke();
      g.fillStyle = GOLD; g.fillRect(-7, 10, 14, 2.5);
      g.fillStyle = rg(0, 20, 11, RED_L, RED_D); g.beginPath(); g.roundRect(-5.8, 12, 11.6, 15, 5.5); g.fill(); g.stroke();
      if (prop === 'bat') {
        g.save(); g.translate(0, 34); g.rotate(0.22);
        const sg = g.createLinearGradient(-5.5, 0, 5.5, 0);
        sg.addColorStop(0, '#ff9c9c'); sg.addColorStop(0.5, '#ff263c'); sg.addColorStop(1, '#980b1c');
        g.fillStyle = sg; line(1.9);
        g.beginPath(); g.roundRect(-5, -2, 10, 35, 5); g.fill(); g.stroke();
        g.fillStyle = GOLD; g.fillRect(-4.5, 9, 9, 5.5); g.fillRect(-4.5, 22, 9, 3.2);
        // 棒頂發光星芒
        g.fillStyle = '#fff5b8'; g.beginPath(); g.arc(0, 33, 3.2, 0, TAU); g.fill();
        g.restore();
      } else if (prop === 'flag') {
        g.save(); g.translate(0, 33); g.rotate(-0.3);
        g.strokeStyle = '#fff2d8'; g.lineWidth = 2.8;
        g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 38); g.stroke();
        const wv = Math.sin(t * 9) * 3.5;
        g.fillStyle = RED; line(1.5);
        g.beginPath();
        g.moveTo(0, 38); g.quadraticCurveTo(-14, 34 + wv, -28, 28 - wv);
        g.quadraticCurveTo(-14, 22 + wv, 0, 17); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = GOLD; g.beginPath(); g.arc(-11, 28 + wv * 0.3, 3.8, 0, TAU); g.fill();
        g.restore();
      }
      // 紅龍爪手掌
      g.fillStyle = rg(0, 31, 9.5, RED_L, RED_D); line(2.1);
      g.beginPath(); g.arc(0, 31, 8.8, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = WHITE;
      for (const a of [-0.72, 0, 0.72]) {
        g.beginPath(); g.ellipse(Math.sin(a) * 8.2, 31 + Math.cos(a) * 8.2, 2.1, 3.4, -a, 0, TAU); g.fill(); g.stroke();
      }
      g.restore();
    };
    arm(-1, 2.15 + Math.sin(t * 4.8) * (0.24 + cheer * 0.16), 'flag');
    arm(1, -0.5 - cheer * (1.58 + Math.sin(t * 6.5) * 0.24), 'bat');

    // ---- 5. 精修立體龍首
    g.save(); g.translate(0, -124); g.rotate(Math.sin(t * 2.4) * 0.055);
    // 兩側燃燒金色龍鬃（更有流線張力）
    for (const sx of [-1, 1]) {
      const mg = g.createLinearGradient(sx * 28, -18, sx * 58, 18);
      mg.addColorStop(0, '#ff9818'); mg.addColorStop(0.5, GOLD); mg.addColorStop(1, '#fff4b0');
      g.fillStyle = mg; line(2.1);
      g.beginPath();
      g.moveTo(sx * 28, -16);
      g.quadraticCurveTo(sx * 45, -24, sx * 52, -16);
      g.lineTo(sx * 41, -7);
      g.quadraticCurveTo(sx * 56, -8, sx * 59, 1);
      g.lineTo(sx * 44, 7);
      g.quadraticCurveTo(sx * 54, 15, sx * 51, 20);
      g.lineTo(sx * 32, 16);
      g.closePath(); g.fill(); g.stroke();
    }

    // 頭部主輪廓（紅龍額頭＋圓潤雙頰）
    line(2.5); g.fillStyle = rg(0, -8, 46, RED_L, RED_D);
    g.beginPath(); g.ellipse(0, -4, 39, 34, 0, 0, TAU); g.fill(); g.stroke();

    // 白奶油色立體吻部與眼周臉頰（自然流暢弧線）
    const fg = g.createLinearGradient(0, -24, 0, 38);
    fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.7, CREAM); fg.addColorStop(1, '#e8c8ba');
    g.fillStyle = fg; line(2.3);
    g.beginPath();
    g.moveTo(-29, -8);
    g.bezierCurveTo(-30, -24, -12, -26, 0, -20);
    g.bezierCurveTo(12, -26, 30, -24, 29, -8);
    g.bezierCurveTo(43, 0, 42, 28, 22, 34);
    g.bezierCurveTo(10, 38, -10, 38, -22, 34);
    g.bezierCurveTo(-42, 28, -43, 0, -29, -8);
    g.closePath(); g.fill(); g.stroke();

    // 開朗大笑嘴巴＋可愛小虎牙
    g.fillStyle = '#6e0816'; line(2.1);
    g.beginPath();
    g.moveTo(-21, 15);
    g.quadraticCurveTo(0, 23, 21, 15);
    g.quadraticCurveTo(15, 33, 0, 33);
    g.quadraticCurveTo(-15, 33, -21, 15);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ff7c8f'; g.beginPath(); g.ellipse(0, 28.5, 9, 4, 0, 0, TAU); g.fill();
    g.fillStyle = WHITE;
    for (const sx of [-1, 1]) {
      g.beginPath(); g.moveTo(sx * 14.5, 17); g.lineTo(sx * 10, 17.6); g.lineTo(sx * 12.2, 24.5); g.closePath(); g.fill(); line(1.3); g.stroke();
    }
    // 鼻孔與鼻樑高光
    g.fillStyle = INK;
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * 8.5, 7, 2.8, 3.8, sx * 0.35, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.ellipse(-13, 1.5, 6.2, 2.8, -0.35, 0, TAU); g.fill();
    // 可愛腮紅
    g.fillStyle = 'rgba(255,105,120,0.34)';
    g.beginPath(); g.ellipse(-25, 11, 6.8, 4.2, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(25, 11, 6.8, 4.2, 0, 0, TAU); g.fill();

    // 閃亮大眼（高興加油時切換成 ^ ^ 笑眼！）
    for (const sx of [-1, 1]) {
      const ex = sx * 13.5, ey = -10.5;
      if (happyEyes) {
        g.strokeStyle = INK; g.lineWidth = 3.6; g.lineCap = 'round';
        g.beginPath(); g.arc(ex, ey + 3, 9.5, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      } else {
        line(2.2); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, 10.8, 12.6, 0, 0, TAU); g.fill(); g.stroke();
        const ig = g.createRadialGradient(ex + sx * 1, ey - 3, 1, ex + sx * 1, ey + 1, 9.2);
        ig.addColorStop(0, '#b8ecff'); ig.addColorStop(0.5, BLUE); ig.addColorStop(1, '#103c86');
        g.fillStyle = ig; g.beginPath(); g.ellipse(ex + sx * 1.4, ey + 1, 7.6, 9.4, 0, 0, TAU); g.fill();
        g.fillStyle = '#071430'; g.beginPath(); g.ellipse(ex + sx * 1.4, ey + 1.4, 3.9, 5.2, 0, 0, TAU); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 2.2, ey - 4.2, 3.4, 0, TAU); g.fill();
        g.beginPath(); g.arc(ex + 3.1, ey + 4.2, 1.5, 0, TAU); g.fill();
      }
      // 精神濃眉
      g.strokeStyle = RED_D; g.lineWidth = 3.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ex - sx * 8, ey - 14.5); g.quadraticCurveTo(ex, ey - 18.5, ex + sx * 8.5, ey - 13); g.stroke();
    }

    // 霸氣雕塑金色龍角
    for (const sx of [-1, 1]) {
      g.save(); g.scale(sx, 1); line(2.2);
      const hg = g.createLinearGradient(22, -32, 56, -68);
      hg.addColorStop(0, GOLD_D); hg.addColorStop(0.42, GOLD); hg.addColorStop(1, '#fff6be');
      g.fillStyle = hg;
      g.beginPath();
      g.moveTo(23, -34); g.quadraticCurveTo(38, -48, 39, -68);
      g.lineTo(46, -66); g.quadraticCurveTo(46, -52, 42, -45);
      g.lineTo(55, -53); g.lineTo(57, -46);
      g.quadraticCurveTo(44, -35, 31, -27);
      g.closePath(); g.fill(); g.stroke();
      g.restore();
    }

    // 立體職棒紅帽＋金色 W 徽章
    line(2.5); g.fillStyle = rg(0, -40, 38, RED_L, RED_D);
    g.beginPath(); g.moveTo(-34, -22); g.bezierCurveTo(-36, -60, 36, -60, 34, -22); g.quadraticCurveTo(0, -30, -34, -22); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.24)'; g.beginPath(); g.ellipse(-12, -43, 9.5, 4.2, -0.35, 0, TAU); g.fill();
    g.fillStyle = GOLD; line(2.0); g.beginPath(); g.ellipse(0, -52, 4.4, 2.4, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = RED; g.beginPath(); g.moveTo(-31, -24); g.quadraticCurveTo(0, -35, 31, -24); g.quadraticCurveTo(0, -17, -31, -24); g.closePath(); g.fill(); line(2.2); g.stroke();
    g.save(); g.translate(0, -40); g.lineJoin = 'miter';
    g.strokeStyle = INK; g.lineWidth = 6.8; g.beginPath(); g.moveTo(-10, -6); g.lineTo(-5, 7); g.lineTo(0, -2); g.lineTo(5, 7); g.lineTo(10, -6); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 3.8; g.stroke();
    g.restore();

    g.restore();
    g.restore();
  }

  // 現代巨蛋級棒球場底圖繪製（自動適應橫屏與直屏，NIGHT: 0 白天 / 0.5 黃昏 / 1 夜晚）
  function stadiumPaint(g, W, H, NIGHT) {
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const sr = (a, b) => a + rnd() * (b - a);
    const pick = (a) => a[(rnd() * a.length) | 0];
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const rgbs = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
    const rgba = (a, al) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
    const C = { red: '#e02438', dred: '#8f1022', gold: '#ffd257', navy: '#17224a', clay: '#b94832', grass1: '#3ea44b', grass2: '#2d823b' };
    const skyAt = (k) => {
      const D = [[30, 114, 210], [92, 174, 238], [218, 236, 252]];
      const U = [[40, 38, 108], [226, 98, 92], [255, 192, 114]];
      const N = [[4, 8, 28], [13, 22, 66], [44, 34, 78]];
      const [A, B, t] = k < 0.5 ? [D, U, k / 0.5] : [U, N, (k - 0.5) / 0.5];
      return A.map((c, i) => mixc(c, B[i], t));
    };

    const wide = W > H * 0.9;
    const standTop = H * 0.48;
    const midDeckY = H * 0.61;
    const wallTop = H * 0.728;
    const fieldY = H * 0.778;

    // ---------- 1. 戲劇性天空（白天晴空 → 黃金晚霞 → 星夜巨蛋）----------
    const sk = skyAt(NIGHT);
    const sky = g.createLinearGradient(0, 0, 0, wallTop);
    sky.addColorStop(0, rgbs(sk[0])); sky.addColorStop(0.55, rgbs(sk[1])); sky.addColorStop(1, rgbs(sk[2]));
    g.fillStyle = sky; g.fillRect(0, 0, W, H);

    const dusk = clamp01(1 - Math.abs(NIGHT - 0.5) / 0.36);
    if (dusk > 0.02) {
      glow(g, W * 0.5, standTop + 10, W * 0.78, '255,148,74', 0.42 * dusk);
      glow(g, W * 0.5, standTop, W * 0.35, '255,220,140', 0.35 * dusk);
    } else if (NIGHT < 0.3) {
      glow(g, W * 0.22, H * 0.14, W * 0.45, '255,250,230', 0.28 * (1 - NIGHT / 0.3));
    }

    if (NIGHT > 0.52) {
      const a = clamp01((NIGHT - 0.52) / 0.35);
      for (let i = 0; i < 140; i++) {
        const r = rnd() < 0.12 ? 1.6 : 0.85;
        g.fillStyle = `rgba(245,248,255,${sr(0.25, 0.92) * a})`;
        g.beginPath(); g.arc(sr(0, W), sr(0, standTop * 0.95), r, 0, TAU); g.fill();
      }
      const mx = W * 0.14, my = H * 0.18;
      g.save(); g.globalAlpha = a;
      glow(g, mx, my, 66, '200,220,255', 0.35);
      g.fillStyle = '#fff9e6'; g.beginPath(); g.arc(mx, my, 18, 0, TAU); g.fill();
      g.fillStyle = rgbs(sk[0]); g.beginPath(); g.arc(mx + 6, my - 4, 15, 0, TAU); g.fill();
      g.restore();
    }

    // 體積雲海
    const cloudTop = NIGHT < 0.5
      ? rgba(mixc([255, 255, 255], [255, 218, 178], NIGHT / 0.5), 0.9)
      : rgba(mixc([255, 218, 178], [72, 84, 134], (NIGHT - 0.5) / 0.5), 0.55);
    const cloudBot = NIGHT < 0.5
      ? rgba(mixc([168, 204, 236], [192, 98, 118], NIGHT / 0.5), 0.76)
      : rgba(mixc([192, 98, 118], [26, 32, 66], (NIGHT - 0.5) / 0.5), 0.58);
    const cloudRim = NIGHT < 0.7 ? `rgba(255,228,175,${0.22 + dusk * 0.32})` : null;
    for (const [cx, cy, cw, ch] of [
      [W * 0.14, H * 0.15, W * 0.24, 34], [W * 0.86, H * 0.13, W * 0.26, 36],
      [W * 0.24, H * 0.33, W * 0.22, 26], [W * 0.78, H * 0.31, W * 0.24, 28],
      [W * 0.5, H * 0.22, W * 0.32, 30],
    ]) {
      puffCloud(g, cx, cy, cw, ch, cloudTop, cloudBot, cloudRim, 11);
    }

    // 遠景城市天際線剪影（球場外圍的臺北夜色層次）
    g.fillStyle = NIGHT > 0.5 ? 'rgba(14,20,44,0.72)' : 'rgba(56,64,96,0.34)';
    for (let x = 0; x < W; x += sr(22, 44)) {
      const bw = sr(18, 36), bh = sr(26, 78);
      g.fillRect(x, standTop + 26 - bh, bw, bh + 20);
      if (NIGHT > 0.35) {
        g.fillStyle = `rgba(255,224,155,${0.25 * clamp01((NIGHT - 0.35) / 0.45)})`;
        for (let wy = standTop + 20 - bh + 8; wy < standTop + 16; wy += 9) {
          for (let wx = x + 4; wx < x + bw - 5; wx += 7) {
            if (rnd() < 0.48) g.fillRect(wx, wy, 3, 4);
          }
        }
        g.fillStyle = NIGHT > 0.5 ? 'rgba(14,20,44,0.72)' : 'rgba(56,64,96,0.34)';
      }
    }

    // ---------- 2. 現代球場懸臂鋼構屋頂與大螢幕燈翼 ----------
    const archDark = NIGHT > 0.5 ? '#121830' : '#2a3754';
    const archLight = NIGHT > 0.5 ? '#2c3a66' : '#6c7ea2';
    const canopy = (side) => {
      const s = side ? -1 : 1;
      const x0 = side ? W : 0;
      const tipX = side ? W * 0.66 : W * 0.34;
      const roofY = H * 0.24;
      const edgeY = H * 0.35;
      const gr = g.createLinearGradient(x0, roofY, tipX, edgeY);
      gr.addColorStop(0, archDark); gr.addColorStop(0.55, archLight); gr.addColorStop(1, '#dce6f8');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x0, roofY - 12);
      g.quadraticCurveTo(x0 + s * W * 0.2, roofY + 4, tipX, edgeY);
      g.lineTo(tipX - s * 10, edgeY + 12);
      g.quadraticCurveTo(x0 + s * W * 0.18, roofY + 34, x0, roofY + 36);
      g.closePath(); g.fill();
      g.strokeStyle = NIGHT > 0.5 ? 'rgba(130,170,240,0.28)' : 'rgba(255,255,255,0.42)';
      g.lineWidth = 1.6;
      for (let i = 1; i <= 7; i++) {
        const u = i / 8;
        const px = x0 + (tipX - x0) * u;
        const py = roofY + (edgeY - roofY) * u * u;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px - s * 12, py + 24 * (1 - u * 0.45)); g.stroke();
      }
      g.strokeStyle = C.red; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(x0, roofY + 32); g.quadraticCurveTo(x0 + s * W * 0.18, roofY + 30, tipX - s * 10, edgeY + 11); g.stroke();

      // 屋頂下方發光記分板燈翼（寬螢幕兩翼清楚呈現）
      if (wide) {
        const bx = side ? W * 0.81 : W * 0.19;
        const by = H * 0.4;
        const bw = 112, bh = 38;
        g.fillStyle = '#121424';
        g.beginPath(); g.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 5); g.fill();
        g.strokeStyle = C.red; g.lineWidth = 2; g.stroke();
        const scg = g.createLinearGradient(bx - bw / 2, by - bh / 2, bx + bw / 2, by + bh / 2);
        scg.addColorStop(0, '#2a0d1a'); scg.addColorStop(0.5, '#681426'); scg.addColorStop(1, '#260b18');
        g.fillStyle = scg; g.fillRect(bx - bw / 2 + 4, by - bh / 2 + 4, bw - 8, bh - 8);
        g.fillStyle = C.gold; g.font = '800 11px system-ui, sans-serif'; g.textAlign = 'center';
        g.fillText(side ? 'DRAGONS' : 'HOME RUN', bx, by - 3);
        g.fillStyle = '#fff'; g.font = '700 9px system-ui, sans-serif';
        g.fillText(side ? 'GO! GO! GO!' : 'TAIPEI DOME', bx, by + 11);
      }
    };
    canopy(0); canopy(1);

    // ---------- 3. 四座高聳燈塔 ----------
    const towers = [
      [W * 0.08, H * 0.14, standTop + 30, 56],
      [W * 0.92, H * 0.14, standTop + 30, 56],
      [W * 0.23, H * 0.32, standTop + 40, 40],
      [W * 0.77, H * 0.32, standTop + 40, 40],
    ];
    for (const [tx, ty, by, bw] of towers) {
      g.strokeStyle = NIGHT > 0.5 ? '#2b3656' : '#6e7c98';
      g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(tx - 5, by); g.lineTo(tx - 2.5, ty); g.moveTo(tx + 5, by); g.lineTo(tx + 2.5, ty); g.stroke();
      g.lineWidth = 1.1; g.strokeStyle = NIGHT > 0.5 ? 'rgba(120,145,200,0.35)' : 'rgba(90,104,130,0.6)';
      for (let yy = ty + 14; yy < by; yy += 18) {
        g.beginPath(); g.moveTo(tx - 4, yy); g.lineTo(tx + 4, yy + 10); g.moveTo(tx + 4, yy); g.lineTo(tx - 4, yy + 10); g.stroke();
      }
      const bh = bw * 0.48;
      g.fillStyle = '#1e263b';
      g.beginPath(); g.roundRect(tx - bw / 2, ty - bh, bw, bh, 4); g.fill();
      g.strokeStyle = '#9aa8c4'; g.lineWidth = 1.4; g.stroke();
      const lit = clamp01((NIGHT - 0.25) / 0.45);
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 3; j++) {
          const lx = tx - bw / 2 + (i + 0.5) * bw / 6;
          const ly = ty - bh + (j + 0.5) * bh / 3;
          g.fillStyle = lit > 0.1 ? `rgba(255,252,235,${0.55 + lit * 0.45})` : '#dce4f4';
          g.beginPath(); g.arc(lx, ly, bw * 0.056, 0, TAU); g.fill();
        }
      }
    }

    // ---------- 4. 雙層弧形大看台與紅海觀眾 ----------
    const deckCurve = (x, baseY, sag) => baseY - Math.sin((x / W) * Math.PI) * sag;
    const upperGr = g.createLinearGradient(0, standTop - 20, 0, midDeckY);
    upperGr.addColorStop(0, NIGHT > 0.5 ? '#181a34' : '#3a3048');
    upperGr.addColorStop(1, NIGHT > 0.5 ? '#26182c' : '#582834');
    g.fillStyle = upperGr;
    g.beginPath(); g.moveTo(0, midDeckY + 20);
    for (let x = 0; x <= W; x += 12) g.lineTo(x, deckCurve(x, standTop + 26, 26));
    g.lineTo(W, midDeckY + 20); g.closePath(); g.fill();

    const drawCrowdLayer = (yStart, yEnd, sag, rows, scale) => {
      for (let r = 0; r < rows; r++) {
        const u = r / Math.max(1, rows - 1);
        const y0 = yStart + (yEnd - yStart) * u;
        const step = (10 + u * 6) * scale;
        g.fillStyle = `rgba(18,8,18,${0.26 + (1 - u) * 0.22})`;
        g.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const yy = deckCurve(x, y0, sag * (1 - u * 0.35));
          x ? g.lineTo(x, yy + 3) : g.moveTo(x, yy + 3);
        }
        g.lineTo(W, y0 + 16); g.lineTo(0, y0 + 16); g.closePath(); g.fill();
        for (let x = sr(4, 12); x < W - 4; x += step) {
          const yy = deckCurve(x, y0, sag * (1 - u * 0.35)) + sr(-1.5, 1.5);
          const sz = (5.5 + u * 3.8) * scale;
          const jersey = rnd() < 0.74 ? pick([C.red, '#ff3a48', '#c6182c']) : pick(['#fff6ee', '#ffd166', '#283868']);
          g.fillStyle = jersey;
          g.beginPath(); g.roundRect(x - sz * 0.52, yy - sz * 0.55, sz * 1.04, sz * 0.95, 2.5); g.fill();
          if (rnd() < 0.42) {
            g.strokeStyle = jersey; g.lineWidth = Math.max(1.2, sz * 0.22); g.lineCap = 'round';
            g.beginPath(); g.moveTo(x - sz * 0.45, yy - sz * 0.35); g.lineTo(x - sz * 0.82, yy - sz * 1.08);
            g.moveTo(x + sz * 0.45, yy - sz * 0.35); g.lineTo(x + sz * 0.82, yy - sz * 1.08); g.stroke();
          }
          g.fillStyle = pick(['#f7cba8', '#eab18a', '#d7966e', '#ffe0c4']);
          g.beginPath(); g.arc(x, yy - sz * 0.88, sz * 0.42, 0, TAU); g.fill();
          if (rnd() < 0.55) {
            g.fillStyle = C.red;
            g.beginPath(); g.arc(x, yy - sz * 1.0, sz * 0.44, Math.PI, 0); g.fill();
          }
          if (rnd() < 0.085) {
            const fh = sz * 2.1;
            g.strokeStyle = 'rgba(255,235,200,0.65)'; g.lineWidth = 1.1;
            g.beginPath(); g.moveTo(x + sz * 0.6, yy); g.lineTo(x + sz * 0.6, yy - fh); g.stroke();
            g.fillStyle = rnd() < 0.7 ? '#ff2a3c' : C.gold;
            g.beginPath(); g.moveTo(x + sz * 0.6, yy - fh); g.lineTo(x + sz * 2.2, yy - fh + sz * 0.5); g.lineTo(x + sz * 0.6, yy - fh + sz * 1.05); g.closePath(); g.fill();
          }
        }
      }
    };
    drawCrowdLayer(standTop + 26, midDeckY - 6, 22, 4, 0.86);

    // 環形 LED 燈帶
    const ledGr = g.createLinearGradient(0, 0, W, 0);
    ledGr.addColorStop(0, '#a80d22'); ledGr.addColorStop(0.25, '#ff2e44'); ledGr.addColorStop(0.5, '#ffbe3b');
    ledGr.addColorStop(0.75, '#ff2e44'); ledGr.addColorStop(1, '#a80d22');
    g.fillStyle = '#120814';
    g.beginPath();
    for (let x = 0; x <= W; x += 14) { const yy = deckCurve(x, midDeckY, 16); x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
    for (let x = W; x >= 0; x -= 14) g.lineTo(x, deckCurve(x, midDeckY + 15, 16));
    g.closePath(); g.fill();
    g.fillStyle = ledGr;
    g.beginPath();
    for (let x = 0; x <= W; x += 14) { const yy = deckCurve(x, midDeckY + 2.5, 16); x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
    for (let x = W; x >= 0; x -= 14) g.lineTo(x, deckCurve(x, midDeckY + 12.5, 16));
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.28)';
    for (let x = 10; x < W; x += 28) {
      const yy = deckCurve(x, midDeckY + 3, 16);
      g.beginPath(); g.moveTo(x, yy); g.lineTo(x + 8, yy); g.lineTo(x + 3, yy + 9); g.lineTo(x - 5, yy + 9); g.closePath(); g.fill();
    }

    const lowGr = g.createLinearGradient(0, midDeckY + 12, 0, wallTop);
    lowGr.addColorStop(0, '#3a1420'); lowGr.addColorStop(1, '#240b14');
    g.fillStyle = lowGr;
    g.fillRect(0, midDeckY + 12, W, wallTop - midDeckY);
    drawCrowdLayer(midDeckY + 24, wallTop - 4, 11, 4, 1.08);

    // ---------- 5. 外野全壘打牆 ----------
    const wallH = fieldY - wallTop;
    const wg = g.createLinearGradient(0, wallTop, 0, fieldY);
    wg.addColorStop(0, '#781020'); wg.addColorStop(0.5, '#540a16'); wg.addColorStop(1, '#32060e');
    g.fillStyle = wg; g.fillRect(0, wallTop, W, wallH);
    g.fillStyle = C.gold; g.fillRect(0, wallTop, W, 3.2);
    for (let x = 16; x < W - 20; x += 72) {
      g.fillStyle = (Math.floor(x / 72) % 2) ? 'rgba(255,255,255,0.08)' : 'rgba(255,210,90,0.12)';
      g.beginPath(); g.roundRect(x, wallTop + 7, 56, wallH - 13, 3); g.fill();
    }
    g.fillStyle = 'rgba(255,230,150,0.85)'; g.font = '800 11px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('330', W * 0.12, wallTop + wallH * 0.62);
    g.fillText('400', W * 0.5, wallTop + wallH * 0.62);
    g.fillText('330', W * 0.88, wallTop + wallH * 0.62);

    // ---------- 6. 職棒翠綠割草紋草皮與紅土內野 ----------
    const grassGr = g.createLinearGradient(0, fieldY, 0, H);
    grassGr.addColorStop(0, '#2a7c38'); grassGr.addColorStop(0.45, '#3da14a'); grassGr.addColorStop(1, '#286c32');
    g.fillStyle = grassGr; g.fillRect(0, fieldY, W, H - fieldY);
    for (let i = -14; i < 15; i++) {
      if (i % 2 === 0) continue;
      g.fillStyle = 'rgba(135,225,120,0.22)';
      g.beginPath();
      g.moveTo(W / 2 + i * (W * 0.036), fieldY);
      g.lineTo(W / 2 + (i + 1) * (W * 0.036), fieldY);
      g.lineTo(W / 2 + (i + 1) * (W * 0.11), H);
      g.lineTo(W / 2 + i * (W * 0.11), H);
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(155,68,45,0.62)'; g.fillRect(0, fieldY, W, 9);

    const dmW = Math.min(W * 0.42, H * 0.52);
    const home = [W / 2, H * 0.985];
    const b1 = [W / 2 + dmW, H * 0.895];
    const b2 = [W / 2, H * 0.822];
    const b3 = [W / 2 - dmW, H * 0.895];
    const clayGr = g.createRadialGradient(W / 2, H * 0.9, 10, W / 2, H * 0.9, dmW * 1.25);
    clayGr.addColorStop(0, '#d26242'); clayGr.addColorStop(1, '#983b28');
    g.fillStyle = clayGr;
    g.beginPath();
    g.moveTo(home[0], home[1] + 18); g.lineTo(b1[0] + 34, b1[1]);
    g.lineTo(b2[0], b2[1] - 20); g.lineTo(b3[0] - 34, b3[1]); g.closePath(); g.fill();
    g.fillStyle = '#389645';
    g.beginPath();
    g.moveTo(home[0], home[1] - 28); g.lineTo(b1[0] - 28, b1[1]);
    g.lineTo(b2[0], b2[1] + 18); g.lineTo(b3[0] + 28, b3[1]); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(home[0], home[1] + 6); g.lineTo(b1[0] + dmW * 0.75, b1[1] - (home[1] - b1[1]) * 0.75);
    g.moveTo(home[0], home[1] + 6); g.lineTo(b3[0] - dmW * 0.75, b3[1] - (home[1] - b3[1]) * 0.75);
    g.stroke();
    g.fillStyle = '#c45438'; g.beginPath(); g.ellipse(W / 2, H * 0.9, 22, 8.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.fillRect(W / 2 - 7, H * 0.898, 14, 2.5);
    for (const [bx, by] of [b1, b2, b3]) {
      g.save(); g.translate(bx, by); g.scale(1, 0.52); g.rotate(Math.PI / 4);
      g.fillStyle = '#fff'; g.fillRect(-7, -7, 14, 14); g.restore();
    }

    // ---------- 7. 雙側 LED 應援專屬舞台（左：啦啦隊舞台 / 右：吉祥物舞台）----------
    const drawStage = (cx, sw) => {
      const sy = wallTop + 3;
      // 舞台主體與鋼架腳座
      g.fillStyle = '#1b0912';
      g.beginPath(); g.roundRect(cx - sw / 2, sy - 6, sw, 22, 5); g.fill();
      g.strokeStyle = '#ff3648'; g.lineWidth = 1.6; g.stroke();
      // 頂部金色與紅光發光燈條
      g.fillStyle = C.gold; g.fillRect(cx - sw / 2 + 4, sy - 6, sw - 8, 3);
      const sLed = g.createLinearGradient(cx - sw / 2, sy, cx + sw / 2, sy);
      sLed.addColorStop(0, '#c2122a'); sLed.addColorStop(0.5, '#ffbe3c'); sLed.addColorStop(1, '#c2122a');
      g.fillStyle = sLed; g.fillRect(cx - sw / 2 + 8, sy + 5, sw - 16, 4.5);
      // 兩側迷你舞台音響與聚光燈頭
      for (const sx of [-1, 1]) {
        g.fillStyle = '#261420'; g.fillRect(cx + sx * (sw / 2 - 10) - 5, sy - 11, 10, 7);
        g.fillStyle = '#fff4c8'; g.beginPath(); g.arc(cx + sx * (sw / 2 - 10), sy - 10, 2.2, 0, TAU); g.fill();
      }
    };
    drawStage(wide ? W * 0.13 : W * 0.15, wide ? 182 : 114);
    drawStage(wide ? W * 0.875 : W * 0.855, wide ? 136 : 98);

    // ---------- 8. 日落／夜賽打光與燈塔光柱 ----------
    const tint = NIGHT <= 0.5
      ? mixc([255, 255, 255], [255, 206, 186], NIGHT / 0.5)
      : mixc([255, 206, 186], [108, 128, 202], (NIGHT - 0.5) / 0.5);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgbs(tint); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';

    if (dusk > 0.05) glow(g, W / 2, standTop + 20, W * 0.8, '255,140,70', 0.28 * dusk);
    const L = clamp01((NIGHT - 0.3) / 0.42);
    if (L > 0) {
      glow(g, W * 0.35, H * 0.9, 240, '210,255,195', 0.18 * L);
      glow(g, W * 0.65, H * 0.9, 240, '210,255,195', 0.18 * L);
      glow(g, W * 0.25, midDeckY, 160, '255,60,70', 0.18 * L);
      glow(g, W * 0.75, midDeckY, 160, '255,60,70', 0.18 * L);
      glow(g, W * 0.5, midDeckY, 180, '255,180,60', 0.16 * L);
      for (const [tx, ty, , bw] of towers) {
        const ly = ty - bw * 0.24;
        glow(g, tx, ly, bw * 2.8, '255,245,215', 0.55 * L);
        glow(g, tx, ly, bw * 1.1, '255,255,255', 0.85 * L);
        const ang = tx < W / 2 ? 1.05 : Math.PI - 1.05;
        g.save(); g.translate(tx, ly); g.rotate(ang);
        const cone = g.createLinearGradient(0, 0, 480, 0);
        cone.addColorStop(0, `rgba(255,248,225,${0.2 * L})`); cone.addColorStop(1, 'rgba(255,248,225,0)');
        g.fillStyle = cone;
        g.beginPath(); g.moveTo(0, -6); g.lineTo(480, -110); g.lineTo(480, 110); g.lineTo(0, 6); g.closePath(); g.fill();
        g.restore();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  function balloonSprite(col, shine) {
    const S = layer(30, 60), g = S.g;
    g.strokeStyle = 'rgba(80,60,60,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(15, 30); g.quadraticCurveTo(11, 44, 17, 58); g.stroke();
    const gr = g.createRadialGradient(11, 10, 1, 15, 15, 15);
    gr.addColorStop(0, shine); gr.addColorStop(1, col);
    g.fillStyle = gr; g.beginPath(); g.ellipse(15, 15, 12, 14, 0, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(12, 28); g.lineTo(18, 28); g.lineTo(15, 32); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(10, 9, 2.6, 4.6, 0.5, 0, TAU); g.fill();
    return S;
  }

  class Stadium {
    get bloomScale() { return 0.22 + 0.78 * Math.max(0, Math.min(1, (this.night - 0.25) / 0.6)); }
    constructor(low) {
      this.low = low; this.night = 0.28; this.target = 0.28; this.cheer = 0;
      this.balloons = []; this.sparks = []; this.confetti = []; this.streamers = [];
      this.pyros = [];
      this.hr = null; this.fwT = 0; this.stage = 1; this.lights = [];
    }
    resize(w, h) {
      this.w = w; this.h = h;
      this.sc = Math.min(w / 412, h / 860);
      this.W = w / this.sc; this.H = h / this.sc;
      this.wide = this.W > this.H * 0.9;
      this.keys = [null, null, null];
      const s = Math.min(root.devicePixelRatio || 1, 2);

      // 右側吉祥物小畫布（加寬高度確保龍角、尾巴火焰與揮棒完整不裁切）
      const mx = this.wide ? this.W * 0.875 : this.W * 0.855;
      const my = this.H * 0.725;
      this.mascotPos = [mx, my];
      this.mascotScale = this.wide ? 0.92 : 0.62;
      const mw = this.wide ? 216 : 148, mh = this.wide ? 228 : 164;
      this.mbox = { x: mx - mw / 2, y: my - mh + 16, w: mw, h: mh };
      this.mcv = document.createElement('canvas');
      this.mcv.width = Math.ceil(mw * this.sc * s);
      this.mcv.height = Math.ceil(mh * this.sc * s);
      this.mg = this.mcv.getContext('2d');
      this.mpx = this.sc * s;

      // 左側雙人啦啦隊小畫布（加寬確保高舉向外彩球完整展現）
      const cx = this.wide ? this.W * 0.13 : this.W * 0.15;
      const cy = this.H * 0.725;
      this.cheerPos = [cx, cy];
      this.cheerScale = this.wide ? 0.94 : 0.6;
      const cw = this.wide ? 276 : 178, ch = this.wide ? 215 : 150;
      this.cbox = { x: cx - cw / 2, y: cy - ch + 16, w: cw, h: ch };
      this.ccv = document.createElement('canvas');
      this.ccv.width = Math.ceil(cw * this.sc * s);
      this.ccv.height = Math.ceil(ch * this.sc * s);
      this.cg = this.ccv.getContext('2d');

      this.bl = [
        [balloonSprite('#e02438', '#ff9494'), balloonSprite('#f6f4f8', '#ffffff')],
        [balloonSprite('#7a1c3c', '#b44868'), balloonSprite('#8c98c2', '#c8d2f0')],
      ];
      this.balloons = [];
      for (let i = 0; i < (this.low ? 3 : 7); i++) this.balloons.push(this.newBalloon(true));
      this.lights = [];
      const ln = this.low ? 36 : 96;
      for (let i = 0; i < ln; i++) {
        this.lights.push({
          x: rand(0.02, 0.98) * this.W,
          y: rand(0.51, 0.715) * this.H,
          ph: rand(0, TAU), sp: rand(2.5, 6),
          col: Math.random() < 0.72 ? '255,68,78' : Math.random() < 0.65 ? '255,214,96' : '255,255,255',
          r: rand(3.5, 7),
        });
      }
    }
    key(k) {
      if (!this.keys[k]) {
        const L = layer(this.w, this.h);
        L.g.save(); L.g.scale(this.sc, this.sc); stadiumPaint(L.g, this.W, this.H, k / 2); L.g.restore();
        this.keys[k] = L;
      }
      return this.keys[k].cv;
    }
    newBalloon(anywhere, x) {
      return { x: x != null ? x : rand(0.04, 0.96) * this.W, y: anywhere ? rand(0.12, 0.68) * this.H : this.H * rand(0.64, 0.74), vy: rand(16, 28), ph: rand(0, TAU), z: rand(0.6, 1.1), k: Math.random() < 0.62 ? 0 : 1 };
    }
    setIntensity(i) {
      this.stage = i;
      this.target = [0.22, 0.35, 0.5, 0.7, 0.88, 1][Math.max(0, Math.min(5, Math.round(i)))];
    }
    update(dt) {
      const s = dt / 1000;
      this.night += (this.target - this.night) * (1 - Math.exp(-s / 3.2));
      this.cheer *= Math.pow(0.15, s);
      for (const b of this.balloons) { b.y -= b.vy * b.z * s; b.ph += s * 1.4; }
      this.balloons = this.balloons.filter((b) => b.y > -60);
      while (this.balloons.length < (this.low ? 3 : 7)) this.balloons.push(this.newBalloon(false));
      for (const p of this.sparks) { p.px = p.x; p.py = p.y; p.vy += 40 * s; p.x += p.vx * s; p.y += p.vy * s; p.life -= s; }
      this.sparks = this.sparks.filter((p) => p.life > 0);
      for (const p of this.confetti) { p.vy = Math.min(p.vy + 520 * s, 55); p.vx *= Math.pow(0.35, s); p.x += (p.vx + Math.sin(p.ph) * 18) * s; p.y += p.vy * s; p.ph += s * 6; p.r += p.vr * s; }
      this.confetti = this.confetti.filter((p) => p.y < this.H + 10);
      for (const st of this.streamers) {
        st.vy += 260 * s; st.vx *= Math.pow(0.5, s); st.vy = Math.min(st.vy, 70); st.ph += s * 7;
        st.x += (st.vx + Math.sin(st.ph) * 30 * (st.vy > 0 ? 1 : 0)) * s; st.y += st.vy * s;
        st.trail.unshift([st.x, st.y]); if (st.trail.length > 18) st.trail.pop();
      }
      this.streamers = this.streamers.filter((st) => st.trail[st.trail.length - 1][1] < this.H + 20);
      for (const py of this.pyros) { py.t += s; }
      this.pyros = this.pyros.filter((py) => py.t < py.life);
      const hr = this.hr;
      if (hr) {
        hr.t += s;
        if (!hr.boom && hr.t > 0.05) { hr.vy += 240 * s; hr.x += hr.vx * s; hr.y += hr.vy * s; hr.trail.unshift([hr.x, hr.y]); if (hr.trail.length > 26) hr.trail.pop(); }
        if (!hr.boom && (hr.y < this.H * 0.1 || hr.t > 1.1)) {
          hr.boom = true;
          for (let i = 0; i < 3; i++) this.firework(hr.x + rand(-60, 60), hr.y + rand(-20, 50), true);
          this.cannon(1.6);
        }
        if (hr.t > 2.8) this.hr = null;
      }
      if (this.night > 0.68 && this.stage >= 5) {
        this.fwT -= s;
        if (this.fwT <= 0) { this.fwT = rand(1.3, 2.4); this.firework(rand(0.1, 0.9) * this.W, rand(0.08, 0.34) * this.H, false); }
      }
    }
    firework(x, y, big) {
      const n = (big ? 64 : 38) * (this.low ? 0.5 : 1);
      const col = Math.random() < 0.55 ? '255,82,88' : Math.random() < 0.5 ? '255,216,110' : '255,255,255';
      const solid = ['#e8303a', '#2f6bff', '#ff4fa3', '#ff8a1e', '#19b36b', '#ffd040'][(Math.random() * 6) | 0];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, v = rand(55, big ? 138 : 98);
        this.sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.9, 1.55), col, sc: Math.random() < 0.8 ? solid : '#ffffff' });
      }
    }
    draw(g, t, beat, B) {
      const w = this.w, h = this.h, sc = this.sc, N = this.night, ts = t / 1000;
      const k = N < 0.5 ? 0 : 1, f = N < 0.5 ? N / 0.5 : (N - 0.5) / 0.5;
      g.drawImage(this.key(k), 0, 0, w, h);
      if (f > 0.01) { g.globalAlpha = f; g.drawImage(this.key(k + 1), 0, 0, w, h); g.globalAlpha = 1; }
      g.save(); g.scale(sc, sc);
      const W = this.W, H = this.H;

      // 動態掃射探照燈與看台星海
      const L = Math.max(0, Math.min(1, (N - 0.22) / 0.5));
      if (L > 0.02) {
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 2; i++) {
          const sx = i ? W * 0.92 : W * 0.08, sy = H * 0.14;
          const sw = (i ? Math.PI - 0.85 : 0.85) + Math.sin(ts * (0.7 + i * 0.25) + i * 2) * 0.35;
          g.save(); g.translate(sx, sy); g.rotate(sw);
          const srG = g.createLinearGradient(0, 0, H * 0.85, 0);
          srG.addColorStop(0, `rgba(255,244,210,${(0.16 + beat * 0.14 + this.cheer * 0.12) * L})`);
          srG.addColorStop(1, 'rgba(255,244,210,0)');
          g.fillStyle = srG;
          g.beginPath(); g.moveTo(0, -8); g.lineTo(H * 0.85, -88); g.lineTo(H * 0.85, 88); g.lineTo(0, 8); g.closePath(); g.fill();
          g.restore();
        }
        for (const [x, y, r] of [[W * 0.08, H * 0.125, 56], [W * 0.92, H * 0.125, 56], [W * 0.23, H * 0.31, 38], [W * 0.77, H * 0.31, 38]]) {
          glow(g, x, y, r * (1.5 + beat * 0.7 + this.cheer * 0.4), '255,245,215', (0.14 + beat * 0.22) * L);
        }
        const ledA = (0.1 + beat * 0.24 + this.cheer * 0.22) * (0.4 + 0.6 * L);
        glow(g, W * 0.15, H * 0.61, 130, '255,70,80', ledA);
        glow(g, W * 0.85, H * 0.61, 130, '255,70,80', ledA);
        const waveX = ((ts * 0.35) % 1.4 - 0.2) * W;
        for (const lt of this.lights) {
          const dist = Math.abs(lt.x - waveX);
          const wave = dist < 110 ? 1 - dist / 110 : 0;
          const tw = 0.45 + 0.55 * Math.sin(ts * lt.sp + lt.ph);
          const a = (0.28 + tw * 0.35 + beat * 0.28 + wave * 0.45 + this.cheer * 0.3) * (0.35 + 0.65 * L);
          glow(g, lt.x, lt.y - wave * 5, lt.r * (1 + beat * 0.45 + wave * 0.5), lt.col, Math.min(0.9, a));
        }
        g.globalCompositeOperation = 'source-over';
      }

      // 消行／全壘打外野噴火光柱
      if (this.pyros.length) {
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const py of this.pyros) {
          const k = py.t / py.life;
          const rise = Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5);
          const fade = 1 - Math.max(0, (k - 0.45) / 0.55);
          const fh = py.h * rise;
          const fw = 18 + (1 - k) * 16;
          const pg = g.createLinearGradient(py.x, py.y, py.x, py.y - fh);
          pg.addColorStop(0, `rgba(255,250,190,${0.9 * fade})`);
          pg.addColorStop(0.45, `rgba(255,130,30,${0.72 * fade})`);
          pg.addColorStop(1, 'rgba(255,50,20,0)');
          g.fillStyle = pg;
          g.beginPath();
          g.moveTo(py.x - fw * 0.4, py.y);
          g.quadraticCurveTo(py.x - fw, py.y - fh * 0.55, py.x, py.y - fh);
          g.quadraticCurveTo(py.x + fw, py.y - fh * 0.55, py.x + fw * 0.4, py.y);
          g.closePath(); g.fill();
          glow(g, py.x, py.y - fh * 0.25, 58, '255,140,40', 0.35 * fade);
        }
        g.restore();
      }

      // 飄升氣球
      for (const b of this.balloons) {
        const bx = b.x + Math.sin(b.ph) * 6, bw = 22 * b.z, bh = bw * 2;
        g.globalAlpha = 1 - N * 0.55; g.drawImage(this.bl[0][b.k].cv, bx - bw / 2, b.y - bh / 4, bw, bh);
        if (N > 0.05) { g.globalAlpha = N * 0.55; g.drawImage(this.bl[1][b.k].cv, bx - bw / 2, b.y - bh / 4, bw, bh); }
      }
      g.globalAlpha = 1;

      // 雙側舞台柔和景深暗暈（讓主角清晰跳出熱鬧觀眾席）＋聚光燈＋背景應援旗
      const [sxL, syL] = this.cheerPos;
      const [mx, my] = this.mascotPos;
      g.save();
      for (const [px0, py0, rx, ry] of [[sxL, syL - 68, this.wide ? 128 : 82, 108], [mx, my - 74, this.wide ? 105 : 72, 114]]) {
        const bgDim = g.createRadialGradient(px0, py0, rx * 0.12, px0, py0, rx);
        bgDim.addColorStop(0, 'rgba(18,5,14,0.52)');
        bgDim.addColorStop(0.65, 'rgba(18,5,14,0.24)');
        bgDim.addColorStop(1, 'rgba(18,5,14,0)');
        g.fillStyle = bgDim;
        g.beginPath(); g.ellipse(px0, py0, rx, ry, 0, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'lighter';
      for (const [px0, py0, col] of [[sxL, syL, '255,155,175'], [mx, my, '255,215,125']]) {
        const sp = g.createLinearGradient(px0, py0, px0, py0 - 180);
        sp.addColorStop(0, `rgba(${col},${0.25 + beat * 0.14 + this.cheer * 0.18})`);
        sp.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = sp;
        g.beginPath(); g.moveTo(px0 - 52, py0); g.lineTo(px0 - 88, py0 - 180); g.lineTo(px0 + 88, py0 - 180); g.lineTo(px0 + 52, py0); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';

      // 左側舞台左緣點綴揮舞戰旗（不遮擋啦啦隊與彩球）
      const flagX = sxL - (this.wide ? 86 : 52);
      const swayL = Math.sin(ts * 4.2) * (0.16 + beat * 0.1 + this.cheer * 0.18);
      g.save(); g.translate(flagX, syL); g.rotate(swayL - 0.16);
      g.strokeStyle = '#efe2d0'; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -112); g.stroke();
      const wv = Math.sin(ts * 8) * 5;
      g.fillStyle = '#e02438';
      g.beginPath(); g.moveTo(0, -112); g.quadraticCurveTo(22, -110 + wv, 46, -98 - wv); g.quadraticCurveTo(24, -88 + wv, 0, -82); g.closePath(); g.fill();
      g.fillStyle = '#ffd257'; g.beginPath(); g.arc(17, -97 + wv * 0.3, 5.5, 0, TAU); g.fill();
      g.restore();
      g.restore();

      const applyStageTint = (ctx2, cv) => {
        if (N > 0.05) {
          ctx2.setTransform(1, 0, 0, 1, 0, 0);
          ctx2.globalCompositeOperation = 'source-atop';
          ctx2.fillStyle = N < 0.5 ? `rgba(255,120,75,${0.12 * N / 0.5})` : `rgba(24,36,96,${0.1 + 0.2 * (N - 0.5) / 0.5})`;
          ctx2.fillRect(0, 0, cv.width, cv.height);
          ctx2.globalCompositeOperation = 'source-over';
        }
      };

      // ---- 左側舞台：重繪雙人動態啦啦隊（高舉彩球共舞）----
      const cb = this.cbox, cg = this.cg, px = this.mpx;
      cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, this.ccv.width, this.ccv.height);
      cg.globalCompositeOperation = 'source-over';
      cg.setTransform(px, 0, 0, px, -cb.x * px, -cb.y * px);
      const cOff = this.wide ? 46 : 28;
      const cEnergy = 0.38 + Math.min(0.85, beat * 0.5 + this.cheer * 0.75);
      stadiumCheerleader(cg, sxL - cOff, syL - this.cheer * 7, this.cheerScale, ts + beat * 0.12, cEnergy, {
        phase: 0, hair: '#38201b', hairHi: '#784a3d', hairDark: '#1c0e0c',
        eye: '#5a2d24', eyeHi: '#d4865a', twin: false, flipHair: true,
        pomA: '#e81e36', pomB: '#ffae1a', wink: false,
      });
      stadiumCheerleader(cg, sxL + cOff, syL - this.cheer * 7, this.cheerScale * 0.96, ts + beat * 0.12, cEnergy, {
        phase: 1.55, hair: '#8d532b', hairHi: '#d48f50', hairDark: '#4f2812',
        eye: '#264d8c', eyeHi: '#76baff', twin: true,
        pomA: '#ffae1a', pomB: '#e81e36', wink: true,
      });
      applyStageTint(cg, this.ccv);
      g.drawImage(this.ccv, cb.x, cb.y, cb.w, cb.h);

      // ---- 右側舞台：全新重繪紅龍吉祥物（依節拍跳躍揮棒揮旗）----
      const mb = this.mbox, mg = this.mg;
      mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, this.mcv.width, this.mcv.height);
      mg.globalCompositeOperation = 'source-over';
      mg.setTransform(px, 0, 0, px, -mb.x * px, -mb.y * px);
      stadiumMascot(mg, mx, my - this.cheer * 10, this.mascotScale, ts + beat * 0.16, 0.65 + Math.min(0.65, beat * 0.55 + this.cheer));
      applyStageTint(mg, this.mcv);
      g.drawImage(this.mcv, mb.x, mb.y, mb.w, mb.h);

      g.restore();
    }
    cannon(k) {
      const W = this.W, H = this.H, n = Math.round(Math.min(this.low ? 40 : 95, 32 * k));
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        this.confetti.push({ x: left ? -5 : W + 5, y: H * rand(0.6, 0.78), vx: (left ? 1 : -1) * rand(95, 240) * (0.7 + k * 0.3), vy: rand(-440, -230) * (0.75 + k * 0.25), ph: rand(0, TAU), r: rand(0, TAU), vr: rand(-9, 9), c: ['#e8303a', '#ffffff', '#ffd257', '#ff7a84'][(Math.random() * 4) | 0], w: rand(6, 10), h: rand(3.5, 5.5) });
      }
    }
    streamer(k) {
      const W = this.W, H = this.H, n = Math.min(this.low ? 4 : 10, Math.round(4 * k));
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        this.streamers.push({ x: left ? rand(0, W * 0.15) : rand(W * 0.85, W), y: H * rand(0.64, 0.74), vx: (left ? 1 : -1) * rand(40, 145), vy: rand(-560, -400), ph: rand(0, TAU), c: ['#e8303a', '#ffffff', '#ffd257', '#ff8a8a'][i % 4], trail: [] });
      }
    }
    pyroBurst(big) {
      const W = this.W, H = this.H, y = H * 0.73;
      const xs = big ? [0.06, 0.22, 0.78, 0.94] : [0.22, 0.78];
      for (const f of xs) this.pyros.push({ x: W * f, y, h: big ? 165 : 110, t: 0, life: big ? 0.95 : 0.65 });
    }
    burst(d) {
      const n = d.lines || 0;
      if (!n) return;
      this.cheer = Math.min(1.4, this.cheer + 0.34 * n);
      const W = this.W, H = this.H, big = n >= 4 || d.tspin || d.pc;
      this.cannon(n * 0.62 + (big ? 0.85 : 0));
      if (n >= 2 || d.tspin) { this.streamer(n); this.pyroBurst(big); }
      if (n >= 3 || d.tspin || this.night > 0.42) {
        const m = Math.min(4, n - 1 + (d.tspin ? 1 : 0) + (this.night > 0.42 ? 1 : 0));
        for (let i = 0; i < m; i++) this.firework(rand(0.1, 0.9) * W, rand(0.06, 0.3) * H, n >= 4);
      }
      if (n >= 4) this.homerun();
      for (let i = 0; i < Math.min(3, n - 1); i++) this.balloons.push(this.newBalloon(false, rand(0.05, 0.95) * W));
    }
    homerun() {
      const W = this.W, H = this.H;
      this.hr = { x: W * 0.45, y: H * 0.9, vx: rand(120, 180) * (Math.random() < 0.5 ? -1 : 1), vy: -820, t: 0, trail: [], boom: false };
      this.cheer = 1.6;
      this.pyroBurst(true);
    }
    drawFront(g, t) {
      if (!this.confetti.length && !this.streamers.length && !this.sparks.length && !this.hr) return;
      g.save(); g.scale(this.sc, this.sc);
      for (const st of this.streamers) {
        const tr = st.trail; if (tr.length < 2) continue;
        g.strokeStyle = st.c; g.lineCap = 'round'; g.lineJoin = 'round';
        for (let i = 1; i < tr.length; i++) { g.lineWidth = 5 * (1 - i / tr.length) + 1; g.globalAlpha = 0.95 - i / tr.length * 0.5; g.beginPath(); g.moveTo(tr[i - 1][0], tr[i - 1][1]); g.lineTo(tr[i][0], tr[i][1]); g.stroke(); }
      }
      g.globalAlpha = 1;
      for (const p of this.confetti) { g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.ph)); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); }
      if (this.sparks.length) {
        const N = this.night, day = 1 - Math.max(0, Math.min(1, (N - 0.35) / 0.4));
        if (day > 0.02) {
          g.lineCap = 'round';
          for (const p of this.sparks) {
            const a = Math.min(1, p.life * 1.4) * day;
            g.globalAlpha = a; g.strokeStyle = p.sc; g.lineWidth = 3.2;
            const tx = p.x - (p.x - p.px) * 3, ty = p.y - (p.y - p.py) * 3;
            g.beginPath(); g.moveTo(tx, ty); g.lineTo(p.x, p.y); g.stroke();
            g.fillStyle = p.sc; g.beginPath(); g.arc(p.x, p.y, 2.6, 0, TAU); g.fill();
          }
          g.globalAlpha = 1;
        }
        if (day < 0.98) {
          g.globalCompositeOperation = 'lighter';
          for (const p of this.sparks) { const a = Math.min(1, p.life) * 0.95 * (1 - day); g.fillStyle = `rgba(${p.col},${a})`; g.beginPath(); g.arc(p.x, p.y, 2.4, 0, TAU); g.fill(); glow(g, p.x, p.y, 9, p.col, a * 0.4); }
          g.globalCompositeOperation = 'source-over';
        }
      }
      const hr = this.hr;
      if (hr) {
        if (!hr.boom) {
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < hr.trail.length; i++) { const [x, y] = hr.trail[i]; glow(g, x, y, 16 * (1 - i / hr.trail.length) + 4, '255,240,200', 0.5 * (1 - i / hr.trail.length)); }
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#fff'; g.beginPath(); g.arc(hr.x, hr.y, 7, 0, TAU); g.fill();
          g.strokeStyle = '#e8303a'; g.lineWidth = 1.4;
          g.beginPath(); g.arc(hr.x - 7, hr.y, 6, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(hr.x + 7, hr.y, 6, Math.PI - 0.9, Math.PI + 0.9); g.stroke();
        }
        const k = Math.min(1, hr.t / 0.25), fade = hr.t > 2.2 ? Math.max(0, 1 - (hr.t - 2.2) / 0.6) : 1;
        const sz = 46 * (0.6 + 0.4 * k) * (1 + Math.sin(hr.t * 10) * 0.03);
        g.save(); g.translate(this.W / 2, this.H * 0.2); g.rotate(-0.06); g.globalAlpha = fade;
        g.font = `900 ${sz}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#7a0a14'; g.strokeText('全壘打！', 0, 0);
        const tg = g.createLinearGradient(0, -sz / 2, 0, sz / 2); tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.5, '#ffe0e0'); tg.addColorStop(1, '#ff4a4a');
        g.fillStyle = tg; g.fillText('全壘打！', 0, 0);
        g.restore();
      }
      g.restore();
    }
  }

  // =========================================================
  // 統一光影與電影氛圍增強層（保留各場景原始工藝，統一景深、體積光束、柔焦光塵與節拍呼吸）
  // =========================================================
  function enhanceScene(Base, cfg) {
    return class EnhancedScene {
      constructor(low) {
        this.inner = new Base(low);
        this.low = !!low;
        this.w = 0; this.h = 0;
        this.atmoPulse = 0;
        this.atmoStage = 1;
        this.motes = [];
        this.ripples = [];
        this.moteSprites = null;
        if (typeof this.inner.drawFront === 'function') {
          this.drawFront = (g, t) => this.inner.drawFront(g, t);
        }
      }
      get bloomScale() {
        return this.inner.bloomScale != null ? this.inner.bloomScale : 1;
      }
      setIntensity(v) {
        this.atmoStage = v || 0;
        if (this.inner.setIntensity) this.inner.setIntensity(v);
      }
      resize(w, h) {
        this.w = w; this.h = h;
        this.inner.resize(w, h);
        const sc = Math.min(w, h) / 412;
        this.sc = sc;
        if (!this.moteSprites && cfg.moteCol) {
          this.moteSprites = [softDot(cfg.moteCol), bokehSprite(cfg.moteCol2 || cfg.moteCol)];
        }
        const n = Math.max(4, Math.round((cfg.motes || 14) * (this.low ? 0.45 : 1)));
        this.motes = [];
        for (let i = 0; i < n; i++) {
          const depth = rand(0.35, 1.15);
          this.motes.push({
            x: rand(0, w), y: rand(0, h),
            r: rand(cfg.moteMin || 5, cfg.moteMax || 18) * sc * depth,
            vx: (cfg.vx || 0) * depth + rand(-8, 8) * sc,
            vy: (cfg.vy != null ? cfg.vy : -10) * depth + rand(-5, 5) * sc,
            ph: rand(0, TAU), sp: rand(0.7, 2.1),
            k: i % 3 === 0 ? 1 : 0,
            a: rand(0.22, 0.72) * (cfg.moteAlpha || 0.45),
          });
        }
      }
      update(dt) {
        this.inner.update(dt);
        const s = dt / 1000;
        this.atmoPulse *= Math.pow(0.08, s);
        const speedMul = 1 + this.atmoPulse * 1.4 + this.atmoStage * 0.08;
        for (const m of this.motes) {
          m.ph += s * m.sp;
          m.x += (m.vx + Math.sin(m.ph) * 7 * this.sc) * s * speedMul;
          m.y += m.vy * s * speedMul;
          if (m.y < -40) { m.y = this.h + 30; m.x = rand(0, this.w); }
          else if (m.y > this.h + 40) { m.y = -30; m.x = rand(0, this.w); }
          if (m.x < -40) m.x = this.w + 30;
          else if (m.x > this.w + 40) m.x = -30;
        }
        for (let i = this.ripples.length - 1; i >= 0; i--) {
          this.ripples[i].t += s;
          if (this.ripples[i].t >= this.ripples[i].life) this.ripples.splice(i, 1);
        }
      }
      draw(g, t, beat, B) {
        this.inner.draw(g, t, beat, B);
        const w = this.w, h = this.h, ts = t / 1000;
        if (!w || !h) return;
        const b = beat || 0;
        const pulse = this.atmoPulse;
        const isLight = !!cfg.light;

        // 1. 柔和體積光束（隨時間緩慢擺動，隨節拍微亮）
        if (cfg.rays && !this.low) {
          g.save();
          g.globalCompositeOperation = isLight ? 'screen' : 'lighter';
          const rc = cfg.rayCol || cfg.moteCol || '255,235,200';
          const rayA = (cfg.rayAlpha || 0.07) * (1 + b * 0.35 + pulse * 0.45);
          const ox = w * (cfg.rayX != null ? cfg.rayX : 0.5);
          const oy = h * (cfg.rayY != null ? cfg.rayY : -0.15);
          const len = Math.hypot(w, h) * 1.25;
          for (let i = 0; i < cfg.rays; i++) {
            const u = cfg.rays === 1 ? 0 : (i / (cfg.rays - 1) - 0.5);
            const ang = (cfg.rayAng != null ? cfg.rayAng : Math.PI / 2) + u * (cfg.raySpread || 0.85) + Math.sin(ts * 0.25 + i * 1.7) * 0.05;
            const halfW = (0.045 + 0.025 * Math.sin(ts * 0.4 + i)) * Math.min(w, h);
            const x1 = ox + Math.cos(ang) * len, y1 = oy + Math.sin(ang) * len;
            const nx = -Math.sin(ang) * halfW, ny = Math.cos(ang) * halfW;
            const gr = g.createLinearGradient(ox, oy, x1, y1);
            gr.addColorStop(0, `rgba(${rc},${rayA * 1.15})`);
            gr.addColorStop(0.55, `rgba(${rc},${rayA * 0.45})`);
            gr.addColorStop(1, `rgba(${rc},0)`);
            g.fillStyle = gr;
            g.beginPath();
            g.moveTo(ox - nx * 0.18, oy - ny * 0.18);
            g.lineTo(ox + nx * 0.18, oy + ny * 0.18);
            g.lineTo(x1 + nx * 2.6, y1 + ny * 2.6);
            g.lineTo(x1 - nx * 2.6, y1 - ny * 2.6);
            g.closePath();
            g.fill();
          }
          g.restore();
        }

        // 2. 景深漂浮柔光塵 / 散景光點（與節拍和聲呼應）
        if (this.moteSprites && this.motes.length) {
          g.save();
          g.globalCompositeOperation = isLight ? 'screen' : 'lighter';
          for (const m of this.motes) {
            const tw = 0.55 + 0.45 * Math.sin(m.ph);
            const alpha = Math.min(0.85, m.a * tw * (1 + b * 0.45 + pulse * 0.55));
            if (alpha < 0.015) continue;
            const sz = m.r * (0.9 + b * 0.18 + pulse * 0.15);
            g.globalAlpha = alpha;
            g.drawImage(this.moteSprites[m.k].cv, m.x - sz, m.y - sz, sz * 2, sz * 2);
          }
          g.restore();
        }

        // 3. 消行觸發的環境光波紋（與場景色調一致）
        if (this.ripples.length) {
          g.save();
          g.globalCompositeOperation = isLight ? 'screen' : 'lighter';
          const rc = cfg.moteCol || '220,235,255';
          for (const rp of this.ripples) {
            const k = rp.t / rp.life;
            const r = (0.08 + k * 0.65) * Math.hypot(w, h);
            const a = (1 - k) * (1 - k) * (isLight ? 0.14 : 0.24) * rp.s;
            g.strokeStyle = `rgba(${rc},${a})`;
            g.lineWidth = (1 - k) * 6 * this.sc + 1;
            g.beginPath(); g.arc(rp.x, rp.y, r, 0, TAU); g.stroke();
          }
          g.restore();
        }

        // 4. 電影景深氛圍層（柔化上下邊緣，集中視線與統一色階）
        if (cfg.hazeTop || cfg.hazeBot) {
          const gr = g.createLinearGradient(0, 0, 0, h);
          gr.addColorStop(0, cfg.hazeTop || 'rgba(0,0,0,0)');
          gr.addColorStop(0.28, 'rgba(0,0,0,0)');
          gr.addColorStop(0.76, 'rgba(0,0,0,0)');
          gr.addColorStop(1, cfg.hazeBot || 'rgba(0,0,0,0)');
          g.fillStyle = gr;
          g.fillRect(0, 0, w, h);
        }
      }
      burst(d, B) {
        if (this.inner.burst) this.inner.burst(d, B);
        const n = (d && d.lines) || 1;
        this.atmoPulse = Math.min(1.4, this.atmoPulse + 0.25 * n + (n >= 4 ? 0.5 : 0));
        if (B && !this.low) {
          this.ripples.push({ x: B.cx, y: B.cy, t: 0, life: n >= 4 ? 1.3 : 0.85, s: Math.min(1.4, 0.55 + n * 0.2) });
          if (this.ripples.length > 4) this.ripples.shift();
        }
      }
    };
  }

  root.LumenScenes = {
    星空: enhanceScene(Starfield, { rays: 4, rayCol: '140,175,255', rayAlpha: 0.055, rayX: 0.5, rayY: -0.2, moteCol: '170,210,255', moteCol2: '215,170,255', motes: 18, vy: -8, moteAlpha: 0.42, hazeBot: 'rgba(6,4,20,0.34)' }),
    深海: enhanceScene(DeepSea, { rays: 5, rayCol: '110,235,255', rayAlpha: 0.08, rayX: 0.55, rayY: -0.1, raySpread: 0.7, moteCol: '110,245,255', moteCol2: '180,255,240', motes: 20, vy: -16, moteAlpha: 0.48, hazeBot: 'rgba(2,10,24,0.35)' }),
    竹林: enhanceScene(Bamboo, { light: true, rays: 4, rayCol: '245,255,210', rayAlpha: 0.14, rayX: 0.75, rayY: -0.1, rayAng: Math.PI * 0.62, moteCol: '235,255,200', motes: 14, vx: 8, vy: -6, moteAlpha: 0.36 }),
    極光: enhanceScene(Aurora, { rays: 3, rayCol: '110,255,190', rayAlpha: 0.06, rayX: 0.45, rayY: -0.15, moteCol: '130,255,200', moteCol2: '150,210,255', motes: 18, vy: -9, moteAlpha: 0.44, hazeBot: 'rgba(3,10,18,0.32)' }),
    水墨: enhanceScene(InkWash, { light: true, rays: 2, rayCol: '255,244,225', rayAlpha: 0.08, rayX: 0.76, rayY: 0.12, moteCol: '255,248,236', motes: 8, vx: 6, vy: -4, moteAlpha: 0.2 }),
    螢火森林: enhanceScene(Firefly, { rays: 4, rayCol: '190,255,140', rayAlpha: 0.065, rayX: 0.5, rayY: -0.1, moteCol: '210,255,130', moteCol2: '140,255,180', motes: 22, vy: -12, moteAlpha: 0.52, hazeBot: 'rgba(4,12,8,0.34)' }),
    霓虹都市: enhanceScene(NeonCity, { rays: 4, rayCol: '255,100,220', rayAlpha: 0.065, rayX: 0.5, rayY: 0.52, rayAng: -Math.PI / 2, raySpread: 1.5, moteCol: '255,110,235', moteCol2: '90,230,255', motes: 20, vy: -18, moteAlpha: 0.48, hazeTop: 'rgba(6,1,22,0.32)' }),
    敦煌: enhanceScene(Dunhuang, { rays: 4, rayCol: '255,205,120', rayAlpha: 0.085, rayX: 0.65, rayY: -0.1, rayAng: Math.PI * 0.58, moteCol: '255,215,130', moteCol2: '255,165,95', motes: 20, vx: 12, vy: -7, moteAlpha: 0.48, hazeBot: 'rgba(24,10,4,0.28)' }),
    櫻花: enhanceScene(Sakura, { rays: 3, rayCol: '255,200,230', rayAlpha: 0.075, rayX: 0.7, rayY: -0.1, rayAng: Math.PI * 0.6, moteCol: '255,195,228', moteCol2: '255,235,245', motes: 18, vx: 14, vy: 12, moteAlpha: 0.42 }),
    冰晶洞窟: enhanceScene(IceCave, { rays: 5, rayCol: '160,235,255', rayAlpha: 0.08, rayX: 0.5, rayY: -0.15, moteCol: '180,240,255', moteCol2: '220,248,255', motes: 22, vy: 8, moteAlpha: 0.5, hazeBot: 'rgba(4,12,26,0.3)' }),
    燈節: enhanceScene(Lantern, { rays: 3, rayCol: '255,180,85', rayAlpha: 0.065, rayX: 0.5, rayY: 0.9, rayAng: -Math.PI / 2, moteCol: '255,195,90', moteCol2: '255,130,70', motes: 22, vy: -20, moteAlpha: 0.52, hazeTop: 'rgba(10,4,16,0.28)' }),
    雨夜: enhanceScene(RainyCity, { rays: 3, rayCol: '120,190,255', rayAlpha: 0.055, rayX: 0.35, rayY: -0.1, moteCol: '130,195,255', moteCol2: '255,130,210', motes: 16, vx: -6, vy: 16, moteAlpha: 0.4, hazeBot: 'rgba(4,8,20,0.34)' }),
    熔岩: enhanceScene(Lava, { rays: 3, rayCol: '255,115,45', rayAlpha: 0.075, rayX: 0.5, rayY: 1.05, rayAng: -Math.PI / 2, moteCol: '255,140,60', moteCol2: '255,210,95', motes: 24, vy: -28, moteAlpha: 0.56, hazeTop: 'rgba(16,4,2,0.34)' }),
    夕陽雲海: enhanceScene(Sunset, { rays: 5, rayCol: '255,200,130', rayAlpha: 0.09, rayX: 0.5, rayY: 0.42, raySpread: 1.6, moteCol: '255,215,150', moteCol2: '255,160,130', motes: 18, vx: 10, vy: -6, moteAlpha: 0.44 }),
    長城: enhanceScene(GreatWall, { rays: 4, rayCol: '255,205,140', rayAlpha: 0.08, rayX: 0.72, rayY: 0.15, rayAng: Math.PI * 0.65, moteCol: '255,210,145', moteCol2: '255,180,110', motes: 16, vx: 10, vy: -8, moteAlpha: 0.42 }),
    荷塘月色: enhanceScene(LotusPond, { rays: 3, rayCol: '210,230,255', rayAlpha: 0.065, rayX: 0.68, rayY: 0.05, rayAng: Math.PI * 0.58, moteCol: '255,195,225', moteCol2: '190,230,255', motes: 18, vy: -9, moteAlpha: 0.45, hazeBot: 'rgba(4,10,18,0.28)' }),
    仙山: enhanceScene(FairyPeaks, { light: true, rays: 4, rayCol: '220,255,245', rayAlpha: 0.12, rayX: 0.55, rayY: -0.1, moteCol: '210,250,240', motes: 14, vx: 7, vy: -6, moteAlpha: 0.32 }),
    土星環: enhanceScene(Saturn, { rays: 3, rayCol: '255,215,165', rayAlpha: 0.055, rayX: 0.25, rayY: 0.1, rayAng: Math.PI * 0.35, moteCol: '255,220,165', moteCol2: '185,205,255', motes: 18, vx: 12, vy: -4, moteAlpha: 0.44, hazeBot: 'rgba(6,4,14,0.32)' }),
    楓紅: enhanceScene(Maple, { light: true, rays: 4, rayCol: '255,210,150', rayAlpha: 0.12, rayX: 0.75, rayY: -0.05, rayAng: Math.PI * 0.64, moteCol: '255,180,105', motes: 14, vx: 10, vy: 8, moteAlpha: 0.34 }),
    海上風暴: enhanceScene(Storm, { rays: 3, rayCol: '165,205,255', rayAlpha: 0.06, rayX: 0.5, rayY: -0.15, moteCol: '180,220,255', motes: 18, vx: -22, vy: 18, moteAlpha: 0.38, hazeBot: 'rgba(3,8,18,0.34)' }),
    飛龍: enhanceScene(Dragon, { rays: 4, rayCol: '255,205,95', rayAlpha: 0.08, rayX: 0.5, rayY: 0.15, raySpread: 1.2, moteCol: '255,210,100', moteCol2: '255,120,70', motes: 22, vy: -22, moteAlpha: 0.52, hazeBot: 'rgba(14,4,4,0.28)' }),
    景福宮: enhanceScene(Gyeongbokgung, { rays: 3, rayCol: '175,235,220', rayAlpha: 0.065, rayX: 0.65, rayY: -0.1, moteCol: '180,240,220', moteCol2: '255,215,150', motes: 18, vy: -10, moteAlpha: 0.44 }),
    韓屋月夜: enhanceScene(HanokMoon, { rays: 3, rayCol: '255,225,165', rayAlpha: 0.07, rayX: 0.7, rayY: 0.08, rayAng: Math.PI * 0.62, moteCol: '255,215,130', moteCol2: '255,235,185', motes: 18, vx: 8, vy: 10, moteAlpha: 0.45 }),
    首爾夜光: enhanceScene(SeoulNight, { rays: 4, rayCol: '255,120,215', rayAlpha: 0.065, rayX: 0.5, rayY: 0.35, raySpread: 1.4, moteCol: '255,130,220', moteCol2: '120,220,255', motes: 20, vy: -14, moteAlpha: 0.48, hazeTop: 'rgba(6,4,22,0.28)' }),
    主場應援: enhanceScene(Stadium, { rays: 2, rayCol: '255,235,205', rayAlpha: 0.045, rayX: 0.5, rayY: -0.15, moteCol: '255,175,165', moteCol2: '255,245,220', motes: 12, vy: -14, moteAlpha: 0.3 }),
  };
})(typeof self !== 'undefined' ? self : this);
