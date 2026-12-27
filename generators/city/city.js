/**
 * City Generator v3 — street-fronted medieval town.
 *
 * Pipeline: wall -> gates -> plaza / citadel / temple -> street network
 * (avenues, ring roads, lanes) -> occupancy grid -> row houses along streets
 * -> back rows & infill -> suburbs, farmland and woods outside the wall.
 * Rivers cross the city under stone bridges; coasts get a harbour.
 */
(function () {
  'use strict';

  const E = window.VTTEngine;
  const canvas = document.getElementById('mapCanvas');
  let ctx = canvas.getContext('2d');
  const W = 1440;
  const H = 960;

  // Occupancy grid (3px cells) used to keep houses, roads, water and fields apart.
  const OCC = 3;
  const OW = Math.ceil(W / OCC);
  const OH = Math.ceil(H / OCC);
  const FREE = 0;
  const BUILDING = 1;
  const WATER = 2;
  const ROAD = 3;
  const FIELD = 4;
  const TREE = 5;
  const RESERVED = 6;

  let renderScale = E.displayScale();
  let lastData = null;

  const CITY_PREFIX = ['白石', '金穗', '银港', '霜冠', '狮心', '铁砧', '鸦岭', '琥珀', '圣盾', '狼堡', '黑水', '高塔', '红橡', '龙港'];
  const CITY_SUFFIX = ['城', '堡', '港', '镇', '要塞', '自由市'];

  const ROOF_PALETTES = [
    { highlight: '#c36449', shaded: '#883e2a', ridge: '#4a1f13' }, // terracotta
    { highlight: '#b0563f', shaded: '#7a3423', ridge: '#40180e' }, // deep clay
    { highlight: '#a9674a', shaded: '#74422c', ridge: '#3d2014' }, // weathered clay
    { highlight: '#c79752', shaded: '#8f6730', ridge: '#4c3516' }, // ochre tile
    { highlight: '#6d8299', shaded: '#485a6e', ridge: '#25303d' }, // slate
    { highlight: '#7c8794', shaded: '#535d68', ridge: '#2a3038' } // grey slate
  ];
  const THATCH = { highlight: '#c2a866', shaded: '#8e7840', ridge: '#5a4a24' };
  const SLATE_ROYAL = { highlight: '#4c6582', shaded: '#2f4259', ridge: '#18222e' };

  const DISTRICT_NAMES = [
    { name: '工匠行会区', desc: '铁匠铺、皮革坊与炼金工坊林立，矮人与人族匠人昼夜敲打锻炉。' },
    { name: '旧城街区', desc: '红瓦半木屋密布的安静街巷，本地市民与橡木桶旅馆聚集于此。' },
    { name: '商会货栈区', desc: '篷车穿梭于宽敞货栈之间，商人工会账房与佣兵护卫驻扎于此。' },
    { name: '贵族庄园区', desc: '石墙庭院与修剪齐整的私人花园，王室贵族与富商在此聚居。' },
    { name: '暗巷旧区', desc: '低矮木屋挤在曲折石巷里，盗贼公会的眼线遍布酒馆与街角。' },
    { name: '法师学院区', desc: '奥术尖塔、羊皮抄经室与星象台相邻，学者与法师常在此议事。' }
  ];

  const CROP_COLORS = ['#c9ab5a', '#a9b55c', '#8fa752', '#b89a62', '#d2bb6c', '#9caf5e'];

  /* ---------------- geometry helpers ---------------- */
  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy || 1;
    const t = E.clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi) inside = !inside;
    }
    return inside;
  }

  function lerp(a, b, k) {
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  // Polyline -> evenly spaced samples with unit tangents.
  function resample(pts, step) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-6) continue;
      const tx = (b.x - a.x) / len;
      const ty = (b.y - a.y) / len;
      const n = Math.max(1, Math.ceil(len / step));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx, ty });
      }
    }
    const last = pts[pts.length - 1];
    const prev = out[out.length - 1] || { tx: 1, ty: 0 };
    out.push({ x: last.x, y: last.y, tx: prev.tx, ty: prev.ty });
    return out;
  }

  // Gently curved street between two points.
  function bend(a, b, rng, amount) {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const j = rng.range(-amount, amount) * len;
    const mid = { x: (a.x + b.x) / 2 + nx * j, y: (a.y + b.y) / 2 + ny * j };
    return E.smoothPolygon([{ x: a.x, y: a.y }, mid, { x: b.x, y: b.y }], 2, false);
  }

  function rectCorners(cx, cy, w, d, ang) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const hw = w / 2;
    const hd = d / 2;
    return [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd]
    ].map(([u, v]) => ({ x: cx + u * c - v * s, y: cy + u * s + v * c }));
  }

  function createOcc() {
    const g = new Uint8Array(OW * OH);
    const occ = {
      g,
      get(x, y) {
        const i = Math.floor(x / OCC);
        const j = Math.floor(y / OCC);
        if (i < 0 || j < 0 || i >= OW || j >= OH) return RESERVED;
        return g[j * OW + i];
      },
      disc(x, y, r, v) {
        const i0 = Math.max(0, Math.floor((x - r) / OCC));
        const i1 = Math.min(OW - 1, Math.floor((x + r) / OCC));
        const j0 = Math.max(0, Math.floor((y - r) / OCC));
        const j1 = Math.min(OH - 1, Math.floor((y + r) / OCC));
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            const px = (i + 0.5) * OCC - x;
            const py = (j + 0.5) * OCC - y;
            if (px * px + py * py <= r * r && g[j * OW + i] === FREE) g[j * OW + i] = v;
          }
        }
      },
      rectFree(cx, cy, w, d, ang, pad = 0) {
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const hw = w / 2 + pad;
        const hd = d / 2 + pad;
        for (let u = -hw; u <= hw + 0.01; u += 2.5) {
          for (let v = -hd; v <= hd + 0.01; v += 2.5) {
            if (occ.get(cx + u * c - v * s, cy + u * s + v * c) !== FREE) return false;
          }
        }
        return true;
      },
      rect(cx, cy, w, d, ang, v) {
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const hw = w / 2;
        const hd = d / 2;
        for (let u = -hw; u <= hw + 0.01; u += 1.5) {
          for (let t = -hd; t <= hd + 0.01; t += 1.5) {
            const i = Math.floor((cx + u * c - t * s) / OCC);
            const j = Math.floor((cy + u * s + t * c) / OCC);
            if (i >= 0 && j >= 0 && i < OW && j < OH) g[j * OW + i] = v;
          }
        }
      }
    };
    return occ;
  }

  /* ---------------- generation ---------------- */
  function generateCity(opts) {
    const rng = E.createRng(opts.seed);
    const noise = E.createNoise2D(rng);
    const waterType = document.getElementById('waterType').value;
    const sizeMode = document.getElementById('citySize').value;
    const hasWalls = document.getElementById('toggleWalls').checked;
    const hasCitadel = document.getElementById('toggleCitadel').checked;

    const R = sizeMode === 'small' ? 225 : sizeMode === 'large' ? 335 : 280;
    let cx = W * rng.range(0.44, 0.56);
    let cy = H * rng.range(0.44, 0.56);

    // --- water ---
    const coastSide = rng.pick(['east', 'west', 'south', 'north']);
    if (waterType === 'coast') {
      if (coastSide === 'east') cx = W * 0.42;
      else if (coastSide === 'west') cx = W * 0.58;
      else if (coastSide === 'south') cy = H * 0.42;
      else cy = H * 0.58;
    }
    const phase = rng.range(0, Math.PI * 2);
    const coastCoord = (t) => {
      if (coastSide === 'east') return W * 0.74 + Math.sin(t * 0.0065 + phase) * 46 + Math.cos(t * 0.013) * 20;
      if (coastSide === 'west') return W * 0.26 + Math.sin(t * 0.0065 + phase) * 46 + Math.cos(t * 0.013) * 20;
      if (coastSide === 'south') return H * 0.76 + Math.sin(t * 0.0055 + phase) * 40 + Math.cos(t * 0.011) * 16;
      return H * 0.24 + Math.sin(t * 0.0055 + phase) * 40 + Math.cos(t * 0.011) * 16;
    };

    let riverPts = [];
    let riverHalf = 0;
    if (waterType === 'river') {
      riverHalf = rng.range(24, 34);
      const ang = rng.range(0, Math.PI);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const off = rng.range(-R * 0.3, R * 0.3);
      const ox = cx - dy * off;
      const oy = cy + dx * off;
      const raw = [];
      for (let i = -9; i <= 9; i++) {
        const t = i * 110;
        const wob = Math.sin(i * 0.7 + phase) * 50 + rng.range(-16, 16);
        raw.push({ x: ox + dx * t - dy * wob, y: oy + dy * t + dx * wob });
      }
      riverPts = E.smoothPolygon(raw, 3, false);
    }

    function isWater(x, y, margin = 0) {
      if (waterType === 'coast') {
        if (coastSide === 'east') return x > coastCoord(y) - margin;
        if (coastSide === 'west') return x < coastCoord(y) + margin;
        if (coastSide === 'south') return y > coastCoord(x) - margin;
        return y < coastCoord(x) + margin;
      }
      if (waterType === 'river') {
        for (let i = 0; i < riverPts.length - 1; i++) {
          const a = riverPts[i];
          const b = riverPts[i + 1];
          if (distToSegment(x, y, a.x, a.y, b.x, b.y) < riverHalf + margin) return true;
        }
      }
      return false;
    }

    // --- wall (rivers are crossed by the wall; coasts push it back) ---
    const sides = rng.int(10, 14);
    const rot = rng.range(0, Math.PI * 2);
    const wallPoly = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2 + rng.range(-0.1, 0.1);
      let r = R * rng.range(0.86, 1.1);
      let wx = cx + Math.cos(a) * r * 1.12;
      let wy = cy + Math.sin(a) * r * 0.9;
      if (waterType === 'coast') {
        for (let k = 0; k < 26 && isWater(wx, wy, 30); k++) {
          r *= 0.92;
          wx = cx + Math.cos(a) * r * 1.12;
          wy = cy + Math.sin(a) * r * 0.9;
        }
      }
      wallPoly.push({ x: E.clamp(wx, 70, W - 70), y: E.clamp(wy, 70, H - 70) });
    }

    // --- gates (landward only) ---
    const gateTarget = sizeMode === 'small' ? 3 : sizeMode === 'large' ? 5 : 4;
    const gOff = rng.int(0, sides - 1);
    const gates = [];
    const usedEdges = new Set();
    function tryGate(idx) {
      if (usedEdges.has(idx)) return;
      const p0 = wallPoly[idx];
      const p1 = wallPoly[(idx + 1) % sides];
      const g = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
      const len = Math.hypot(g.x - cx, g.y - cy) || 1;
      const dir = { x: (g.x - cx) / len, y: (g.y - cy) / len };
      if (isWater(g.x, g.y, 16)) return;
      if (waterType === 'coast' && isWater(g.x + dir.x * 130, g.y + dir.y * 130, 0)) return;
      usedEdges.add(idx);
      gates.push({ x: g.x, y: g.y, dir, wallAng: Math.atan2(p1.y - p0.y, p1.x - p0.x) });
    }
    for (let i = 0; i < gateTarget; i++) tryGate((gOff + Math.round((i * sides) / gateTarget)) % sides);
    for (let i = 0; i < sides && gates.length < 2; i++) tryGate(i);

    // --- plaza on dry land near the centre ---
    let plaza = { x: cx, y: cy, r: sizeMode === 'large' ? 52 : 44 };
    for (let attempt = 0; attempt < 60; attempt++) {
      const spread = R * (0.15 + attempt * 0.008);
      const px = cx + rng.range(-spread, spread);
      const py = cy + rng.range(-spread, spread);
      if (pointInPolygon(px, py, wallPoly) && !isWater(px, py, plaza.r + 26)) {
        plaza = { x: px, y: py, r: plaza.r };
        break;
      }
    }

    const occ = createOcc();
    if (waterType === 'river') {
      resample(riverPts, 4).forEach((p) => occ.disc(p.x, p.y, riverHalf + 5, WATER));
    } else if (waterType === 'coast') {
      for (let j = 0; j < OH; j++) {
        for (let i = 0; i < OW; i++) {
          if (isWater((i + 0.5) * OCC, (j + 0.5) * OCC, 6)) occ.g[j * OW + i] = WATER;
        }
      }
    }
    const wallSamples = resample(wallPoly.concat([wallPoly[0]]), 3);
    wallSamples.forEach((p) => occ.disc(p.x, p.y, hasWalls ? 11 : 5, RESERVED));
    occ.disc(plaza.x, plaza.y, plaza.r + 5, RESERVED);

    // --- citadel: away from avenues, plaza and water ---
    const avenueClear = (x, y, pad) => gates.every((g) => distToSegment(x, y, plaza.x, plaza.y, g.x, g.y) > pad);
    let citadel = null;
    if (hasCitadel) {
      const start = rng.range(0, Math.PI * 2);
      for (let i = 0; i < 48 && !citadel; i++) {
        const a = start + i * ((Math.PI * 2) / 48);
        const d = R * (i < 24 ? 0.55 : 0.42);
        const kx = plaza.x + Math.cos(a) * d * 1.1;
        const ky = plaza.y + Math.sin(a) * d * 0.9;
        const w = sizeMode === 'small' ? 84 : 100;
        const h = sizeMode === 'small' ? 66 : 78;
        const ang = rng.range(-0.3, 0.3);
        const corners = rectCorners(kx, ky, w + 26, h + 26, ang);
        if (!corners.every((p) => pointInPolygon(p.x, p.y, wallPoly))) continue;
        if (!avenueClear(kx, ky, Math.max(w, h) * 0.62 + 10)) continue;
        if (!occ.rectFree(kx, ky, w + 16, h + 16, ang)) continue;
        citadel = { x: kx, y: ky, w, h, ang };
        occ.rect(kx, ky, w + 16, h + 16, ang, RESERVED);
      }
    }

    // --- temple facing the plaza, between avenues ---
    let temple = null;
    {
      const gateAngles = gates.map((g) => Math.atan2(g.y - plaza.y, g.x - plaza.x));
      let best = null;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const minGap = gateAngles.reduce((m, ga) => {
          const d = Math.abs(((a - ga + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          return Math.min(m, d);
        }, Math.PI);
        const d = plaza.r + 36;
        const tx = plaza.x + Math.cos(a) * d;
        const ty = plaza.y + Math.sin(a) * d;
        if (!occ.rectFree(tx, ty, 62, 42, a)) continue;
        if (!pointInPolygon(tx, ty, wallPoly)) continue;
        const score = minGap + rng.range(0, 0.25);
        if (!best || score > best.score) best = { x: tx, y: ty, ang: a, score };
      }
      if (best) {
        temple = { x: best.x, y: best.y, ang: best.ang, w: 56, h: 22 };
        occ.rect(best.x, best.y, 64, 46, best.ang, RESERVED);
      }
    }

    // --- street network ---
    const streets = [];
    gates.forEach((g) => {
      streets.push({ kind: 'avenue', halfW: 8.5, pts: bend(plaza, g, rng, 0.07) });
      const j1 = rng.range(-70, 70);
      const mid = { x: g.x + g.dir.x * 260 - g.dir.y * j1, y: g.y + g.dir.y * 260 + g.dir.x * j1 };
      const far = { x: g.x + g.dir.x * 950, y: g.y + g.dir.y * 950 };
      streets.push({ kind: 'road', halfW: 7.5, pts: E.smoothPolygon([{ x: g.x, y: g.y }, mid, far], 2, false) });
    });

    const ringKs = sizeMode === 'small' ? [0.6] : [0.42, 0.74];
    ringKs.forEach((k) => {
      const ring = wallPoly.map((p) => lerp(plaza, p, k));
      const sm = E.smoothPolygon(ring, 2, true);
      sm.push(sm[0]);
      streets.push({ kind: 'ring', halfW: 6, pts: sm });
    });

    const lanePairs = sizeMode === 'small' ? [[0.22, 0.6], [0.6, 0.96]] : [[0.18, 0.42], [0.42, 0.74], [0.74, 0.97]];
    const laneCount = sizeMode === 'small' ? 7 : sizeMode === 'large' ? 18 : 12;
    for (let i = 0; i < laneCount * 2 && streets.filter((s) => s.kind === 'lane').length < laneCount; i++) {
      const [ka, kb] = lanePairs[i % lanePairs.length];
      const ei = rng.int(0, sides - 1);
      const t = rng.range(0.15, 0.85);
      const p0 = wallPoly[ei];
      const p1 = wallPoly[(ei + 1) % sides];
      const P = { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t };
      const pts = bend(lerp(plaza, P, ka), lerp(plaza, P, kb), rng, 0.12);
      if (waterType !== 'inland' && pts.some((p) => isWater(p.x, p.y, 4))) continue;
      if (temple && pts.some((p) => Math.hypot(p.x - temple.x, p.y - temple.y) < 34)) continue;
      streets.push({ kind: 'lane', halfW: 4.5, pts });
    }
    if (citadel) streets.push({ kind: 'lane', halfW: 5, pts: bend(plaza, citadel, rng, 0.06) });

    streets.forEach((s) => {
      s.samples = resample(s.pts, 3);
    });

    // Bridges where avenues / rings / roads cross the river.
    const bridges = [];
    streets.forEach((s) => {
      s.samples.forEach((p) => occ.disc(p.x, p.y, s.halfW + 1.5, ROAD));
      if (waterType !== 'river' || s.kind === 'lane') return;
      let runStart = -1;
      s.samples.forEach((p, i) => {
        const wet = isWater(p.x, p.y, 3);
        if (wet && runStart < 0) runStart = i;
        if ((!wet || i === s.samples.length - 1) && runStart >= 0) {
          const a = Math.max(0, runStart - 3);
          const b = Math.min(s.samples.length - 1, i + 3);
          if (b - a > 4) bridges.push({ pts: s.samples.slice(a, b + 1), halfW: s.halfW });
          runStart = -1;
        }
      });
    });

    // --- buildings ---
    const buildings = [];
    function pickPalette(x, y, zone) {
      if (zone === 'outer') return rng.chance(0.65) ? THATCH : ROOF_PALETTES[rng.int(0, 2)];
      if (rng.chance(0.18)) return rng.pick(ROOF_PALETTES);
      const t = E.smoothstep(0.32, 0.68, noise.fbm(x * 0.004 + 3, y * 0.004 + 7, 2));
      return ROOF_PALETTES[Math.min(ROOF_PALETTES.length - 1, Math.floor(t * ROOF_PALETTES.length))];
    }

    function tryPlace(bx, by, w, d, ang, zone) {
      const corners = rectCorners(bx, by, w, d, ang);
      if (corners.some((p) => p.x < 6 || p.y < 6 || p.x > W - 6 || p.y > H - 6)) return false;
      if (zone === 'inner' && !corners.every((p) => pointInPolygon(p.x, p.y, wallPoly))) return false;
      if (zone === 'outer' && corners.some((p) => pointInPolygon(p.x, p.y, wallPoly))) return false;
      if (!occ.rectFree(bx, by, w, d, ang, 0.8)) return false;
      occ.rect(bx, by, w, d, ang, BUILDING);
      buildings.push({ x: bx, y: by, w, h: d, ang, zone, palette: pickPalette(bx, by, zone), chimney: rng.chance(0.4) });
      return true;
    }

    function frontage(street, zone, rowOffset, densityFn, sizeBoost) {
      const S = street.samples;
      for (const side of [-1, 1]) {
        let i = 0;
        while (i < S.length - 1) {
          const w = rng.range(12, 22) * sizeBoost;
          const d = rng.range(14, 22) * sizeBoost;
          const q = S[Math.min(S.length - 1, i + Math.round(w / 6))];
          if (!rng.chance(densityFn(q))) {
            i += Math.round((w + 4) / 3);
            continue;
          }
          const off = street.halfW + 4 + rowOffset + d / 2;
          const bx = q.x - q.ty * side * off;
          const by = q.y + q.tx * side * off;
          if (tryPlace(bx, by, w, d, Math.atan2(q.ty, q.tx), zone)) i += Math.round((w + rng.range(0.6, 2.4)) / 3);
          else i += 2;
        }
      }
    }

    const innerStreets = streets.filter((s) => s.kind !== 'road');
    const always = () => 0.97;
    innerStreets.filter((s) => s.kind === 'avenue').forEach((s) => frontage(s, 'inner', 0, always, 1.15));
    innerStreets.filter((s) => s.kind === 'ring').forEach((s) => frontage(s, 'inner', 0, () => 0.95, 1));
    innerStreets.filter((s) => s.kind === 'lane').forEach((s) => frontage(s, 'inner', 0, () => 0.9, 0.95));
    innerStreets
      .filter((s) => s.kind !== 'lane')
      .forEach((s) => frontage(s, 'inner', 25, () => 0.8, 0.9));
    innerStreets
      .filter((s) => s.kind !== 'lane')
      .forEach((s) => frontage(s, 'inner', 49, () => 0.55, 0.85));

    // Courtyard infill: small sheds aligned radially.
    for (let a = 0; a < 3200; a++) {
      const px = rng.range(plaza.x - R * 1.25, plaza.x + R * 1.25);
      const py = rng.range(plaza.y - R * 1.05, plaza.y + R * 1.05);
      if (!pointInPolygon(px, py, wallPoly)) continue;
      const ang = Math.atan2(py - plaza.y, px - plaza.x) + (rng.chance(0.5) ? Math.PI / 2 : 0);
      tryPlace(px, py, rng.range(10, 17), rng.range(10, 15), ang, 'inner');
    }

    // Suburbs thinning out along the roads beyond each gate.
    streets
      .filter((s) => s.kind === 'road')
      .forEach((s) => {
        const g = s.samples[0];
        frontage(s, 'outer', 0, (q) => 0.95 * Math.exp(-Math.hypot(q.x - g.x, q.y - g.y) / 170), 0.95);
      });

    // --- farmland patchwork beyond the suburbs ---
    const fields = [];
    const outerRoads = streets.filter((s) => s.kind === 'road');
    for (let a = 0; a < 1100 && outerRoads.length && fields.length < 48; a++) {
      const s = rng.pick(outerRoads);
      const S = s.samples;
      if (S.length < 30) continue;
      const p = S[rng.int(18, S.length - 1)];
      const side = rng.chance(0.5) ? 1 : -1;
      const w = rng.range(55, 120);
      const d = rng.range(30, 70);
      const off = s.halfW + 5 + rng.range(0, 170) + d / 2;
      const fx = p.x - p.ty * side * off;
      const fy = p.y + p.tx * side * off;
      const ang = Math.atan2(p.ty, p.tx) + rng.range(-0.08, 0.08);
      const corners = rectCorners(fx, fy, w, d, ang);
      if (corners.some((c) => pointInPolygon(c.x, c.y, wallPoly))) continue;
      if (!occ.rectFree(fx, fy, w, d, ang, 2)) continue;
      occ.rect(fx, fy, w, d, ang, FIELD);
      fields.push({ x: fx, y: fy, w, d, ang, color: rng.pick(CROP_COLORS), stripes: rng.chance(0.75) });
    }

    // --- woods outside, a few garden trees inside ---
    const trees = [];
    for (let a = 0; a < 4000 && trees.length < 190; a++) {
      const tx = rng.range(10, W - 10);
      const ty = rng.range(10, H - 10);
      if (occ.get(tx, ty) !== FREE) continue;
      const inside = pointInPolygon(tx, ty, wallPoly);
      let r;
      if (inside) {
        if (!rng.chance(0.05)) continue;
        r = rng.range(6, 10);
      } else {
        const wood = noise.fbm(tx * 0.0045 + 11, ty * 0.0045 + 5, 3);
        if (wood < 0.52 && !rng.chance(0.05)) continue;
        r = rng.range(11, 20);
      }
      if (!occ.rectFree(tx, ty, r * 1.3, r * 1.3, 0)) continue;
      occ.disc(tx, ty, r * 0.8, TREE);
      trees.push({ x: tx, y: ty, r, variant: rng.pick(['oak', 'oak', 'pine']) });
    }

    // --- landmarks & district labels ---
    const districts = [
      { name: '中央集市广场', x: plaza.x, y: plaza.y, desc: '石砌喷泉与商贩摊位环绕，告示牌上贴着最新悬赏委托。' }
    ];
    if (temple) {
      districts.push({ name: '圣光大教堂', x: temple.x, y: temple.y, desc: '彩绘玻璃穹顶的石砌大教堂，钟声每日三次回荡全城，牧师提供治疗与祝福。' });
    }
    if (citadel) {
      districts.push({ name: '领主城堡', x: citadel.x, y: citadel.y, desc: '高墙与箭塔环绕的石砌主堡，驻守城卫骑士团与领主议事厅。' });
    }
    const innerB = buildings.filter((b) => b.zone === 'inner' && Math.hypot(b.x - plaza.x, b.y - plaza.y) > R * 0.32);
    const names = rng.shuffle(DISTRICT_NAMES);
    const sRot = rng.range(0, Math.PI * 2);
    let ni = 0;
    for (let k = 0; k < 4; k++) {
      const a0 = sRot + (k * Math.PI) / 2;
      const group = innerB.filter((b) => {
        const a = (((Math.atan2(b.y - plaza.y, b.x - plaza.x) - a0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return a < Math.PI / 2;
      });
      if (group.length < 10) continue;
      const gx = group.reduce((s, b) => s + b.x, 0) / group.length;
      const gy = group.reduce((s, b) => s + b.y, 0) / group.length;
      if (citadel && Math.hypot(gx - citadel.x, gy - citadel.y) < 110) continue;
      districts.push({ name: names[ni].name, desc: names[ni].desc, x: gx, y: gy });
      ni++;
    }

    let piers = [];
    if (waterType === 'coast') {
      const along = coastSide === 'east' || coastSide === 'west' ? cy : cx;
      piers = [-90, 0, 90].map((o) => along + o + rng.range(-20, 20));
      const t = along;
      const dock =
        coastSide === 'east'
          ? { x: coastCoord(t) - 50, y: t }
          : coastSide === 'west'
          ? { x: coastCoord(t) + 50, y: t }
          : coastSide === 'south'
          ? { x: t, y: coastCoord(t) - 50 }
          : { x: t, y: coastCoord(t) + 50 };
      districts.push({ name: '海港码头区', x: dock.x, y: dock.y, desc: '栈桥伸入港湾，商船卸货、水手酒馆与渔市喧闹非凡。' });
    } else if (waterType === 'river' && bridges.length) {
      const b = bridges[0].pts[Math.floor(bridges[0].pts.length / 2)];
      districts.push({ name: '石桥河港', x: b.x, y: b.y, desc: '石拱桥横跨河道，河港停泊着内陆货船，桥头士兵征收通行税。' });
    }
    districts.forEach((d, i) => {
      d.id = i + 1;
    });

    const title = `${rng.pick(CITY_PREFIX)}${rng.pick(CITY_SUFFIX)}`;
    lastData = {
      title,
      waterType,
      coastSide,
      coastCoord,
      riverPts,
      riverHalf,
      hasWalls,
      wallPoly,
      gates,
      plaza,
      citadel,
      temple,
      streets,
      bridges,
      buildings,
      fields,
      trees,
      piers,
      districts,
      opts
    };

    renderCity(lastData);
    updateDMNotes(lastData);
  }

  /* ---------------- rendering ---------------- */
  function drawField(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.ang);
    ctx.fillStyle = f.color;
    ctx.fillRect(-f.w / 2, -f.d / 2, f.w, f.d);
    if (f.stripes) {
      ctx.strokeStyle = 'rgba(70, 52, 20, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let y = -f.d / 2 + 4; y < f.d / 2 - 1; y += 5) {
        ctx.moveTo(-f.w / 2 + 2, y);
        ctx.lineTo(f.w / 2 - 2, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(58, 74, 38, 0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-f.w / 2, -f.d / 2, f.w, f.d);
    ctx.restore();
  }

  function strokePath(pts, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    E.tracePolygon(ctx, pts, false);
    ctx.stroke();
  }

  function drawSea(data) {
    const { coastSide, coastCoord } = data;
    const band = (offset, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      if (coastSide === 'east') {
        ctx.moveTo(W, 0);
        for (let y = 0; y <= H; y += 12) ctx.lineTo(coastCoord(y) + offset, y);
        ctx.lineTo(W, H);
      } else if (coastSide === 'west') {
        ctx.moveTo(0, 0);
        for (let y = 0; y <= H; y += 12) ctx.lineTo(coastCoord(y) - offset, y);
        ctx.lineTo(0, H);
      } else if (coastSide === 'south') {
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 12) ctx.lineTo(x, coastCoord(x) + offset);
        ctx.lineTo(W, H);
      } else {
        ctx.moveTo(0, 0);
        for (let x = 0; x <= W; x += 12) ctx.lineTo(x, coastCoord(x) - offset);
        ctx.lineTo(W, 0);
      }
      ctx.closePath();
      ctx.fill();
    };
    band(-14, '#cdb98b');
    band(-4, '#d9e7e2');
    band(2, '#58a6b6');
    band(28, '#2f7393');
    band(110, '#1d4d70');
  }

  function drawPiers(data) {
    const { coastSide, coastCoord, piers } = data;
    piers.forEach((t) => {
      ctx.save();
      const horizontal = coastSide === 'east' || coastSide === 'west';
      const base = coastCoord(t);
      let x;
      let y;
      let w;
      let h;
      if (horizontal) {
        y = t - 6;
        h = 12;
        w = 66;
        x = coastSide === 'east' ? base - 10 : base - 56;
      } else {
        x = t - 6;
        w = 12;
        h = 66;
        y = coastSide === 'south' ? base - 10 : base - 56;
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(x + 3, y + 4, w, h);
      ctx.fillStyle = '#8b633c';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#3b2614';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    });
  }

  function drawTemple(t) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.ang);
    const slate = { highlight: '#7d8a9b', shaded: '#556273', ridge: '#2b333d' };
    E.drawPitchedRoof(ctx, 0, 0, t.w, t.h, 0, slate);
    E.drawPitchedRoof(ctx, t.w * 0.12, 0, t.h * 0.95, t.w * 0.72, 0, slate);
    // Bell tower at the plaza-facing end
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-t.w / 2 - 10, -8, 16, 16);
    ctx.fillStyle = '#8e939c';
    ctx.fillRect(-t.w / 2 - 13, -9, 16, 16);
    ctx.strokeStyle = '#2b2e35';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-t.w / 2 - 13, -9, 16, 16);
    ctx.fillStyle = '#4c5563';
    ctx.beginPath();
    ctx.moveTo(-t.w / 2 - 13, -9);
    ctx.lineTo(-t.w / 2 - 5, -1);
    ctx.lineTo(-t.w / 2 + 3, -9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCitadel(c, rng) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.ang);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(-c.w / 2 + 6, -c.h / 2 + 7, c.w, c.h);
    ctx.fillStyle = E.createStoneFloorPattern(ctx, rng, { stone: [150, 146, 136], mortar: '#6d685f' });
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    E.drawPitchedRoof(ctx, -c.w * 0.14, -c.h * 0.08, c.w * 0.46, c.h * 0.46, 0, SLATE_ROYAL);
    E.drawPitchedRoof(ctx, c.w * 0.24, c.h * 0.2, c.w * 0.26, c.h * 0.22, 0, ROOF_PALETTES[3]);
    ctx.strokeStyle = '#33363e';
    ctx.lineWidth = 7;
    ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.strokeStyle = '#8f939c';
    ctx.lineWidth = 3;
    ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => {
      const tx = (dx * c.w) / 2;
      const ty = (dy * c.h) / 2;
      ctx.fillStyle = '#5b6069';
      ctx.beginPath();
      ctx.arc(tx, ty, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f2128';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#8f949e';
      ctx.beginPath();
      ctx.arc(tx - 2, ty - 2, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawPlaza(p, rng) {
    const blob = E.createOrganicBlob(p.x, p.y, p.r, p.r * 0.9, rng, 14, 0.12);
    ctx.save();
    ctx.fillStyle = '#d3c7ad';
    E.tracePolygon(ctx, blob, true);
    ctx.fill();
    ctx.strokeStyle = '#857860';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#4ba1b8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8dfcc';
    ctx.lineWidth = 3;
    ctx.stroke();
    const stallColors = ['#b83b32', '#356b96', '#d19b38', '#3c7a4e', '#7a4a8c'];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const d = p.r * rng.range(0.5, 0.7);
      ctx.save();
      ctx.translate(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(-6, -3, 14, 9);
      ctx.fillStyle = stallColors[i % stallColors.length];
      ctx.fillRect(-7, -4.5, 14, 9);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWalls(data) {
    const { wallPoly, gates } = data;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.translate(4, 5);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 13;
    E.tracePolygon(ctx, wallPoly, true);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#30343e';
    ctx.lineWidth = 12;
    E.tracePolygon(ctx, wallPoly, true);
    ctx.stroke();
    ctx.strokeStyle = '#8d919b';
    ctx.lineWidth = 6.5;
    E.tracePolygon(ctx, wallPoly, true);
    ctx.stroke();
    ctx.strokeStyle = '#5d616b';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([3, 4]);
    E.tracePolygon(ctx, wallPoly, true);
    ctx.stroke();
    ctx.setLineDash([]);

    wallPoly.forEach((p) => {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(p.x + 3, p.y + 4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6c707a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22252e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#9aa0ad';
      ctx.beginPath();
      ctx.arc(p.x - 2, p.y - 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });

    gates.forEach((g) => {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.wallAng);
      ctx.fillStyle = '#c4b393';
      ctx.fillRect(-10, -8, 20, 16);
      [-1, 1].forEach((side) => {
        const x = side * 17 - 7;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x + 3, -10 + 4, 14, 20);
        ctx.fillStyle = '#676b75';
        ctx.fillRect(x, -10, 14, 20);
        ctx.strokeStyle = '#1e2028';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, -10, 14, 20);
      });
      ctx.restore();
    });
    ctx.restore();
  }

  function renderCity(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const rng = E.createRng(data.opts.seed + '-city-render');
    const { waterType, wallPoly, plaza, streets, bridges, buildings, fields, trees, districts, opts } = data;

    ctx.fillStyle = E.createGrassPattern(ctx, rng, [86, 120, 66]);
    ctx.fillRect(0, 0, W, H);
    fields.forEach(drawField);

    ctx.save();
    E.tracePolygon(ctx, wallPoly, true);
    ctx.fillStyle = E.createDirtPattern(ctx, rng, [150, 140, 118]);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (waterType === 'river') {
      strokePath(data.riverPts, data.riverHalf * 2 + 20, '#b4a179');
      strokePath(data.riverPts, data.riverHalf * 2 + 4, '#4f97ad');
      strokePath(data.riverPts, data.riverHalf * 2 - 6, '#3a83a0');
      strokePath(data.riverPts, data.riverHalf * 1.05, '#2a6886');
    }

    bridges.forEach((b) => {
      ctx.save();
      ctx.translate(3, 4);
      strokePath(b.pts, b.halfW * 2 + 14, 'rgba(0,0,0,0.35)');
      ctx.restore();
      ctx.lineCap = 'butt';
      strokePath(b.pts, b.halfW * 2 + 14, '#5e5a52');
      strokePath(b.pts, b.halfW * 2 + 9, '#a39d91');
      ctx.lineCap = 'round';
    });

    const roadFill = { avenue: '#d0c1a3', ring: '#c9b99a', lane: '#c3b393', road: '#c6ae86' };
    streets.forEach((s) => strokePath(s.pts, s.halfW * 2 + 3, '#7a6b52'));
    streets.forEach((s) => strokePath(s.pts, s.halfW * 2, roadFill[s.kind]));
    ctx.restore();

    if (waterType === 'coast') {
      drawSea(data);
      drawPiers(data);
    }

    drawPlaza(plaza, rng);

    buildings
      .slice()
      .sort((a, b) => a.y - b.y)
      .forEach((b) => {
        E.drawPitchedRoof(ctx, b.x, b.y, b.w, b.h, b.ang, {
          highlight: b.palette.highlight,
          shaded: b.palette.shaded,
          ridge: b.palette.ridge,
          chimney: b.chimney
        });
      });

    if (data.temple) drawTemple(data.temple);
    if (data.citadel) drawCitadel(data.citadel, rng);
    if (data.hasWalls) drawWalls(data);

    trees.forEach((t) => E.drawPainterlyTree(ctx, rng, t.x, t.y, t.r, t.variant));

    E.drawVTTGrid(ctx, W, H, 48, opts.gridMode);
    E.drawVignette(ctx, W, H, 0.3);

    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 18);
      E.drawTitleCartouche(ctx, 18, 16, data.title, `城镇地图 · ${buildings.length} 栋建筑`, placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, 120, '200 尺', '城镇比例尺', placer);
      districts.forEach((d) => {
        placer.placeBadge(ctx, `${d.id} ${d.name}`, d.x, d.y, { fontSize: 13, leader: true });
      });
    }
  }

  function updateDMNotes(data) {
    ui.setDMNotes(data.districts.map((d) => ({ num: d.id, title: d.name, desc: d.desc })));
  }

  function buildTXT(seed) {
    if (!lastData) return '';
    const lines = [
      `=== ${lastData.title}（城市 DM 清单）===`,
      `种子：${seed} | 建筑数：${lastData.buildings.length} 栋 | 城门：${lastData.gates.length} 座`,
      ''
    ];
    lastData.districts.forEach((d) => lines.push(`[${d.id}] ${d.name}：${d.desc}`));
    return lines.join('\n');
  }

  function renderAt(scale) {
    renderScale = scale;
    if (lastData) renderCity(lastData);
  }

  const ui = window.VTTUI.initWorkbench({
    activeId: 'city',
    canvas,
    onGenerate: generateCity,
    renderAt,
    exportScale: 2,
    exportName: (seed) => `city-${seed}.png`,
    exportHint: '导出 2880 × 1920 高清 PNG',
    onExportTXT: (seed) => E.exportTextFile(buildTXT(seed), `city-${seed}-dm.txt`)
  });
})();
