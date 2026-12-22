/* Vzhled: témata pozadí a maskot liška */
(function () {
  'use strict';

  // ---------------------------------------------------------------- témata
  const THEMES = {
    noc:    { nazev: '🌙 Noc',    top: '#2b1f57', bottom: '#120e26', lane: '#ffffff' },
    vesmir: { nazev: '🚀 Vesmír', top: '#050816', bottom: '#151a3d', lane: '#ffffff' },
    more:   { nazev: '🐠 Moře',   top: '#0f6fa8', bottom: '#073358', lane: '#ffffff' },
    louka:  { nazev: '🌼 Louka',  top: '#7cc8ff', bottom: '#c9ecff', lane: '#1a3a5a' },
    zima:   { nazev: '❄️ Zima',   top: '#1c2f5e', bottom: '#4b6aa8', lane: '#ffffff' }
  };

  // náhodné, ale stálé rozmístění (aby hvězdy neposkakovaly)
  function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  const R = rng(12345);
  const stars = Array.from({ length: 90 }, () => ({ x: R(), y: R(), r: 0.6 + R() * 1.8, p: R() * 6.28 }));
  const bubbles = Array.from({ length: 28 }, () => ({ x: R(), y: R(), r: 3 + R() * 9, s: 0.03 + R() * 0.05 }));
  const flakes = Array.from({ length: 70 }, () => ({ x: R(), y: R(), r: 1 + R() * 3, s: 0.03 + R() * 0.05, w: R() * 6.28 }));
  const clouds = Array.from({ length: 5 }, () => ({ x: R(), y: 0.05 + R() * 0.3, s: 0.6 + R() * 0.8, v: 0.004 + R() * 0.006 }));
  const flowers = Array.from({ length: 26 }, () => ({ x: R(), y: R(), c: ['#ff6fa8', '#ffd60a', '#ffffff', '#ff8a3d', '#c56cf0'][Math.floor(R() * 5)] }));

  let t = 0;
  function drawBackground(ctx, W, H, dt, theme) {
    const th = THEMES[theme] || THEMES.noc;
    t += dt;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.top);
    g.addColorStop(1, th.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (theme === 'noc' || theme === 'vesmir') {
      for (const s of stars) {
        ctx.globalAlpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2 + s.p));
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (theme === 'vesmir') {
        // planeta s prstencem
        const px = W * 0.82, py = H * 0.28, pr = Math.min(W, H) * 0.09;
        const pg = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
        pg.addColorStop(0, '#ffcf8a'); pg.addColorStop(1, '#d9642b');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px, py, pr, 0, 6.28); ctx.fill();
        ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(px, py, pr * 1.7, pr * 0.4, -0.3, 0, 6.28); ctx.stroke();
        // malá raketa letí přes obrazovku
        const rx = ((t * 0.04) % 1.4 - 0.2) * W, ry = H * 0.12 + Math.sin(t) * 8;
        ctx.font = '28px sans-serif'; ctx.fillText('🚀', rx, ry);
      } else {
        // měsíc
        const mx = W * 0.86, my = H * 0.2, mr = Math.min(W, H) * 0.06;
        ctx.fillStyle = '#fff6c9';
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.28); ctx.fill();
        ctx.fillStyle = th.top;
        ctx.beginPath(); ctx.arc(mx + mr * 0.45, my - mr * 0.2, mr * 0.9, 0, 6.28); ctx.fill();
      }
    } else if (theme === 'more') {
      // světelné paprsky
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) {
        const x = W * (0.1 + i * 0.22) + Math.sin(t * 0.3 + i) * 30;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 60, 0); ctx.lineTo(x + 140, H); ctx.lineTo(x + 20, H); ctx.fill();
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = 1.5;
      for (const b of bubbles) {
        b.y -= b.s * dt;
        if (b.y < -0.05) { b.y = 1.05; }
        const x = b.x * W + Math.sin(t * 1.5 + b.r) * 6;
        ctx.beginPath(); ctx.arc(x, b.y * H, b.r, 0, 6.28); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // chaluhy dole
      ctx.strokeStyle = '#2fbf71'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const x0 = W * (0.05 + i * 0.115);
        ctx.beginPath(); ctx.moveTo(x0, H);
        for (let k = 1; k <= 6; k++) ctx.lineTo(x0 + Math.sin(t * 1.2 + k * 0.7 + i) * 8, H - k * 14);
        ctx.stroke();
      }
      const fx = ((t * 0.03) % 1.3 - 0.15) * W;
      ctx.font = '30px sans-serif'; ctx.fillText('🐠', fx, H * 0.35 + Math.sin(t) * 10);
      ctx.fillText('🐟', W - fx * 0.8, H * 0.6 + Math.cos(t * 0.8) * 10);
    } else if (theme === 'louka') {
      // slunce
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath(); ctx.arc(W * 0.88, H * 0.16, Math.min(W, H) * 0.07, 0, 6.28); ctx.fill();
      // mraky
      ctx.fillStyle = '#ffffffdd';
      for (const c of clouds) {
        c.x += c.v * dt; if (c.x > 1.2) c.x = -0.2;
        const x = c.x * W, y = c.y * H, s = 30 * c.s;
        ctx.beginPath();
        ctx.arc(x, y, s, 0, 6.28); ctx.arc(x + s, y - s * 0.4, s * 1.1, 0, 6.28); ctx.arc(x + s * 2, y, s * 0.9, 0, 6.28);
        ctx.fill();
      }
      // kopce s kytičkami
      ctx.fillStyle = '#7bd36a';
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H - 40 - Math.sin(x / W * 6.28 * 1.5) * 18);
      ctx.lineTo(W, H); ctx.fill();
      for (const f of flowers) {
        const x = f.x * W, y = H - 12 - f.y * 26;
        ctx.fillStyle = f.c;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.28); ctx.fill();
      }
      const bx = ((t * 0.05) % 1.2 - 0.1) * W;
      ctx.font = '24px sans-serif'; ctx.fillText('🦋', bx, H * 0.4 + Math.sin(t * 3) * 14);
    } else if (theme === 'zima') {
      // zasněžené kopce
      ctx.fillStyle = '#eef6ff';
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H - 34 - Math.sin(x / W * 6.28 + 1) * 16);
      ctx.lineTo(W, H); ctx.fill();
      ctx.font = '34px sans-serif'; ctx.fillText('⛄', W * 0.82, H - 30);
      ctx.fillText('🎄', W * 0.08, H - 34);
      ctx.fillStyle = '#fff';
      for (const f of flakes) {
        f.y += f.s * dt; if (f.y > 1.02) f.y = -0.02;
        const x = f.x * W + Math.sin(t + f.w) * 10;
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(x, f.y * H, f.r, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    return th;
  }

  // ---------------------------------------------------------------- maskot liška
  const FOX_SVG = `
  <svg viewBox="0 0 120 130" aria-hidden="true">
    <g class="tail"><path d="M88 100 Q118 92 112 62 Q104 84 84 88 Z" fill="#ff8a3d"/><path d="M112 62 Q113 72 108 78 Q104 70 112 62Z" fill="#fff"/></g>
    <ellipse cx="60" cy="102" rx="26" ry="22" fill="#ff8a3d"/>
    <ellipse cx="60" cy="108" rx="14" ry="13" fill="#fff3e6"/>
    <g class="head">
      <path d="M22 28 L34 62 L52 44 Z" fill="#ff8a3d"/><path d="M28 36 L36 56 L46 46 Z" fill="#5a2d1a"/>
      <path d="M98 28 L86 62 L68 44 Z" fill="#ff8a3d"/><path d="M92 36 L84 56 L74 46 Z" fill="#5a2d1a"/>
      <path d="M22 58 Q60 30 98 58 Q96 84 60 92 Q24 84 22 58Z" fill="#ff8a3d"/>
      <path d="M26 64 Q44 70 60 92 Q30 86 26 64Z" fill="#fff3e6"/><path d="M94 64 Q76 70 60 92 Q90 86 94 64Z" fill="#fff3e6"/>
      <g class="eyes"><ellipse cx="45" cy="62" rx="4.5" ry="6" fill="#2b1a10"/><ellipse cx="75" cy="62" rx="4.5" ry="6" fill="#2b1a10"/>
        <circle cx="46.5" cy="59.5" r="1.6" fill="#fff"/><circle cx="76.5" cy="59.5" r="1.6" fill="#fff"/></g>
      <ellipse cx="60" cy="80" rx="5" ry="3.6" fill="#2b1a10"/>
      <path class="mouth" d="M53 85 Q60 91 67 85" stroke="#2b1a10" stroke-width="2" fill="none" stroke-linecap="round"/>
      <ellipse cx="36" cy="74" rx="5" ry="3" fill="#ff6f6f" opacity=".45"/><ellipse cx="84" cy="74" rx="5" ry="3" fill="#ff6f6f" opacity=".45"/>
    </g>
  </svg>`;

  const Mascot = {
    el: null, bubble: null, timer: null, sayTimer: null,
    mount(parent) {
      const w = document.createElement('div');
      w.className = 'mascot';
      w.innerHTML = `<div class="mascot-bubble hidden"></div><div class="mascot-body">${FOX_SVG}</div>`;
      parent.appendChild(w);
      this.el = w;
      this.bubble = w.querySelector('.mascot-bubble');
    },
    mood(cls, ms = 900) {
      if (!this.el) return;
      this.el.classList.remove('happy', 'sad', 'party');
      void this.el.offsetWidth;
      this.el.classList.add(cls);
      clearTimeout(this.timer);
      if (ms) this.timer = setTimeout(() => this.el.classList.remove(cls), ms);
    },
    say(text, ms = 2200) {
      if (!this.bubble) return;
      this.bubble.textContent = text;
      this.bubble.classList.remove('hidden');
      clearTimeout(this.sayTimer);
      this.sayTimer = setTimeout(() => this.bubble.classList.add('hidden'), ms);
    },
    happy() { this.mood('happy', 800); },
    sad(text) { this.mood('sad', 900); if (text) this.say(text, 1800); },
    party(text) { this.mood('party', 4000); if (text) this.say(text, 3500); },
    show(on) { if (this.el) this.el.style.display = on ? '' : 'none'; }
  };

  window.Vzhled = { FOX_SVG, THEMES, drawBackground, Mascot };
})();
