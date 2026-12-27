/**
 * Dwelling Generator v2.1 — High-Variety Architecturally Accurate VTT Floorplan
 * Randomizes wing mirroring, entrance orientation, L-shape corner rotation,
 * room partition ratios, room role assignments, carpet/wood themes, and exterior garden!
 */
(function () {
  'use strict';

  const E = window.VTTEngine;
  const canvas = document.getElementById('mapCanvas');
  let ctx = canvas.getContext('2d');
  const W = 1440;
  const H = 960;
  let renderScale = E.displayScale();
  const CELL = 48; // 1 grid square = 5 ft

  const TITLES = {
    cottage: ['橡木小筑', '老磨坊主宅', '青石民居', '松影旅居', '枫叶农舍', '溪畔木屋'],
    manor: ['领主书斋庄园', '灰鸦庄园一层', '商人宅邸', '长老院宅', '白石公馆', '银杏庄园'],
    tavern: ['醉熊酒馆', '金麦穗旅店', '断剑酒肆', '微光客栈', '红锚酒馆', '鹿角行馆']
  };

  const CARPET_THEMES = [
    { fill: '#7b2c2a', trim: '#d9b56e' }, // Crimson & Gold
    { fill: '#2c4c6b', trim: '#c9b37c' }, // Royal Blue
    { fill: '#355c42', trim: '#d6be78' }, // Forest Emerald
    { fill: '#5b345c', trim: '#d8b679' }  // Plum
  ];

  let lastData = null;

  function buildFloorplan(planType, cols, rows, rng) {
    const ox = Math.floor((W - cols * CELL) / 2);
    const oy = Math.floor((H - rows * CELL) / 2) - 6;

    const flipX = rng.chance(0.5);
    const flipY = rng.chance(0.45);
    const rooms = [];
    const doors = [];
    let entryDoor = null;

    if (planType === 'tavern') {
      const variant = rng.pick(['side_kitchen', 'back_kitchen', 'l_tavern']);
      if (variant === 'back_kitchen') {
        const hallH = Math.round(rows * rng.range(0.58, 0.68));
        const backH = rows - hallH;
        const kW = Math.round(cols * rng.range(0.45, 0.6));
        rooms.push(
          { id: 1, type: 'tavern_hall', name: '酒馆大厅', floor: 'wood_warm', x: 0, y: backH, w: cols, h: hallH, desc: '宽敞的木质大厅，长吧台、圆桌与石壁炉一应俱全。' },
          { id: 2, type: 'kitchen', name: '后厨', floor: 'stone_tile', x: 0, y: 0, w: kW, h: backH, desc: '石砖地面，配有大灶台与备餐长案。' },
          { id: 3, type: 'storage', name: '酒窖储藏室', floor: 'stone_dark', x: kW, y: 0, w: cols - kW, h: backH, desc: '码放麦酒桶与干粮货箱的库房。' }
        );
        const entryCol = rng.int(Math.floor(cols * 0.3), Math.floor(cols * 0.7));
        entryDoor = { x: entryCol, y: rows, horizontal: true, exterior: true };
        doors.push(
          entryDoor,
          { x: Math.floor(kW / 2), y: backH, horizontal: true },
          { x: kW + Math.floor((cols - kW) / 2), y: backH, horizontal: true }
        );
      } else {
        const hallW = Math.round(cols * rng.range(0.58, 0.68));
        const sideW = cols - hallW;
        const kH = Math.round(rows * rng.range(0.45, 0.58));
        const sH = rows - kH;
        rooms.push(
          { id: 1, type: 'tavern_hall', name: '酒馆大厅', floor: 'wood_warm', x: 0, y: 0, w: hallW, h: rows, desc: '橡木吧台与圆桌错落分布，壁炉暖光融融。' },
          { id: 2, type: 'kitchen', name: '后厨', floor: 'stone_tile', x: hallW, y: 0, w: sideW, h: kH, desc: '大灶台、料理台与水盆井然有序。' },
          { id: 3, type: 'storage', name: '酒窖储藏室', floor: 'stone_dark', x: hallW, y: kH, w: sideW, h: sH, desc: '储存麦酒木桶与补给货箱。' }
        );
        const entryCol = Math.floor(hallW * rng.range(0.35, 0.65));
        entryDoor = { x: entryCol, y: rows, horizontal: true, exterior: true };
        doors.push(
          entryDoor,
          { x: hallW, y: Math.floor(kH / 2), horizontal: false },
          { x: hallW, y: kH + Math.floor(sH / 2), horizontal: false }
        );
      }
    } else if (planType === 'manor') {
      // L-shaped manor with randomized split & optional extra room
      const leftW = Math.round(cols * rng.range(0.32, 0.38));
      const midW = Math.round(cols * rng.range(0.32, 0.38));
      const rightW = cols - leftW - midW;
      const topH = Math.round(rows * rng.range(0.42, 0.52));
      const botH = rows - topH;
      const foyerH = 3;

      const swapWing = rng.chance(0.5);
      rooms.push(
        { id: 1, type: 'foyer', name: '门厅', floor: 'stone_tile', x: leftW, y: rows - foyerH, w: midW, h: foyerH, desc: '石砖迎宾门厅，正门直入并连通主客厅。' },
        { id: 2, type: 'living', name: '会客厅', floor: 'wood_warm', x: leftW, y: 0, w: midW, h: rows - foyerH, desc: '主厅铺设织锦地毯与长餐桌，墙畔设暖光壁炉。' },
        { id: 3, type: swapWing ? 'bedroom' : 'study', name: swapWing ? '主卧' : '书房', floor: swapWing ? 'wood_warm' : 'wood_dark', x: 0, y: 0, w: leftW, h: topH, desc: swapWing ? '宽敞双人木床与衣橱。' : '三面书架与胡桃木写字台。' },
        { id: 4, type: swapWing ? 'study' : 'bedroom', name: swapWing ? '书房' : '主卧', floor: swapWing ? 'wood_dark' : 'wood_warm', x: 0, y: topH, w: leftW, h: botH, desc: swapWing ? '安静的私人书房与典籍柜。' : '采光柔和的休息卧室。' },
        { id: 5, type: 'kitchen', name: '厨房', floor: 'stone_tile', x: leftW + midW, y: topH, w: rightW, h: Math.ceil(botH * 0.6), desc: '石砖地面、砖砌灶台与料理长台。' },
        { id: 6, type: 'storage', name: '储藏室', floor: 'stone_dark', x: leftW + midW, y: topH + Math.ceil(botH * 0.6), w: rightW, h: botH - Math.ceil(botH * 0.6), desc: '整齐码放补给货箱与木桶。' }
      );
      const entryCol = leftW + Math.floor(midW / 2);
      entryDoor = { x: entryCol, y: rows, horizontal: true, exterior: true };
      doors.push(
        entryDoor,
        { x: entryCol, y: rows - foyerH, horizontal: true },
        { x: leftW, y: Math.floor(topH / 2), horizontal: false },
        { x: leftW, y: Math.min(rows - 2, topH + 1), horizontal: false },
        { x: leftW + midW, y: topH + 1, horizontal: false },
        { x: leftW + midW + Math.floor(rightW / 2), y: topH + Math.ceil(botH * 0.6), horizontal: true }
      );
    } else {
      // Cottage: 2 distinct layouts (3-bay traditional vs 2-bay open-hall cottage)
      const layoutStyle = rng.pick(['three_bay', 'two_bay']);
      if (layoutStyle === 'two_bay') {
        const leftW = Math.round(cols * rng.range(0.46, 0.56));
        const rightW = cols - leftW;
        const foyerH = 3;
        const rTopH = Math.round(rows * rng.range(0.45, 0.55));
        const rBotH = rows - rTopH;
        const kW = Math.round(rightW * 0.55);
        rooms.push(
          { id: 1, type: 'foyer', name: '门厅', floor: 'stone_tile', x: 0, y: rows - foyerH, w: Math.min(5, leftW), h: foyerH, desc: '推门即入的玄关门厅，连接客厅与花园石板路。' },
          { id: 2, type: 'living', name: '客厅', floor: 'wood_warm', x: 0, y: 0, w: leftW, h: rows - foyerH, desc: '温暖宽敞的起居大厅，带织锦地毯、餐桌与壁炉。' },
          { id: 3, type: 'bedroom', name: '主卧', floor: 'wood_warm', x: leftW, y: 0, w: rightW, h: rTopH, desc: '安静的卧室，配有木床与衣柜。' },
          { id: 4, type: 'kitchen', name: '厨房', floor: 'stone_tile', x: leftW, y: rTopH, w: kW, h: rBotH, desc: '整洁的石砖厨房，配灶台与备餐台。' },
          { id: 5, type: 'storage', name: '储藏室', floor: 'stone_dark', x: leftW + kW, y: rTopH, w: rightW - kW, h: rBotH, desc: '干燥的杂物与粮食储藏室。' }
        );
        if (leftW > 5) {
          rooms.push({
            id: 6, type: 'study', name: '书房角', floor: 'wood_dark', x: 5, y: rows - foyerH, w: leftW - 5, h: foyerH, desc: '靠窗的小型书房与阅读角。'
          });
        }
        const entryCol = Math.floor(Math.min(5, leftW) / 2);
        entryDoor = { x: entryCol, y: rows, horizontal: true, exterior: true };
        doors.push(
          entryDoor,
          { x: entryCol, y: rows - foyerH, horizontal: true },
          { x: leftW, y: Math.floor(rTopH / 2), horizontal: false },
          { x: leftW, y: rTopH + 1, horizontal: false },
          { x: leftW + kW, y: rTopH + Math.floor(rBotH / 2), horizontal: false }
        );
      } else {
        const leftW = Math.round(cols * rng.range(0.28, 0.36));
        const rightW = Math.round(cols * rng.range(0.28, 0.34));
        const midW = cols - leftW - rightW;
        const foyerH = 3;
        const topH = Math.round(rows * rng.range(0.45, 0.56));
        const botH = rows - topH;

        const swapSide = rng.chance(0.5);
        rooms.push(
          { id: 1, type: 'foyer', name: '门厅', floor: 'stone_tile', x: leftW, y: rows - foyerH, w: midW, h: foyerH, desc: '推门即入的玄关门厅，直通主客厅。' },
          { id: 2, type: 'living', name: '客厅', floor: 'wood_warm', x: leftW, y: 0, w: midW, h: rows - foyerH, desc: '住所的核心起居与会客空间，配有长餐桌与暖光壁炉。' },
          { id: 3, type: 'bedroom', name: '卧室', floor: 'wood_warm', x: 0, y: 0, w: leftW, h: topH, desc: '安静的休息卧室，摆放木床与衣橱。' },
          { id: 4, type: swapSide ? 'bedroom' : 'study', name: swapSide ? '次卧' : '书房', floor: swapSide ? 'wood_warm' : 'wood_dark', x: 0, y: topH, w: leftW, h: botH, desc: swapSide ? '简洁的客用卧室。' : '私人书桌与靠墙书架。' },
          { id: 5, type: 'kitchen', name: '厨房', floor: 'stone_tile', x: leftW + midW, y: 0, w: rightW, h: topH, desc: '配备砌石炉灶与料理长台的整洁厨房。' },
          { id: 6, type: 'storage', name: '储藏室', floor: 'stone_dark', x: leftW + midW, y: topH, w: rightW, h: botH, desc: '堆放货箱、木桶与柴火的储藏间。' }
        );
        const entryCol = leftW + Math.floor(midW / 2);
        entryDoor = { x: entryCol, y: rows, horizontal: true, exterior: true };
        doors.push(
          entryDoor,
          { x: entryCol, y: rows - foyerH, horizontal: true },
          { x: leftW, y: Math.floor(topH / 2), horizontal: false },
          { x: leftW, y: Math.min(rows - 2, topH + 1), horizontal: false },
          { x: leftW + midW, y: Math.floor(topH / 2), horizontal: false },
          { x: leftW + midW + Math.floor(rightW / 2), y: topH, horizontal: true }
        );
      }
    }

    // Apply random horizontal and vertical mirroring so L-corners, wings & entry direction vary widely!
    if (flipX) {
      rooms.forEach((r) => { r.x = cols - r.x - r.w; });
      doors.forEach((d) => { d.x = d.horizontal ? cols - d.x - 1 : cols - d.x; });
    }
    if (flipY) {
      rooms.forEach((r) => { r.y = rows - r.y - r.h; });
      doors.forEach((d) => { d.y = d.horizontal ? rows - d.y : rows - d.y - 1; });
    }

    return { ox, oy, cols, rows, rooms, doors, entryDoor, flipY };
  }

  function generateDwelling(opts) {
    const rng = E.createRng(opts.seed);
    const planType = document.getElementById('planType').value;
    const colsRaw = parseInt(document.getElementById('houseCols').value, 10);
    const cols = planType === 'manor' ? Math.max(14, colsRaw) : colsRaw;
    const rows = parseInt(document.getElementById('houseRows').value, 10);
    const showFurniture = document.getElementById('toggleFurniture').checked;
    const showHearth = document.getElementById('toggleHearth').checked;

    const plan = buildFloorplan(planType, cols, rows, rng);
    const carpet = rng.pick(CARPET_THEMES);
    const woodShift = rng.int(-14, 14);
    const title = rng.pick(TITLES[planType] || TITLES.cottage);
    lastData = { title, planType, plan, carpet, woodShift, showFurniture, showHearth, opts };

    renderDwelling(lastData);
    updateDMNotes(lastData);
  }

  function renderDwelling(data) {
    ctx = E.prepareCanvas(canvas, W, H, renderScale);
    const { title, plan, carpet, woodShift, showFurniture, showHearth, opts } = data;
    const { ox, oy, cols, rows, rooms, doors, entryDoor, flipY } = plan;
    const rng = E.createRng(opts.seed + '-dwelling-render');

    // 1. Exterior Lush Lawn
    ctx.fillStyle = E.createGrassPattern(ctx, rng, [80 + rng.int(-8, 8), 118 + rng.int(-8, 8), 62]);
    ctx.fillRect(0, 0, W, H);

    // Stone walkway leading from map edge (north or south!) directly to front door
    const pathX = ox + (entryDoor.x + 0.5) * CELL;
    const doorY = oy + entryDoor.y * CELL;
    const walkNorth = flipY;
    ctx.save();
    ctx.fillStyle = '#9a968b';
    if (walkNorth) {
      ctx.fillRect(pathX - 28, 0, 56, doorY);
      for (let py = 14; py < doorY - 12; py += 26) {
        ctx.fillStyle = rng.chance(0.5) ? '#b2ada0' : '#8d897e';
        E.roundRectPath(ctx, pathX - 22 + rng.range(-3, 3), py, 44, 18, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,38,32,0.35)';
        ctx.stroke();
      }
    } else {
      ctx.fillRect(pathX - 28, doorY, 56, H - doorY);
      for (let py = doorY + 12; py < H; py += 26) {
        ctx.fillStyle = rng.chance(0.5) ? '#b2ada0' : '#8d897e';
        E.roundRectPath(ctx, pathX - 22 + rng.range(-3, 3), py, 44, 18, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,38,32,0.35)';
        ctx.stroke();
      }
    }
    ctx.restore();

    // Randomized garden trees & optional garden pond outside the building footprint
    const trees = [];
    for (let i = 0; i < 40 && trees.length < 10; i++) {
      const tx = rng.range(48, W - 48);
      const ty = rng.range(48, H - 48);
      if (tx > ox - 45 && tx < ox + cols * CELL + 45 && ty > oy - 45 && ty < oy + rows * CELL + 45) continue;
      if (Math.abs(tx - pathX) < 62) continue;
      if (trees.some((t) => Math.hypot(t.x - tx, t.y - ty) < 75)) continue;
      trees.push({ x: tx, y: ty, r: rng.range(28, 44), variant: rng.pick(['oak', 'oak', 'pine', 'autumn']) });
    }
    trees.forEach((t) => E.drawPainterlyTree(ctx, rng, t.x, t.y, t.r, t.variant));

    // 2. Building Ground Drop Shadow
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 10, 0.42)';
    rooms.forEach((r) => ctx.fillRect(ox + r.x * CELL + 10, oy + r.y * CELL + 12, r.w * CELL, r.h * CELL));
    ctx.restore();

    // 3. Room Floor Textures
    const floorPatterns = {
      wood_warm: E.createWoodFloorPattern(ctx, rng, [148 + woodShift, 110 + woodShift * 0.7, 74]),
      wood_dark: E.createWoodFloorPattern(ctx, rng, [110 + woodShift, 80 + woodShift * 0.7, 56]),
      stone_tile: E.createStoneFloorPattern(ctx, rng, { stone: [152, 148, 138], mortar: '#66625a' }),
      stone_dark: E.createStoneFloorPattern(ctx, rng, { stone: [104, 102, 98], mortar: '#44423e' })
    };

    rooms.forEach((r) => {
      const rx = ox + r.x * CELL;
      const ry = oy + r.y * CELL;
      const rw = r.w * CELL;
      const rh = r.h * CELL;
      ctx.save();
      ctx.fillStyle = floorPatterns[r.floor] || floorPatterns.wood_warm;
      ctx.fillRect(rx, ry, rw, rh);
      const ao = 10;
      const gTop = ctx.createLinearGradient(0, ry, 0, ry + ao);
      gTop.addColorStop(0, 'rgba(0,0,0,0.32)');
      gTop.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gTop;
      ctx.fillRect(rx, ry, rw, ao);
      ctx.restore();
    });

    // 4. Room-Appropriate Furniture
    const lightSources = [];
    if (showFurniture) {
      rooms.forEach((r) => drawRoomFurniture(ctx, ox, oy, r, carpet, lightSources, rng));
    }

    // 5. Crisp VTT 5ft Grid clipped to interior
    ctx.save();
    ctx.beginPath();
    rooms.forEach((r) => ctx.rect(ox + r.x * CELL, oy + r.y * CELL, r.w * CELL, r.h * CELL));
    ctx.clip();
    E.drawVTTGrid(ctx, W, H, CELL, opts.gridMode, ox, oy);
    ctx.restore();

    // 6. Thick Timber & Stone Walls
    ctx.save();
    rooms.forEach((r) => {
      const rx = ox + r.x * CELL;
      const ry = oy + r.y * CELL;
      const rw = r.w * CELL;
      const rh = r.h * CELL;
      ctx.strokeStyle = '#251d17';
      ctx.lineWidth = 10;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#5c4939';
      ctx.lineWidth = 4;
      ctx.strokeRect(rx, ry, rw, rh);
    });
    ctx.restore();

    // 6b. Windows on exterior walls (every third cell, never on a door).
    const insideAny = (c, rr) => rooms.some((o) => c >= o.x && c < o.x + o.w && rr >= o.y && rr < o.y + o.h);
    const doorAt = (horizontal, x, y) => doors.some((d) => !!d.horizontal === horizontal && d.x === x && d.y === y);
    const windows = [];
    rooms.forEach((r) => {
      for (let c = r.x; c < r.x + r.w; c++) {
        if ((c - r.x) % 3 !== 1) continue;
        if (!insideAny(c, r.y - 1) && !doorAt(true, c, r.y)) windows.push({ x: ox + (c + 0.5) * CELL, y: oy + r.y * CELL, h: true });
        if (!insideAny(c, r.y + r.h) && !doorAt(true, c, r.y + r.h)) {
          windows.push({ x: ox + (c + 0.5) * CELL, y: oy + (r.y + r.h) * CELL, h: true });
        }
      }
      for (let rr = r.y; rr < r.y + r.h; rr++) {
        if ((rr - r.y) % 3 !== 1) continue;
        if (!insideAny(r.x - 1, rr) && !doorAt(false, r.x, rr)) windows.push({ x: ox + r.x * CELL, y: oy + (rr + 0.5) * CELL, h: false });
        if (!insideAny(r.x + r.w, rr) && !doorAt(false, r.x + r.w, rr)) {
          windows.push({ x: ox + (r.x + r.w) * CELL, y: oy + (rr + 0.5) * CELL, h: false });
        }
      }
    });
    windows.forEach((wd) => {
      ctx.save();
      ctx.translate(wd.x, wd.y);
      if (!wd.h) ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#a9d0de';
      ctx.fillRect(-CELL * 0.3, -3.5, CELL * 0.6, 7);
      ctx.strokeStyle = '#2a2018';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-CELL * 0.3, -3.5, CELL * 0.6, 7);
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.lineTo(0, 3.5);
      ctx.stroke();
      ctx.restore();
    });

    // 7. Hinged Wooden Doors
    doors.forEach((d) => {
      const dx = ox + d.x * CELL + (d.horizontal ? CELL * 0.5 : 0);
      const dy = oy + d.y * CELL + (d.horizontal ? 0 : CELL * 0.5);
      ctx.save();
      ctx.translate(dx, dy);
      if (!d.horizontal) ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#a38968';
      ctx.fillRect(-CELL * 0.42, -5.5, CELL * 0.84, 11);
      ctx.fillStyle = d.exterior ? '#6e3d1e' : '#8c5830';
      ctx.fillRect(-CELL * 0.38, -3.5, CELL * 0.76, 7);
      ctx.strokeStyle = '#261408';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-CELL * 0.38, -3.5, CELL * 0.76, 7);
      ctx.restore();
    });

    if (showHearth) {
      lightSources.forEach((ls) => E.drawTorchLight(ctx, ls.x, ls.y, ls.r, '255, 184, 96', 0.36));
    }

    E.drawVignette(ctx, W, H, 0.32);

    if (opts.showLabels) {
      const placer = new E.LabelPlacer(W, H, 18);
      E.drawTitleCartouche(ctx, 18, 16, title, `室内平面图 · 1 格 = 5 尺`, placer);
      E.drawCompassRose(ctx, W - 48, 52, 24, placer);
      E.drawScaleBar(ctx, 18, H - 16, CELL * 4, '20 尺（4 格）', '1 格 = 5 尺', placer);

      placer.placeBadge(ctx, '正门入口', pathX, walkNorth ? doorY - 26 : doorY + 26, {
        bg: 'rgba(32, 74, 52, 0.92)',
        border: '#7fdba6'
      });

      rooms.forEach((r) => {
        const cx = ox + (r.x + r.w / 2) * CELL;
        const cy = oy + (r.y + r.h) * CELL - 17;
        placer.placeBadge(ctx, `${r.id} ${r.name}`, cx, cy, { fontSize: 13 });
      });
    }
  }

  function drawRoomFurniture(ctx, ox, oy, r, carpet, lights, rng) {
    const rx = ox + r.x * CELL;
    const ry = oy + r.y * CELL;
    const rw = r.w * CELL;
    const rh = r.h * CELL;
    const cx = rx + rw / 2;
    const cy = ry + rh / 2;

    const box = (x, y, w, h, fill, stroke = '#2c1a0c') => {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(x + 2, y + 3, w, h);
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x, y, w, h);
    };
    const chair = (x, y) => box(x - 7, y - 7, 14, 14, '#6a4324');
    const rug = (x, y, w, h) => {
      ctx.fillStyle = carpet.fill;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = carpet.trim;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    };
    const shelf = (x, y, w) => {
      box(x, y, w, 14, '#5a361c');
      for (let bx = x + 3; bx < x + w - 3; bx += 4) {
        ctx.fillStyle = rng.pick(['#8c2f2a', '#2f5a7a', '#6e7a3a', '#a0783a', '#4a3a5a']);
        ctx.fillRect(bx, y + 2, 3, 10);
      }
    };

    ctx.save();
    if (r.type === 'foyer') {
      rug(cx - 30, cy - 18, 60, 36);
      box(rx + 10, ry + 10, 40, 12, '#6f4626'); // bench
      ctx.fillStyle = '#4a2e18'; // coat rack
      ctx.beginPath();
      ctx.arc(rx + rw - 18, ry + 18, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.type === 'living') {
      const cw = Math.min(rw - 50, 170);
      const ch = Math.min(rh - 70, 112);
      rug(cx - cw / 2, cy - ch / 2 + 8, cw, ch);
      const tw = Math.max(48, cw * 0.55);
      const th = Math.max(26, ch * 0.38);
      box(cx - tw / 2, cy - th / 2 + 8, tw, th, '#7a4d2b');
      const seats = Math.max(2, Math.floor(tw / 26));
      for (let i = 0; i < seats; i++) {
        const sx = cx - tw / 2 + (tw / seats) * (i + 0.5);
        chair(sx, cy - th / 2 - 4);
        chair(sx, cy + th / 2 + 20);
      }
      drawFireplace(ctx, cx, ry + 14);
      lights.push({ x: cx, y: ry + 26, r: 165 });
      // Armchairs flanking the hearth
      box(cx - 62, ry + 12, 20, 20, '#7b2f2c');
      box(cx + 42, ry + 12, 20, 20, '#7b2f2c');
      if (rh > 200) shelf(rx + 10, ry + rh - 24, Math.min(90, rw * 0.4));
    } else if (r.type === 'tavern_hall') {
      const horizBar = rw > rh * 1.3;
      if (horizBar) {
        const barW = Math.min(rw - 120, 260);
        box(rx + 48, ry + 42, barW, 24, '#6f4222');
        for (let sx = rx + 60; sx < rx + 48 + barW; sx += 32) {
          ctx.fillStyle = '#996439';
          ctx.beginPath();
          ctx.arc(sx, ry + 80, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = 0; i < 3; i++) E.drawBarrel(ctx, rx + 24, ry + 30 + i * 22, 9);
      } else {
        const barH = Math.min(rh - 90, 240);
        box(rx + 42, ry + 48, 24, barH, '#6f4222');
        for (let sy = ry + 60; sy < ry + 48 + barH; sy += 32) {
          ctx.fillStyle = '#996439';
          ctx.beginPath();
          ctx.arc(rx + 80, sy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = 0; i < 3; i++) E.drawBarrel(ctx, rx + 20, ry + 30 + i * 22, 9);
      }
      [
        [rx + rw * 0.56, ry + rh * 0.36],
        [rx + rw * 0.8, ry + rh * 0.36],
        [rx + rw * 0.56, ry + rh * 0.72],
        [rx + rw * 0.8, ry + rh * 0.72]
      ].forEach(([tx, ty]) => {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(tx + 2, ty + 3, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#84542e';
        ctx.beginPath();
        ctx.arc(tx, ty, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#331d0c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.4;
          chair(tx + Math.cos(a) * 29, ty + Math.sin(a) * 29);
        }
      });
      drawFireplace(ctx, rx + rw * 0.68, ry + 14);
      lights.push({ x: rx + rw * 0.68, y: ry + 26, r: 185 });
    } else if (r.type === 'kitchen') {
      drawFireplace(ctx, rx + rw - 36, ry + 14);
      lights.push({ x: rx + rw - 36, y: ry + 24, r: 110 });
      const counterH = Math.min(rh - 64, 120);
      box(rx + rw - 30, ry + 44, 20, counterH, '#8c694a');
      ctx.fillStyle = '#9aa4ad'; // wash basin
      ctx.beginPath();
      ctx.arc(rx + rw - 20, ry + 44 + counterH * 0.6, 6, 0, Math.PI * 2);
      ctx.fill();
      box(cx - 26, cy - 13, 52, 26, '#a37b52');
      chair(cx - 14, cy + 22);
      chair(cx + 14, cy + 22);
      // Pots hanging on the top wall
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#3d3f46';
        ctx.beginPath();
        ctx.arc(rx + 16 + i * 14, ry + 12, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (r.type === 'bedroom') {
      const bx = rx + 16;
      const by = ry + 18;
      box(bx, by, 62, 78, '#5e391e', '#29170a');
      ctx.fillStyle = carpet.fill;
      ctx.fillRect(bx + 4, by + 22, 54, 52);
      ctx.fillStyle = '#ece3d0';
      ctx.fillRect(bx + 6, by + 6, 22, 13);
      ctx.fillRect(bx + 34, by + 6, 22, 13);
      box(bx + 68, by, 18, 18, '#6a4324'); // nightstand
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath();
      ctx.arc(bx + 77, by + 9, 3, 0, Math.PI * 2);
      ctx.fill();
      lights.push({ x: bx + 77, y: by + 9, r: 60 });
      if (rw > 150) box(rx + rw - 30, ry + 16, 18, 52, '#633e22'); // wardrobe
      if (rh > 150) rug(cx - 26, ry + rh - 56, 52, 32);
    } else if (r.type === 'study') {
      shelf(rx + 12, ry + 8, Math.min(rw - 24, 120));
      box(cx - 28, cy - 12, 56, 24, '#734625');
      chair(cx, cy + 22);
      ctx.fillStyle = 'rgba(232, 220, 190, 0.9)';
      ctx.fillRect(cx - 14, cy - 7, 12, 9);
      lights.push({ x: cx + 16, y: cy, r: 90 });
    } else if (r.type === 'storage') {
      const spots = [];
      for (let x = rx + 20; x < rx + rw - 16; x += 22) spots.push([x, ry + 20]);
      for (let y = ry + 44; y < ry + rh - 16; y += 22) spots.push([rx + 20, y]);
      spots.slice(0, 9).forEach(([x, y], i) => {
        if (i % 3 === 1) E.drawBarrel(ctx, x, y, 8.5);
        else E.drawCrate(ctx, x, y, 17, rng.range(-0.12, 0.12));
      });
    }
    ctx.restore();
  }

  function drawFireplace(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = '#545861';
    ctx.fillRect(x - 26, y - 6, 52, 18);
    ctx.strokeStyle = '#1f2126';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x - 26, y - 6, 52, 18);
    ctx.fillStyle = '#ff7b29';
    ctx.beginPath();
    ctx.ellipse(x, y + 5, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe580';
    ctx.beginPath();
    ctx.ellipse(x, y + 5, 5.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function updateDMNotes(data) {
    const notes = data.plan.rooms.map((r) => ({
      num: r.id,
      title: `${r.name}（${r.w * 5} × ${r.h * 5} 尺）`,
      desc: r.desc
    }));
    ui.setDMNotes(notes);
  }

  function buildTXT(seed) {
    if (!lastData) return '';
    const lines = [
      `=== ${lastData.title}（住所室内清单）===`,
      `种子：${seed} | 比例：1 格 = 5 尺`,
      ''
    ];
    lastData.plan.rooms.forEach((r) => lines.push(`[${r.id}] ${r.name} (${r.w * 5}x${r.h * 5} 尺)：${r.desc}`));
    return lines.join('\n');
  }

  const ui = window.VTTUI.initWorkbench({
    activeId: 'dwelling',
    canvas,
    onGenerate: generateDwelling,
    renderAt: (scale) => {
      renderScale = scale;
      if (lastData) renderDwelling(lastData);
    },
    exportScale: 100 / CELL,
    exportName: (seed) => `dwelling-${seed}-vtt.png`,
    exportHint: '按每格 100 像素导出 VTT 高清 PNG（可直接导入 Foundry / Roll20）',
    onExportTXT: (seed) => E.exportTextFile(buildTXT(seed), `dwelling-${seed}-dm.txt`)
  });
})();
