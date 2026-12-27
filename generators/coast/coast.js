/**
 * Coast Generator v2 — Painted Bathymetry & Hillshaded Coastal Exploration Map
 * Fixes v1 bugs:
 * - Clean directional hillshading & crisp multi-band sea bathymetry + surf foam
 * - High-contrast dark-plate scale bar (100% legible over deep sea!)
 * - Custom-drawn coastal POIs matched to real terrain elevation + collision-free labels
 */
(function () {
  'use strict';

  const E = window.VTTEngine;
  const canvas = document.getElementById('mapCanvas');
  let ctx = canvas.getContext('2d');
  const W = 1440;
  const H = 960;

  // Terrain field at half the logical resolution; edges are re-drawn as vector contours.
  const FW = 720;
  const FH = 480;
  const SX = W / FW;
  const SY = H / FH;
  const SEA_LEVEL = 0.486;

  let renderScale = E.displayScale();

  // Piecewise-linear colour ramps (no hard bands -> no staircase edges after upscaling).
  const SEA_STOPS = [
    [0.18, [14, 40, 70]],
    [0.33, [20, 58, 92]],
    [0.42, [34, 98, 130]],
    [0.47, [66, 150, 164]],
    [0.486, [104, 184, 186]]
  ];
  const LAND_STOPS = [
    [0.486, [218, 200, 152]],
    [0.498, [210, 192, 144]],
    [0.512, [138, 164, 92]],
    [0.6, [104, 142, 76]],
    [0.7, [94, 124, 72]],
    [0.78, [116, 120, 86]],
    [0.88, [142, 138, 118]],
    [0.96, [198, 192, 180]]
  ];

  function ramp(stops, h) {
    if (h <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (h <= stops[i][0]) {
        const [h0, c0] = stops[i - 1];
        const [h1, c1] = stops[i];
        const t = (h - h0) / (h1 - h0 || 1);
        return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
      }
    }
    return stops[stops.length - 1][1];
  }

  const COAST_NAMES = ['剑湾海岸', '白鸥海湾', '风暴岬角', '琥珀海峡', '塞壬暗礁', '霜牙海湾', '沉船海岸', '黑帆群岛'];

  const POI_DEFS = [
    { key: 'lighthouse', name: '古石灯塔', minH: 0.51, maxH: 0.62, desc: '矗立在岬角高处的白色石砌灯塔，雾夜仍透出微弱魔火暖光。' },
    { key: 'village', name: '渔村码头', minH: 0.50, maxH: 0.57, desc: '避风海滩旁的木屋聚落，可雇佣渔船或打听近海海盗传闻。' },
    { key: 'shipwreck', name: '搁浅沉船', minH: 0.39, maxH: 0.46, desc: '倾斜在浅滩暗礁上的旧帝国商船残骸，退潮时可涉水登船。' },
    { key: 'reef', name: '锯齿暗礁', minH: 0.35, maxH: 0.44, desc: '白浪翻涌的危险礁石带，常有海盗、海妖或走私者藏匿其间。' },
    { key: 'seacave', name: '潮汐海蚀洞', minH: 0.49, maxH: 0.56, desc: '峭壁底部被海水冲刷出的深邃岩洞，隐约传出诡异回声。' },
    { key: 'ruins', name: '崖顶古哨所', minH: 0.64, maxH: 0.85, desc: '俯瞰整片海域的残破石砌海防哨塔，视野极佳。' }
  ];

  let lastData = null;

  function generateCoast(opts) {
    const rng = E.createRng(opts.seed);
    const noise = E.createNoise2D(rng);
    const shape = document.getElementById('coastShape').value;
    const landRatio = parseInt(document.getElementById('landRatio').value, 10) / 100;
    const rugged = parseInt(document.getElementById('ruggedness').value, 10) / 100;
    const poiCount = parseInt(document.getElementById('poiCount').value, 10);
    const showContours = document.getElementById('toggleContours').checked;
    const showForests = document.getElementById('toggleForests').checked;

    const freq = 2.4 + rugged * 2.2;
    const rawMap = new Float32Array(FW * FH);
    const coastDir = rng.pick(['east', 'west', 'south', 'north']);

    for (let y = 0; y < FH; y++) {
      const ny = y / FH;
      for (let x = 0; x < FW; x++) {
        const nx = x / FW;
        let base = 0;
        if (shape === 'bay') {
          if (coastDir === 'east') base = (nx - 0.5 + Math.sin(ny * Math.PI) * 0.14);
          else if (coastDir === 'west') base = (0.5 - nx + Math.sin(ny * Math.PI) * 0.14);
          else if (coastDir === 'south') base = (ny - 0.5 + Math.sin(nx * Math.PI) * 0.14);
          else base = (0.5 - ny + Math.sin(nx * Math.PI) * 0.14);
        } else if (shape === 'peninsula') {
          const px = coastDir === 'west' ? 0.38 : 0.62;
          const py = coastDir === 'north' ? 0.42 : 0.54;
          const dx = (nx - px) / 0.52;
          const dy = (ny - py) / 0.46;
          base = 0.5 - Math.hypot(dx, dy) * 0.72;
        } else {
          const d1 = Math.hypot((nx - 0.32) * 1.35, (ny - 0.40) * 1.2);
          const d2 = Math.hypot((nx - 0.68) * 1.25, (ny - 0.62) * 1.25);
          const d3 = Math.hypot((nx - 0.72) * 1.5, (ny - 0.24) * 1.45);
          base = Math.max(0.55 - d1 * 0.9, 0.58 - d2 * 0.86, 0.48 - d3 * 0.95);
        }

        const n = noise.fbm(nx * freq, ny * freq * 0.75, 5, 2.05, 0.5) - 0.5;
        const ridge = noise.ridged(nx * freq * 1.1 + 9, ny * freq * 0.9 + 4, 3);
        rawMap[y * FW + x] = base + n * (0.48 + rugged * 0.28) + ridge * 0.18;
      }
    }

    // Calibrate sea level via quantile so `landRatio` (e.g. 55%) accurately maps to 55% land above 0.486!
    const samples = [];
    for (let i = 0; i < rawMap.length; i += 17) samples.push(rawMap[i]);
    samples.sort((a, b) => a - b);
    const seaThreshold = samples[Math.floor((1 - landRatio) * (samples.length - 1))];
    const minVal = samples[0];
    const maxVal = samples[samples.length - 1];
    const seaSpan = Math.max(0.05, seaThreshold - minVal);
    const landSpan = Math.max(0.05, maxVal - seaThreshold);

    const heightMap = new Float32Array(FW * FH);
    for (let i = 0; i < rawMap.length; i++) {
      const v = rawMap[i];
      if (v < seaThreshold) {
        heightMap[i] = E.clamp(0.18 + ((v - minVal) / seaSpan) * 0.306, 0, 0.485);
      } else {
        heightMap[i] = E.clamp(0.486 + ((v - seaThreshold) / landSpan) * 0.42, 0.486, 0.95);
      }
    }

    // Place POIs on matching terrain elevation with spacing
    const pois = [];
    const shuffledDefs = E.createRng(opts.seed + '-poi').shuffle(POI_DEFS).slice(0, poiCount);

    for (const def of shuffledDefs) {
      let placed = null;
      for (let attempt = 0; attempt < 350; attempt++) {
        const fx = rng.int(42, FW - 42);
        const fy = rng.int(42, FH - 42);
        const h = heightMap[fy * FW + fx];
        if (h < def.minH || h > def.maxH) continue;
        const px = fx * SX;
        const py = fy * SY;
        if (pois.some((p) => Math.hypot(p.x - px, p.y - py) < 165)) continue;
        placed = { ...def, id: pois.length + 1, x: px, y: py, h };
        break;
      }
      if (placed) pois.push(placed);
    }

    const title = rng.pick(COAST_NAMES);
    lastData = { title, shape, heightMap, pois, showContours, showForests, opts };

    renderCoast(lastData);
    updateDMNotes(lastData);
  }

  function renderCoast(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const { title, heightMap, pois, showContours, showForests, opts } = data;
    const rng = E.createRng(opts.seed + '-coast-render');
    const texNoise = E.createNoise2D(E.createRng(opts.seed + '-coast-tex'));

    const off = document.createElement('canvas');
    off.width = FW;
    off.height = FH;
    const octx = off.getContext('2d');
    const img = octx.createImageData(FW, FH);
    const d = img.data;

    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        const idx = y * FW + x;
        const h = heightMap[idx];
        const hL = heightMap[y * FW + Math.max(0, x - 1)];
        const hR = heightMap[y * FW + Math.min(FW - 1, x + 1)];
        const hU = heightMap[Math.max(0, y - 1) * FW + x];
        const hD = heightMap[Math.min(FH - 1, y + 1) * FW + x];
        const grain = (texNoise.fbm(x * 0.09, y * 0.09, 3) - 0.5) * 18;
        let c;
        if (h < SEA_LEVEL) {
          c = ramp(SEA_STOPS, h);
          const ripple = (texNoise.fbm(x * 0.03 + 40, y * 0.05, 2) - 0.5) * 10;
          c = [c[0] + ripple * 0.4, c[1] + ripple * 0.7, c[2] + ripple];
        } else {
          // Top-left sun hillshade; stronger on steep upland.
          const shade = E.clamp(1 + (hL - hR + (hU - hD)) * 11, 0.68, 1.3);
          c = ramp(LAND_STOPS, h);
          c = [(c[0] + grain) * shade, (c[1] + grain) * shade, (c[2] + grain * 0.7) * shade];
        }
        const p = idx * 4;
        d[p] = E.clamp(c[0], 0, 255);
        d[p + 1] = E.clamp(c[1], 0, 255);
        d[p + 2] = E.clamp(c[2], 0, 255);
        d[p + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, W, H);

    // Vector contour lines (crisp at any export scale).
    const iso = (lv) => E.contourSegments(heightMap, FW, FH, lv, SX, SY);
    if (showContours) {
      [0.33, 0.42].forEach((lv) => E.strokeSegments(ctx, iso(lv), 'rgba(205, 238, 248, 0.2)', 1.1));
      [0.6, 0.7, 0.8, 0.9].forEach((lv) => E.strokeSegments(ctx, iso(lv), 'rgba(58, 46, 28, 0.3)', 1.1));
    }
    // Surf: offshore breaker line, white foam at the shore, wet-sand edge.
    E.strokeSegments(ctx, iso(0.468), 'rgba(236, 248, 250, 0.32)', 2.2);
    E.strokeSegments(ctx, iso(SEA_LEVEL), 'rgba(250, 253, 252, 0.92)', 2.8);
    E.strokeSegments(ctx, iso(0.493), 'rgba(110, 92, 62, 0.28)', 1.4);

    // Subtle ocean wave sheen lines in open water
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 240, 250, 0.14)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 65; i++) {
      const wx = rng.range(40, W - 40);
      const wy = rng.range(40, H - 40);
      const fx = Math.floor(wx / SX);
      const fy = Math.floor(wy / SY);
      if (heightMap[fy * FW + fx] < 0.43) {
        ctx.beginPath();
        ctx.moveTo(wx - 12, wy);
        ctx.quadraticCurveTo(wx, wy - 4, wx + 12, wy);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Coastal Forests: clustered woods on fertile lowland/upland.
    if (showForests) {
      const trees = [];
      for (let i = 0; i < 1400 && trees.length < 260; i++) {
        const tx = rng.range(16, W - 16);
        const ty = rng.range(16, H - 16);
        const h = heightMap[Math.floor(ty / SY) * FW + Math.floor(tx / SX)];
        if (h < 0.53 || h > 0.76) continue;
        const wood = texNoise.fbm(tx * 0.005 + 7, ty * 0.005 + 3, 3);
        if (wood < 0.5 && !rng.chance(0.04)) continue;
        if (pois.some((p) => Math.hypot(p.x - tx, p.y - ty) < 42)) continue;
        if (trees.some((t) => Math.hypot(t.x - tx, t.y - ty) < 15)) continue;
        trees.push({ x: tx, y: ty, r: rng.range(10, 17), variant: h > 0.64 ? 'pine' : rng.chance(0.25) ? 'pine' : 'oak' });
      }
      trees.sort((a, b) => a.y - b.y).forEach((t) => E.drawPainterlyTree(ctx, rng, t.x, t.y, t.r, t.variant));
    }

    // Custom-drawn Coastal POIs
    pois.forEach((p) => drawCoastPOI(ctx, p, rng));

    E.drawVTTGrid(ctx, W, H, 60, opts.gridMode);
    E.drawVignette(ctx, W, H, 0.34);

    // Cartographic Chrome & Collision-Free POI Badges
    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 18);
      E.drawTitleCartouche(ctx, 18, 16, title, '海岸探索区域图', placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, 150, '180 尺（近海探索）', '深海高对比度图例', placer);

      pois.forEach((p) => {
        placer.placeBadge(ctx, `${p.id} ${p.name}`, p.x, p.y - 24, {
          fontSize: 12.5,
          leader: true
        });
      });
    }
  }

  function drawCoastPOI(ctx, p, rng) {
    ctx.save();
    if (p.key === 'lighthouse') {
      // Glowing lighthouse light cone
      E.drawTorchLight(ctx, p.x, p.y, 110, '255, 232, 148', 0.45);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.arc(p.x + 3, p.y + 4, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ece6d8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a8362a';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffe999';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.key === 'shipwreck') {
      ctx.translate(p.x, p.y);
      ctx.rotate(-0.45);
      ctx.fillStyle = 'rgba(215, 240, 248, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4528';
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.quadraticCurveTo(0, -10, 18, 0);
      ctx.quadraticCurveTo(0, 10, -18, 0);
      ctx.fill();
      ctx.strokeStyle = '#29180a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Broken mast
      ctx.strokeStyle = '#9c7852';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-2, -1);
      ctx.lineTo(12, 12);
      ctx.stroke();
    } else if (p.key === 'reef') {
      ctx.fillStyle = 'rgba(225, 245, 250, 0.45)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 22, 14, 0.3, 0, Math.PI * 2);
      ctx.fill();
      E.drawBoulder(ctx, rng, p.x - 7, p.y - 2, 8);
      E.drawBoulder(ctx, rng, p.x + 8, p.y + 3, 7);
      E.drawBoulder(ctx, rng, p.x + 1, p.y - 5, 6);
    } else if (p.key === 'village') {
      E.drawPitchedRoof(ctx, p.x - 12, p.y - 6, 18, 12, 0.2, { highlight: '#b87648', shaded: '#7a4b29', ridge: '#3d2210' });
      E.drawPitchedRoof(ctx, p.x + 10, p.y + 5, 16, 11, -0.3, { highlight: '#a85a40', shaded: '#6e3725', ridge: '#381a10' });
      E.drawPitchedRoof(ctx, p.x + 6, p.y - 12, 15, 10, 0.1, { highlight: '#c29250', shaded: '#876230', ridge: '#453014' });
    } else if (p.key === 'seacave') {
      ctx.fillStyle = '#181d26';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#757a85';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      // Ruins
      ctx.fillStyle = '#7b7f87';
      ctx.strokeStyle = '#252830';
      ctx.lineWidth = 2;
      ctx.fillRect(p.x - 11, p.y - 9, 22, 18);
      ctx.strokeRect(p.x - 11, p.y - 9, 22, 18);
    }
    ctx.restore();
  }

  function updateDMNotes(data) {
    const notes = data.pois.map((p) => ({
      num: p.id,
      title: p.name,
      desc: p.desc
    }));
    ui.setDMNotes(notes);
  }

  function buildTXT(seed) {
    if (!lastData) return '';
    const lines = [
      `=== ${lastData.title}（海岸探索清单）===`,
      `种子：${seed}`,
      ''
    ];
    lastData.pois.forEach((p) => lines.push(`[${p.id}] ${p.name}：${p.desc}`));
    return lines.join('\n');
  }

  function renderAt(scale) {
    renderScale = scale;
    if (lastData) renderCoast(lastData);
  }

  const ui = window.VTTUI.initWorkbench({
    activeId: 'coast',
    canvas,
    onGenerate: generateCoast,
    renderAt,
    exportScale: 2,
    exportName: (seed) => `coast-${seed}.png`,
    exportHint: '导出 2880 × 1920 高清 PNG',
    onExportTXT: (seed) => E.exportTextFile(buildTXT(seed), `coast-${seed}-dm.txt`)
  });
})();
