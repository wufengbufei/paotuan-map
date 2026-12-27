/**
 * Dungeon Generator v2 — Modern Painted VTT Battlemap
 */
(function () {
  'use strict';

  const E = window.VTTEngine;
  const canvas = document.getElementById('mapCanvas');
  let ctx = canvas.getContext('2d');

  const W = 1440;
  const H = 960;
  const CELL = 32; // 1 grid square = 5 ft
  let renderScale = E.displayScale();
  const COLS = Math.floor(W / CELL); // 45
  const ROWS = Math.floor(H / CELL); // 30

  const THEMES = {
    crypt: {
      name: '亡者墓穴',
      rock: [23, 26, 34],
      stone: [88, 92, 102],
      mortar: '#262933',
      wallTop: '#3e4352',
      wallBevel: '#5c6378',
      wallEdge: '#11131a',
      lightRgb: '255, 174, 82',
      carpet: '#7a2828',
      carpetTrim: '#d6b065',
      water: '#244f63'
    },
    underdark: {
      name: '幽暗地域',
      rock: [18, 20, 34],
      stone: [64, 70, 92],
      mortar: '#1c1f30',
      wallTop: '#2e3350',
      wallBevel: '#4e5884',
      wallEdge: '#0b0d18',
      lightRgb: '98, 214, 240',
      carpet: '#472b66',
      carpetTrim: '#98d8f0',
      water: '#1e4a5e'
    },
    magma: {
      name: '熔岩地窟',
      rock: [26, 20, 22],
      stone: [78, 68, 68],
      mortar: '#21191a',
      wallTop: '#453536',
      wallBevel: '#6e504c',
      wallEdge: '#120b0c',
      lightRgb: '255, 118, 52',
      carpet: '#6b221a',
      carpetTrim: '#e89b48',
      water: '#d4481c'
    }
  };

  const ROOM_TYPES = [
    { key: 'guard', name: '卫兵大厅', desc: '石桌与火盆尚留余温，角落散落着锈蚀的长剑与圆盾。' },
    { key: 'pillar', name: '石柱大厅', desc: '双排雕花石柱支撑穹顶，柱影后极易藏匿伏兵。' },
    { key: 'shrine', name: '亵渎圣坛', desc: '织锦长毯尽头立着裂纹祭台，空气中弥漫着淡淡的硫磺与熏香。' },
    { key: 'barracks', name: '营房旧址', desc: '歪斜木床与储物木箱并排陈列，地面留有近期拖拽痕迹。' },
    { key: 'pool', name: '地底蓄水池', desc: '中央积水清冽见底，石阶边缘长满湿滑苔藓。' },
    { key: 'library', name: '奥术典籍室', desc: '倾倒的书架与潮湿羊皮卷散落一地，或许藏有秘法线索。' },
    { key: 'vault', name: '领主宝库', desc: '厚重铁箱静置室内，锁孔周围可见精巧的防盗机关。' },
    { key: 'chamber', name: '哥特拱顶厅', desc: '空旷的石砌厅堂，回声明显，墙面镌刻着古老符文。' }
  ];

  const DUNGEON_PREFIX = ['黑石', '霜狼', '灰烬', '鸦羽', '秘银', '古王', '铁誓', '血月', '龙骨', '深渊', '狮心', '暗影'];
  const DUNGEON_SUFFIX = ['地窖', '陵墓', '地下城', '古堡地牢', '圣殿遗迹', '秘库'];

  let lastData = null;

  function generateDungeon(opts) {
    const rng = E.createRng(opts.seed);
    const themeKey = document.getElementById('themeSelect').value;
    const theme = THEMES[themeKey] || THEMES.crypt;
    const targetRooms = parseInt(document.getElementById('roomCount').value, 10);
    const sizeMode = document.getElementById('roomSize').value;
    const loopRatio = parseInt(document.getElementById('loopRatio').value, 10) / 100;
    const trapCount = parseInt(document.getElementById('trapCount').value, 10);
    const treasureCount = parseInt(document.getElementById('treasureCount').value, 10);
    const useLighting = document.getElementById('toggleLighting').checked;

    const sizeBounds =
      sizeMode === 'small'
        ? { minW: 4, maxW: 7, minH: 4, maxH: 6 }
        : sizeMode === 'large'
        ? { minW: 6, maxW: 11, minH: 5, maxH: 9 }
        : { minW: 5, maxW: 9, minH: 4, maxH: 7 };

    // 0 = solid rock, 1 = room floor, 2 = corridor floor
    const grid = Array.from({ length: ROWS }, () => new Uint8Array(COLS));
    const rooms = [];

    // 1. Place non-overlapping rooms with safe margins
    for (let attempt = 0; attempt < 420 && rooms.length < targetRooms; attempt++) {
      const rw = rng.int(sizeBounds.minW, sizeBounds.maxW);
      const rh = rng.int(sizeBounds.minH, sizeBounds.maxH);
      const rx = rng.int(2, COLS - rw - 3);
      const ry = rng.int(3, ROWS - rh - 3);

      let conflict = false;
      for (const r of rooms) {
        if (rx <= r.x + r.w + 1 && rx + rw + 1 >= r.x && ry <= r.y + r.h + 1 && ry + rh + 1 >= r.y) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      const octagonal = rw >= 7 && rh >= 6 && rng.chance(0.24);
      const room = {
        id: rooms.length + 1,
        x: rx,
        y: ry,
        w: rw,
        h: rh,
        cx: rx + rw / 2,
        cy: ry + rh / 2,
        octagonal,
        round: !octagonal && rw >= 7 && rh >= 7 && rng.chance(0.3),
        type: null,
        hasTreasure: false,
        hasTrap: false,
        braziers: []
      };
      rooms.push(room);

      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          if (room.round) {
            const ex = (x + 0.5 - room.cx) / (rw / 2);
            const ey = (y + 0.5 - room.cy) / (rh / 2);
            if (ex * ex + ey * ey > 1.04) continue;
          }
          if (
            room.octagonal &&
            ((x === rx && y === ry) ||
              (x === rx + rw - 1 && y === ry) ||
              (x === rx && y === ry + rh - 1) ||
              (x === rx + rw - 1 && y === ry + rh - 1))
          ) {
            continue;
          }
          grid[y][x] = 1;
        }
      }
    }

    // Sort rooms left-to-right for natural numbering; first room is Entry
    rooms.sort((a, b) => a.x + a.y * 0.4 - (b.x + b.y * 0.4));
    rooms.forEach((r, idx) => {
      r.id = idx + 1;
      if (idx === 0) {
        r.type = { key: 'entrance', name: '入口阶梯厅', desc: '通往地表的石阶在此汇聚，冷风顺着拱门吹入地城深处。' };
      } else {
        r.type = rng.pick(ROOM_TYPES);
      }
    });

    // Assign treasure rooms (prefer further from entrance)
    const nonEntry = rooms.slice(1);
    const treasureCandidates = rng.shuffle(nonEntry);
    for (let i = 0; i < Math.min(treasureCount, treasureCandidates.length); i++) {
      treasureCandidates[i].hasTreasure = true;
      if (i === 0) {
        treasureCandidates[i].type = ROOM_TYPES.find((t) => t.key === 'vault');
      }
    }

    // 2. Connect rooms via MST + extra loop corridors
    const connected = [0];
    const remaining = rooms.map((_, i) => i).slice(1);
    const edges = [];

    while (remaining.length > 0) {
      let bestDist = Infinity;
      let bestA = 0;
      let bestBIdx = 0;
      for (const a of connected) {
        for (let j = 0; j < remaining.length; j++) {
          const b = remaining[j];
          const d = Math.hypot(rooms[a].cx - rooms[b].cx, rooms[a].cy - rooms[b].cy);
          if (d < bestDist) {
            bestDist = d;
            bestA = a;
            bestBIdx = j;
          }
        }
      }
      const b = remaining.splice(bestBIdx, 1)[0];
      connected.push(b);
      edges.push([bestA, b]);
    }

    // Add loop corridors
    const extraCount = Math.round(rooms.length * loopRatio * 0.6);
    for (let i = 0; i < extraCount; i++) {
      const a = rng.int(0, rooms.length - 1);
      let nearest = -1;
      let bestD = Infinity;
      for (let b = 0; b < rooms.length; b++) {
        if (a === b) continue;
        if (edges.some(([u, v]) => (u === a && v === b) || (u === b && v === a))) continue;
        const d = Math.hypot(rooms[a].cx - rooms[b].cx, rooms[a].cy - rooms[b].cy);
        if (d < bestD) {
          bestD = d;
          nearest = b;
        }
      }
      if (nearest !== -1) edges.push([a, nearest]);
    }

    const corridorCells = [];
    function carveCorridor(x1, y1, x2, y2) {
      let x = Math.floor(x1);
      let y = Math.floor(y1);
      const tx = Math.floor(x2);
      const ty = Math.floor(y2);
      const horizFirst = rng.chance(0.5);
      const stepTo = (nx, ny) => {
        if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && grid[ny][nx] === 0) {
          grid[ny][nx] = 2;
          corridorCells.push({ x: nx, y: ny });
        }
      };
      if (horizFirst) {
        while (x !== tx) {
          x += x < tx ? 1 : -1;
          stepTo(x, y);
        }
        while (y !== ty) {
          y += y < ty ? 1 : -1;
          stepTo(x, y);
        }
      } else {
        while (y !== ty) {
          y += y < ty ? 1 : -1;
          stepTo(x, y);
        }
        while (x !== tx) {
          x += x < tx ? 1 : -1;
          stepTo(x, y);
        }
      }
    }

    edges.forEach(([a, b]) => carveCorridor(rooms[a].cx, rooms[a].cy, rooms[b].cx, rooms[b].cy));

    // 3. Detect doorways (corridor cell adjacent to a room cell with walls on perpendicular sides)
    const doors = [];
    const doorSet = new Set();
    for (const c of corridorCells) {
      const { x, y } = c;
      const n = grid[y - 1]?.[x] || 0;
      const s = grid[y + 1]?.[x] || 0;
      const w = grid[y]?.[x - 1] || 0;
      const e = grid[y]?.[x + 1] || 0;
      const horizDoor = ((n === 1 && s !== 0) || (s === 1 && n !== 0)) && w === 0 && e === 0;
      const vertDoor = ((w === 1 && e !== 0) || (e === 1 && w !== 0)) && n === 0 && s === 0;
      if ((horizDoor || vertDoor) && !doorSet.has(`${x - 1},${y}`) && !doorSet.has(`${x},${y - 1}`)) {
        doorSet.add(`${x},${y}`);
        doors.push({
          x,
          y,
          horizontal: horizDoor,
          secret: rng.chance(0.12)
        });
      }
    }

    // 4. Place traps (in corridors or non-entry rooms)
    const traps = [];
    const trapPool = rng.shuffle(corridorCells.filter((c) => !doorSet.has(`${c.x},${c.y}`)));
    const trapNames = ['落石压板陷阱', '毒箭触发机关', '尖刺陷阱坑', '奥术警戒符文'];
    for (let i = 0; i < Math.min(trapCount, trapPool.length); i++) {
      const cell = trapPool[i];
      if (traps.some((t) => Math.hypot(t.x - cell.x, t.y - cell.y) < 4)) continue;
      traps.push({
        x: cell.x,
        y: cell.y,
        name: rng.pick(trapNames)
      });
    }

    // 5. Place braziers in rooms
    rooms.forEach((r) => {
      if (r.round) {
        r.braziers.push({ x: (r.cx - r.w / 2 + 1.1) * CELL, y: r.cy * CELL });
        r.braziers.push({ x: (r.cx + r.w / 2 - 1.1) * CELL, y: r.cy * CELL });
      } else if (r.w >= 6 && r.h >= 5) {
        r.braziers.push({ x: (r.x + 1.2) * CELL, y: (r.y + 1.2) * CELL });
        r.braziers.push({ x: (r.x + r.w - 1.2) * CELL, y: (r.y + r.h - 1.2) * CELL });
      } else {
        r.braziers.push({ x: (r.x + 1.1) * CELL, y: (r.y + 1.1) * CELL });
      }
    });

    const title = `${rng.pick(DUNGEON_PREFIX)}${rng.pick(DUNGEON_SUFFIX)}`;
    lastData = { title, theme, rooms, grid, doors, traps, useLighting, opts, rng };

    renderDungeon(lastData);
    updateDMNotes(lastData);
  }

  function renderDungeon(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const { title, theme, rooms, grid, doors, traps, useLighting, opts } = data;
    const rng = E.createRng(opts.seed + '-render');

    // 1. Solid rock void background
    const rockPat = E.createRockWallPattern(ctx, rng, { rock: theme.rock });
    ctx.fillStyle = rockPat;
    ctx.fillRect(0, 0, W, H);

    // Subtle stratified rock cracks in void
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 65; i++) {
      const sx = rng() * W;
      const sy = rng() * H;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + rng.range(-45, 45), sy + rng.range(-22, 22));
      ctx.stroke();
    }
    ctx.restore();

    // 2. Thick beveled wall halo around carved spaces
    ctx.save();
    ctx.fillStyle = theme.wallTop;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 0) continue;
        ctx.fillRect(x * CELL - 7, y * CELL - 7, CELL + 14, CELL + 14);
      }
    }
    // Outer crisp dark wall rim
    ctx.strokeStyle = theme.wallEdge;
    ctx.lineWidth = 2;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 0) continue;
        const px = x * CELL;
        const py = y * CELL;
        if (!grid[y - 1]?.[x]) {
          ctx.fillStyle = theme.wallBevel;
          ctx.fillRect(px - 6, py - 6, CELL + 12, 4);
        }
        if (!grid[y]?.[x - 1]) {
          ctx.fillStyle = theme.wallBevel;
          ctx.fillRect(px - 6, py - 6, 4, CELL + 12);
        }
      }
    }
    ctx.restore();

    // 3. Textured Flagstone Floor
    const stonePat = E.createStoneFloorPattern(ctx, rng, {
      stone: theme.stone,
      mortar: theme.mortar
    });
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] > 0) {
          ctx.rect(x * CELL, y * CELL, CELL, CELL);
        }
      }
    }
    ctx.clip();
    ctx.fillStyle = stonePat;
    ctx.fillRect(0, 0, W, H);

    // Subtle floor grime / moisture patches
    for (let i = 0; i < 40; i++) {
      const gx = rng() * W;
      const gy = rng() * H;
      const gr = rng.range(24, 72);
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      grad.addColorStop(0, 'rgba(12, 16, 22, 0.22)');
      grad.addColorStop(1, 'rgba(12, 16, 22, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }

    // 4. Wall Inner Ambient Occlusion (gives huge 3D depth!)
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 0) continue;
        const px = x * CELL;
        const py = y * CELL;
        const ao = 11;
        if (!grid[y - 1]?.[x]) {
          const g = ctx.createLinearGradient(0, py, 0, py + ao);
          g.addColorStop(0, 'rgba(0,0,0,0.48)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(px, py, CELL, ao);
        }
        if (!grid[y + 1]?.[x]) {
          const g = ctx.createLinearGradient(0, py + CELL, 0, py + CELL - ao);
          g.addColorStop(0, 'rgba(0,0,0,0.36)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(px, py + CELL - ao, CELL, ao);
        }
        if (!grid[y]?.[x - 1]) {
          const g = ctx.createLinearGradient(px, 0, px + ao, 0);
          g.addColorStop(0, 'rgba(0,0,0,0.46)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(px, py, ao, CELL);
        }
        if (!grid[y]?.[x + 1]) {
          const g = ctx.createLinearGradient(px + CELL, 0, px + CELL - ao, 0);
          g.addColorStop(0, 'rgba(0,0,0,0.34)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(px + CELL - ao, py, ao, CELL);
        }
      }
    }

    // 5. Room Interiors & Architectural Props
    rooms.forEach((r) => drawRoomProps(ctx, r, theme, rng));
    ctx.restore();

    // 6. Crisp VTT 5ft Grid drawn clearly over carved floor & props
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] > 0) ctx.rect(x * CELL, y * CELL, CELL, CELL);
      }
    }
    ctx.clip();
    E.drawVTTGrid(ctx, W, H, CELL, opts.gridMode === 'subtle' ? 'bright' : opts.gridMode);
    ctx.restore();

    // 7. Crisp inner wall edge strokes
    ctx.save();
    ctx.strokeStyle = theme.wallEdge;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 0) continue;
        const px = x * CELL;
        const py = y * CELL;
        if (!grid[y - 1]?.[x]) { ctx.moveTo(px, py); ctx.lineTo(px + CELL, py); }
        if (!grid[y + 1]?.[x]) { ctx.moveTo(px, py + CELL); ctx.lineTo(px + CELL, py + CELL); }
        if (!grid[y]?.[x - 1]) { ctx.moveTo(px, py); ctx.lineTo(px, py + CELL); }
        if (!grid[y]?.[x + 1]) { ctx.moveTo(px + CELL, py); ctx.lineTo(px + CELL, py + CELL); }
      }
    }
    ctx.stroke();
    ctx.restore();

    // 8. Doors
    doors.forEach((d) => drawDoor(ctx, d));

    // 9. Traps (visible when DM labels are on, subtle floor cracks otherwise)
    traps.forEach((t) => drawTrap(ctx, t, opts.showLabels));

    // 10. Torchlight / Brazier Atmosphere
    if (useLighting) {
      rooms.forEach((r) => {
        r.braziers.forEach((b) => {
          drawBrazier(ctx, b.x, b.y, theme.lightRgb);
          E.drawTorchLight(ctx, b.x, b.y, CELL * 4.2, theme.lightRgb, 0.36);
        });
      });
    }

    // 11. Vignette
    E.drawVignette(ctx, W, H, 0.42);

    // 12. Cartographic Chrome & Collision-Free Room Number Pins
    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 16);
      E.drawTitleCartouche(ctx, 18, 16, title, `${theme.name} · 1 格 = 5 尺`, placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, CELL * 4, '20 尺（4 格）', '1 格 = 5 尺', placer);

      rooms.forEach((r) => {
        const px = r.cx * CELL;
        const py = r.cy * CELL;
        if (r.type.key === 'entrance') {
          placer.placeBadge(ctx, `① 入口`, px, py - CELL * 0.8, {
            bg: 'rgba(32, 74, 52, 0.92)',
            border: '#7fdba6',
            color: '#eefcf3'
          });
        } else {
          placer.placeNumberPin(ctx, r.id, px, py, {
            bg: r.hasTreasure ? 'rgba(92, 58, 18, 0.92)' : 'rgba(20, 25, 36, 0.9)',
            border: r.hasTreasure ? '#f5cf74' : '#d8b46b'
          });
        }
      });
    }
  }

  function drawRoomProps(ctx, r, theme, rng) {
    const rx = r.x * CELL;
    const ry = r.y * CELL;
    const rw = r.w * CELL;
    const rh = r.h * CELL;
    const cx = rx + rw / 2;
    const cy = ry + rh / 2;

    ctx.save();
    if (r.type.key === 'entrance') {
      // Stone stairs descending into the dungeon
      const sw = CELL * 1.8;
      const sh = CELL * 1.4;
      const sx = cx - sw / 2;
      const sy = cy - sh / 2 + 6;
      ctx.fillStyle = '#323642';
      ctx.fillRect(sx, sy, sw, sh);
      for (let i = 0; i < 6; i++) {
        const shade = 118 - i * 11;
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 8})`;
        ctx.fillRect(sx + 2, sy + i * (sh / 6) + 1, sw - 4, sh / 6 - 2);
      }
      ctx.strokeStyle = '#12141b';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, sy, sw, sh);
    } else if (r.type.key === 'pillar' && r.w >= 5 && r.h >= 4) {
      const cols = r.w >= 7 ? [rx + CELL * 1.4, rx + rw - CELL * 1.4] : [cx];
      const rows = [ry + CELL * 1.3, ry + rh - CELL * 1.3];
      cols.forEach((px) => {
        rows.forEach((py) => {
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.arc(px + 3, py + 4, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#6c7282';
          ctx.beginPath();
          ctx.arc(px, py, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#222630';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#9aa0b0';
          ctx.beginPath();
          ctx.arc(px - 2, py - 2, 4, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    } else if (r.type.key === 'shrine') {
      // Woven carpet + stone altar
      const cw = rw * 0.55;
      const ch = rh * 0.42;
      ctx.fillStyle = theme.carpet;
      ctx.fillRect(cx - cw / 2, cy - ch / 2, cw, ch);
      ctx.strokeStyle = theme.carpetTrim;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - cw / 2 + 4, cy - ch / 2 + 4, cw - 8, ch - 8);
      // Altar block at upper end
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(cx - 18 + 3, ry + 14 + 3, 36, 18);
      ctx.fillStyle = '#8b8f9c';
      ctx.fillRect(cx - 18, ry + 14, 36, 18);
      ctx.strokeStyle = '#23262e';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - 18, ry + 14, 36, 18);
    } else if (r.type.key === 'pool') {
      const pool = E.createOrganicBlob(cx, cy, rw * 0.28, rh * 0.26, rng, 16, 0.16);
      ctx.fillStyle = theme.water;
      E.tracePolygon(ctx, pool, true);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 232, 245, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (r.type.key === 'guard' || r.type.key === 'barracks') {
      // Wooden table in offset quadrant so it never collides with center pin
      const tx = rx + rw * 0.22;
      const ty = ry + rh * 0.22;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(tx + 3, ty + 3, 38, 20);
      ctx.fillStyle = '#7c5334';
      ctx.fillRect(tx, ty, 38, 20);
      ctx.strokeStyle = '#301d10';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, ty, 38, 20);
    }

    // Room dressing: debris, cobwebs and type-appropriate clutter (kept clear of the centre number).
    const inRoom = (x, y) => {
      if (!r.round) return true;
      const ex = (x - cx) / (rw / 2 - CELL * 0.7);
      const ey = (y - cy) / (rh / 2 - CELL * 0.7);
      return ex * ex + ey * ey <= 1;
    };
    const propPoint = (margin = 0.7) => {
      for (let k = 0; k < 14; k++) {
        const x = rng.range(rx + CELL * margin, rx + rw - CELL * margin);
        const y = rng.range(ry + CELL * margin, ry + rh - CELL * margin);
        if (Math.hypot(x - cx, y - cy) < CELL * 1.3) continue;
        if (inRoom(x, y)) return { x, y };
      }
      return null;
    };
    const key = r.type.key;
    if (!r.round && !r.octagonal) {
      if (rng.chance(0.55)) E.drawCobweb(ctx, rx + 2, ry + 2, 1, 1, rng.range(16, 26));
      if (rng.chance(0.4)) E.drawCobweb(ctx, rx + rw - 2, ry + 2, -1, 1, rng.range(14, 22));
    }
    const rubbleCount = key === 'chamber' || key === 'pillar' ? rng.int(1, 3) : rng.int(0, 2);
    for (let i = 0; i < rubbleCount; i++) {
      const p = propPoint();
      if (p) E.drawRubble(ctx, rng, p.x, p.y, rng.range(8, 16), rng.int(5, 10));
    }
    if ((key === 'chamber' || key === 'shrine' || key === 'pool') && rng.chance(0.5)) {
      const p = propPoint();
      if (p) E.drawBones(ctx, rng, p.x, p.y);
    }
    if (key === 'guard' || key === 'barracks' || key === 'vault' || key === 'entrance') {
      // Supplies stacked against the bottom wall.
      const n = rng.int(2, 4);
      const baseX = rx + rw - CELL * 0.75;
      const baseY = ry + rh - CELL * 0.7;
      for (let i = 0; i < n; i++) {
        const px = baseX - i * 19;
        if (!inRoom(px, baseY) || px < rx + CELL * 0.6) break;
        if (rng.chance(0.5)) E.drawBarrel(ctx, px, baseY, 8.5);
        else E.drawCrate(ctx, px, baseY, 16, rng.range(-0.15, 0.15));
      }
    }
    if (key === 'barracks') {
      // Bedrolls along the left wall.
      for (let i = 0; i < Math.min(4, r.h - 2); i++) {
        const by = ry + CELL * (0.75 + i * 1.1);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(rx + 8, by + 2, 34, 15);
        ctx.fillStyle = rng.pick(['#6b4a3a', '#55607a', '#6d6a4a']);
        ctx.fillRect(rx + 6, by, 34, 15);
        ctx.fillStyle = '#d9cfb8';
        ctx.fillRect(rx + 6, by + 2, 8, 11);
      }
    }
    if (key === 'library') {
      // Shelves on the top wall and scattered loose pages.
      const shelfW = Math.min(rw - CELL * 1.4, CELL * 4);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(cx - shelfW / 2 + 2, ry + 7, shelfW, 13);
      ctx.fillStyle = '#5a361c';
      ctx.fillRect(cx - shelfW / 2, ry + 5, shelfW, 13);
      for (let bx = cx - shelfW / 2 + 3; bx < cx + shelfW / 2 - 3; bx += 4) {
        ctx.fillStyle = rng.pick(['#8c2f2a', '#2f5a7a', '#6e7a3a', '#a0783a']);
        ctx.fillRect(bx, ry + 7, 3, 9);
      }
      for (let i = 0; i < 6; i++) {
        const p = propPoint(0.6);
        if (!p) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(rng.range(-0.8, 0.8));
        ctx.fillStyle = 'rgba(232, 220, 190, 0.85)';
        ctx.fillRect(-4, -5, 8, 10);
        ctx.restore();
      }
    }

    // Treasure chest (placed in top-right alcove, away from center room number!)
    if (r.hasTreasure) {
      const tx = r.round ? cx + rw * 0.22 : rx + rw - CELL * 1.1;
      const ty = r.round ? cy - rh * 0.22 : ry + CELL * 0.85;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(tx - 10 + 2, ty - 7 + 3, 20, 14);
      ctx.fillStyle = '#784822';
      ctx.fillRect(tx - 10, ty - 7, 20, 14);
      ctx.strokeStyle = '#f2c864';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx - 10, ty - 7, 20, 14);
      ctx.fillStyle = '#f2c864';
      ctx.fillRect(tx - 2, ty - 7, 4, 14);
    }
    ctx.restore();
  }

  function drawDoor(ctx, d) {
    const cx = (d.x + 0.5) * CELL;
    const cy = (d.y + 0.5) * CELL;
    ctx.save();
    ctx.translate(cx, cy);
    if (!d.horizontal) ctx.rotate(Math.PI / 2);

    if (d.secret) {
      ctx.strokeStyle = '#e6c273';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-CELL * 0.42, 0);
      ctx.lineTo(CELL * 0.42, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-CELL * 0.4 + 2, -4 + 2, CELL * 0.8, 8);
      ctx.fillStyle = '#8b572d';
      ctx.fillRect(-CELL * 0.4, -4, CELL * 0.8, 8);
      ctx.strokeStyle = '#291709';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-CELL * 0.4, -4, CELL * 0.8, 8);
      // Iron hinge bands
      ctx.fillStyle = '#3b3e47';
      ctx.fillRect(-CELL * 0.28, -4, 3, 8);
      ctx.fillRect(CELL * 0.25, -4, 3, 8);
    }
    ctx.restore();
  }

  function drawTrap(ctx, t, showMarker) {
    const cx = (t.x + 0.5) * CELL;
    const cy = (t.y + 0.5) * CELL;
    ctx.save();
    if (showMarker) {
      ctx.strokeStyle = 'rgba(235, 96, 78, 0.85)';
      ctx.fillStyle = 'rgba(180, 42, 30, 0.25)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 9, cy);
      ctx.lineTo(cx, cy + 9);
      ctx.lineTo(cx - 9, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBrazier(ctx, x, y, lightRgb) {
    ctx.save();
    ctx.fillStyle = '#2c2f38';
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14161c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = `rgb(${lightRgb})`;
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function updateDMNotes(data) {
    const notes = data.rooms.map((r) => {
      const extras = [];
      if (r.hasTreasure) extras.push('【含宝藏】');
      return {
        num: r.id,
        title: `${r.type.name} ${extras.join('')}`,
        desc: `${r.type.desc}（尺寸约 ${r.w * 5} × ${r.h * 5} 尺）`
      };
    });
    if (data.traps.length > 0) {
      notes.push({
        num: '!',
        title: `走廊陷阱（共 ${data.traps.length} 处）`,
        desc: data.traps.map((t, i) => `${i + 1}. ${t.name}`).join('；')
      });
    }
    ui.setDMNotes(notes);
  }

  function buildTXT(seed) {
    if (!lastData) return '';
    const lines = [
      `=== ${lastData.title}（地牢 DM 清单）===`,
      `种子：${seed} | 主题：${lastData.theme.name} | 比例：1 格 = 5 尺`,
      ''
    ];
    lastData.rooms.forEach((r) => {
      lines.push(`[${r.id}] ${r.type.name}${r.hasTreasure ? ' [宝藏]' : ''} (${r.w * 5}x${r.h * 5}尺)`);
      lines.push(`    ${r.type.desc}`);
    });
    if (lastData.traps.length) {
      lines.push('', '--- 走廊陷阱 ---');
      lastData.traps.forEach((t, i) => lines.push(`${i + 1}. ${t.name}`));
    }
    return lines.join('\n');
  }

  const ui = window.VTTUI.initWorkbench({
    activeId: 'dungeon',
    canvas,
    onGenerate: generateDungeon,
    renderAt: (scale) => {
      renderScale = scale;
      if (lastData) renderDungeon(lastData);
    },
    exportScale: 100 / CELL,
    exportName: (seed) => `dungeon-${seed}-vtt.png`,
    exportHint: '按每格 100 像素导出 VTT 高清 PNG（可直接导入 Foundry / Roll20）',
    onExportTXT: (seed) => E.exportTextFile(buildTXT(seed), `dungeon-${seed}-dm.txt`)
  });
})();
