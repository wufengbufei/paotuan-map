/**
 * VTTEngine — Modern Painted / VTT Battlemap & Cartography Rendering Engine
 * Zero-dependency client-side HTML5 Canvas toolkit for the 6-in-1 Chinese TTRPG Map Suite.
 */
(function (global) {
  'use strict';

  /* ---------------- 1. Deterministic PRNG & Seed Utilities ---------------- */
  function hashSeed(seed) {
    const str = String(seed ?? '1');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = hashSeed(seed) || 1;
    function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    rand.range = (min, max) => min + rand() * (max - min);
    rand.int = (min, max) => Math.floor(min + rand() * (max - min + 1));
    rand.pick = (arr) => arr[Math.floor(rand() * arr.length)];
    rand.chance = (p) => rand() < p;
    rand.shuffle = (arr) => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    };
    return rand;
  }

  function randomSeedString() {
    const words = [
      '晨曦', '暮影', '霜刃', '龙脊', '翠林', '星港', '幽谷', '赤岩',
      '秘境', '风帆', '古堡', '迷雾', '松涛', '银溪', '深渊', '琥珀'
    ];
    const w = words[Math.floor(Math.random() * words.length)];
    const n = Math.floor(1000 + Math.random() * 9000);
    return `${w}-${n}`;
  }

  /* ---------------- 2. Smooth 2D Value / FBM Noise ---------------- */
  function createNoise2D(rng) {
    const perm = new Uint8Array(512);
    const vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      perm[i] = i;
      vals[i] = rng();
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

    function fade(t) {
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    function noise(x, y) {
      const xi = Math.floor(x) & 255;
      const yi = Math.floor(y) & 255;
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);
      const u = fade(xf);
      const v = fade(yf);

      const aa = vals[perm[perm[xi] + yi]];
      const ab = vals[perm[perm[xi] + yi + 1]];
      const ba = vals[perm[perm[xi + 1] + yi]];
      const bb = vals[perm[perm[xi + 1] + yi + 1]];

      const x1 = aa + u * (ba - aa);
      const x2 = ab + u * (bb - ab);
      return x1 + v * (x2 - x1);
    }

    function fbm(x, y, octaves = 4, lacunarity = 2.0, gain = 0.5) {
      let sum = 0;
      let amp = 1;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        sum += noise(x * freq, y * freq) * amp;
        norm += amp;
        amp *= gain;
        freq *= lacunarity;
      }
      return sum / norm;
    }

    function ridged(x, y, octaves = 4) {
      let sum = 0;
      let amp = 1;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        const n = 1 - Math.abs(noise(x * freq, y * freq) * 2 - 1);
        sum += n * n * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.05;
      }
      return sum / norm;
    }

    return { noise, fbm, ridged };
  }

  /* ---------------- 3. Procedural Offscreen Textures ---------------- */
  // Current device-space scale of a context (1 on screen at 1x, ~3 for VTT export).
  function ctxScale(ctx) {
    try {
      const m = ctx.getTransform();
      return Math.max(1, Math.hypot(m.a, m.b));
    } catch (e) {
      return 1;
    }
  }

  // Tiles are painted at the target resolution so textures stay crisp in high-res exports.
  function makePatternCanvas(size, drawFn, scale = 1) {
    const s = Math.min(4, Math.max(1, scale));
    const c = document.createElement('canvas');
    c.width = Math.round(size * s);
    c.height = Math.round(size * s);
    const ctx = c.getContext('2d');
    ctx.scale(s, s);
    drawFn(ctx, size);
    c._scale = s;
    return c;
  }

  function finishPattern(ctx, tile) {
    const pat = ctx.createPattern(tile, 'repeat');
    const s = tile._scale || 1;
    if (s !== 1 && pat && pat.setTransform && typeof DOMMatrix !== 'undefined') {
      pat.setTransform(new DOMMatrix().scale(1 / s));
    }
    return pat;
  }

  function createStoneFloorPattern(ctx, rng, palette = {}) {
    const bg = palette.mortar || '#2b2d34';
    const base = palette.stone || [76, 80, 92];
    const size = 128;
    const tile = makePatternCanvas(size, (t) => {
      t.fillStyle = bg;
      t.fillRect(0, 0, size, size);
      const rows = 4;
      const rh = size / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 16;
        const cols = 4;
        const cw = size / cols;
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset + 1.2;
          const y = r * rh + 1.2;
          const w = cw - 2.4;
          const h = rh - 2.4;
          const v = rng.range(-12, 12);
          const R = clamp(base[0] + v, 0, 255);
          const G = clamp(base[1] + v, 0, 255);
          const B = clamp(base[2] + v, 0, 255);
          t.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
          roundRectPath(t, x, y, w, h, 3);
          t.fill();

          // subtle top-left bevel highlight
          t.strokeStyle = 'rgba(255,255,255,0.08)';
          t.lineWidth = 1;
          t.beginPath();
          t.moveTo(x + 2, y + h - 2);
          t.lineTo(x + 2, y + 2);
          t.lineTo(x + w - 2, y + 2);
          t.stroke();

          // subtle micro-speckles
          for (let s = 0; s < 5; s++) {
            t.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
            t.fillRect(x + rng.range(2, w - 3), y + rng.range(2, h - 3), 2, 2);
          }
          // occasional hairline crack
          if (rng.chance(0.18)) {
            t.strokeStyle = 'rgba(0,0,0,0.18)';
            t.lineWidth = 0.8;
            t.beginPath();
            const sx = x + rng.range(4, w - 4);
            const sy = y + rng.range(4, h - 4);
            t.moveTo(sx, sy);
            t.lineTo(sx + rng.range(-7, 7), sy + rng.range(-7, 7));
            t.stroke();
          }
        }
      }
    }, ctxScale(ctx));
    return finishPattern(ctx, tile);
  }

  function createRockWallPattern(ctx, rng, palette = {}) {
    const base = palette.rock || [30, 32, 40];
    const size = 128;
    const tile = makePatternCanvas(size, (t) => {
      t.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      t.fillRect(0, 0, size, size);
      for (let i = 0; i < 160; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = rng.range(2, 11);
        const delta = rng.range(-10, 14);
        t.fillStyle = `rgba(${clamp(base[0] + delta, 0, 255) | 0},${clamp(base[1] + delta, 0, 255) | 0},${clamp(base[2] + delta, 0, 255) | 0},0.35)`;
        t.beginPath();
        t.ellipse(x, y, r, r * rng.range(0.5, 1.1), rng() * Math.PI, 0, Math.PI * 2);
        t.fill();
      }
      // rock striations
      t.strokeStyle = 'rgba(0,0,0,0.22)';
      t.lineWidth = 1;
      for (let i = 0; i < 18; i++) {
        const x = rng() * size;
        const y = rng() * size;
        t.beginPath();
        t.moveTo(x, y);
        t.lineTo(x + rng.range(-18, 18), y + rng.range(-8, 8));
        t.stroke();
      }
    }, ctxScale(ctx));
    return finishPattern(ctx, tile);
  }

  function createWoodFloorPattern(ctx, rng, base = [138, 102, 68]) {
    const size = 128;
    const tile = makePatternCanvas(size, (t) => {
      t.fillStyle = `rgb(${base[0] - 25},${base[1] - 22},${base[2] - 18})`;
      t.fillRect(0, 0, size, size);
      const planks = 8;
      const ph = size / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        const v = rng.range(-10, 10);
        t.fillStyle = `rgb(${clamp(base[0] + v, 0, 255) | 0},${clamp(base[1] + v * 0.85, 0, 255) | 0},${clamp(base[2] + v * 0.7, 0, 255) | 0})`;
        t.fillRect(0, y + 0.7, size, ph - 1.4);

        // wood grain lines
        t.strokeStyle = 'rgba(55,32,14,0.12)';
        t.lineWidth = 0.8;
        for (let g = 0; g < 3; g++) {
          const gy = y + 2 + rng() * (ph - 4);
          t.beginPath();
          t.moveTo(0, gy);
          t.bezierCurveTo(size * 0.33, gy + rng.range(-1.5, 1.5), size * 0.66, gy + rng.range(-1.5, 1.5), size, gy);
          t.stroke();
        }
        // board seam
        const seamX = rng.range(16, size - 16);
        t.strokeStyle = 'rgba(35,20,8,0.35)';
        t.beginPath();
        t.moveTo(seamX, y);
        t.lineTo(seamX, y + ph);
        t.stroke();
      }
    }, ctxScale(ctx));
    return finishPattern(ctx, tile);
  }

  function createGrassPattern(ctx, rng, base = [86, 122, 66]) {
    const size = 128;
    const tile = makePatternCanvas(size, (t) => {
      t.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      t.fillRect(0, 0, size, size);
      // painterly meadow mottling
      for (let i = 0; i < 90; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = rng.range(4, 16);
        const shift = rng.range(-14, 14);
        t.fillStyle = `rgba(${clamp(base[0] + shift, 0, 255) | 0},${clamp(base[1] + shift * 1.1, 0, 255) | 0},${clamp(base[2] + shift * 0.6, 0, 255) | 0},0.22)`;
        t.beginPath();
        t.arc(x, y, r, 0, Math.PI * 2);
        t.fill();
      }
      // tiny grass tufts
      t.strokeStyle = 'rgba(42,68,28,0.22)';
      t.lineWidth = 1;
      for (let i = 0; i < 45; i++) {
        const x = rng() * size;
        const y = rng() * size;
        t.beginPath();
        t.moveTo(x, y);
        t.lineTo(x + rng.range(-2, 2), y - rng.range(2, 4.5));
        t.stroke();
      }
    }, ctxScale(ctx));
    return finishPattern(ctx, tile);
  }

  function createDirtPattern(ctx, rng, base = [132, 114, 88]) {
    const size = 128;
    const tile = makePatternCanvas(size, (t) => {
      t.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      t.fillRect(0, 0, size, size);
      for (let i = 0; i < 140; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = rng.range(1.2, 6);
        const d = rng.range(-18, 16);
        t.fillStyle = `rgba(${clamp(base[0] + d, 0, 255) | 0},${clamp(base[1] + d, 0, 255) | 0},${clamp(base[2] + d, 0, 255) | 0},0.28)`;
        t.beginPath();
        t.arc(x, y, r, 0, Math.PI * 2);
        t.fill();
      }
    }, ctxScale(ctx));
    return finishPattern(ctx, tile);
  }

  /* ---------------- 3b. Canvas Resolution, Contours & Masks ---------------- */
  function displayScale() {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    return Math.min(2, Math.max(1, dpr));
  }

  // Size the backing store to W*H*scale and draw in logical W x H units.
  function prepareCanvas(canvas, W, H, scale = 1) {
    const w = Math.round(W * scale);
    const h = Math.round(H * scale);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return ctx;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Marching squares: iso-line of a scalar field as flat [p0, p1, p0, p1, ...] segments in canvas units.
  function contourSegments(field, fw, fh, level, sx, sy) {
    const segs = [];
    const ox = sx * 0.5;
    const oy = sy * 0.5;
    const t = (v0, v1) => (level - v0) / (v1 - v0 || 1e-9);
    for (let y = 0; y < fh - 1; y++) {
      for (let x = 0; x < fw - 1; x++) {
        const a = field[y * fw + x];
        const b = field[y * fw + x + 1];
        const c = field[(y + 1) * fw + x + 1];
        const d = field[(y + 1) * fw + x];
        const idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const top = { x: (x + t(a, b)) * sx + ox, y: y * sy + oy };
        const right = { x: (x + 1) * sx + ox, y: (y + t(b, c)) * sy + oy };
        const bottom = { x: (x + t(d, c)) * sx + ox, y: (y + 1) * sy + oy };
        const left = { x: x * sx + ox, y: (y + t(a, d)) * sy + oy };
        switch (idx) {
          case 1: case 14: segs.push(left, bottom); break;
          case 2: case 13: segs.push(bottom, right); break;
          case 3: case 12: segs.push(left, right); break;
          case 4: case 11: segs.push(top, right); break;
          case 5: segs.push(left, top, bottom, right); break;
          case 6: case 9: segs.push(top, bottom); break;
          case 7: case 8: segs.push(left, top); break;
          case 10: segs.push(left, bottom, top, right); break;
          default: break;
        }
      }
    }
    return segs;
  }

  function strokeSegments(ctx, segs, style, width, dx = 0, dy = 0) {
    if (!segs.length) return;
    ctx.save();
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < segs.length; i += 2) {
      ctx.moveTo(segs[i].x + dx, segs[i].y + dy);
      ctx.lineTo(segs[i + 1].x + dx, segs[i + 1].y + dy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Build an alpha mask canvas (fw x fh) where alpha = smoothstep(lo, hi, field).
  function fieldMask(field, fw, fh, lo, hi) {
    const c = document.createElement('canvas');
    c.width = fw;
    c.height = fh;
    const m = c.getContext('2d');
    const img = m.createImageData(fw, fh);
    for (let i = 0; i < field.length; i++) {
      img.data[i * 4 + 3] = Math.round(smoothstep(lo, hi, field[i]) * 255);
    }
    m.putImageData(img, 0, 0);
    return c;
  }

  // Grid that only appears where the mask is opaque (e.g. cave floor, not solid rock).
  function drawMaskedGrid(ctx, mask, W, H, cellPx, mode) {
    if (mode === 'none' || !mask) return;
    const s = ctxScale(ctx);
    const tmp = document.createElement('canvas');
    tmp.width = Math.round(W * s);
    tmp.height = Math.round(H * s);
    const t = tmp.getContext('2d');
    t.setTransform(s, 0, 0, s, 0, 0);
    drawVTTGrid(t, W, H, cellPx, mode);
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'destination-in';
    t.imageSmoothingEnabled = true;
    t.drawImage(mask, 0, 0, tmp.width, tmp.height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  }

  /* ---------------- 4. Geometry & Organic Smoothing ---------------- */
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function smoothPolygon(points, iterations = 2, closed = true) {
    let pts = points.slice();
    for (let it = 0; it < iterations; it++) {
      if (pts.length < 3) break;
      const next = [];
      const len = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < len; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        next.push({ x: p0.x * 0.75 + p1.x * 0.25, y: p0.y * 0.75 + p1.y * 0.25 });
        next.push({ x: p0.x * 0.25 + p1.x * 0.75, y: p0.y * 0.25 + p1.y * 0.75 });
      }
      if (!closed) {
        next.unshift(pts[0]);
        next.push(pts[pts.length - 1]);
      }
      pts = next;
    }
    return pts;
  }

  function tracePolygon(ctx, pts, closed = true) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    if (closed) ctx.closePath();
  }

  function createOrganicBlob(cx, cy, rx, ry, rng, steps = 20, wobble = 0.22) {
    const pts = [];
    const phase1 = rng() * Math.PI * 2;
    const phase2 = rng() * Math.PI * 2;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const n =
        1 +
        Math.sin(a * 3 + phase1) * wobble * 0.55 +
        Math.cos(a * 5 + phase2) * wobble * 0.35 +
        rng.range(-wobble * 0.2, wobble * 0.2);
      pts.push({
        x: cx + Math.cos(a) * rx * n,
        y: cy + Math.sin(a) * ry * n
      });
    }
    return smoothPolygon(pts, 2, true);
  }

  /* ---------------- 5. Painterly VTT Props (Top-Down) ---------------- */
  function drawPainterlyTree(ctx, rng, x, y, radius, variant = 'oak') {
    const palettes = {
      oak: { dark: '#1e381c', mid: '#325a2b', light: '#54823c', hi: '#7aa852' },
      pine: { dark: '#152d22', mid: '#214734', light: '#356649', hi: '#528761' },
      autumn: { dark: '#542614', mid: '#8e3d1c', light: '#c46427', hi: '#e39638' },
      orchard: { dark: '#233f1e', mid: '#3b662c', light: '#5d913e', hi: '#8ab858', fruit: '#d9534f' }
    };
    const pal = palettes[variant] || palettes.oak;

    ctx.save();
    // 1. Directional drop shadow (bottom-right)
    ctx.fillStyle = 'rgba(10, 14, 10, 0.34)';
    ctx.beginPath();
    ctx.arc(x + radius * 0.28, y + radius * 0.32, radius * 1.02, 0, Math.PI * 2);
    ctx.fill();

    // 2. Dark outer foliage lobes
    const lobes = variant === 'pine' ? 9 : 7;
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + rng.range(-0.18, 0.18);
      const dist = radius * (variant === 'pine' ? 0.42 : 0.36);
      const lr = radius * rng.range(0.55, 0.72);
      ctx.moveTo(x + Math.cos(a) * dist + lr, y + Math.sin(a) * dist);
      ctx.arc(x + Math.cos(a) * dist, y + Math.sin(a) * dist, lr, 0, Math.PI * 2);
    }
    ctx.fill();

    // 3. Mid-tone canopy body
    ctx.fillStyle = pal.mid;
    ctx.beginPath();
    ctx.arc(x - radius * 0.05, y - radius * 0.05, radius * 0.82, 0, Math.PI * 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const lx = x + Math.cos(a) * radius * 0.32;
      const ly = y + Math.sin(a) * radius * 0.32;
      const lr = radius * rng.range(0.42, 0.56);
      ctx.moveTo(lx + lr, ly);
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    }
    ctx.fill();

    // 4. Sunlit top-left foliage highlights
    ctx.fillStyle = pal.light;
    for (let i = 0; i < 5; i++) {
      const lx = x - radius * rng.range(0.05, 0.38) + rng.range(-radius * 0.15, radius * 0.22);
      const ly = y - radius * rng.range(0.05, 0.38) + rng.range(-radius * 0.15, radius * 0.22);
      ctx.beginPath();
      ctx.arc(lx, ly, radius * rng.range(0.24, 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = pal.hi;
    for (let i = 0; i < 3; i++) {
      const lx = x - radius * rng.range(0.15, 0.42);
      const ly = y - radius * rng.range(0.15, 0.42);
      ctx.beginPath();
      ctx.arc(lx, ly, radius * rng.range(0.12, 0.22), 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle fruit dabs for orchard
    if (pal.fruit) {
      ctx.fillStyle = pal.fruit;
      for (let i = 0; i < 4; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(0.15, 0.55) * radius;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(1.5, radius * 0.09), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pine center crown tip
    if (variant === 'pine') {
      ctx.fillStyle = pal.hi;
      ctx.beginPath();
      ctx.arc(x - radius * 0.08, y - radius * 0.08, radius * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBoulder(ctx, rng, x, y, r, palette = {}) {
    const dark = palette.dark || '#424752';
    const mid = palette.mid || '#676e7c';
    const light = palette.light || '#8e96a6';
    const pts = [];
    const sides = rng.int(6, 9);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rr = r * rng.range(0.72, 1.08);
      pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
    }
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    tracePolygon(ctx, pts.map((p) => ({ x: p.x + r * 0.25, y: p.y + r * 0.28 })), true);
    ctx.fill();

    // base body
    ctx.fillStyle = dark;
    tracePolygon(ctx, pts, true);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,20,26,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // inner mid facet
    const inner = pts.map((p) => ({
      x: x + (p.x - x) * 0.72 - r * 0.08,
      y: y + (p.y - y) * 0.72 - r * 0.08
    }));
    ctx.fillStyle = mid;
    tracePolygon(ctx, inner, true);
    ctx.fill();

    // sunlit top-left highlight facet
    const hi = pts.slice(0, Math.ceil(sides / 2)).map((p) => ({
      x: x + (p.x - x) * 0.45 - r * 0.16,
      y: y + (p.y - y) * 0.45 - r * 0.16
    }));
    if (hi.length >= 3) {
      ctx.fillStyle = light;
      tracePolygon(ctx, hi, true);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTorchLight(ctx, x, y, radius, rgb = '255, 178, 86', intensity = 0.38) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
    g.addColorStop(0, `rgba(${rgb}, ${intensity})`);
    g.addColorStop(0.45, `rgba(${rgb}, ${intensity * 0.42})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPitchedRoof(ctx, x, y, w, h, angle, style = {}) {
    const base = style.color || '#9a4f3a';
    const shaded = style.shaded || '#6e3424';
    const highlight = style.highlight || '#b9674e';
    const ridge = style.ridge || '#432016';

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Drop shadow
    ctx.fillStyle = 'rgba(12, 14, 18, 0.36)';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);

    // Roof slopes (top-left sunlit, bottom-right shaded)
    const horizontalRidge = w >= h;
    if (horizontalRidge) {
      ctx.fillStyle = highlight;
      ctx.fillRect(-w / 2, -h / 2, w, h / 2);
      ctx.fillStyle = shaded;
      ctx.fillRect(-w / 2, 0, w, h / 2);

      // Subtle shingle lines
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 0.8;
      for (let sy = -h / 2 + 4; sy < h / 2; sy += 4.5) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 1, sy);
        ctx.lineTo(w / 2 - 1, sy);
        ctx.stroke();
      }

      // Ridge beam
      ctx.strokeStyle = ridge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 1, 0);
      ctx.lineTo(w / 2 - 1, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = highlight;
      ctx.fillRect(-w / 2, -h / 2, w / 2, h);
      ctx.fillStyle = shaded;
      ctx.fillRect(0, -h / 2, w / 2, h);

      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 0.8;
      for (let sx = -w / 2 + 4; sx < w / 2; sx += 4.5) {
        ctx.beginPath();
        ctx.moveTo(sx, -h / 2 + 1);
        ctx.lineTo(sx, h / 2 - 1);
        ctx.stroke();
      }

      ctx.strokeStyle = ridge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -h / 2 + 1);
      ctx.lineTo(0, h / 2 - 1);
      ctx.stroke();
    }

    // Crisp eave outline
    ctx.strokeStyle = 'rgba(20, 15, 12, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-w / 2, -h / 2, w, h);

    // Optional chimney
    if (style.chimney) {
      const cw = Math.min(6, w * 0.22);
      const ch = Math.min(6, h * 0.22);
      ctx.fillStyle = '#4a4542';
      ctx.fillRect(w * 0.16, -h * 0.34, cw, ch);
      ctx.strokeStyle = '#1f1c1a';
      ctx.lineWidth = 1;
      ctx.strokeRect(w * 0.16, -h * 0.34, cw, ch);
    }

    ctx.restore();
  }

  /* ---------------- 6. VTT Grid & Atmosphere Overlay ---------------- */
  function drawVTTGrid(ctx, w, h, cellPx, mode = 'subtle', offsetX = 0, offsetY = 0) {
    if (mode === 'none' || !cellPx || cellPx < 6) return;
    ctx.save();
    ctx.lineWidth = mode === 'dark' ? 1.4 : 1.25;
    ctx.strokeStyle =
      mode === 'dark'
        ? 'rgba(6, 8, 12, 0.58)'
        : mode === 'bright'
        ? 'rgba(255, 248, 228, 0.48)'
        : 'rgba(255, 246, 224, 0.34)';

    ctx.beginPath();
    for (let x = ((offsetX % cellPx) + cellPx) % cellPx; x <= w; x += cellPx) {
      const px = Math.round(x) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let y = ((offsetY % cellPx) + cellPx) % cellPx; y <= h; y += cellPx) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Subtle dark backing pass for light grid so it stays super crisp on bright floors too
    if (mode === 'subtle' || mode === 'bright') {
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      for (let x = ((offsetX % cellPx) + cellPx) % cellPx; x <= w; x += cellPx) {
        const px = Math.round(x) - 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      for (let y = ((offsetY % cellPx) + cellPx) % cellPx; y <= h; y += cellPx) {
        const py = Math.round(y) - 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawVignette(ctx, w, h, strength = 0.36) {
    ctx.save();
    const cx = w / 2;
    const cy = h / 2;
    const rOuter = Math.hypot(cx, cy) * 1.05;
    const rInner = Math.min(w, h) * 0.36;
    const g = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(6, 8, 12, ${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /* ---------------- 7. Collision-Free Label Placer ---------------- */
  class LabelPlacer {
    constructor(canvasW, canvasH, padding = 18) {
      this.w = canvasW;
      this.h = canvasH;
      this.padding = padding;
      this.boxes = [];
    }

    reserve(x, y, w, h) {
      this.boxes.push({ x, y, w, h });
    }

    overlaps(rect) {
      if (
        rect.x < this.padding ||
        rect.y < this.padding ||
        rect.x + rect.w > this.w - this.padding ||
        rect.y + rect.h > this.h - this.padding
      ) {
        return true;
      }
      for (const b of this.boxes) {
        if (
          rect.x < b.x + b.w + 4 &&
          rect.x + rect.w + 4 > b.x &&
          rect.y < b.y + b.h + 4 &&
          rect.y + rect.h + 4 > b.y
        ) {
          return true;
        }
      }
      return false;
    }

    placeBadge(ctx, text, anchorX, anchorY, options = {}) {
      const fontSize = options.fontSize || 13;
      const fontWeight = options.bold !== false ? '700' : '500';
      ctx.save();
      ctx.font = `${fontWeight} ${fontSize}px "Noto Serif SC", "PingFang SC", "Microsoft YaHei", serif`;
      const metrics = ctx.measureText(text);
      const padX = options.padX ?? 9;
      const padY = options.padY ?? 4;
      const bw = Math.ceil(metrics.width + padX * 2);
      const bh = Math.ceil(fontSize + padY * 2 + 2);

      const offsets = [
        [0, 0],
        [0, -bh * 0.9],
        [0, bh * 0.9],
        [bw * 0.65, 0],
        [-bw * 0.65, 0],
        [bw * 0.55, -bh * 0.85],
        [-bw * 0.55, -bh * 0.85],
        [bw * 0.55, bh * 0.85],
        [-bw * 0.55, bh * 0.85],
        [0, -bh * 1.8],
        [0, bh * 1.8],
        [bw * 1.1, -bh * 0.5],
        [-bw * 1.1, -bh * 0.5]
      ];

      let chosen = null;
      for (const [ox, oy] of offsets) {
        const rx = clamp(anchorX + ox - bw / 2, this.padding, this.w - this.padding - bw);
        const ry = clamp(anchorY + oy - bh / 2, this.padding, this.h - this.padding - bh);
        const candidate = { x: rx, y: ry, w: bw, h: bh };
        if (!this.overlaps(candidate)) {
          chosen = candidate;
          break;
        }
      }

      if (!chosen) {
        if (options.skipOnOverlap) {
          ctx.restore();
          return null;
        }
        chosen = {
          x: clamp(anchorX - bw / 2, this.padding, this.w - this.padding - bw),
          y: clamp(anchorY - bh / 2, this.padding, this.h - this.padding - bh),
          w: bw,
          h: bh
        };
      }

      this.boxes.push(chosen);

      // Optional subtle connector line if shifted far from anchor
      const cx = chosen.x + chosen.w / 2;
      const cy = chosen.y + chosen.h / 2;
      if (options.leader && Math.hypot(cx - anchorX, cy - anchorY) > Math.max(bw, bh) * 0.65) {
        ctx.strokeStyle = 'rgba(235, 206, 145, 0.7)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }

      // Pill shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      roundRectPath(ctx, chosen.x + 1.5, chosen.y + 2, chosen.w, chosen.h, 6);
      ctx.fill();

      // Pill background
      ctx.fillStyle = options.bg || 'rgba(18, 22, 30, 0.84)';
      roundRectPath(ctx, chosen.x, chosen.y, chosen.w, chosen.h, 6);
      ctx.fill();

      // Pill border
      ctx.strokeStyle = options.border || 'rgba(218, 184, 118, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Crisp text
      ctx.fillStyle = options.color || '#f6ecd6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 0.5);
      ctx.restore();
      return chosen;
    }

    placeNumberPin(ctx, num, x, y, options = {}) {
      const r = options.radius || 12;
      const rx = clamp(x, this.padding + r, this.w - this.padding - r);
      const ry = clamp(y, this.padding + r, this.h - this.padding - r);
      const box = { x: rx - r, y: ry - r, w: r * 2, h: r * 2 };
      this.boxes.push(box);

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(rx + 1.5, ry + 2, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = options.bg || 'rgba(22, 26, 36, 0.9)';
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = options.border || '#dfb96e';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = options.color || '#fff3d6';
      ctx.font = `700 ${Math.round(r * 0.98)}px "Noto Serif SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), rx, ry + 0.5);
      ctx.restore();
      return box;
    }
  }

  /* ---------------- 8. Cartographic Chrome (Compass, Scale, Title) ---------------- */
  function drawCompassRose(ctx, x, y, radius = 26, placer = null) {
    if (placer) placer.reserve(x - radius - 8, y - radius - 8, (radius + 8) * 2, (radius + 8) * 2);
    ctx.save();
    ctx.translate(x, y);

    // Dark medallion backdrop
    ctx.fillStyle = 'rgba(14, 18, 25, 0.78)';
    ctx.beginPath();
    ctx.arc(0, 0, radius + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 184, 118, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inner ring
    ctx.strokeStyle = 'rgba(218, 184, 118, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 4, 0, Math.PI * 2);
    ctx.stroke();

    // 4 minor points
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
      ctx.fillStyle = 'rgba(198, 165, 102, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.58);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(0, radius * 0.58);
      ctx.lineTo(-3.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4 major points
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.fillStyle = i === 0 ? '#e6bc6a' : '#d6cab0';
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.92);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = i === 0 ? '#9c7432' : '#7b7365';
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.92);
      ctx.lineTo(-5, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Center jewel
    ctx.fillStyle = '#f5dfb0';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    // North label
    ctx.fillStyle = '#f7e5bc';
    ctx.font = '700 11px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('北', 0, -radius - 13);

    ctx.restore();
  }

  function drawScaleBar(ctx, x, y, pixelWidth, labelText, subLabel = '', placer = null) {
    const padX = 14;
    const padY = 9;
    const boxW = Math.max(pixelWidth + padX * 2, 150);
    const boxH = subLabel ? 46 : 36;
    const bx = x;
    const by = y - boxH;
    if (placer) placer.reserve(bx, by, boxW, boxH);

    ctx.save();
    // Dark readable plate
    ctx.fillStyle = 'rgba(14, 18, 25, 0.82)';
    roundRectPath(ctx, bx, by, boxW, boxH, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 184, 118, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Alternating scale segments
    const barX = bx + (boxW - pixelWidth) / 2;
    const barY = by + 11;
    const segs = 4;
    const segW = pixelWidth / segs;
    for (let i = 0; i < segs; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e3c37f' : '#2a303d';
      ctx.fillRect(barX + i * segW, barY, segW, 6);
    }
    ctx.strokeStyle = '#e3c37f';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, pixelWidth, 6);

    // Label
    ctx.fillStyle = '#f5ebd4';
    ctx.font = '700 11px "Noto Serif SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(labelText, bx + boxW / 2, barY + 9);

    if (subLabel) {
      ctx.fillStyle = 'rgba(220, 210, 190, 0.78)';
      ctx.font = '500 10px "Noto Serif SC", sans-serif';
      ctx.fillText(subLabel, bx + boxW / 2, barY + 23);
    }

    ctx.restore();
  }

  function drawTitleCartouche(ctx, x, y, title, subtitle = '', placer = null) {
    ctx.save();
    ctx.font = '700 18px "Noto Serif SC", serif';
    const tw = ctx.measureText(title).width;
    ctx.font = '500 11px "Noto Serif SC", sans-serif';
    const sw = subtitle ? ctx.measureText(subtitle).width : 0;
    const boxW = Math.max(tw, sw) + 32;
    const boxH = subtitle ? 50 : 34;

    if (placer) placer.reserve(x, y, boxW, boxH);

    ctx.fillStyle = 'rgba(14, 18, 25, 0.84)';
    roundRectPath(ctx, x, y, boxW, boxH, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 184, 118, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Accent bar
    ctx.fillStyle = '#dfb96e';
    roundRectPath(ctx, x + 6, y + 7, 3, boxH - 14, 2);
    ctx.fill();

    ctx.fillStyle = '#fbf0d8';
    ctx.font = '700 17px "Noto Serif SC", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, x + 16, y + (subtitle ? 8 : 8));

    if (subtitle) {
      ctx.fillStyle = 'rgba(224, 212, 188, 0.82)';
      ctx.font = '500 11px "Noto Serif SC", sans-serif';
      ctx.fillText(subtitle, x + 16, y + 30);
    }
    ctx.restore();
  }

  /* ---------------- 8b. Small VTT Props ---------------- */
  function drawBarrel(ctx, x, y, r = 9) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(x + 2, y + 3, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a4d27';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b1709';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = '#3d3f46';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,170,0.18)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCrate(ctx, x, y, size = 16, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const h = size / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-h + 2, -h + 3, size, size);
    ctx.fillStyle = '#8a6036';
    ctx.fillRect(-h, -h, size, size);
    ctx.strokeStyle = '#2e1b0b';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(-h, -h, size, size);
    ctx.beginPath();
    ctx.moveTo(-h, -h);
    ctx.lineTo(h, h);
    ctx.moveTo(h, -h);
    ctx.lineTo(-h, h);
    ctx.strokeStyle = 'rgba(46,27,11,0.6)';
    ctx.stroke();
    ctx.restore();
  }

  function drawRubble(ctx, rng, x, y, spread = 14, count = 7) {
    ctx.save();
    for (let i = 0; i < count; i++) {
      const px = x + rng.range(-spread, spread);
      const py = y + rng.range(-spread * 0.7, spread * 0.7);
      const r = rng.range(1.8, 4.6);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(px + 1, py + 1.5, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rng.pick(['#6d717c', '#7d818b', '#5c606a']);
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * rng.range(0.6, 1), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBones(ctx, rng, x, y) {
    ctx.save();
    ctx.strokeStyle = '#d9d2bf';
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = rng() * Math.PI;
      const len = rng.range(6, 11);
      const bx = x + rng.range(-6, 6);
      const by = y + rng.range(-5, 5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - Math.cos(a) * len, by - Math.sin(a) * len);
      ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.fillStyle = '#e4ddca';
    ctx.beginPath();
    ctx.arc(x + rng.range(-4, 4), y + rng.range(-4, 4), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCobweb(ctx, x, y, dirX, dirY, size = 22) {
    ctx.save();
    ctx.strokeStyle = 'rgba(230, 230, 235, 0.32)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const a = (i / 4) * (Math.PI / 2);
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * size * dirX, y + Math.sin(a) * size * dirY);
    }
    for (let r = size * 0.35; r <= size; r += size * 0.3) {
      ctx.moveTo(x + r * dirX, y);
      for (let i = 1; i <= 4; i++) {
        const a = (i / 4) * (Math.PI / 2);
        ctx.lineTo(x + Math.cos(a) * r * dirX, y + Math.sin(a) * r * dirY);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  /* ---------------- 9. Export Utilities ---------------- */
  function exportCanvasPNG(canvas, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function downloadCanvasBlob(canvas, filename, done) {
    canvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = filename;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      if (done) done(!!blob);
    }, 'image/png');
  }

  function exportTextFile(content, filename) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  global.VTTEngine = {
    hashSeed,
    createRng,
    randomSeedString,
    createNoise2D,
    createStoneFloorPattern,
    createRockWallPattern,
    createWoodFloorPattern,
    createGrassPattern,
    createDirtPattern,
    clamp,
    roundRectPath,
    smoothPolygon,
    tracePolygon,
    createOrganicBlob,
    drawPainterlyTree,
    drawBoulder,
    drawTorchLight,
    drawPitchedRoof,
    drawVTTGrid,
    drawVignette,
    LabelPlacer,
    drawCompassRose,
    drawScaleBar,
    drawTitleCartouche,
    displayScale,
    prepareCanvas,
    smoothstep,
    contourSegments,
    strokeSegments,
    fieldMask,
    drawMaskedGrid,
    drawBarrel,
    drawCrate,
    drawRubble,
    drawBones,
    drawCobweb,
    exportCanvasPNG,
    downloadCanvasBlob,
    exportTextFile
  };
})(window);
