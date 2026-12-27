/**
 * Village Generator v2.1 — Dynamic Road Topologies, Shifting Hub & Landmarks
 * Fixes: Hub position, road network topology (crossroads / Y-fork / diagonal),
 * brook side, crop field placement, and landmark assignments now vary widely per seed!
 */
(function () {
  'use strict';

  const E = window.VTTEngine;
  const canvas = document.getElementById('mapCanvas');
  let ctx = canvas.getContext('2d');
  const W = 1440;
  const H = 960;
  let renderScale = E.displayScale();

  const VILLAGE_PREFIX = ['橡木', '麦穗', '白桦', '风车', '石桥', '绿丘', '灰石', '蜂蜜', '黑莓', '铁溪', '红橡', '牧羊'];
  const VILLAGE_SUFFIX = ['村', '镇', '庄园', '谷', '溪村', '高地'];

  const LANDMARK_ROLES = [
    { name: '旅人酒馆', desc: '全村最热闹的聚会地，吟游诗人与老板熟悉周边商路与传闻。', roof: { highlight: '#b8563c', shaded: '#7e3623', ridge: '#421a0f' } },
    { name: '铁匠工坊', desc: '炉火旺盛，可修理甲胄兵器并打造精铁马蹄。', roof: { highlight: '#6a798c', shaded: '#475361', ridge: '#242b33' } },
    { name: '镇长庄园', desc: '带有木栅栏庭院的宽敞庄园，保管地契、税册与地方信印。', roof: { highlight: '#c48d49', shaded: '#8c602b', ridge: '#4a3114' } },
    { name: '商栈与粮仓', desc: '储备口粮、麻绳、提灯油与基础冒险补给。', roof: { highlight: '#a67b4f', shaded: '#705132', ridge: '#3b2917' } },
    { name: '草药与炼金小屋', desc: '窗台悬挂干草药束，出售治疗药膏与基础解毒剂。', roof: { highlight: '#5d8258', shaded: '#3d5939', ridge: '#1e2e1c' } }
  ];

  const COTTAGE_ROOFS = [
    { highlight: '#b8834f', shaded: '#7d552f', ridge: '#422b15' },
    { highlight: '#a86544', shaded: '#734129', ridge: '#3d2012' },
    { highlight: '#9c8356', shaded: '#6b5737', ridge: '#382d1a' }
  ];

  let lastData = null;

  function sampleCubic(p0, p1, p2, p3, steps = 40) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const x = u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x;
      const y = u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y;
      pts.push({ x, y });
    }
    return pts;
  }

  function distToPolyline(px, py, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy || 1;
      const t = E.clamp(((px - a.x) * dx + (py - a.y) * dy) / lenSq, 0, 1);
      const d = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
      if (d < best) best = d;
    }
    return best;
  }

  function generateVillage(opts) {
    const rng = E.createRng(opts.seed);
    const targetHouses = parseInt(document.getElementById('houseCount').value, 10);
    const treeDensity = parseInt(document.getElementById('treeDensity').value, 10) / 100;
    const hasBrook = document.getElementById('toggleBrook').checked;
    const hasFarms = document.getElementById('toggleFarms').checked;

    // 1. Shifting village square hub & 3 distinct road topologies!
    const hub = { x: W * rng.range(0.32, 0.68), y: H * rng.range(0.34, 0.66) };
    const roadType = rng.pick(['crossroads', 'y_fork', 'diagonal']);
    const roads = [];

    if (roadType === 'y_fork') {
      const angles = [rng.range(0, 1.2), rng.range(2.0, 2.8), rng.range(3.8, 5.2)];
      angles.forEach((a) => {
        const ex = hub.x + Math.cos(a) * 900;
        const ey = hub.y + Math.sin(a) * 900;
        const mx = (hub.x + ex) * 0.5 + rng.range(-80, 80);
        const my = (hub.y + ey) * 0.5 + rng.range(-80, 80);
        roads.push(sampleCubic(hub, { x: mx, y: my }, { x: mx, y: my }, { x: ex, y: ey }, 40));
      });
    } else if (roadType === 'diagonal') {
      const flip = rng.chance(0.5);
      roads.push(
        sampleCubic(
          { x: -30, y: flip ? H * 0.82 : H * 0.18 },
          { x: hub.x - 160, y: hub.y + rng.range(-80, 80) },
          { x: hub.x + 160, y: hub.y + rng.range(-80, 80) },
          { x: W + 30, y: flip ? H * 0.18 : H * 0.82 },
          56
        ),
        sampleCubic(
          hub,
          { x: hub.x + rng.range(-90, 90), y: hub.y + (flip ? 140 : -140) },
          { x: hub.x + rng.range(-120, 120), y: flip ? H * 0.85 : H * 0.15 },
          { x: hub.x + rng.range(-180, 180), y: flip ? H + 30 : -30 },
          32
        )
      );
    } else {
      roads.push(
        sampleCubic(
          { x: -30, y: H * rng.range(0.32, 0.68) },
          { x: hub.x * 0.6, y: hub.y + rng.range(-70, 70) },
          { x: hub.x + (W - hub.x) * 0.4, y: hub.y + rng.range(-70, 70) },
          { x: W + 30, y: H * rng.range(0.32, 0.68) },
          56
        ),
        sampleCubic(
          { x: W * rng.range(0.3, 0.7), y: -30 },
          { x: hub.x + rng.range(-70, 70), y: hub.y * 0.6 },
          { x: hub.x + rng.range(-70, 70), y: hub.y + (H - hub.y) * 0.4 },
          { x: W * rng.range(0.3, 0.7), y: H + 30 },
          56
        )
      );
    }

    // 2. Randomized brook side (left, right, top, or bottom!)
    let brook = null;
    if (hasBrook) {
      const bSide = rng.pick(['left', 'right', 'top', 'bottom']);
      if (bSide === 'left' || bSide === 'right') {
        const bx = bSide === 'left' ? W * rng.range(0.16, 0.28) : W * rng.range(0.72, 0.84);
        brook = sampleCubic(
          { x: bx + rng.range(-40, 40), y: -30 },
          { x: bx + rng.range(-70, 70), y: H * 0.35 },
          { x: bx + rng.range(-70, 70), y: H * 0.68 },
          { x: bx + rng.range(-40, 40), y: H + 30 },
          48
        );
      } else {
        const by = bSide === 'top' ? H * rng.range(0.16, 0.26) : H * rng.range(0.74, 0.84);
        brook = sampleCubic(
          { x: -30, y: by + rng.range(-35, 35) },
          { x: W * 0.35, y: by + rng.range(-60, 60) },
          { x: W * 0.68, y: by + rng.range(-60, 60) },
          { x: W + 30, y: by + rng.range(-35, 35) },
          48
        );
      }
    }

    function minRoadDist(x, y) {
      return Math.min(...roads.map((r) => distToPolyline(x, y, r)));
    }
    function minBrookDist(x, y) {
      return brook ? distToPolyline(x, y, brook) : Infinity;
    }

    // 3. Place cottages alongside roads with strict clearance
    const houses = [];
    const candidateRoadPts = roads.flatMap((r) => r.slice(4, -4));

    for (let attempt = 0; attempt < targetHouses * 40 && houses.length < targetHouses; attempt++) {
      const idx = rng.int(0, candidateRoadPts.length - 2);
      const rp = candidateRoadPts[idx];
      const next = candidateRoadPts[idx + 1] || rp;
      const tangent = Math.atan2(next.y - rp.y, next.x - rp.x);
      const side = rng.chance(0.5) ? 1 : -1;
      const offset = rng.range(54, 96);
      const hx = rp.x + Math.cos(tangent + (side * Math.PI) / 2) * offset;
      const hy = rp.y + Math.sin(tangent + (side * Math.PI) / 2) * offset;

      if (hx < 90 || hx > W - 90 || hy < 90 || hy > H - 90) continue;
      if (Math.hypot(hx - hub.x, hy - hub.y) < 74) continue;
      if (minRoadDist(hx, hy) < 42) continue;
      if (minBrookDist(hx, hy) < 52) continue;

      const hw = rng.range(36, 52);
      const hh = rng.range(24, 34);
      const rad = Math.hypot(hw, hh) * 0.56;
      if (houses.some((o) => Math.hypot(o.x - hx, o.y - hy) < rad + o.rad + 14)) continue;

      houses.push({
        id: 0,
        x: hx, y: hy, w: hw, h: hh, rad,
        angle: tangent + rng.range(-0.1, 0.1),
        role: null,
        roof: rng.pick(COTTAGE_ROOFS),
        chimney: rng.chance(0.7)
      });
    }

    // Shuffle houses before assigning landmark roles so landmarks scatter uniquely every seed!
    const shuffledHouses = rng.shuffle(houses);
    const rolesToAssign = rng.shuffle(LANDMARK_ROLES).slice(0, Math.min(5, shuffledHouses.length));
    rolesToAssign.forEach((role, idx) => {
      const h = shuffledHouses[idx];
      h.id = idx + 1;
      h.role = role;
      h.roof = role.roof;
      h.w = Math.max(h.w, 50);
      h.h = Math.max(h.h, 32);
    });

    // 4. Procedurally placed crop fields in open pockets
    const fields = [];
    if (hasFarms) {
      const cropPalette = ['#c8ab58', '#9ab359', '#d1b562', '#8ca652'];
      for (let attempt = 0; attempt < 90 && fields.length < 4; attempt++) {
        const fw = rng.range(160, 230);
        const fh = rng.range(110, 155);
        const fx = rng.range(70, W - fw - 70);
        const fy = rng.range(75, H - fh - 75);
        const fcx = fx + fw / 2;
        const fcy = fy + fh / 2;
        if (minRoadDist(fcx, fcy) < 92) continue;
        if (minBrookDist(fcx, fcy) < 78) continue;
        if (Math.hypot(fcx - hub.x, fcy - hub.y) < 165) continue;
        if (houses.some((h) => h.x > fx - 34 && h.x < fx + fw + 34 && h.y > fy - 34 && h.y < fy + fh + 34)) continue;
        if (fields.some((o) => fx < o.x + o.w + 26 && fx + fw + 26 > o.x && fy < o.y + o.h + 26 && fy + fh + 26 > o.y)) continue;
        fields.push({ x: fx, y: fy, w: fw, h: fh, color: rng.pick(cropPalette) });
      }
    }

    // 5. Woodland & Orchard trees
    const trees = [];
    const targetTrees = Math.round(35 + treeDensity * 65);
    for (let i = 0; i < targetTrees * 8 && trees.length < targetTrees; i++) {
      const tx = rng.range(24, W - 24);
      const ty = rng.range(24, H - 24);
      if (minRoadDist(tx, ty) < 34) continue;
      if (minBrookDist(tx, ty) < 32) continue;
      if (Math.hypot(tx - hub.x, ty - hub.y) < 62) continue;
      if (houses.some((h) => Math.hypot(h.x - tx, h.y - ty) < h.rad + 24)) continue;
      if (fields.some((f) => tx > f.x - 16 && tx < f.x + f.w + 16 && ty > f.y - 16 && ty < f.y + f.h + 16)) continue;
      if (trees.some((o) => Math.hypot(o.x - tx, o.y - ty) < 28)) continue;

      const isOrchard = hasFarms && rng.chance(0.24);
      trees.push({
        x: tx, y: ty,
        r: isOrchard ? rng.range(16, 22) : rng.range(20, 34),
        variant: isOrchard ? 'orchard' : rng.pick(['oak', 'oak', 'pine', 'autumn'])
      });
    }

    const title = `${rng.pick(VILLAGE_PREFIX)}${rng.pick(VILLAGE_SUFFIX)}`;
    const population = houses.length * rng.int(4, 6);
    lastData = { title, population, hub, roads, brook, houses, fields, trees, opts };

    renderVillage(lastData);
    updateDMNotes(lastData);
  }

  function renderVillage(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const { title, population, hub, roads, brook, houses, fields, trees, opts } = data;
    const rng = E.createRng(opts.seed + '-village-render');

    ctx.fillStyle = E.createGrassPattern(ctx, rng, [88, 126, 66]);
    ctx.fillRect(0, 0, W, H);

    fields.forEach((f) => {
      ctx.save();
      ctx.fillStyle = f.color;
      E.roundRectPath(ctx, f.x, f.y, f.w, f.h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 62, 22, 0.28)';
      ctx.lineWidth = 2;
      for (let fy = f.y + 10; fy < f.y + f.h - 6; fy += 9) {
        ctx.beginPath();
        ctx.moveTo(f.x + 8, fy);
        ctx.lineTo(f.x + f.w - 8, fy);
        ctx.stroke();
      }
      ctx.strokeStyle = '#5c3f24';
      ctx.lineWidth = 3;
      E.roundRectPath(ctx, f.x, f.y, f.w, f.h, 8);
      ctx.stroke();
      ctx.restore();
    });

    if (brook) {
      const strokeStream = (w, c) => {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        E.tracePolygon(ctx, brook, false);
        ctx.stroke();
      };
      strokeStream(44, '#9b8d69');
      strokeStream(32, '#4ea0b5');
      strokeStream(18, '#2b6f8c');
    }

    roads.forEach((pts, idx) => {
      const w = idx === 0 ? 28 : 22;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#7c6a4e';
      ctx.lineWidth = w + 5;
      E.tracePolygon(ctx, pts, false);
      ctx.stroke();
      ctx.strokeStyle = '#c9b38c';
      ctx.lineWidth = w;
      E.tracePolygon(ctx, pts, false);
      ctx.stroke();
      ctx.restore();
    });

    ctx.save();
    ctx.fillStyle = '#cbb792';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c6a4e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#2d6d85';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b8f96';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    houses.forEach((h) => {
      E.drawPitchedRoof(ctx, h.x, h.y, h.w, h.h, h.angle, {
        highlight: h.roof.highlight, shaded: h.roof.shaded, ridge: h.roof.ridge, chimney: h.chimney
      });
    });

    trees.forEach((t) => E.drawPainterlyTree(ctx, rng, t.x, t.y, t.r, t.variant));

    E.drawVTTGrid(ctx, W, H, 48, opts.gridMode);
    E.drawVignette(ctx, W, H, 0.32);

    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 18);
      E.drawTitleCartouche(ctx, 18, 16, title, `乡野村庄 · 约 ${population} 人 · ${houses.length} 栋农舍`, placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, 144, '60 尺', '聚落比例尺', placer);

      placer.placeBadge(ctx, '中央水井广场', hub.x, hub.y - 36, { fontSize: 12 });
      houses
        .filter((h) => h.role)
        .sort((a, b) => a.id - b.id)
        .forEach((h) => {
          placer.placeBadge(ctx, `${h.id} ${h.role.name}`, h.x, h.y - h.rad - 14, {
            fontSize: 12,
            leader: true
          });
        });
    }
  }

  function updateDMNotes(data) {
    const notes = data.houses
      .filter((h) => h.role)
      .sort((a, b) => a.id - b.id)
      .map((h) => ({ num: h.id, title: h.role.name, desc: h.role.desc }));
    notes.unshift({
      num: '村',
      title: `${data.title}（人口约 ${data.population} 人）`,
      desc: `共有 ${data.houses.length} 栋木屋与农舍，围绕中央水井广场沿乡道分布。`
    });
    ui.setDMNotes(notes);
  }

  function buildTXT(seed) {
    if (!lastData) return '';
    const lines = [
      `=== ${lastData.title}（村庄 DM 清单）===`,
      `种子：${seed} | 人口：约 ${lastData.population} 人 | 农舍：${lastData.houses.length} 栋`,
      ''
    ];
    lastData.houses
      .filter((h) => h.role)
      .sort((a, b) => a.id - b.id)
      .forEach((h) => lines.push(`[${h.id}] ${h.role.name}：${h.role.desc}`));
    return lines.join('\n');
  }

  const ui = window.VTTUI.initWorkbench({
    activeId: 'village',
    canvas,
    onGenerate: generateVillage,
    renderAt: (scale) => {
      renderScale = scale;
      if (lastData) renderVillage(lastData);
    },
    exportScale: 2,
    exportName: (seed) => `village-${seed}.png`,
    exportHint: '导出 2880 × 1920 高清 PNG',
    onExportTXT: (seed) => E.exportTextFile(buildTXT(seed), `village-${seed}-dm.txt`)
  });
})();
