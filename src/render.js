/* =========================================================
   奇幻地图 / render — Canvas 高精渲染（亚像素连续生物群系 / 瑞士晕渲 / 矢量海岸波纹）
   ========================================================= */
(function(root){
"use strict";
const NS = root.FMAP = root.FMAP || {};
const C = NS.core, B = NS.biome, SY = NS.style;
const {clamp} = C;
const BI = B.BIOME;
const isLandB = b=>b>=B.LAND_MIN||b===BI.RIVER;

const toDisplay=(pts,sx,sy)=>pts.map(p=>[(p[0]+0.5)*sx,(p[1]+0.5)*sy]);

function sm(e0,e1,v){
  const t=(v-e0)/((e1-e0)||1e-9);
  if(t<=0) return 0;
  if(t>=1) return 1;
  return t*t*(3-2*t);
}

function regionLoops(G,pred,sx,sy,smooth){
  return C.contourMask(i=>pred(G.biome[i]),G.gw,G.gh)
    .filter(l=>l.length>=8)
    .map(l=>toDisplay(C.chaikin(l,smooth==null?1:smooth,true),sx,sy));
}

function landLoops(G,sx,sy,clip,mode){
  mode=mode||'crisp';
  const key=[G.gw,G.gh,G.sea,G._rev||0,clip?1:0,mode].join('|');
  if(!G._coast) G._coast={};
  if(!G._coast[key]){
    const gw=G.gw, gh=G.gh, elev=G.elev;
    const raw=C.contourLevel((x,y)=>elev[y*gw+x],gw,gh,{interp:true,level:G.sea,clip:!!clip});
    const smoothPass = mode==='smooth' ? 1 : 0;
    const chains=smoothPass>0
      ? raw.map(o=>({pts:C.chaikin(o.pts,smoothPass,o.closed),closed:o.closed}))
      : raw;
    G._coast[key]=chains.filter(o=>o.pts.length>=6);
  }
  return G._coast[key].map(o=>({pts:toDisplay(o.pts,sx,sy),closed:o.closed}));
}
function landFills(G,sx,sy,mode){ return landLoops(G,sx,sy,false,mode).map(o=>o.pts); }

function coastalRipples(G,sx,sy){
  const key=[G.gw,G.gh,G.sea,G._rev||0].join('|');
  if(!G._ripples||G._ripples.key!==key){
    const gw=G.gw, gh=G.gh, elev=G.elev, sea=G.sea;
    const offs=[0.014,0.036,0.068];
    const rings=offs.map(d=>{
      const lv=sea-d;
      if(lv<=0.002) return [];
      return C.contourLevel((x,y)=>elev[y*gw+x],gw,gh,{interp:true,level:lv,clip:true})
        .filter(o=>o.pts.length>=6)
        .map(o=>({pts:C.chaikin(o.pts,1,o.closed),closed:o.closed}));
    });
    G._ripples={key,rings};
  }
  return G._ripples.rings.map(arr=>arr.map(o=>({pts:toDisplay(o.pts,sx,sy),closed:o.closed})));
}

function tracePath(ctx,loop,close){
  ctx.moveTo(loop[0][0],loop[0][1]);
  for(let i=1;i<loop.length;i++) ctx.lineTo(loop[i][0],loop[i][1]);
  if(close!==false) ctx.closePath();
}
function strokeLoops(ctx,loops,color,width,close){
  if(!loops.length)return;
  ctx.strokeStyle=color; ctx.lineWidth=width; ctx.lineJoin='round'; ctx.lineCap='round';
  ctx.beginPath();
  loops.forEach(l=>tracePath(ctx,l,close));
  ctx.stroke();
}
function fillLoops(ctx,loops,color){
  if(!loops.length)return;
  ctx.fillStyle=color;
  ctx.beginPath();
  loops.forEach(l=>tracePath(ctx,l,true));
  ctx.fill('evenodd');
}

/* ---------- 地形梯度与 AO 缓存（分辨率无关 Sobel） ---------- */
function getRelief(F){
  const key=[F.gw,F.gh,F.sea,F._rev||0].join('|');
  if(F._relief&&F._relief.key===key) return F._relief;
  const {gw,gh,elev,wrap}=F;
  const n=gw*gh;
  const gradX=new Float32Array(n);
  const gradY=new Float32Array(n);
  const scale=gw/420;
  for(let y=0;y<gh;y++){
    const yu=(y>0?y-1:0)*gw, y0=y*gw, yd=(y<gh-1?y+1:gh-1)*gw;
    for(let x=0;x<gw;x++){
      let xl=x-1, xr=x+1;
      if(wrap){ if(xl<0)xl+=gw; if(xr>=gw)xr-=gw; }
      else { if(xl<0)xl=0; if(xr>=gw)xr=gw-1; }
      const i=y0+x;
      const gx=(elev[yu+xr]+2*elev[y0+xr]+elev[yd+xr]-(elev[yu+xl]+2*elev[y0+xl]+elev[yd+xl]))*0.125*scale;
      const gy=(elev[yd+xl]+2*elev[yd+x]+elev[yd+xr]-(elev[yu+xl]+2*elev[yu+x]+elev[yu+xr]))*0.125*scale;
      gradX[i]=gx; gradY[i]=gy;
    }
  }
  const blur=C.smoothField(elev,gw,gh,2);
  const ao=new Float32Array(n);
  for(let i=0;i<n;i++) ao[i]=elev[i]-blur[i];
  F._relief={key,gradX,gradY,ao};
  return F._relief;
}

let _tileCache={seed:null,tn:null};
function getTileNoise(seed){
  if(_tileCache.seed===seed&&_tileCache.tn) return _tileCache.tn;
  const tn=C.makeTileNoise(seed^0x7a3f19,256);
  _tileCache={seed,tn};
  return tn;
}

/* 山体阴影（西北光，兼容外部调用） */
function shadeAt(x,y,F){
  const rel=getRelief(F);
  const i=Math.max(0,Math.min(F.gw-1,y))*F.gw+Math.max(0,Math.min(F.gw-1,x));
  const nl=(-rel.gradX[i]-rel.gradY[i])*0.707;
  return clamp(0.5+nl*8.5,0,1);
}
const vnoise=C.vnoise;

/* ---------- 亚像素高精栅格渲染 ---------- */
function renderRaster(ctx,cw,ch,G,P,ST,F,fast){
  if(ctx.isSVG){ renderVectorFills(ctx,cw,ch,G,P,ST); return; }
  F=F||G;
  const {gw,gh,elev,sea,temp,precip,lakeMask,exposure,wrap}=F;
  const rw=fast?Math.max(640,Math.round(cw*0.5)):cw;
  const rh=fast?Math.max(360,Math.round(ch*0.5)):ch;

  const off=document.createElement('canvas'); off.width=rw; off.height=rh;
  const octx=off.getContext('2d');
  const img=octx.createImageData(rw,rh);
  const data=img.data;

  const PAL=ST.pal;
  const cDeep=PAL[BI.DEEP], cSea=PAL[BI.SEA], cShallow=PAL[BI.SHALLOW], cLake=PAL[BI.LAKE];
  const cBeach=PAL[BI.BEACH], cDesert=PAL[BI.DESERT], cSteppe=PAL[BI.STEPPE], cSav=PAL[BI.SAVANNA];
  const cGrass=PAL[BI.GRASS], cShrub=PAL[BI.SHRUB], cWet=PAL[BI.WETLAND];
  const cForest=PAL[BI.FOREST], cRain=PAL[BI.RAINFOREST], cTaiga=PAL[BI.TAIGA];
  const cTundra=PAL[BI.TUNDRA], cRock=PAL[BI.ROCK], cSnow=PAL[BI.SNOW], cIce=PAL[BI.ICE];

  const shadeOn=P.features.shade&&ST.shade;
  const shadeStr=ST.shadeStrength==null?1:ST.shadeStrength;
  const tint=ST.shadeTint||{sun:[255,248,230],shadow:[34,54,82]};
  const sunR=tint.sun[0], sunG=tint.sun[1], sunB=tint.sun[2];
  const shR=tint.shadow[0], shG=tint.shadow[1], shB=tint.shadow[2];

  const relief=getRelief(F);
  const gradX=relief.gradX, gradY=relief.gradY, aoArr=relief.ao;
  const tn=getTileNoise(P.seed||0);
  const tVal=tn.val, tGx=tn.gx, tGy=tn.gy, tSz=tn.size, tMask=tn.mask;

  const hasLakes=!!(lakeMask&&P.features.lakes!==false);
  const hasIce=!!(F.seaice&&ST.ice&&P.features.seaice!==false);
  const seaIceArr=hasIce?F.seaice:null;
  const icCol=ST.ice?ST.ice.col:null, icA=ST.ice?ST.ice.a:0;

  const F_mtn=!!P.features.mountains;
  const F_des=!!P.features.deserts;
  const F_for=!!P.features.forests;
  const F_wet=!!P.features.wetlands;
  const F_snow=!!P.features.snow;
  const F_snowf=!!P.features.snowfield;

  const invSea=1/Math.max(0.001,1-sea);
  const invSeaD=1/Math.max(0.001,sea*0.92);
  const isReal=ST.id==='realistic';
  const isAnt=ST.id==='antique';
  const isPict=ST.id==='pictorial';
  const isSumi=ST.id==='sumi';
  const isBlank=ST.id==='blank';
  const hasTex=ST.texture!=='none';
  const hasHaze=!!ST.haze;

  const km=(C.TYPE_KM&&C.TYPE_KM[F.worldType])||3000;
  const widenF=clamp(1500/km,0.08,1);
  const shelfF=clamp(2500/km,0.25,1);
  const bW=0.045+0.030*widenF, bN=0.045*widenF;
  const sW=0.04+0.05*shelfF, sN=0.04*shelfF;

  const sxScale=gw/rw, syScale=gh/rh;
  const mScale1=tSz*2.8/rw, mScale2=tSz*9.5/rw;
  const kShade=10.5*shadeStr;
  const grainAmp=isBlank?0:(isAnt||isPict?0.055:(isSumi?0.048:0.042));

  for(let fy=0;fy<rh;fy++){
    const cy=(fy+0.5)*syScale-0.5;
    let y0=Math.floor(cy), ty=cy-y0;
    if(y0<0){ y0=0; ty=0; }
    let y1=y0+1;
    if(y1>=gh){ y1=gh-1; if(y0>=gh) y0=gh-1; }
    const wy0=1-ty, wy1=ty;
    const row0=y0*gw, row1=y1*gw;
    const my1=((fy*mScale1)|0)&tMask, my2=((fy*mScale2)|0)&tMask;
    const mr1=my1*tSz, mr2=my2*tSz;

    for(let fx=0;fx<rw;fx++){
      const cx=(fx+0.5)*sxScale-0.5;
      let x0=Math.floor(cx), tx=cx-x0, x1;
      if(wrap){
        x0=((x0%gw)+gw)%gw;
        x1=(x0+1)%gw;
      } else {
        if(x0<0){ x0=0; tx=0; }
        x1=x0+1;
        if(x1>=gw){ x1=gw-1; if(x0>=gw) x0=gw-1; }
      }
      const wx0=1-tx, wx1=tx;
      const w00=wx0*wy0, w10=wx1*wy0, w01=wx0*wy1, w11=wx1*wy1;
      const i00=row0+x0, i10=row0+x1, i01=row1+x0, i11=row1+x1;

      const e=elev[i00]*w00+elev[i10]*w10+elev[i01]*w01+elev[i11]*w11;
      const mx1=((fx*mScale1)|0)&tMask, mx2=((fx*mScale2)|0)&tMask;
      const mn1=tVal[mr1+mx1], mn2=tVal[mr2+mx2];

      let r,g,bl;
      if(e<sea){
        // 海洋：3 段平滑等深线渐层
        const xpo=exposure?(exposure[i00]*w00+exposure[i10]*w10+exposure[i01]*w01+exposure[i11]*w11):0;
        const shelf=xpo<0?sW:(xpo>0?sN:0.04);
        const depth=sea-e;
        const t1=sm(0,shelf*1.35,depth);
        const t2=sm(shelf*0.9,Math.max(shelf*1.5,0.18),depth);
        r=cShallow[0]+(cSea[0]-cShallow[0])*t1;
        g=cShallow[1]+(cSea[1]-cShallow[1])*t1;
        bl=cShallow[2]+(cSea[2]-cShallow[2])*t1;
        r+=(cDeep[0]-r)*t2;
        g+=(cDeep[1]-g)*t2;
        bl+=(cDeep[2]-bl)*t2;

        const dd=clamp(depth*invSeaD,0,1);
        if(isReal){
          // 浅海微亮 + 海底地形弱晕渲
          const glow=Math.exp(-depth*38)*0.16;
          r+=(190-r)*glow; g+=(226-g)*glow; bl+=(240-bl)*glow;
          const gx=gradX[i00]*w00+gradX[i10]*w10+gradX[i01]*w01+gradX[i11]*w11;
          const gy=gradY[i00]*w00+gradY[i10]*w10+gradY[i01]*w01+gradY[i11]*w11;
          const bathy=clamp((-gx-gy)*2.2,-0.08,0.08);
          r*=1+bathy; g*=1+bathy; bl*=1+bathy;
          const tw=mn1*0.04+mn2*0.02; r*=1+tw; g*=1+tw; bl*=1+tw;
        } else if(isAnt||isPict){
          const f=1-0.06*dd+mn1*0.03+mn2*0.022;
          r*=f; g*=f; bl*=f-0.01*dd;
        } else if(isSumi){
          const f=1-0.14*dd+mn1*0.025;
          r*=f; g*=f; bl*=f;
        } else {
          const f=1-0.04*dd;
          r*=f; g*=f; bl*=f;
        }

        if(hasIce){
          const icRaw=seaIceArr[i00]*w00+seaIceArr[i10]*w10+seaIceArr[i01]*w01+seaIceArr[i11]*w11;
          if(icRaw>0.02){
            const icEdge=icRaw+mn1*0.18+mn2*0.09;
            const a=sm(0.06,0.22,icEdge)*clamp(icRaw*1.18,0,1)*icA;
            if(a>0.005){
              const txI=1+mn2*0.12+mn1*0.06;
              r+=(icCol[0]*txI-r)*a;
              g+=(icCol[1]*txI-g)*a;
              bl+=(icCol[2]*(0.98+mn2*0.08)-bl)*a;
            }
          }
        }
      } else {
        // 湖泊检测
        const lakeVal=hasLakes?(lakeMask[i00]*w00+lakeMask[i10]*w10+lakeMask[i01]*w01+lakeMask[i11]*w11):0;
        if(lakeVal>0.5){
          r=cLake[0]; g=cLake[1]; bl=cLake[2];
          if(lakeVal<0.74){
            const sh=(0.74-lakeVal)/0.24*0.12;
            r+=(225-r)*sh; g+=(235-g)*sh; bl+=(240-bl)*sh;
          }
          if(isAnt){ const f=1+mn2*0.025; r*=f; g*=f; bl*=f; }
        } else {
          // 陆地：连续亚像素 Whittaker 生物群系混合
          const h=clamp((e-sea)*invSea,0,1);
          const t=temp[i00]*w00+temp[i10]*w10+temp[i01]*w01+temp[i11]*w11;
          const p=precip[i00]*w00+precip[i10]*w10+precip[i01]*w01+precip[i11]*w11;
          const xpo=exposure?(exposure[i00]*w00+exposure[i10]*w10+exposure[i01]*w01+exposure[i11]*w11):0;
          const gx=gradX[i00]*w00+gradX[i10]*w10+gradX[i01]*w01+gradX[i11]*w11;
          const gy=gradY[i00]*w00+gradY[i10]*w10+gradY[i01]*w01+gradY[i11]*w11;
          const slope=Math.hypot(gx,gy);

          // 海岸附近微扰归零，内部生物群系边界更自然
          const coastFade=clamp((h-0.01)/0.035,0,1);
          const hp=h+mn1*0.022*coastFade;
          const tp=t+mn1*1.4*coastFade;
          const pp=p+mn1*0.055*coastFade;

          // 温带色 (7..18)
          const dT=F_des?cDesert:cSteppe;
          const fT=F_for?cForest:cGrass;
          let tr=dT[0], tg=dT[1], tb=dT[2];
          let w=sm(0.14,0.22,pp);
          tr+=(cSteppe[0]-tr)*w; tg+=(cSteppe[1]-tg)*w; tb+=(cSteppe[2]-tb)*w;
          w=sm(0.26,0.34,pp);
          tr+=(cGrass[0]-tr)*w; tg+=(cGrass[1]-tg)*w; tb+=(cGrass[2]-tb)*w;
          w=sm(0.50,0.62,pp);
          tr+=(fT[0]-tr)*w; tg+=(fT[1]-tg)*w; tb+=(fT[2]-tb)*w;

          // 热带色 (>=18)
          const dW=F_des?cDesert:cSav;
          const fW=F_for?cForest:cGrass;
          const rW=F_for?cRain:cGrass;
          let wr=dW[0], wg=dW[1], wb=dW[2];
          w=sm(0.12,0.20,pp);
          wr+=(cSav[0]-wr)*w; wg+=(cSav[1]-wg)*w; wb+=(cSav[2]-wb)*w;
          w=sm(0.24,0.32,pp);
          wr+=(cShrub[0]-wr)*w; wg+=(cShrub[1]-wg)*w; wb+=(cShrub[2]-wb)*w;
          w=sm(0.39,0.49,pp);
          wr+=(fW[0]-wr)*w; wg+=(fW[1]-wg)*w; wb+=(fW[2]-wb)*w;
          w=sm(0.64,0.75,pp);
          wr+=(rW[0]-wr)*w; wg+=(rW[1]-wg)*w; wb+=(rW[2]-wb)*w;

          // 亚寒带色 (0.5..7)
          const fB=F_for?cTaiga:cTundra;
          let br=cTundra[0], bg=cTundra[1], bb=cTundra[2];
          w=sm(0.29,0.40,pp);
          br+=(fB[0]-br)*w; bg+=(fB[1]-bg)*w; bb+=(fB[2]-bb)*w;

          // 极地色 (<0.5)
          const wIce=F_snowf?sm(-7.5,-10.5,tp):0;
          const fr=cTundra[0]+(cIce[0]-cTundra[0])*wIce;
          const fg=cTundra[1]+(cIce[1]-cTundra[1])*wIce;
          const fb=cTundra[2]+(cIce[2]-cTundra[2])*wIce;

          // 温度带平滑混合
          const wBT=sm(5.5,8.5,tp);
          const wTW=sm(16.2,19.8,tp);
          const wFB=sm(-0.8,1.8,tp);
          let mr=fr+(br-fr)*wFB;
          let mg=fg+(bg-fg)*wFB;
          let mb=fb+(bb-fb)*wFB;
          const midR=br+(tr-br)*wBT, midG=bg+(tg-bg)*wBT, midB=bb+(tb-bb)*wBT;
          const warmR=midR+(wr-midR)*wTW, warmG=midG+(wg-midG)*wTW, warmB=midB+(wb-midB)*wTW;
          r=mr+(warmR-mr)*wFB;
          g=mg+(warmG-mg)*wFB;
          bl=mb+(warmB-mb)*wFB;

          // 湿地混合
          if(F_wet&&h<0.16&&pp>0.68){
            const ww=sm(0.16,0.08,h)*sm(0.68,0.78,pp)*sm(0,2.5,tp);
            r+=(cWet[0]-r)*ww; g+=(cWet[1]-g)*ww; bl+=(cWet[2]-bl)*ww;
          }

          // 沙滩混合
          const bLim=xpo<0?bW:(xpo>0?bN:0.045);
          const beachW=(1-sm(bLim*0.55,bLim*1.35,h))*sm(-0.5,1.5,tp);
          if(beachW>0.005){
            r+=(cBeach[0]-r)*beachW; g+=(cBeach[1]-g)*beachW; bl+=(cBeach[2]-bl)*beachW;
          }

          // 山岩与坡度感知积雪
          if(F_mtn&&hp>0.52){
            const rockW=sm(0.55,0.66,hp);
            if(rockW>0.005){
              r+=(cRock[0]-r)*rockW; g+=(cRock[1]-g)*rockW; bl+=(cRock[2]-bl)*rockW;
            }
            if(F_snow&&hp>0.73){
              const slopePenalty=sm(0.055,0.14,slope)*0.65;
              const coldOk=sm(-1.0,-5.5,tp);
              const snowAlt=sm(0.75,0.85,hp);
              const snowW=coldOk*snowAlt*(1-slopePenalty);
              if(snowW>0.005){
                r+=(cSnow[0]-r)*snowW; g+=(cSnow[1]-g)*snowW; bl+=(cSnow[2]-bl)*snowW;
              }
            }
          }

          // 瑞士风格多向连续晕渲 + 微法线 + 谷地 AO
          if(shadeOn){
            const mAmp=0.020*(0.35+0.65*clamp(h*1.4,0,1))*(isBlank?0.55:1);
            const tgx=gx+tGx[mr2+mx2]*mAmp;
            const tgy=gy+tGy[mr2+mx2]*mAmp;
            const nxx=-tgx*kShade, nyy=-tgy*kShade;
            const invL=1/Math.sqrt(nxx*nxx+nyy*nyy+1);
            const nz=invL, nx=nxx*invL, ny=nyy*invL;
            const dKey=Math.max(0,nx*-0.52+ny*-0.52+nz*0.675);
            const dFill=Math.max(0,nx*-0.76+ny*-0.22+nz*0.61)*0.5+Math.max(0,nx*-0.22+ny*-0.76+nz*0.61)*0.5;
            const lit=0.74*dKey+0.26*dFill;
            const ao=aoArr[i00]*w00+aoArr[i10]*w10+aoArr[i01]*w01+aoArr[i11]*w11;
            const aoTerm=clamp(ao*14,-0.22,0.18);
            const delta=(lit-0.66+aoTerm)*(isBlank?0.65:1);
            if(delta>0){
              const amt=clamp(delta*0.62,0,0.34);
              r+=(sunR-r)*amt; g+=(sunG-g)*amt; bl+=(sunB-bl)*amt;
            } else {
              const amt=clamp(-delta*0.92,0,0.52);
              r+=(shR-r)*amt; g+=(shG-g)*amt; bl+=(shB-bl)*amt;
            }
          }

          // 细微材质颗粒
          if(hasTex){
            const gMul=1+mn2*grainAmp;
            r*=gMul; g*=gMul; bl*=gMul;
          }

          // 高山大气雾化
          if(hasHaze){
            const haze=clamp((h-0.66)/0.34,0,1)*0.17;
            r+=(230-r)*haze; g+=(234-g)*haze; bl+=(236-bl)*haze;
            const low=clamp((0.18-h)/0.18,0,1)*0.055;
            r*=1-low; g*=1-low*0.8; bl*=1-low*0.6;
          }
        }
      }

      const j=(fy*rw+fx)*4;
      data[j]=r<0?0:r>255?255:r;
      data[j+1]=g<0?0:g>255?255:g;
      data[j+2]=bl<0?0:bl>255?255:bl;
      data[j+3]=255;
    }
  }
  octx.putImageData(img,0,0);
  if(rw===cw&&rh===ch){
    ctx.drawImage(off,0,0);
  } else {
    ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
    ctx.drawImage(off,0,0,cw,ch);
  }
}

/* ---------- 扁平 ---------- */
function renderFlat(ctx,cw,ch,G,P,ST,F){
  if(ctx.isSVG){ renderVectorTiers(ctx,cw,ch,G,P,ST); return; }
  F=F||G;
  const {gw,gh,sea,biome,elev}=F;
  const off=document.createElement('canvas'); off.width=gw; off.height=gh;
  const octx=off.getContext('2d'); const img=octx.createImageData(gw,gh);
  const T=ST.tier;
  for(let i=0;i<gw*gh;i++){
    let c;
    const b=biome[i];
    if(b===BI.SNOW||b===BI.ICE) c=T[6];
    else if(b===BI.LAKE) c=T[5];
    else { const t=B.elevTier(elev[i],sea,b===BI.LAKE); c=T[t<0?5:t]; }
    let r=c[0],g=c[1],bl=c[2];
    const icf=(F.seaice&&b<=BI.SHALLOW)?F.seaice[i]:0;
    if(icf>0.03&&ST.ice){
      const a=Math.min(1,icf*1.1)*ST.ice.a;
      r+=(ST.ice.col[0]-r)*a; g+=(ST.ice.col[1]-g)*a; bl+=(ST.ice.col[2]-bl)*a;
    }
    const j=i*4; img.data[j]=r; img.data[j+1]=g; img.data[j+2]=bl; img.data[j+3]=255;
  }
  octx.putImageData(img,0,0);
  ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
  ctx.drawImage(off,0,0,cw,ch);
}

/* ---------- 矢量面填色（SVG 导出用） ---------- */
const VECTOR_LAYERS=[
  ['ocean-deep', b=>b<=BI.SEA,        BI.SEA],
  ['ocean-shelf',b=>b===BI.SHALLOW,   BI.SHALLOW],
  ['land',       isLandB,             BI.BEACH],
  ['savanna',    b=>b===BI.SAVANNA,   BI.SAVANNA],
  ['steppe',     b=>b===BI.STEPPE,    BI.STEPPE],
  ['grass',      b=>b===BI.GRASS,     BI.GRASS],
  ['shrub',      b=>b===BI.SHRUB,     BI.SHRUB],
  ['desert',     b=>b===BI.DESERT,    BI.DESERT],
  ['wetland',    b=>b===BI.WETLAND,   BI.WETLAND],
  ['taiga',      b=>b===BI.TAIGA,     BI.TAIGA],
  ['forest',     b=>b===BI.FOREST,    BI.FOREST],
  ['rainforest', b=>b===BI.RAINFOREST,BI.RAINFOREST],
  ['tundra',     b=>b===BI.TUNDRA,    BI.TUNDRA],
  ['rock',       b=>b===BI.ROCK,      BI.ROCK],
  ['snow',       b=>b===BI.SNOW,      BI.SNOW],
  ['ice',        b=>b===BI.ICE,       BI.ICE],
  ['beach',      b=>b===BI.BEACH,     BI.BEACH],
  ['lake',       b=>b===BI.LAKE,      BI.LAKE]
];
function renderVectorFills(ctx,cw,ch,G,P,ST){
  const sx=cw/G.gw, sy=ch/G.gh;
  for(const [name,pred,bi] of VECTOR_LAYERS){
    const loops=regionLoops(G,pred,sx,sy,1);
    if(!loops.length) continue;
    if(ctx.group) ctx.group('biome-'+name);
    fillLoops(ctx,loops,SY.hex(ST.pal[bi]));
    if(ctx.endGroup) ctx.endGroup();
  }
}
function renderVectorTiers(ctx,cw,ch,G,P,ST){
  const sx=cw/G.gw, sy=ch/G.gh;
  const T=ST.tier;
  const tiers=[
    ['ocean', i=>G.elev[i]<G.sea-0.14, T[0]],
    ['shelf', i=>G.elev[i]>=G.sea-0.14&&G.elev[i]<G.sea, T[1]],
    ['lake',  i=>G.biome[i]===BI.LAKE, T[5]],
    ['low',   i=>{const b=G.biome[i]; if(!isLandB(b)||b===BI.LAKE)return false; const h=(G.elev[i]-G.sea)/(1-G.sea); return h<=0.28;}, T[2]],
    ['high',  i=>{const b=G.biome[i]; if(!isLandB(b)||b===BI.LAKE)return false; const h=(G.elev[i]-G.sea)/(1-G.sea); return h>0.28&&h<=0.60;}, T[3]],
    ['mtn',   i=>{const b=G.biome[i]; if(!isLandB(b))return false; const h=(G.elev[i]-G.sea)/(1-G.sea); return h>0.60&&b!==BI.SNOW&&b!==BI.ICE;}, T[4]],
    ['snow',  i=>G.biome[i]===BI.SNOW||G.biome[i]===BI.ICE, T[6]]
  ];
  for(const [name,pred,col] of tiers){
    const loops=C.contourMask(pred,G.gw,G.gh)
      .filter(l=>l.length>=8)
      .map(l=>toDisplay(C.chaikin(l,1,true),sx,sy));
    if(!loops.length) continue;
    if(ctx.group) ctx.group('tier-'+name);
    fillLoops(ctx,loops,SY.hex(col));
    if(ctx.endGroup) ctx.endGroup();
  }
}

/* ---------- 线画（等高线/白地图） ---------- */
function renderLine(ctx,cw,ch,G,P,ST){
  const {gw,gh,elev,sea}=G;
  const sx=cw/gw, sy=ch/gh, unit=cw/1000;
  if(ST.seaFill){
    ctx.fillStyle=ST.seaFill;
    ctx.fillRect(0,0,cw,ch);
  }
  if(ST.contour){
    const lv=[];
    for(let l=sea+0.04;l<0.98;l+=0.045) lv.push(l);
    lv.forEach((l,k)=>{
      const major=k%4===0;
      const chains=C.contourLevel((x,y)=>elev[y*gw+x],gw,gh,{interp:true,level:l,clip:true});
      const loops=chains.filter(o2=>o2.pts.length>=6)
        .map(o2=>toDisplay(C.chaikin(o2.pts,1,o2.closed),sx,sy));
      ctx.strokeStyle=major?ST.contour.major:ST.contour.color;
      ctx.lineWidth=(major?ST.contour.width*1.6:ST.contour.width)*unit;
      ctx.beginPath();
      loops.forEach(lp=>tracePath(ctx,lp,false));
      ctx.stroke();
    });
  }
}

/* ---------- 流冰面 ---------- */
function drawSeaIceFields(ctx,cw,ch,G,P,ST){
  if(!G.seaice||!ST.ice) return;
  const {gw,gh}=G, sx=cw/gw, sy=ch/gh;
  const IC=ST.ice;
  if(!G._iceSm){
    const src=G.seaice, tmp=new Float32Array(gw*gh), out=new Float32Array(gw*gh);
    const R=2;
    const wrapX=!!G.wrap;
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
      let a=0,c=0;
      for(let k=-R;k<=R;k++){
        let nx=x+k;
        if(wrapX){ nx=(nx+gw)%gw; } else if(nx<0||nx>=gw) continue;
        a+=src[y*gw+nx]; c++;
      }
      tmp[y*gw+x]=a/c;
    }
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
      let a=0,c=0;
      for(let k=-R;k<=R;k++){ const ny=y+k; if(ny<0||ny>=gh)continue; a+=tmp[ny*gw+x]; c++; }
      out[y*gw+x]=a/c;
    }
    G._iceSm=out;
  }
  const smArr=G._iceSm;
  const loopsAt=(thr,minLen)=>C.contourMask(i=>smArr[i]>thr,gw,gh)
    .filter(l=>l.length>=minLen)
    .map(l=>toDisplay(C.chaikin(l,2,true),sx,sy));
  const rgba=a=>`rgba(${IC.col[0]},${IC.col[1]},${IC.col[2]},${a.toFixed(2)})`;
  fillLoops(ctx,loopsAt(0.10,14),rgba(IC.a*0.40));
  fillLoops(ctx,loopsAt(0.42,14),rgba(IC.a*0.80));
}

/* ---------- 河川（双通道锥形填充：岸边+水芯） ---------- */
function taperedFill(ctx,pts,wOf){
  if(pts.length<2)return;
  const L=[],R=[];
  for(let i=0;i<pts.length;i++){
    const p=pts[i];
    const a=pts[Math.max(0,i-1)], b=pts[Math.min(pts.length-1,i+1)];
    let dx=b[0]-a[0], dy=b[1]-a[1];
    const len=Math.hypot(dx,dy)||1;
    dx/=len; dy/=len;
    const w=wOf(p[2]||0)/2;
    L.push([p[0]-dy*w,p[1]+dx*w]);
    R.push([p[0]+dy*w,p[1]-dx*w]);
  }
  ctx.beginPath();
  ctx.moveTo(L[0][0],L[0][1]);
  for(let i=1;i<L.length;i++) ctx.lineTo(L[i][0],L[i][1]);
  for(let i=R.length-1;i>=0;i--) ctx.lineTo(R[i][0],R[i][1]);
  ctx.closePath();
}
function drawRivers(ctx,cw,ch,G,P,ST){
  if(!P.features.rivers||!G.rivers.length)return;
  const sx=cw/G.gw, sy=ch/G.gh, unit=cw/1000;
  const base=ST.river.width*unit;
  const wOf=w=>base*(0.22+1.85*w);
  const wBank=w=>wOf(w)+0.7*unit;
  const dispRivers=[];
  for(const r of G.rivers){
    if(r.length<3) continue;
    dispRivers.push(r.map(p=>[p[0]*sx,p[1]*sy,p[2]]));
  }
  if(!dispRivers.length) return;
  ctx.save();
  // 第一遍：河岸深色镶边
  if(ST.river.dark&&ST.river.dark!==ST.river.color){
    ctx.globalAlpha=0.65;
    ctx.fillStyle=ST.river.dark;
    for(const pts of dispRivers){
      taperedFill(ctx,pts,wBank);
      ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  // 第二遍：锐利水芯
  ctx.fillStyle=ST.river.color;
  for(const pts of dispRivers){
    taperedFill(ctx,pts,wOf);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 道路与航路 ---------- */
const ROUTE_STYLE={
  realistic:{road:'#6d5138',sea:'rgba(226,238,246,.62)'},
  antique:  {road:'#5f4326',sea:'rgba(74,52,30,.55)'},
  pictorial:{road:'#6b4a2c',sea:'rgba(52,84,104,.62)'},
  sumi:     {road:'rgba(40,40,40,.72)',sea:'rgba(238,236,228,.72)'},
  flat:     {road:'#8a6a4a',sea:'rgba(28,58,80,.78)'},
  contour:  {road:'#6a6a6a',sea:'rgba(120,120,120,.6)'},
  blank:    {road:'#9a9a9a',sea:'rgba(150,150,150,.6)'}
};
function routePts(pts,sx,sy){
  return C.chaikin(pts.map(q=>[q[0]*sx,q[1]*sy]),2);
}
function strokePolyline(ctx,p){
  ctx.beginPath();
  ctx.moveTo(p[0][0],p[0][1]);
  for(let i=1;i<p.length;i++) ctx.lineTo(p[i][0],p[i][1]);
  ctx.stroke();
}
function drawRoutes(ctx,cw,ch,G,P,ST){
  const RS=ROUTE_STYLE[ST.id]||ROUTE_STYLE.antique;
  const sx=cw/G.gw, sy=ch/G.gh, unit=cw/1000;
  ctx.lineJoin='round'; ctx.lineCap='round';

  if(P.features.searoutes&&(G.searoutes||[]).length){
    ctx.strokeStyle=RS.sea;
    ctx.lineWidth=Math.max(0.9,unit*1.5);
    ctx.setLineDash([0.01,unit*3.6]);
    for(const r of G.searoutes){
      if(r.pts.length<3) continue;
      strokePolyline(ctx,routePts(r.pts,sx,sy));
    }
    ctx.setLineDash([]);
  }

  if(P.features.roads&&(G.roads||[]).length){
    ctx.strokeStyle=RS.road;
    for(const r of G.roads){
      if(r.pts.length<3) continue;
      const p=routePts(r.pts,sx,sy);
      if(r.major){ ctx.lineWidth=Math.max(0.6,unit*1.25); ctx.setLineDash([]); }
      else       { ctx.lineWidth=Math.max(0.9,unit*1.5);  ctx.setLineDash([0.01,unit*3.2]); }
      strokePolyline(ctx,p);
    }
    ctx.setLineDash([]);
    if((G.bridges||[]).length){
      ctx.lineWidth=Math.max(0.5,unit*0.9);
      const s=unit*2.0;
      for(const [bx,by] of G.bridges){
        const x=bx*sx, y=by*sy;
        ctx.beginPath();
        ctx.moveTo(x-s,y-s*0.55); ctx.lineTo(x+s,y-s*0.55);
        ctx.moveTo(x-s,y+s*0.55); ctx.lineTo(x+s,y+s*0.55);
        ctx.stroke();
      }
    }
  }
}

/* ---------- 国家领土（内边界渐晕渲染） ---------- */
function hslToRgb(h,s,l){
  let r,g,b;
  if(s===0){ r=g=b=l; }
  else{
    const hue2rgb=(p,q,t)=>{
      if(t<0)t+=1; if(t>1)t-=1;
      if(t<1/6)return p+(q-p)*6*t;
      if(t<1/2)return q;
      if(t<2/3)return p+(q-p)*(2/3-t)*6;
      return p;
    };
    const q=l<0.5?l*(1+s):l+s-l*s;
    const p=2*l-q;
    r=hue2rgb(p,q,h+1/3); g=hue2rgb(p,q,h); b=hue2rgb(p,q,h-1/3);
  }
  return [Math.round(r*255),Math.round(g*255),Math.round(b*255)];
}
function hexToRgb(hx){
  const m=hx.replace('#','');
  return [parseInt(m.substr(0,2),16),parseInt(m.substr(2,2),16),parseInt(m.substr(4,2),16)];
}
function getNationBorderDist(G,N){
  const maxD=Math.max(6,Math.round(G.gw*0.022));
  const key=[G.gw,G.gh,G._rev||0,maxD].join('|');
  if(N._bDist&&N._bDistKey===key) return {dist:N._bDist,maxD};
  const {gw,gh,biome}=G;
  const owner=N.owner;
  const n=gw*gh;
  const dist=new Int16Array(n).fill(maxD);
  const q=new Int32Array(n);
  let qh=0, qt=0;
  for(let y=0;y<gh;y++){
    const row=y*gw;
    for(let x=0;x<gw;x++){
      const i=row+x;
      const o=owner[i];
      if(o<0||!isLandB(biome[i])) continue;
      let edge=false;
      for(let k=0;k<4;k++){
        let nx=x+C.N4[k][0], ny=y+C.N4[k][1];
        if(ny<0||ny>=gh){ edge=true; break; }
        if(G.wrap) nx=(nx+gw)%gw;
        else if(nx<0||nx>=gw){ edge=true; break; }
        const j=ny*gw+nx;
        if(owner[j]!==o||!isLandB(biome[j])){ edge=true; break; }
      }
      if(edge){ dist[i]=0; q[qt++]=i; }
    }
  }
  while(qh<qt){
    const i=q[qh++], d=dist[i];
    if(d>=maxD-1) continue;
    const o=owner[i];
    const x=i%gw, y=(i/gw)|0;
    for(let k=0;k<4;k++){
      let nx=x+C.N4[k][0], ny=y+C.N4[k][1];
      if(ny<0||ny>=gh) continue;
      if(G.wrap) nx=(nx+gw)%gw;
      else if(nx<0||nx>=gw) continue;
      const j=ny*gw+nx;
      if(owner[j]===o&&isLandB(biome[j])&&dist[j]>d+1){
        dist[j]=d+1; q[qt++]=j;
      }
    }
  }
  N._bDist=dist; N._bDistKey=key;
  return {dist,maxD};
}

function drawNations(ctx,cw,ch,G,P,ST){
  const N=G.nations;
  if(!N||!P.features.borders)return;
  const sx=cw/G.gw, sy=ch/G.gh, unit=cw/1000;
  if(!ctx.isSVG&&ST.border.fill>0){
    const {gw,gh,elev,sea,wrap}=G;
    const {dist,maxD}=getNationBorderDist(G,N);
    const ow=Math.min(cw,1600), oh=Math.round(ow*ch/cw);
    const off=document.createElement('canvas'); off.width=ow; off.height=oh;
    const octx=off.getContext('2d'); const img=octx.createImageData(ow,oh);
    const data=img.data;
    const cols=N.list.map(L=>hslToRgb(L.hue/360,
      ST.border.nationS==null?0.40:ST.border.nationS,
      ST.border.nationL==null?0.50:ST.border.nationL));
    const baseFill=ST.border.fill;
    const owner=N.owner;
    const xs=gw/ow, ys=gh/oh;
    for(let fy=0;fy<oh;fy++){
      const cy=(fy+0.5)*ys-0.5;
      const gy=Math.max(0,Math.min(gh-1,Math.round(cy)));
      const y0=Math.max(0,Math.min(gh-1,Math.floor(cy)));
      const y1=Math.min(gh-1,y0+1);
      const ty=clamp(cy-y0,0,1);
      const row=gy*gw, r0=y0*gw, r1=y1*gw;
      for(let fx=0;fx<ow;fx++){
        const cx=(fx+0.5)*xs-0.5;
        let x0=Math.floor(cx), tx=cx-x0, x1;
        if(wrap){ x0=((x0%gw)+gw)%gw; x1=(x0+1)%gw; }
        else { if(x0<0){x0=0;tx=0;} x1=Math.min(gw-1,x0+1); }
        const e=(elev[r0+x0]*(1-tx)+elev[r0+x1]*tx)*(1-ty)+(elev[r1+x0]*(1-tx)+elev[r1+x1]*tx)*ty;
        const j=(fy*ow+fx)*4;
        if(e<sea){ data[j+3]=0; continue; }
        let gx=Math.round(cx);
        if(wrap) gx=((gx%gw)+gw)%gw;
        else gx=Math.max(0,Math.min(gw-1,gx));
        const i=row+gx;
        const o=owner[i];
        if(o<0){ data[j+3]=0; continue; }
        const c=cols[o];
        const d=dist[i];
        const edgeF=1-clamp(d/maxD,0,1);
        const alpha=clamp(baseFill*(0.35+1.65*edgeF*edgeF),0,0.65);
        data[j]=c[0]; data[j+1]=c[1]; data[j+2]=c[2];
        data[j+3]=Math.round(255*alpha);
      }
    }
    octx.putImageData(img,0,0);
    ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
    ctx.drawImage(off,0,0,cw,ch);
  }
  if(N.provinceBorders&&N.provinceBorders.length&&P.features.provinces!==false){
    ctx.save();
    ctx.setLineDash([unit*2.2,unit*2.6]);
    ctx.globalAlpha=0.38;
    ctx.strokeStyle=ST.border.color;
    ctx.lineWidth=Math.max(0.45,ST.border.width*unit*0.48);
    ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.beginPath();
    N.provinceBorders.forEach(chain=>{
      ctx.moveTo(chain[0][0]*sx,chain[0][1]*sy);
      for(let k=1;k<chain.length;k++) ctx.lineTo(chain[k][0]*sx,chain[k][1]*sy);
    });
    ctx.stroke();
    ctx.restore();
  }
  if(N.frontiers&&N.frontiers.length){
    ctx.save();
    ctx.setLineDash([0.01,unit*3.0]);
    ctx.globalAlpha=0.55;
    ctx.strokeStyle=ST.border.color; ctx.lineWidth=Math.max(0.6,ST.border.width*unit*0.85);
    ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.beginPath();
    N.frontiers.forEach(chain=>{
      ctx.moveTo(chain[0][0]*sx,chain[0][1]*sy);
      for(let k=1;k<chain.length;k++) ctx.lineTo(chain[k][0]*sx,chain[k][1]*sy);
    });
    ctx.stroke();
    ctx.restore();
  }
  // 国境主线（先铺浅色底衬以增强深色地形可读性）
  if(N.borders&&N.borders.length){
    ctx.save();
    ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.beginPath();
    N.borders.forEach(chain=>{
      ctx.moveTo(chain[0][0]*sx,chain[0][1]*sy);
      for(let k=1;k<chain.length;k++) ctx.lineTo(chain[k][0]*sx,chain[k][1]*sy);
    });
    ctx.strokeStyle=SY.rgba(ST.paper,0.45);
    ctx.lineWidth=Math.max(1.2,ST.border.width*unit+1.2*unit);
    ctx.stroke();
    ctx.strokeStyle=ST.border.color;
    ctx.lineWidth=Math.max(0.7,ST.border.width*unit);
    if(ST.border.dash) ctx.setLineDash(ST.border.dash.map(d=>d*unit));
    ctx.stroke();
    ctx.restore();
  }
}

/* ---------- 海岸线、波纹线与地形等高线 ---------- */
function drawCoast(ctx,cw,ch,G,P,ST){
  const sx=cw/G.gw, sy=ch/G.gh, unit=cw/1000;
  const mode=P.coastStyle||'crisp';

  // 黑白/测绘样式：陆地等高线
  if(ST.contour){
    const {gw,gh,elev,sea}=G;
    ctx.save();
    ctx.lineJoin='round'; ctx.lineCap='round';
    const step=0.075;
    let idx=0;
    for(let lv=sea+0.06;lv<0.97;lv+=step,idx++){
      const major=idx%3===0;
      const chains=C.contourLevel((x,y)=>elev[y*gw+x],gw,gh,{interp:true,level:lv,clip:true})
        .filter(o=>o.pts.length>=6)
        .map(o=>toDisplay(C.chaikin(o.pts,1,o.closed),sx,sy));
      if(!chains.length) continue;
      ctx.strokeStyle=major?ST.contour.major:ST.contour.color;
      ctx.lineWidth=Math.max(0.35,(major?ST.contour.width*1.55:ST.contour.width)*unit);
      ctx.beginPath();
      chains.forEach(lp=>tracePath(ctx,lp,false));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 近岸波纹线 / 等深线
  if(ST.ripple){
    const rings=coastalRipples(G,sx,sy);
    ctx.save();
    ctx.lineJoin='round'; ctx.lineCap='round';
    if(ST.ripple.isobath){
      // 全彩：近岸浅晕 + 深海等深线
      if(rings[0]&&rings[0].length){
        ctx.strokeStyle=ST.ripple.color;
        ctx.lineWidth=Math.max(0.5,0.85*unit);
        ctx.beginPath();
        rings[0].forEach(l=>tracePath(ctx,l.pts,false));
        ctx.stroke();
      }
      if(rings[2]&&rings[2].length){
        ctx.strokeStyle=ST.ripple.isobath;
        ctx.lineWidth=Math.max(0.45,0.75*unit);
        ctx.beginPath();
        rings[2].forEach(l=>tracePath(ctx,l.pts,false));
        ctx.stroke();
      }
    } else {
      // 羊皮纸 / 黑白：三道渐淡海岸波纹线
      const alphas=[1.0,0.62,0.36];
      const widths=[0.78,0.60,0.45];
      const cnt=Math.min(ST.ripple.count||3,rings.length);
      for(let k=0;k<cnt;k++){
        const arr=rings[k];
        if(!arr||!arr.length) continue;
        ctx.globalAlpha=alphas[k];
        ctx.strokeStyle=ST.ripple.color;
        ctx.lineWidth=Math.max(0.35,widths[k]*unit);
        ctx.beginPath();
        arr.forEach(l=>tracePath(ctx,l.pts,false));
        ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    ctx.restore();
  }

  const loops=landLoops(G,sx,sy,true,mode);
  const w=ST.coast.width*unit;
  if(ST.coast.halo){
    ctx.save();
    ctx.strokeStyle=ST.coast.halo;
    ctx.lineWidth=w+(ST.coast.haloWidth||5)*unit;
    ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.beginPath();
    loops.forEach(l=>tracePath(ctx,l.pts,false));
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle=ST.coast.color;
  ctx.lineWidth=w;
  ctx.lineJoin='round'; ctx.lineCap='round';
  ctx.beginPath();
  loops.forEach(l=>tracePath(ctx,l.pts,false));
  ctx.stroke();

  // 湖岸（亚像素插值等值线）+ 大湖内波纹
  if(G.lakes&&G.lakes.length&&P.features.lakes!==false){
    const gw=G.gw, gh=G.gh, lm=G.lakeMask;
    const lakeChains=C.contourLevel((x,y)=>lm[y*gw+x],gw,gh,{interp:true,level:0.5,clip:true})
      .filter(o=>o.pts.length>=6)
      .map(o=>toDisplay(C.chaikin(o.pts,1,o.closed),sx,sy));
    if(lakeChains.length){
      ctx.strokeStyle=ST.lakeEdge.color;
      ctx.lineWidth=ST.lakeEdge.width*unit;
      ctx.beginPath();
      lakeChains.forEach(l=>tracePath(ctx,l,false));
      ctx.stroke();
    }
    const smKey=[gw,gh,G._rev||0].join('|');
    if(!G._lakeRipple||G._lakeRipple.key!==smKey){
      const lSm=C.smoothField(Float32Array.from(lm),gw,gh,1);
      const inner=C.contourLevel((x,y)=>lSm[y*gw+x],gw,gh,{interp:true,level:0.86,clip:true})
        .filter(o=>o.pts.length>=8)
        .map(o=>({pts:C.chaikin(o.pts,1,o.closed),closed:o.closed}));
      G._lakeRipple={key:smKey,inner};
    }
    if(G._lakeRipple.inner.length){
      ctx.save();
      ctx.globalAlpha=0.35;
      ctx.strokeStyle=ST.lakeEdge.color;
      ctx.lineWidth=Math.max(0.35,ST.lakeEdge.width*0.58*unit);
      ctx.beginPath();
      G._lakeRipple.inner.forEach(o=>tracePath(ctx,toDisplay(o.pts,sx,sy),false));
      ctx.stroke();
      ctx.restore();
    }
  }
}

/* ---------- 航海罗盘航向线（Rhumb Lines，仅绘制于海洋） ---------- */
function drawRhumbLines(ctx,cw,ch,G,P,ST){
  if(P.features.rhumb===false||ctx.isSVG||G.worldType==='interior') return;
  const {gw,gh,elev,sea}=G;
  const unit=cw/1000, sx=cw/gw, sy=ch/gh;
  const key=[gw,gh,sea,G._rev||0].join('|');
  if(!G._rhumbHubs||G._rhumbHubs.key!==key){
    const hubs=[];
    const minOff=Math.round(gw*0.09);
    const step=Math.max(6,Math.round(gw/28));
    const cands=[];
    for(let y=minOff;y<gh-minOff;y+=step){
      for(let x=minOff;x<gw-minOff;x+=step){
        if(elev[y*gw+x]>=sea) continue;
        // 简易开阔度：向 8 方向检测距陆距离
        let minD=999;
        for(let k=0;k<8;k++){
          const dx=C.N8[k][0], dy=C.N8[k][1];
          for(let s=1;s<=36;s++){
            const nx=x+dx*s, ny=y+dy*s;
            if(nx<0||ny<0||nx>=gw||ny>=gh){ if(s<minD)minD=s; break; }
            if(elev[ny*gw+nx]>=sea){ if(s<minD)minD=s; break; }
          }
        }
        if(minD>=8) cands.push({x,y,score:minD});
      }
    }
    cands.sort((a,b)=>b.score-a.score);
    for(const c of cands){
      if(hubs.length>=2) break;
      if(hubs.some(h=>Math.hypot(h.x-c.x,h.y-c.y)<gw*0.42)) continue;
      hubs.push(c);
    }
    G._rhumbHubs={key,hubs};
  }
  const hubs=G._rhumbHubs.hubs;
  if(!hubs.length) return;
  const maxLen=Math.hypot(gw,gh);
  const stepG=1.2;
  const isLightOcean=ST.id==='antique'||ST.id==='pictorial'||ST.id==='sumi'||ST.id==='blank';
  const strokeCol=isLightOcean?SY.rgba(R_hex(ST.ink),0.14):'rgba(220,238,248,0.16)';
  ctx.save();
  ctx.strokeStyle=strokeCol;
  ctx.lineWidth=Math.max(0.35,unit*0.48);
  for(const h of hubs){
    const hx=(h.x+0.5)*sx, hy=(h.y+0.5)*sy;
    ctx.beginPath();
    for(let k=0;k<16;k++){
      const a=k*Math.PI/8;
      const dx=Math.cos(a), dy=Math.sin(a);
      let drawing=false;
      for(let s=4;s<maxLen;s+=stepG){
        const gx=h.x+dx*s, gy=h.y+dy*s;
        if(gx<0||gy<0||gx>=gw-1||gy>=gh-1) break;
        const e=C.sampleBilinear(elev,gw,gh,gx,gy);
        if(e>=sea){ drawing=false; continue; }
        const px=(gx+0.5)*sx, py=(gy+0.5)*sy;
        if(!drawing){ ctx.moveTo(px,py); drawing=true; }
        else ctx.lineTo(px,py);
      }
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx,hy,11*unit,0,Math.PI*2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx,hy,15*unit,0,Math.PI*2);
    ctx.stroke();
  }
  ctx.restore();
}
function R_hex(hx){
  const m=String(hx||'#000000').replace('#','');
  if(m.length===3) return [parseInt(m[0]+m[0],16),parseInt(m[1]+m[1],16),parseInt(m[2]+m[2],16)];
  return [parseInt(m.substr(0,2),16)||0,parseInt(m.substr(2,2),16)||0,parseInt(m.substr(4,2),16)||0];
}

/* ---------- 经纬网 ---------- */
function drawGraticule(ctx,cw,ch,G,P,ST){
  if(!P.features.grid) return;
  const unit=cw/1000;
  ctx.save();
  ctx.strokeStyle=ST.ink;
  ctx.globalAlpha=0.13;
  ctx.lineWidth=Math.max(0.4,unit*0.5);
  const nLon=12, nLat=6;
  for(let k=1;k<nLon;k++){
    const x=cw*k/nLon;
    ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,ch); ctx.stroke();
  }
  for(let k=1;k<nLat;k++){
    const y=ch*k/nLat;
    ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(cw,y); ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 纹理与暗角 ---------- */
let TEX={};
function getTexture(kind){
  if(TEX[kind]) return TEX[kind];
  const s=256, cv=document.createElement('canvas');
  cv.width=s; cv.height=s;
  const c2=cv.getContext('2d');
  const img=c2.createImageData(s,s);
  for(let i=0;i<s*s;i++){
    const x=i%s, y=(i/s)|0;
    let v=0;
    if(kind==='grain') v=(vnoise(x*0.45,y*0.45)-0.5)*36+(vnoise(x*0.13,y*0.13)-0.5)*22;
    else if(kind==='washi') v=(vnoise(x*0.3,y*0.06)-0.5)*30+(vnoise(x*0.9,y*0.9)-0.5)*18;
    else if(kind==='ground') v=(vnoise(x*0.6,y*0.6)-0.5)*24+(vnoise(x*0.2,y*0.2)-0.5)*16;
    const j=i*4;
    img.data[j]=img.data[j+1]=img.data[j+2]=128+v;
    img.data[j+3]=kind==='none'?0:42;
  }
  c2.putImageData(img,0,0);
  TEX[kind]=cv;
  return cv;
}
function drawTexture(ctx,cw,ch,G,P,ST){
  if(!ST.texture||ST.texture==='none')return;
  const tex=getTexture(ST.texture);
  ctx.save();
  ctx.globalCompositeOperation='overlay';
  ctx.globalAlpha=0.58;
  const pat=ctx.createPattern(tex,'repeat');
  ctx.fillStyle=pat;
  ctx.fillRect(0,0,cw,ch);
  ctx.restore();
}
function drawVignette(ctx,cw,ch,ST){
  if(!ST.vignette||ST.vignette==='none')return;
  const g=ctx.createRadialGradient(cw/2,ch/2,Math.min(cw,ch)*0.36,cw/2,ch/2,Math.max(cw,ch)*0.72);
  if(ST.vignette==='warm'){ g.addColorStop(0,'rgba(60,40,16,0)'); g.addColorStop(1,'rgba(60,40,16,0.30)'); }
  else if(ST.vignette==='cool'){ g.addColorStop(0,'rgba(8,20,32,0)'); g.addColorStop(1,'rgba(8,20,32,0.34)'); }
  else { g.addColorStop(0,'rgba(30,30,30,0)'); g.addColorStop(1,'rgba(30,30,30,0.26)'); }
  ctx.fillStyle=g;
  ctx.fillRect(0,0,cw,ch);
}

/* ---------- 主入口 ---------- */
function drawMap(ctx,cw,ch,G,P,opt){
  opt=opt||{};
  const ST=SY.get(P.style);
  ctx.clearRect(0,0,cw,ch);
  ctx.fillStyle=SY.hex(ST.paper); ctx.fillRect(0,0,cw,ch);

  if(ST.base==='raster')      renderRaster(ctx,cw,ch,G,P,ST,opt.F,opt.fast);
  else if(ST.base==='flat')   renderFlat(ctx,cw,ch,G,P,ST,opt.F);
  else if(ST.base==='line')   renderLine(ctx,cw,ch,G,P,ST);
  else if(ST.base==='pictorial') NS.symbols.renderPictorialBase(ctx,cw,ch,G,P,ST);

  const layer=(id,fn)=>{
    if(ctx.group){ ctx.group(id); fn(); ctx.endGroup(); } else fn();
  };
  if(P.features.seaice!==false && G.seaice &&
     (ctx.isSVG || ST.base==='line' || ST.base==='pictorial'))
    layer('seaice',()=>drawSeaIceFields(ctx,cw,ch,G,P,ST));
  drawRhumbLines(ctx,cw,ch,G,P,ST);
  drawNations(ctx,cw,ch,G,P,ST);
  if(ST.base!=='line') layer('coast',()=>drawCoast(ctx,cw,ch,G,P,ST));
  layer('rivers',()=>drawRivers(ctx,cw,ch,G,P,ST));
  layer('routes',()=>drawRoutes(ctx,cw,ch,G,P,ST));
  if(P.features.symbols||ST.autoSymbols)
    layer('symbols',()=>NS.symbols.drawSymbols(ctx,cw,ch,G,P,ST));
  layer('graticule',()=>drawGraticule(ctx,cw,ch,G,P,ST));
  drawTexture(ctx,cw,ch,G,P,ST);
  drawVignette(ctx,cw,ch,ST);
  layer('decor',()=>NS.decor.draw(ctx,cw,ch,G,P,ST,opt));
  return ST;
}

NS.render={drawMap,drawSeaIceFields,renderVectorFills,renderVectorTiers,VECTOR_LAYERS,
           regionLoops,landLoops,landFills,coastalRipples,toDisplay,
           strokeLoops,fillLoops,tracePath,shadeAt,vnoise,
           drawRivers,drawCoast,drawNations,drawGraticule,
           taperedFill,hslToRgb,hexToRgb,isLandB,getTexture};
})(typeof self!=='undefined'?self:this);
