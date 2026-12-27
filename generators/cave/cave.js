/**
 * Cave & Glade Generator v2.1 — High-Variety Organic VTT Battlemap
 * Features 4 distinct spatial archetypes per seed (winding canyon, Y-fork lair,
 * grand central hub, diagonal crossing), randomized entry sides, stream vs pool
 * water layouts, and varied lighting palettes.
 */
(function () {
  'use strict';

  const E = window.VTTEngine;
  const canvas = document.getElementById('mapCanvas');
  let ctx = canvas.getContext('2d');
  const W = 1440;
  const H = 960;
  const CELL = 36; // 1 grid square = 5 ft

  const FW = 480;
  const FH = 320;
  let renderScale = E.displayScale();
  const SX = W / FW;
  const SY = H / FH;

  const CAVE_NAMES = ['回声石窟', '幽晶裂隙', '寒水溶洞', '黑曜巢穴', '古熊岩洞', '暗流秘窟', '苔影矿道', '深渊裂谷'];
  const GLADE_NAMES = ['翡翠林间空地', '古橡树林道', '鹿溪林地', '苔石营地', '晨雾林间', '松风林谷', '金秋林径', '秘境林泉'];

  const ARCHETYPES = [
    { key: 'winding', label: '蜿蜒纵深' },
    { key: 'forked', label: 'Y 型分叉' },
    { key: 'hub', label: '中心大厅' },
    { key: 'diagonal', label: '斜向穿越' }
  ];

  const CRYSTAL_THEMES = [
    { rgb: '95, 224, 245', c1: '#5ce1f6', c2: '#35a9c7' },  // Cyan
    { rgb: '196, 132, 252', c1: '#c688fc', c2: '#8a4ec7' }, // Violet
    { rgb: '104, 232, 152', c1: '#6be89a', c2: '#369e62' }, // Emerald
    { rgb: '255, 184, 88', c1: '#ffbe66', c2: '#d97a2b' }   // Amber
  ];

  let lastData = null;

  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function generateScene(opts) {
    const rng = E.createRng(opts.seed);
    const noise = E.createNoise2D(rng);
    const biome = document.getElementById('biomeSelect').value;
    const openness = parseInt(document.getElementById('openness').value, 10) / 100;
    const chamberCount = parseInt(document.getElementById('chamberCount').value, 10);
    const coverDensity = parseInt(document.getElementById('coverDensity').value, 10) / 100;
    const hasWater = document.getElementById('toggleWater').checked;
    const hasGlow = document.getElementById('toggleGlow').checked;

    const archetype = rng.pick(ARCHETYPES);
    const entrySide = rng.pick(['west', 'east', 'south', 'north']);
    const crystalTheme = rng.pick(CRYSTAL_THEMES);
    const gladeSeason = rng.pick(['summer', 'summer', 'autumn', 'pine_deep']);

    const chambers = [];
    const paths = [];
    const scaleR = (0.8 + openness * 0.45) * 1.3;

    // 1. Build distinct spatial layout based on archetype
    if (archetype.key === 'winding') {
      const horiz = entrySide === 'west' || entrySide === 'east';
      const reverse = entrySide === 'east' || entrySide === 'south';
      for (let i = 0; i < chamberCount; i++) {
        const t = chamberCount === 1 ? 0.5 : i / (chamberCount - 1);
        const u = reverse ? 0.82 - t * 0.64 : 0.18 + t * 0.64;
        const wave = Math.sin(t * Math.PI * 2 + rng.range(-0.4, 0.4)) * 0.24;
        const cx = horiz ? u : 0.5 + wave;
        const cy = horiz ? 0.5 + wave : u;
        chambers.push({
          id: i + 1,
          x: E.clamp(cx + rng.range(-0.04, 0.04), 0.16, 0.84) * W,
          y: E.clamp(cy + rng.range(-0.04, 0.04), 0.18, 0.82) * H,
          r: rng.range(105, 165) * scaleR
        });
      }
      for (let i = 0; i < chambers.length - 1; i++) paths.push([chambers[i], chambers[i + 1]]);
    } else if (archetype.key === 'forked') {
      // Entry chamber -> central junction -> two diverging branches
      const flip = rng.chance(0.5);
      const entryPt = { x: (flip ? 0.8 : 0.2) * W, y: rng.range(0.4, 0.6) * H, r: 120 * scaleR };
      const midPt = { x: 0.5 * W, y: rng.range(0.44, 0.56) * H, r: 145 * scaleR };
      chambers.push(entryPt, midPt);
      paths.push([entryPt, midPt]);
      const rem = chamberCount - 2;
      for (let i = 0; i < rem; i++) {
        const upper = i % 2 === 0;
        const step = Math.floor(i / 2) + 1;
        const tx = flip ? 0.45 - step * 0.22 : 0.55 + step * 0.22;
        const ty = upper ? rng.range(0.2, 0.34) : rng.range(0.66, 0.8);
        const c = {
          x: E.clamp(tx, 0.18, 0.82) * W,
          y: E.clamp(ty, 0.18, 0.82) * H,
          r: rng.range(110, 160) * scaleR
        };
        chambers.push(c);
        paths.push([midPt, c]);
      }
    } else if (archetype.key === 'hub') {
      // Huge central chamber with radiating alcoves
      const hub = {
        x: W * rng.range(0.42, 0.58),
        y: H * rng.range(0.42, 0.58),
        r: rng.range(165, 215) * scaleR
      };
      chambers.push(hub);
      for (let i = 1; i < chamberCount; i++) {
        const a = ((i - 1) / Math.max(1, chamberCount - 1)) * Math.PI * 2 + rng.range(-0.35, 0.35);
        const dist = rng.range(220, 310);
        const c = {
          x: E.clamp(hub.x + Math.cos(a) * dist * 1.15, 160, W - 160),
          y: E.clamp(hub.y + Math.sin(a) * dist * 0.88, 145, H - 145),
          r: rng.range(95, 140) * scaleR
        };
        chambers.push(c);
        paths.push([hub, c]);
      }
    } else {
      // Diagonal crossing
      const topLeftToBotRight = rng.chance(0.5);
      for (let i = 0; i < chamberCount; i++) {
        const t = chamberCount === 1 ? 0.5 : i / (chamberCount - 1);
        const cx = 0.18 + t * 0.64 + rng.range(-0.06, 0.06);
        const cy = (topLeftToBotRight ? 0.22 + t * 0.56 : 0.78 - t * 0.56) + rng.range(-0.08, 0.08);
        chambers.push({
          x: E.clamp(cx, 0.16, 0.84) * W,
          y: E.clamp(cy, 0.18, 0.82) * H,
          r: rng.range(110, 165) * scaleR
        });
      }
      for (let i = 0; i < chambers.length - 1; i++) paths.push([chambers[i], chambers[i + 1]]);
    }

    chambers.forEach((c, i) => (c.id = i + 1));

    // Entrance carved from nearest edge to chamber 0
    const c0 = chambers[0];
    let edgeAnchor = { x: 0, y: c0.y };
    const dists = [
      { side: 'west', d: c0.x, pt: { x: 0, y: c0.y } },
      { side: 'east', d: W - c0.x, pt: { x: W, y: c0.y } },
      { side: 'north', d: c0.y, pt: { x: c0.x, y: 0 } },
      { side: 'south', d: H - c0.y, pt: { x: c0.x, y: H } }
    ].sort((a, b) => a.d - b.d);
    edgeAnchor = dists[0].pt;
    paths.push([edgeAnchor, c0]);

    const entrance = {
      x: E.clamp((edgeAnchor.x * 0.45 + c0.x * 0.55), 110, W - 110),
      y: E.clamp((edgeAnchor.y * 0.45 + c0.y * 0.55), 90, H - 90)
    };

    // In Glade mode, also open an exit trail from the last chamber
    if (biome === 'glade' && chambers.length > 1) {
      const cLast = chambers[chambers.length - 1];
      const exitDists = [
        { d: cLast.x, pt: { x: 0, y: cLast.y } },
        { d: W - cLast.x, pt: { x: W, y: cLast.y } },
        { d: cLast.y, pt: { x: cLast.x, y: 0 } },
        { d: H - cLast.y, pt: { x: cLast.x, y: H } }
      ].sort((a, b) => a.d - b.d);
      paths.push([cLast, exitDists[0].pt]);
    }

    // Water mode: either an organic stream slicing across OR an off-center subterranean pool
    const waterIsStream = hasWater && rng.chance(0.5);
    const streamA = { x: rng.range(0.15, 0.85) * W, y: 0 };
    const streamB = { x: rng.range(0.15, 0.85) * W, y: H };
    const waterChamber = rng.pick(chambers);
    const poolCenter = {
      x: waterChamber.x + rng.range(-45, 45),
      y: waterChamber.y + rng.range(-35, 35),
      r: waterChamber.r * rng.range(0.42, 0.58)
    };

    // 2. Build continuous scalar fields
    const field = new Float32Array(FW * FH);
    const waterField = new Float32Array(FW * FH);

    for (let fy = 0; fy < FH; fy++) {
      const py = fy * SY;
      for (let fx = 0; fx < FW; fx++) {
        const px = fx * SX;
        let val = 0;
        for (const c of chambers) {
          const d = Math.hypot(px - c.x, py - c.y);
          val = Math.max(val, 1 - d / c.r);
        }
        const pathW = biome === 'glade' ? 80 : 76;
        for (const [a, b] of paths) {
          const d = distToSegment(px, py, a.x, a.y, b.x, b.y);
          val = Math.max(val, (1 - d / pathW) * 0.92);
        }

        const n = noise.fbm(fx * 0.032, fy * 0.032, 4) - 0.5;
        if (val > 0.02) {
          val += n * 0.36;
        } else {
          val = -0.25;
        }

        // Keep non-entrance borders solid in cave mode
        if (biome === 'cave') {
          const dToEntry = distToSegment(px, py, edgeAnchor.x, edgeAnchor.y, c0.x, c0.y);
          if (dToEntry > 85) {
            const edgeDist = Math.min(px, W - px, py, H - py);
            if (edgeDist < 48) val -= (1 - edgeDist / 48) * 0.9;
          }
        }
        field[fy * FW + fx] = val;

        if (hasWater) {
          const wn = noise.fbm(fx * 0.045 + 13, fy * 0.045 + 5, 3) - 0.5;
          if (waterIsStream) {
            const ds = distToSegment(px, py, streamA.x, streamA.y, streamB.x, streamB.y);
            waterField[fy * FW + fx] = 1 - ds / 58 + wn * 0.45;
          } else {
            const dp = Math.hypot(px - poolCenter.x, py - poolCenter.y);
            waterField[fy * FW + fx] = 1 - dp / poolCenter.r + wn * 0.42;
          }
        }
      }
    }

    // 3. Place boulders & light sources
    const boulders = [];
    const glows = [];
    const targetBoulders = Math.round(10 + coverDensity * 24);
    for (let i = 0; i < targetBoulders * 6 && boulders.length < targetBoulders; i++) {
      const bx = rng.range(90, W - 90);
      const by = rng.range(90, H - 90);
      if (sampleField(field, bx, by) < 0.28) continue;
      if (hasWater && sampleField(waterField, bx, by) > 0.36) continue;
      if (boulders.some((b) => Math.hypot(b.x - bx, b.y - by) < 42)) continue;
      boulders.push({ x: bx, y: by, r: rng.range(10, 22) });
    }

    if (hasGlow) {
      chambers.forEach((c, idx) => {
        if (idx === 0 || rng.chance(0.75)) {
          const gx = c.x + rng.range(-38, 38);
          const gy = c.y + rng.range(-30, 30);
          if (sampleField(field, gx, gy) > 0.25 && (!hasWater || sampleField(waterField, gx, gy) < 0.34)) {
            glows.push({ x: gx, y: gy });
          }
        }
      });
    }

    const title = rng.pick(biome === 'cave' ? CAVE_NAMES : GLADE_NAMES);
    lastData = {
      title, biome, archetype, gladeSeason, crystalTheme,
      chambers, entrance, field, waterField, hasWater, waterIsStream, hasGlow, boulders, glows, opts
    };

    if (biome === 'cave') renderCave(lastData);
    else renderGlade(lastData);

    updateDMNotes(lastData);
  }

  function sampleField(field, px, py) {
    const fx = E.clamp(Math.floor(px / SX), 0, FW - 1);
    const fy = E.clamp(Math.floor(py / SY), 0, FH - 1);
    return field[fy * FW + fx];
  }

  function renderCave(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const { title, archetype, crystalTheme, chambers, entrance, field, waterField, hasWater, hasGlow, boulders, glows, opts } = data;
    const rng = E.createRng(opts.seed + '-cave-render');
    const noise = E.createNoise2D(rng);

    const off = document.createElement('canvas');
    off.width = FW;
    off.height = FH;
    const octx = off.getContext('2d');
    const img = octx.createImageData(FW, FH);
    const d = img.data;

    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        const idx = y * FW + x;
        const v = field[idx];
        const wv = hasWater ? waterField[idx] : -1;
        const grain = (noise.fbm(x * 0.14, y * 0.14, 3) - 0.5) * 26;
        let r, g, b;

        if (v < 0.14) {
          r = 25 + grain * 0.5;
          g = 27 + grain * 0.5;
          b = 35 + grain * 0.6;
        } else if (v < 0.20) {
          r = 58 + grain * 0.7;
          g = 60 + grain * 0.7;
          b = 70 + grain * 0.7;
        } else if (v < 0.25) {
          const t = (v - 0.20) / 0.05;
          r = 34 + t * 52 + grain * 0.5;
          g = 34 + t * 48 + grain * 0.5;
          b = 38 + t * 42 + grain * 0.5;
        } else {
          const elev = Math.min(1, (v - 0.25) * 1.4);
          r = 88 + elev * 20 + grain;
          g = 82 + elev * 18 + grain * 0.9;
          b = 74 + elev * 15 + grain * 0.85;

          if (hasWater && wv > 0.36) {
            if (wv < 0.42) {
              r *= 0.68; g *= 0.72; b *= 0.76;
            } else if (wv < 0.50) {
              r = 44 + grain * 0.4; g = 108 + grain * 0.5; b = 122 + grain * 0.5;
            } else {
              r = 22 + grain * 0.3; g = 64 + grain * 0.4; b = 86 + grain * 0.5;
            }
          }
        }

        const p = idx * 4;
        d[p] = E.clamp(r, 0, 255);
        d[p + 1] = E.clamp(g, 0, 255);
        d[p + 2] = E.clamp(b, 0, 255);
        d[p + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, W, H);

    // Crisp vector cave wall: dark lip on the floor side, faint highlight on the rock rim.
    const SXc = W / FW;
    const SYc = H / FH;
    E.strokeSegments(ctx, E.contourSegments(field, FW, FH, 0.15, SXc, SYc), 'rgba(150, 154, 170, 0.35)', 1.5);
    E.strokeSegments(ctx, E.contourSegments(field, FW, FH, 0.2, SXc, SYc), 'rgba(10, 11, 16, 0.85)', 3);
    if (hasWater) {
      const wet = new Float32Array(waterField.length);
      for (let i = 0; i < wet.length; i++) wet[i] = field[i] >= 0.25 ? waterField[i] : -1;
      E.strokeSegments(ctx, E.contourSegments(wet, FW, FH, 0.42, SXc, SYc), 'rgba(175, 228, 242, 0.5)', 1.6);
    }

    boulders.forEach((b) =>
      E.drawBoulder(ctx, rng, b.x, b.y, b.r, { dark: '#3c3e48', mid: '#636673', light: '#8c909e' })
    );

    if (hasGlow) {
      glows.forEach((g) => {
        drawCrystalCluster(ctx, g.x, g.y, rng, crystalTheme);
        E.drawTorchLight(ctx, g.x, g.y, 140, crystalTheme.rgb, 0.42);
      });
    }

    // Grid only on walkable floor, not over solid rock.
    E.drawMaskedGrid(ctx, E.fieldMask(field, FW, FH, 0.19, 0.23), W, H, CELL, opts.gridMode);
    E.drawVignette(ctx, W, H, 0.4);

    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 18);
      E.drawTitleCartouche(ctx, 18, 16, title, `幽深洞穴 · ${archetype.label} · 1 格 = 5 尺`, placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, CELL * 4, '20 尺（4 格）', '1 格 = 5 尺', placer);
      placer.placeBadge(ctx, '洞口入口', entrance.x, entrance.y, {
        bg: 'rgba(32, 74, 52, 0.92)',
        border: '#7fdba6'
      });
      chambers.forEach((c) => placer.placeNumberPin(ctx, c.id, c.x, c.y));
    }
  }

  function renderGlade(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const { title, archetype, gladeSeason, chambers, entrance, field, waterField, hasWater, hasGlow, boulders, glows, opts } = data;
    const rng = E.createRng(opts.seed + '-glade-render');
    const noise = E.createNoise2D(rng);

    const off = document.createElement('canvas');
    off.width = FW;
    off.height = FH;
    const octx = off.getContext('2d');
    const img = octx.createImageData(FW, FH);
    const d = img.data;

    const grassBase = gladeSeason === 'autumn' ? [116, 118, 56] : gladeSeason === 'pine_deep' ? [68, 108, 66] : [86, 124, 62];

    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        const idx = y * FW + x;
        const v = field[idx];
        const wv = hasWater ? waterField[idx] : -1;
        const grain = (noise.fbm(x * 0.12, y * 0.12, 3) - 0.5) * 24;
        let r, g, b;

        if (v < 0.22) {
          r = grassBase[0] * 0.52 + grain * 0.6;
          g = grassBase[1] * 0.55 + grain * 0.7;
          b = grassBase[2] * 0.55 + grain * 0.5;
        } else if (v < 0.44) {
          r = grassBase[0] + grain * 0.8;
          g = grassBase[1] + grain * 0.9;
          b = grassBase[2] + grain * 0.6;
        } else {
          const blend = E.clamp((v - 0.44) / 0.14, 0, 1);
          r = grassBase[0] + blend * (142 - grassBase[0]) + grain * 0.8;
          g = grassBase[1] + blend * (120 - grassBase[1]) + grain * 0.8;
          b = grassBase[2] + blend * (88 - grassBase[2]) + grain * 0.6;
        }

        if (hasWater && wv > 0.36 && v > 0.18) {
          if (wv < 0.42) {
            r = 120 + grain * 0.5; g = 112 + grain * 0.5; b = 84 + grain * 0.4;
          } else if (wv < 0.52) {
            r = 56 + grain * 0.4; g = 128 + grain * 0.5; b = 136 + grain * 0.5;
          } else {
            r = 32 + grain * 0.3; g = 86 + grain * 0.4; b = 108 + grain * 0.5;
          }
        }

        const p = idx * 4;
        d[p] = E.clamp(r, 0, 255);
        d[p + 1] = E.clamp(g, 0, 255);
        d[p + 2] = E.clamp(b, 0, 255);
        d[p + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, W, H);

    boulders.forEach((b) =>
      E.drawBoulder(ctx, rng, b.x, b.y, b.r, { dark: '#4c544b', mid: '#717a6e', light: '#99a395' })
    );

    if (hasGlow) {
      glows.forEach((g) => {
        drawCampfire(ctx, g.x, g.y);
        E.drawTorchLight(ctx, g.x, g.y, 145, '255, 178, 78', 0.42);
      });
    }

    const treePool =
      gladeSeason === 'autumn'
        ? ['autumn', 'autumn', 'oak', 'pine']
        : gladeSeason === 'pine_deep'
        ? ['pine', 'pine', 'pine', 'oak']
        : ['oak', 'oak', 'pine', 'autumn'];

    const treePositions = [];
    for (let y = -10; y <= H + 20; y += 46) {
      for (let x = -10; x <= W + 20; x += 46) {
        const tx = x + rng.range(-16, 16);
        const ty = y + rng.range(-16, 16);
        if (sampleField(field, tx, ty) < 0.26) {
          treePositions.push({ x: tx, y: ty, r: rng.range(26, 44), variant: rng.pick(treePool) });
        }
      }
    }
    treePositions.sort((a, b) => a.r - b.r);
    treePositions.forEach((t) => E.drawPainterlyTree(ctx, rng, t.x, t.y, t.r, t.variant));

    E.drawVTTGrid(ctx, W, H, CELL, opts.gridMode);
    E.drawVignette(ctx, W, H, 0.32);

    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 18);
      E.drawTitleCartouche(ctx, 18, 16, title, `林间空地 · ${archetype.label} · 1 格 = 5 尺`, placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, CELL * 4, '20 尺（4 格）', '1 格 = 5 尺', placer);
      placer.placeBadge(ctx, '林道入口', entrance.x, entrance.y, {
        bg: 'rgba(32, 74, 52, 0.92)',
        border: '#7fdba6'
      });
      chambers.forEach((c) => placer.placeNumberPin(ctx, c.id, c.x, c.y));
    }
  }

  function drawCrystalCluster(ctx, x, y, rng, theme) {
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i / 5) * Math.PI * 2 + rng.range(-0.2, 0.2));
      ctx.fillStyle = i % 2 === 0 ? theme.c1 : theme.c2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, -10);
      ctx.lineTo(0, -17 - rng() * 5);
      ctx.lineTo(4, -10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCampfire(ctx, x, y) {
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = '#696d75';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 11, y + Math.sin(a) * 11, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#4e2f19';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 6);
    ctx.lineTo(x + 7, y + 6);
    ctx.moveTo(x + 7, y - 6);
    ctx.lineTo(x - 7, y + 6);
    ctx.stroke();
    ctx.fillStyle = '#ff7b29';
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function updateDMNotes(data) {
    const isCave = data.biome === 'cave';
    const notes = data.chambers.map((c, idx) => ({
      num: c.id,
      title: isCave
        ? idx === 0
          ? '洞口前厅'
          : `天然岩腔 #${c.id}`
        : idx === 0
        ? '林道入口空地'
        : `林间空地 #${c.id}`,
      desc: isCave
        ? `格局：${data.archetype.label}。散落岩块可提供半身掩护（+2 AC）。`
        : `格局：${data.archetype.label}。外围密林提供轻度遮蔽与伏击点。`
    }));
    if (data.hasWater) {
      notes.push({
        num: '水',
        title: data.waterIsStream ? (isCave ? '穿洞暗河' : '林间溪流') : isCave ? '地下暗潭' : '林间水潭',
        desc: '涉水区域视作困难地形（移动消耗加倍）。'
      });
    }
    ui.setDMNotes(notes);
  }

  function buildTXT(seed) {
    if (!lastData) return '';
    const lines = [
      `=== ${lastData.title}（${lastData.biome === 'cave' ? '洞穴' : '林间'} · ${lastData.archetype.label}）===`,
      `种子：${seed} | 比例：1 格 = 5 尺`,
      ''
    ];
    lastData.chambers.forEach((c) => lines.push(`[${c.id}] 区域 #${c.id}（半径约 ${Math.round((c.r / CELL) * 5)} 尺）`));
    return lines.join('\n');
  }

  const ui = window.VTTUI.initWorkbench({
    activeId: 'cave',
    canvas,
    onGenerate: generateScene,
    onExportPNG: null,
    renderAt: (scale) => {
      renderScale = scale;
      if (!lastData) return;
      if (lastData.biome === 'cave') renderCave(lastData);
      else renderGlade(lastData);
    },
    exportScale: 100 / CELL,
    exportName: (seed) => `${lastData?.biome || 'cave'}-${seed}-vtt.png`,
    exportHint: '按每格 100 像素导出 VTT 高清 PNG（可直接导入 Foundry / Roll20）',
    onExportTXT: (seed) => E.exportTextFile(buildTXT(seed), `${lastData?.biome || 'cave'}-${seed}-dm.txt`)
  });
})();
