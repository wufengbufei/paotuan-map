/* =========================================================
   奇幻地图 / decor — 标签・城市符号・罗盘・比例尺・装饰框
   标签按优先级防碰撞放置
   ========================================================= */
(function(root){
"use strict";
const NS = root.FMAP = root.FMAP || {};
const C = NS.core, SY = NS.style, R = NS.render;
const {clamp} = C;

const ZH_FONT='"Source Han Serif SC","Noto Serif CJK SC","Songti SC","STSong","SimSun",Georgia,serif';

const WORLD_KM=C.TYPE_KM;

/* 碰撞矩形集合 */
function Occupancy(){ this.rects=[]; }
Occupancy.prototype.hit=function(r){
  for(const o of this.rects){
    if(r.x<o.x+o.w&&r.x+r.w>o.x&&r.y<o.y+o.h&&r.y+r.h>o.y) return true;
  }
  return false;
};
Occupancy.prototype.add=function(r){ this.rects.push(r); };

/* 城市标记 */
function cityMarker(ctx,x,y,size,type,color,ink){
  ctx.save();
  ctx.translate(x,y);
  if(type==='capital'){
    // 双层星
    ctx.fillStyle=color; ctx.strokeStyle=ink; ctx.lineWidth=size*0.12;
    ctx.beginPath();
    for(let k=0;k<8;k++){
      const a=-Math.PI/2+k*Math.PI/4;
      const r=k%2===0?size:size*0.45;
      const px=Math.cos(a)*r, py=Math.sin(a)*r;
      if(k===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0,0,size*0.22,0,Math.PI*2);
    ctx.fillStyle=ink; ctx.fill();
  } else if(type==='city'){
    ctx.fillStyle=color; ctx.strokeStyle=ink; ctx.lineWidth=size*0.14;
    ctx.beginPath(); ctx.arc(0,0,size*0.5,0,Math.PI*2); ctx.fill(); ctx.stroke();
  } else if(type==='port'){
    // 锚形简化：圆点+下横
    ctx.fillStyle=color; ctx.strokeStyle=ink; ctx.lineWidth=size*0.12;
    ctx.beginPath(); ctx.arc(0,-size*0.15,size*0.4,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0,size*0.2); ctx.lineTo(0,size*0.6);
    ctx.moveTo(-size*0.35,size*0.4); ctx.lineTo(size*0.35,size*0.4); ctx.stroke();
  } else {
    // town：小方块
    ctx.fillStyle=color; ctx.strokeStyle=ink; ctx.lineWidth=size*0.12;
    ctx.fillRect(-size*0.32,-size*0.32,size*0.64,size*0.64);
    ctx.strokeRect(-size*0.32,-size*0.32,size*0.64,size*0.64);
  }
  ctx.restore();
}

function markMarker(ctx,x,y,size,icon,ink,paper){
  ctx.save();
  ctx.translate(x,y);
  ctx.strokeStyle=ink; ctx.fillStyle=paper;
  ctx.lineWidth=size*0.12; ctx.lineJoin='round';
  if(icon==='temple'){
    ctx.beginPath();
    ctx.moveTo(-size*0.5,size*0.4); ctx.lineTo(-size*0.5,-size*0.1);
    ctx.lineTo(0,-size*0.5); ctx.lineTo(size*0.5,-size*0.1); ctx.lineTo(size*0.5,size*0.4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if(icon==='ruin'){
    ctx.beginPath();
    ctx.moveTo(-size*0.4,size*0.4); ctx.lineTo(-size*0.4,-size*0.2); ctx.lineTo(-size*0.15,-size*0.2);
    ctx.lineTo(-size*0.15,-size*0.05); ctx.lineTo(size*0.1,-size*0.05); ctx.lineTo(size*0.1,-size*0.25);
    ctx.lineTo(size*0.4,-size*0.25); ctx.lineTo(size*0.4,size*0.4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if(icon==='keep'){
    ctx.strokeRect(-size*0.35,-size*0.35,size*0.7,size*0.75);
    ctx.strokeRect(-size*0.35,-size*0.55,size*0.2,size*0.2);
    ctx.strokeRect(size*0.15,-size*0.55,size*0.2,size*0.2);
  } else { // tower
    ctx.beginPath();
    ctx.moveTo(-size*0.25,size*0.5); ctx.lineTo(-size*0.18,-size*0.35);
    ctx.lineTo(size*0.18,-size*0.35); ctx.lineTo(size*0.25,size*0.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-size*0.3,-size*0.35); ctx.lineTo(size*0.3,-size*0.35); ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 程序化纹章盾徽绘制 ---------- */
function traceShield(ctx,w,h,shape){
  const hw=w/2, hh=h/2;
  ctx.beginPath();
  if(shape==='菱形'){
    ctx.moveTo(0,-hh); ctx.lineTo(hw,0); ctx.lineTo(0,hh); ctx.lineTo(-hw,0); ctx.closePath();
  } else if(shape==='圆盾形'){
    ctx.arc(0,0,Math.min(hw,hh),0,Math.PI*2);
  } else if(shape==='尖盾形'){
    ctx.moveTo(-hw,-hh*0.92); ctx.lineTo(hw,-hh*0.92);
    ctx.quadraticCurveTo(hw,hh*0.35,0,hh);
    ctx.quadraticCurveTo(-hw,hh*0.35,-hw,-hh*0.92);
    ctx.closePath();
  } else {
    // 盾形
    ctx.moveTo(-hw,-hh*0.95); ctx.lineTo(hw,-hh*0.95);
    ctx.lineTo(hw,hh*0.1);
    ctx.quadraticCurveTo(hw*0.82,hh*0.78,0,hh);
    ctx.quadraticCurveTo(-hw*0.82,hh*0.78,-hw,hh*0.1);
    ctx.closePath();
  }
}
function drawEmblem(ctx,x,y,size,spec){
  if(!spec) return;
  const w=size*1.0, h=size*1.18;
  ctx.save();
  ctx.translate(x,y);
  traceShield(ctx,w,h,spec.shape);
  ctx.fillStyle=spec.bgHex||'#244062';
  ctx.fill();
  if(ctx.clip){
    ctx.save();
    traceShield(ctx,w,h,spec.shape);
    ctx.clip();
    ctx.fillStyle=spec.fgHex||'#e2bd5f';
    const d=spec.div;
    ctx.globalAlpha=0.28;
    if(d==='pale') ctx.fillRect(0,-h,w,h*2);
    else if(d==='fess') ctx.fillRect(-w,0,w*2,h);
    else if(d==='bend'){
      ctx.beginPath(); ctx.moveTo(-w,-h); ctx.lineTo(w*0.2,-h); ctx.lineTo(w,h); ctx.lineTo(-w*0.2,h); ctx.closePath(); ctx.fill();
    } else if(d==='chevron'){
      ctx.beginPath(); ctx.moveTo(-w,h*0.45); ctx.lineTo(0,-h*0.25); ctx.lineTo(w,h*0.45); ctx.lineTo(w,h); ctx.lineTo(-w,h); ctx.closePath(); ctx.fill();
    } else if(d==='cross'){
      ctx.fillRect(-w*0.12,-h,w*0.24,h*2);
      ctx.fillRect(-w,-h*0.12,w*2,h*0.24);
    } else if(d==='saltire'){
      ctx.lineWidth=w*0.18; ctx.strokeStyle=spec.fgHex||'#e2bd5f';
      ctx.beginPath(); ctx.moveTo(-w,-h); ctx.lineTo(w,h); ctx.moveTo(w,-h); ctx.lineTo(-w,h); ctx.stroke();
    }
    ctx.globalAlpha=1;
    ctx.restore();
  }
  // 中央纹样
  const cs=size*0.30;
  ctx.fillStyle=spec.fgHex||'#e2bd5f';
  ctx.strokeStyle=spec.fgHex||'#e2bd5f';
  ctx.lineWidth=Math.max(0.8,size*0.06);
  ctx.lineJoin='round'; ctx.lineCap='round';
  const ch=spec.charge;
  if(ch==='star'){
    ctx.beginPath();
    for(let k=0;k<16;k++){
      const a=-Math.PI/2+k*Math.PI/8;
      const rr=k%2===0?cs:cs*0.42;
      if(k===0) ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);
      else ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);
    }
    ctx.closePath(); ctx.fill();
  } else if(ch==='crown'){
    ctx.beginPath();
    ctx.moveTo(-cs*0.9,cs*0.55); ctx.lineTo(-cs*0.95,-cs*0.4);
    ctx.lineTo(-cs*0.35,cs*0.05); ctx.lineTo(0,-cs*0.65);
    ctx.lineTo(cs*0.35,cs*0.05); ctx.lineTo(cs*0.95,-cs*0.4);
    ctx.lineTo(cs*0.9,cs*0.55); ctx.closePath(); ctx.fill();
  } else if(ch==='sword'){
    ctx.beginPath();
    ctx.moveTo(0,-cs*1.0); ctx.lineTo(cs*0.18,cs*0.3); ctx.lineTo(-cs*0.18,cs*0.3); ctx.closePath(); ctx.fill();
    ctx.fillRect(-cs*0.55,cs*0.26,cs*1.1,cs*0.16);
    ctx.fillRect(-cs*0.1,cs*0.42,cs*0.2,cs*0.45);
  } else if(ch==='sun'){
    ctx.beginPath(); ctx.arc(0,0,cs*0.45,0,Math.PI*2); ctx.fill();
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a)*cs*0.6,Math.sin(a)*cs*0.6);
      ctx.lineTo(Math.cos(a)*cs*0.98,Math.sin(a)*cs*0.98); ctx.stroke();
    }
  } else if(ch==='moon'){
    ctx.beginPath(); ctx.arc(-cs*0.1,0,cs*0.72,0.5,Math.PI*2-0.5);
    ctx.quadraticCurveTo(-cs*0.15,0,Math.cos(0.5)*cs*0.72-cs*0.1,Math.sin(0.5)*cs*0.72);
    ctx.closePath(); ctx.fill();
  } else if(ch==='tower'){
    ctx.fillRect(-cs*0.42,-cs*0.4,cs*0.84,cs*1.1);
    ctx.fillRect(-cs*0.52,-cs*0.75,cs*0.26,cs*0.38);
    ctx.fillRect(-cs*0.13,-cs*0.75,cs*0.26,cs*0.38);
    ctx.fillRect(cs*0.26,-cs*0.75,cs*0.26,cs*0.38);
  } else if(ch==='tree'){
    ctx.fillRect(-cs*0.12,cs*0.15,cs*0.24,cs*0.65);
    ctx.beginPath(); ctx.arc(0,-cs*0.22,cs*0.6,0,Math.PI*2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(0,-cs*0.88); ctx.lineTo(cs*0.68,0); ctx.lineTo(0,cs*0.88); ctx.lineTo(-cs*0.68,0); ctx.closePath(); ctx.fill();
  }
  // 金属镶边
  traceShield(ctx,w,h,spec.shape);
  ctx.strokeStyle=spec.trimHex||'#e2bd5f';
  ctx.lineWidth=Math.max(1.0,size*0.08);
  ctx.stroke();
  ctx.restore();
}

/* ---------- 9 类奇观地标矢量图标 ---------- */
function poiMarker(ctx,x,y,size,kind,ink,paper,accent){
  ctx.save();
  ctx.translate(x,y);
  const s=size;
  ctx.strokeStyle=ink; ctx.fillStyle=paper;
  ctx.lineWidth=Math.max(0.7,s*0.13); ctx.lineJoin='round'; ctx.lineCap='round';
  if(kind==='volcano'){
    ctx.beginPath(); ctx.moveTo(-s*0.85,s*0.55); ctx.lineTo(-s*0.25,-s*0.35);
    ctx.lineTo(s*0.25,-s*0.35); ctx.lineTo(s*0.85,s*0.55); ctx.closePath();
    ctx.fillStyle='#5c3a2c'; ctx.fill(); ctx.stroke();
    ctx.fillStyle='#d8522e';
    ctx.beginPath(); ctx.ellipse?ctx.ellipse(0,-s*0.35,s*0.24,s*0.1,0,0,Math.PI*2):ctx.arc(0,-s*0.35,s*0.18,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='rgba(90,70,60,.7)';
    ctx.beginPath(); ctx.moveTo(0,-s*0.5); ctx.quadraticCurveTo(s*0.2,-s*0.85,s*0.5,-s*0.9); ctx.stroke();
  } else if(kind==='ruin'){
    ctx.fillStyle=paper;
    ctx.fillRect(-s*0.65,s*0.35,s*1.3,s*0.2); ctx.strokeRect(-s*0.65,s*0.35,s*1.3,s*0.2);
    ctx.fillRect(-s*0.5,-s*0.45,s*0.22,s*0.8); ctx.strokeRect(-s*0.5,-s*0.45,s*0.22,s*0.8);
    ctx.fillRect(-s*0.1,-s*0.2,s*0.22,s*0.55); ctx.strokeRect(-s*0.1,-s*0.2,s*0.22,s*0.55);
    ctx.fillRect(s*0.3,-s*0.55,s*0.22,s*0.9); ctx.strokeRect(s*0.3,-s*0.55,s*0.22,s*0.9);
  } else if(kind==='tower'){
    ctx.beginPath(); ctx.moveTo(-s*0.32,s*0.6); ctx.lineTo(-s*0.22,-s*0.25);
    ctx.lineTo(0,-s*0.85); ctx.lineTo(s*0.22,-s*0.25); ctx.lineTo(s*0.32,s*0.6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle=accent;
    ctx.beginPath(); ctx.arc(0,-s*0.88,s*0.16,0,Math.PI*2); ctx.fill();
  } else if(kind==='temple'){
    ctx.beginPath(); ctx.moveTo(-s*0.72,-s*0.15); ctx.lineTo(0,-s*0.75); ctx.lineTo(s*0.72,-s*0.15);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillRect(-s*0.55,-s*0.15,s*1.1,s*0.68); ctx.strokeRect(-s*0.55,-s*0.15,s*1.1,s*0.68);
    ctx.beginPath(); ctx.moveTo(-s*0.2,-s*0.15); ctx.lineTo(-s*0.2,s*0.53);
    ctx.moveTo(s*0.2,-s*0.15); ctx.lineTo(s*0.2,s*0.53); ctx.stroke();
  } else if(kind==='keep'){
    ctx.fillRect(-s*0.55,-s*0.25,s*1.1,s*0.8); ctx.strokeRect(-s*0.55,-s*0.25,s*1.1,s*0.8);
    ctx.fillRect(-s*0.55,-s*0.58,s*0.26,s*0.33); ctx.strokeRect(-s*0.55,-s*0.58,s*0.26,s*0.33);
    ctx.fillRect(-s*0.13,-s*0.58,s*0.26,s*0.33); ctx.strokeRect(-s*0.13,-s*0.58,s*0.26,s*0.33);
    ctx.fillRect(s*0.29,-s*0.58,s*0.26,s*0.33); ctx.strokeRect(s*0.29,-s*0.58,s*0.26,s*0.33);
  } else if(kind==='mine'){
    ctx.beginPath(); ctx.moveTo(-s*0.65,s*0.55); ctx.quadraticCurveTo(0,-s*0.85,s*0.65,s*0.55); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle=ink;
    ctx.beginPath(); ctx.moveTo(-s*0.28,s*0.55); ctx.quadraticCurveTo(0,-s*0.15,s*0.28,s*0.55); ctx.closePath(); ctx.fill();
  } else if(kind==='lighthouse'){
    ctx.beginPath(); ctx.moveTo(-s*0.32,s*0.62); ctx.lineTo(-s*0.16,-s*0.5);
    ctx.lineTo(s*0.16,-s*0.5); ctx.lineTo(s*0.32,s*0.62); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle='#c43c2c';
    ctx.fillRect(-s*0.22,-s*0.12,s*0.44,s*0.26);
    ctx.fillStyle='#f4d464';
    ctx.beginPath(); ctx.arc(0,-s*0.58,s*0.18,0,Math.PI*2); ctx.fill(); ctx.stroke();
  } else if(kind==='wreck'){
    ctx.beginPath(); ctx.moveTo(-s*0.7,s*0.28); ctx.lineTo(s*0.65,s*0.02);
    ctx.lineTo(s*0.45,s*0.48); ctx.lineTo(-s*0.55,s*0.52); ctx.closePath();
    ctx.fillStyle='#6b5038'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s*0.05,s*0.15); ctx.lineTo(s*0.22,-s*0.68);
    ctx.moveTo(s*0.12,-s*0.45); ctx.lineTo(-s*0.35,-s*0.15); ctx.stroke();
  } else {
    // lair
    ctx.beginPath(); ctx.arc(0,s*0.05,s*0.58,Math.PI,0);
    ctx.lineTo(s*0.58,s*0.52); ctx.lineTo(-s*0.58,s*0.52); ctx.closePath();
    ctx.fillStyle='#3c2c2c'; ctx.fill(); ctx.stroke();
    ctx.fillStyle='#d85a30';
    ctx.beginPath(); ctx.arc(-s*0.2,s*0.05,s*0.10,0,Math.PI*2); ctx.arc(s*0.2,s*0.05,s*0.10,0,Math.PI*2); ctx.fill();
  }
  ctx.restore();
}

/* 标签布局 + 绘制（支持地理标签旋转与锚点 4 向避让） */
function layoutLabels(ctx,cw,ch,G,P,ST){
  const unit=cw/1000;
  const baseFont=11*unit*(P.labelScale==null?1:P.labelScale);
  const occ=new Occupancy();
  const placed=[];
  const sx=cw/G.gw, sy=ch/G.gh;

  // 按优先级排序（高的先放）
  const labels=(G.labels||[]).slice().sort((a,b)=>b.priority-a.priority);

  for(const L of labels){
    const x=L.x*sx, y=L.y*sy;
    const size=baseFont*(L.scale||1);
    const isWater=(L.kind==='ocean'||L.kind==='bay'||L.kind==='lake'||L.kind==='river');
    const font=(L.italic?'italic ':'')+'700 '+size.toFixed(1)+'px '+ZH_FONT;
    ctx.font=font;
    const tw=ctx.measureText(L.text).width;
    const spread=L.spread?size*0.35:0;
    const w=tw+spread*Math.max(0,L.text.length-1);
    const h=size*1.2;
    const angle=(!L.anchor&&L.angle)?L.angle:0;

    let candidates;
    if(L.anchor){
      // 城市/地标标签：依次尝试 上 / 下 / 右 / 左
      const pad=size*0.75;
      candidates=[
        {px:x, py:y-size*1.05, align:'center'},
        {px:x, py:y+size*1.05, align:'center'},
        {px:x+w/2+pad, py:y, align:'center'},
        {px:x-w/2-pad, py:y, align:'center'}
      ];
    } else {
      candidates=[{px:x, py:y, align:'center'}];
    }

    const ca=Math.abs(Math.cos(angle)), sa=Math.abs(Math.sin(angle));
    const bw=angle?(w*ca+h*sa):w;
    const bh=angle?(w*sa+h*ca):h;

    let chosen=null, chosenRect=null;
    for(const cand of candidates){
      const rect={x:cand.px-bw/2-2,y:cand.py-bh/2-2,w:bw+4,h:bh+4};
      if(rect.x<2||rect.y<2||rect.x+rect.w>cw-2||rect.y+rect.h>ch-2) continue;
      if(occ.hit(rect)) continue;
      chosen=cand; chosenRect=rect; break;
    }
    if(!chosen) continue;
    occ.add(chosenRect);
    placed.push({L,x:chosen.px,y:chosen.py,size,font,isWater,spread,angle});
  }
  return placed;
}

function drawLabels(ctx,cw,ch,G,P,ST){
  if(!P.features.labels){ if(!ctx.isSVG) G._visibleLabels=[]; return; }
  const placed=layoutLabels(ctx,cw,ch,G,P,ST);
  const TS=ST.textStyle;
  const sx=cw/G.gw, sy=ch/G.gh;
  if(!ctx.isSVG){
    G._visibleLabels=placed.map(p=>({L:p.L, gx:p.x/sx, gy:p.y/sy}));
  }
  ctx.textAlign='center'; ctx.textBaseline='middle';
  for(const p of placed){
    ctx.font=p.font;
    let isWater=p.isWater;
    // 全彩样式：若非水域标签落点在海面上（如海峡/小岛旁），自动切为亮字暗描边
    if(!isWater&&ST.id==='realistic'){
      const e1=C.sampleBilinear(G.elev,G.gw,G.gh,p.L.x,p.L.y);
      const e2=C.sampleBilinear(G.elev,G.gw,G.gh,p.x/sx,p.y/sy);
      if(e1<G.sea||e2<G.sea) isWater=true;
    }
    const fill=isWater?(TS.water||TS.fill):TS.fill;
    const halo=isWater?(TS.waterHalo||TS.halo):TS.halo;
    ctx.lineWidth=Math.max(2.4,p.size*0.22);
    ctx.strokeStyle=halo;
    ctx.lineJoin='round';
    ctx.save();
    ctx.translate(p.x,p.y);
    if(p.angle) ctx.rotate(p.angle);
    if(p.spread>0){
      // 逐字拉开
      let cx=-(ctx.measureText(p.L.text).width+p.spread*(p.L.text.length-1))/2;
      ctx.textAlign='left';
      for(const chr of p.L.text){
        ctx.strokeText(chr,cx,0);
        ctx.fillStyle=fill; ctx.fillText(chr,cx,0);
        cx+=ctx.measureText(chr).width+p.spread;
      }
      ctx.textAlign='center';
    } else {
      ctx.strokeText(p.L.text,0,0);
      ctx.fillStyle=fill;
      ctx.fillText(p.L.text,0,0);
    }
    ctx.restore();
  }
}

/* 城市符号、奇观地标与国徽绘制 */
function drawCities(ctx,cw,ch,G,P,ST){
  const sx=cw/G.gw, sy=ch/G.gh, unit=cw/1000;
  const ink=ST.ink;
  const N=G.nations;
  if(P.features.cities){
    for(const c of (G.cities||[])){
      const x=c.x*sx, y=c.y*sy;
      let natCol, edgeCol;
      if(ST.id==='blank'){
        natCol='#ffffff'; edgeCol='#000000';
      } else if(ST.id==='sumi'&&c.type==='capital'){
        natCol='#a83226'; edgeCol='rgba(244,240,228,.95)';
      } else {
        natCol=N&&c.region>=0&&N.list[c.region]
          ?SY.hex(R.hslToRgb(N.list[c.region].hue/360,0.55,0.42))
          :ST.frame.accent;
        edgeCol='rgba(240,235,220,.92)';
      }
      const s=unit*(c.type==='capital'?5.6:c.type==='city'?4:c.type==='port'?3.6:3);
      cityMarker(ctx,x,y,s,c.type==='port'?'port':c.type,natCol,edgeCol);
    }
    // 国徽：绘制在首都旁
    if(P.features.emblems!==false&&N&&N.list&&NS.lore&&NS.lore.emblemSpecFor&&!ctx.isSVG){
      const eSize=unit*10.5;
      for(const nItem of N.list){
        if(nItem.cells<12) continue;
        const cap=(G.cities||[]).find(c=>c.region===nItem.id&&c.type==='capital');
        if(!cap) continue;
        const spec=NS.lore.emblemSpecFor(P.seed,nItem.id);
        drawEmblem(ctx,cap.x*sx+eSize*1.02,cap.y*sy+eSize*0.2,eSize,spec);
      }
    }
  }
  // 奇观地标（POI）
  if(P.features.pois!==false&&(G.pois||[]).length){
    const pSize=unit*4.8;
    const pPaper=SY.hex(ST.paper);
    const pAcc=ST.frame.accent;
    for(const po of G.pois){
      poiMarker(ctx,po.x*sx,po.y*sy,pSize,po.kind,ink,pPaper,pAcc);
    }
  }
  // 手动地标
  for(const m of (G.marks||[])){
    const x=m.x*sx, y=m.y*sy;
    markMarker(ctx,x,y,unit*4,m.icon,ink,SY.hex(ST.paper));
  }
}

/* 罗盘玫瑰 */
function drawCompass(ctx,cw,ch,G,P,ST){
  if(!P.features.compass)return;
  const unit=cw/1000;
  const r=26*unit;
  const x=cw-r-34*unit, y=ch-r-34*unit;
  const ink=ST.frame.color, acc=ST.frame.accent;
  ctx.save();
  ctx.translate(x,y);
  ctx.lineWidth=Math.max(0.5,unit*0.8);
  ctx.beginPath(); ctx.arc(0,0,r*1.04,0,Math.PI*2);
  ctx.fillStyle=SY.rgba(ST.paper,0.72); ctx.fill();
  ctx.strokeStyle=SY.rgba(R.hexToRgb(ink),0.75);
  ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0,0,r*0.86,0,Math.PI*2); ctx.stroke();
  for(let k=0;k<32;k++){
    const a=k*Math.PI/16, L=(k%4===0)?r*0.14:r*0.07;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*r*0.86,Math.sin(a)*r*0.86);
    ctx.lineTo(Math.cos(a)*(r*0.86-L),Math.sin(a)*(r*0.86-L));
    ctx.stroke();
  }
  for(let k=0;k<8;k++){
    const a=-Math.PI/2+k*Math.PI/4;
    const long=(k%2===0), rr=long?r*0.80:r*0.50;
    const w=long?0.16:0.11;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);
    ctx.lineTo(Math.cos(a+w)*r*0.20,Math.sin(a+w)*r*0.20);
    ctx.lineTo(Math.cos(a-w)*r*0.20,Math.sin(a-w)*r*0.20);
    ctx.closePath();
    ctx.fillStyle=(k===0)?SY.rgba(R.hexToRgb(acc),0.95):
                  (k%2===0?SY.rgba(R.hexToRgb(ink),0.72):SY.rgba(R.hexToRgb(ink),0.38));
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0,0,r*0.075,0,Math.PI*2);
  ctx.fillStyle=SY.rgba(R.hexToRgb(ink),0.8); ctx.fill();
  ctx.font=`700 ${11*unit}px ${ZH_FONT}`;
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillStyle=SY.rgba(R.hexToRgb(ink),0.9);
  ctx.fillText('北',0,-r*1.02-7*unit);
  ctx.restore();
}

/* 比例尺 */
function niceRound(v){
  const p=Math.pow(10,Math.floor(Math.log10(v)));
  const t=v/p;
  if(t<1.5)return p; if(t<3)return 2*p; if(t<7)return 5*p; return 10*p;
}
function drawScaleBar(ctx,cw,ch,G,P,ST){
  if(!P.features.scalebar)return;
  const unit=cw/1000;
  const km= WORLD_KM[G.worldType]||3000;
  const barKm=niceRound(km/4);
  const w=cw*(barKm/km);
  const x=34*unit, y=ch-30*unit;
  const ink=ST.frame.color;
  ctx.save();
  ctx.fillStyle=SY.rgba(ST.paper,0.7);
  ctx.fillRect(x-8*unit,y-16*unit,w+16*unit,26*unit);
  ctx.strokeStyle=SY.rgba(R.hexToRgb(ink),0.85);
  ctx.lineWidth=Math.max(0.6,unit*0.9);
  const seg=4;
  for(let k=0;k<seg;k++){
    ctx.fillStyle=k%2?SY.rgba(R.hexToRgb(ink),0.85):SY.rgba(ST.paper,0.7);
    ctx.fillRect(x+w*k/seg,y-4*unit,w/seg,8*unit);
    ctx.strokeRect(x+w*k/seg,y-4*unit,w/seg,8*unit);
  }
  ctx.font=`700 ${8.5*unit}px ${ZH_FONT}`;
  ctx.fillStyle=SY.rgba(R.hexToRgb(ink),0.9);
  ctx.textAlign='center'; ctx.textBaseline='top';
  ctx.fillText('0',x,y+7*unit);
  ctx.fillText(String(barKm/2),x+w/2,y+7*unit);
  ctx.fillText(barKm+' 公里',x+w,y+7*unit);
  ctx.restore();
}

/* 经典图集分度装饰边框 */
function drawFrame(ctx,cw,ch,G,P,ST){
  if(!P.features.frame)return;
  const unit=cw/1000;
  const ink=ST.frame.color, acc=ST.frame.accent;
  const m=7*unit, band=4.5*unit, m2=m+band;
  const darkCol=SY.rgba(R.hexToRgb(ink),0.88);
  const lightCol=SY.rgba(ST.paper,0.82);
  ctx.save();
  // 黑白交替分度带（对齐经纬 12×6 分格）
  const nLon=12, nLat=6;
  const innerW=cw-2*m2, innerH=ch-2*m2;
  for(let k=0;k<nLon;k++){
    const x0=m2+innerW*k/nLon, w=innerW/nLon;
    ctx.fillStyle=(k%2===0)?darkCol:lightCol;
    ctx.fillRect(x0,m,w,band);
    ctx.fillStyle=(k%2===1)?darkCol:lightCol;
    ctx.fillRect(x0,ch-m2,w,band);
  }
  for(let k=0;k<nLat;k++){
    const y0=m2+innerH*k/nLat, h=innerH/nLat;
    ctx.fillStyle=(k%2===0)?darkCol:lightCol;
    ctx.fillRect(m,y0,band,h);
    ctx.fillStyle=(k%2===1)?darkCol:lightCol;
    ctx.fillRect(cw-m2,y0,band,h);
  }
  // 四角徽块
  ctx.fillStyle=SY.rgba(R.hexToRgb(acc),0.90);
  ctx.fillRect(m,m,band,band); ctx.fillRect(cw-m2,m,band,band);
  ctx.fillRect(m,ch-m2,band,band); ctx.fillRect(cw-m2,ch-m2,band,band);

  // 外框线 + 内框线 + 细装饰线
  ctx.strokeStyle=darkCol;
  ctx.lineWidth=Math.max(1.0,unit*1.05);
  ctx.strokeRect(m,m,cw-2*m,ch-2*m);
  ctx.lineWidth=Math.max(0.7,unit*0.75);
  ctx.strokeRect(m2,m2,cw-2*m2,ch-2*m2);
  ctx.lineWidth=Math.max(0.4,unit*0.42);
  const m3=m2+2.6*unit;
  ctx.strokeRect(m3,m3,cw-2*m3,ch-2*m3);

  // 四角花饰
  const cs=12*unit;
  ctx.strokeStyle=SY.rgba(R.hexToRgb(acc),0.92);
  ctx.lineWidth=Math.max(0.8,unit*0.85);
  for(const [cx,cy,dx,dy] of [[m3,m3,1,1],[cw-m3,m3,-1,1],[m3,ch-m3,1,-1],[cw-m3,ch-m3,-1,-1]]){
    ctx.beginPath();
    ctx.moveTo(cx+dx*cs,cy);
    ctx.quadraticCurveTo(cx,cy,cx,cy+dy*cs);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx+dx*2.4*unit,cy+dy*2.4*unit,1.4*unit,0,Math.PI*2);
    ctx.fillStyle=SY.rgba(R.hexToRgb(acc),0.92); ctx.fill();
  }
  ctx.restore();
}

/* 标题题签 */
function drawTitle(ctx,cw,ch,G,P,ST){
  if(!P.features.title||!G.title)return;
  const unit=cw/1000;
  const ink=ST.frame.color, acc=ST.frame.accent;
  const size=17*unit;
  ctx.save();
  ctx.font=`700 ${size}px ${ZH_FONT}`;
  const tw=ctx.measureText(G.title).width;
  const padX=22*unit, padY=10*unit;
  const w=tw+padX*2, h=size+padY*2;
  // 与原站相同：题签放在地图左上角，而不是地图正中央
  const x=Math.max(w/2+18*unit, 88*unit), y=m_top(ch,unit)+h/2+2*unit;
  ctx.fillStyle=SY.rgba(ST.paper,0.88);
  ctx.fillRect(x-w/2,y-h/2,w,h);
  ctx.strokeStyle=SY.rgba(R.hexToRgb(ink),0.9);
  ctx.lineWidth=Math.max(1,unit*1.0);
  ctx.strokeRect(x-w/2,y-h/2,w,h);
  ctx.lineWidth=Math.max(0.5,unit*0.4);
  ctx.strokeRect(x-w/2+3*unit,y-h/2+3*unit,w-6*unit,h-6*unit);
  // 两端菱形
  ctx.strokeStyle=SY.rgba(R.hexToRgb(acc),0.9);
  for(const sgn of [-1,1]){
    const dx=x+sgn*(w/2+10*unit);
    ctx.beginPath();
    ctx.moveTo(dx,y-5*unit); ctx.lineTo(dx+sgn*5*unit,y);
    ctx.lineTo(dx,y+5*unit); ctx.lineTo(dx-sgn*5*unit,y);
    ctx.closePath(); ctx.stroke();
  }
  ctx.fillStyle=SY.rgba(R.hexToRgb(ink),0.95);
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(G.title,x,y+unit*0.5);
  ctx.restore();
}
function m_top(ch,unit){ return 12*unit; }

/* 主入口 */
function draw(ctx,cw,ch,G,P,ST,opt){
  opt=opt||{};
  drawCities(ctx,cw,ch,G,P,ST);
  drawLabels(ctx,cw,ch,G,P,ST);
  drawCompass(ctx,cw,ch,G,P,ST);
  drawScaleBar(ctx,cw,ch,G,P,ST);
  drawFrame(ctx,cw,ch,G,P,ST);
  drawTitle(ctx,cw,ch,G,P,ST);
}

NS.decor={draw,drawLabels,drawCompass,drawScaleBar,drawFrame,drawTitle,
          cityMarker,markMarker,poiMarker,drawEmblem,layoutLabels,Occupancy};
})(typeof self!=='undefined'?self:this);
