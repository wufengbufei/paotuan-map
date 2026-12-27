/* =========================================================
   跑团地图 / lore — 国家档案生成器
   点击地图上的国家领土时弹出羊皮纸详情卡片
   ========================================================= */
(function(root){
"use strict";
const NS = root.FMAP = root.FMAP || {};
const C = NS.core;
const {clamp, makeRng} = C;

/* 称呼模板 */
const TITLES=[
  ['国王','女王'],['皇帝','女皇'],['大公','女大公'],['苏丹','苏丹娜'],
  ['可汗','可敦'],['亲王','王妃'],['大统领',''],['教宗',''],
  ['领主','女领主'],['酋长','女酋长'],['摄政王','摄政太后']
];
const one=(r,arr)=>arr[Math.floor(r()*arr.length)];
const NICK_PATTERNS=[
  (r,A,B)=>one(r,A)+'之'+one(r,B),
  (r,A,B)=>one(r,A)+'的'+one(r,B),
  (r,A,B)=>'守护'+one(r,B)+'者',
  (r,A,B)=>'永'+one(r,A)+'的'+one(r,B),
  (r,A,B)=>one(r,B)+'的守护者',
  (r,A,B)=>one(r,B)+'的主人',
  (r,A,B)=>one(r,A)+one(r,B)+'之主',
];
const NICK_A=['燃烧','冰霜','雷霆','暗影','黎明','黄昏','星辰','月光',
  '风暴','深渊','黄金','白银','钢铁','翡翠','琥珀','水晶',
  '赤红','苍蓝','墨绿','紫晶','炎阳','寒月','旋风','磐石'];
const NICK_B=['塔','王座','冠冕','火焰','旗帜','剑','盾','矛',
  '龙','狼','鹰','狮','蛇','鲸','鹿','鸦',
  '城堡','高塔','圣殿','要塞','荒野','海洋','山峰','深渊',
  '光芒','长夜','暴风','雷霆','星辰','命运','誓言','契约'];

/* ---------- 程序化纹章规格（地图徽章与档案卡片共用） ---------- */
const EMBLEM_BG=[
  ['深蓝','#244062'],['暗红','#7a2320'],['翠绿','#24543c'],['墨黑','#26282b'],
  ['紫罗兰','#4c2b63'],['靛青','#2b3b70'],['赭红','#803824'],['琥珀褐','#6c4620']
];
const EMBLEM_FG=[
  ['金黄','#e2bd5f'],['月白','#ece9df'],['银灰','#cbd0d6'],['赤金','#dfa248']
];
const EMBLEM_SHAPES=['盾形','菱形','尖盾形','圆盾形'];
const EMBLEM_DIVS=[
  ['solid','纯色'],['pale','纵分'],['fess','横分'],['bend','斜分'],
  ['chevron','人字纹'],['cross','十字'],['saltire','斜十字']
];
const EMBLEM_CHARGES=[
  ['star','八芒星'],['crown','王冠'],['sword','利剑'],['sun','烈日'],
  ['moon','新月'],['tower','高塔'],['tree','古树'],['diamond','菱钻']
];

function emblemSpecFor(seed,nationId){
  const rnd=makeRng(((seed||0)^0x51a7e9^((nationId|0)*2654435761))>>>0);
  const bg=one(rnd,EMBLEM_BG);
  const fg=one(rnd,EMBLEM_FG);
  const shape=one(rnd,EMBLEM_SHAPES);
  const divPair=one(rnd,EMBLEM_DIVS);
  const chPair=one(rnd,EMBLEM_CHARGES);
  const trimHex=fg[1];
  const divText=divPair[0]==='solid'?'':`辅以${divPair[1]}，`;
  return {
    shape,
    bgHex:bg[1],
    fgHex:fg[1],
    trimHex,
    div:divPair[0],
    charge:chPair[0],
    desc:`${shape}，以${bg[0]}为底，${divText}中央绘${fg[0]}${chPair[1]}。`
  };
}

/* 地势描述 */
function terrainDesc(G,N){
  const bios=G.biome, own=G.nations.owner, gw=G.gw, gh=G.gh;
  let coastal=0, mountain=0, forest=0, desert=0, plains=0, total=0;
  for(let i=0;i<own.length;i++){
    if(own[i]!==N.id||bios[i]<5) continue;
    total++;
    const b=bios[i];
    if(b===6) desert++;
    else if(b===12||b===13||b===14) forest++;
    else if(b===16||b===17) mountain++;
    else if(b===7||b===8||b===9||b===10) plains++;
    // coast check
    const x=i%gw, y=(i/gw)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(x+dx<0||x+dx>=gw||y+dy<0||y+dy>=gh)continue;
      if(bios[(y+dy)*gw+x+dx]<=2){coastal++; break;}
    }
  }
  if(total===0) return '这是一片荒芜之地。';
  const parts=[];
  if(coastal/total>0.3) parts.push('海岸线崎岖不平');
  else if(coastal/total>0.15) parts.push('拥有几处天然良港');
  if(mountain/total>0.25) parts.push('崇山峻岭横亘其间');
  if(forest/total>0.3) parts.push('茂密的森林覆盖着大部分国土');
  if(desert/total>0.2) parts.push('广袤的沙漠占据了内陆');
  if(plains/total>0.4) parts.push('辽阔的平原适合农耕与放牧');
  if(parts.length===0) parts.push('地势平缓，水土丰饶');
  return parts.join('，')+'。';
}

/* 河流描述 */
function riverDesc(G,N){
  const rivers=G.rivers||[];
  let count=0;
  for(const r of rivers){
    for(const p of r){
      const x=Math.floor(p[0]), y=Math.floor(p[1]);
      if(x<0||y<0||x>=G.gw||y>=G.gh)continue;
      if(G.nations.owner[y*G.gw+x]===N.id){count++; break;}
    }
  }
  if(count===0) return '';
  if(count===1) return '一条大河蜿蜒穿过这片土地。';
  if(count===2) return '两条河流滋养着这片土地。';
  return `${count}条河流在这片土地上交汇。`;
}

/* 邻国描述（支持名字覆盖联动） */
function neighborDesc(G,N,overrides){
  const nations=G.nations;
  const own=nations.owner, bios=G.biome, gw=G.gw, gh=G.gh;
  const seen=new Set();
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
    const i=y*gw+x;
    if(own[i]!==N.id) continue;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const nx=x+dx, ny=y+dy;
      if(nx<0||nx>=gw||ny<0||ny>=gh)continue;
      const j=ny*gw+nx;
      if(own[j]>=0&&own[j]!==N.id) seen.add(own[j]);
    }
  }
  const neighbors=[];
  for(const id of seen){
    const n=nations.list[id];
    if(n) neighbors.push(nameOf(n,overrides));
  }
  if(neighbors.length===0) return '';
  if(neighbors.length===1) return `它与${neighbors[0]}接壤。`;
  return `它与${neighbors.slice(0,2).join('、')}${neighbors.length>2?'等邻国':''}接壤。`;
}

/* 取国家显示名：优先用用户编辑后的名字 */
function nameOf(N,overrides){
  const sid=N.stableId||('n'+N.id);
  return (overrides&&overrides[sid])?overrides[sid]:N.name;
}

/* 面积 */
function areaStr(G,N){
  const kmPerCell = (C.TYPE_KM[G.worldType]||3000) / G.gw;
  const areaKm2 = Math.round(N.cells * kmPerCell * kmPerCell * 0.75);
  if(areaKm2>10000) return `约${Math.round(areaKm2/10000)}万平方公里`;
  return `约${areaKm2.toLocaleString()}平方公里`;
}

/* 首都位置描述 */
function capitalDesc(G,N,cities){
  const cap=cities.find(c=>c.region===N.id&&c.type==='capital');
  if(!cap) return '首都位置不详。';
  const parts=[];
  if(cap.coastal) parts.push('位于海岸线上');
  else if(cap.mouth) parts.push('坐落在一处河口');
  const bios=G.biome;
  const i=cap.i;
  const biomeNames=['深海','海上','浅海','湖边','河边','沙滩','沙漠','草原','稀树草原',
    '平原','灌丛','湿地','森林','雨林','针叶林','苔原','岩山','雪山','冰原'];
  if(i>=0&&i<bios.length&&bios[i]>=5) parts.push(`地处${biomeNames[bios[i]]||'内陆'}之中`);
  if(cap.mouth) parts.push('位于一条主要河流的入海口');
  if(parts.length===0) parts.push('坐落在国土腹地');
  return '首都'+cap.name+'，'+parts[0]+'。';
}

/* 城市与道路描述 */
function cityRoadDesc(G,N,cities){
  const myCities=cities.filter(c=>c.region===N.id);
  const junctionCities=myCities.filter(c=>c.cross);
  if(junctionCities.length) return '集市在道路交汇的十字路口举行。';
  const roadCities=myCities.filter(c=>c.choke);
  if(roadCities.length) return '商队在隘口与关隘之间往来。';
  const portCities=myCities.filter(c=>c.coastal||c.type==='port');
  if(portCities.length) return '港口城市是海上贸易的枢纽。';
  return '城镇由道路网络相连。';
}

/* 生成国家档案 */
function buildLore(G,N,cities,P,overrides){
  const rnd=makeRng((P.seed^0x10a3b^(N.id*2654435761))>>>0);
  const seedName=nameOf(N,overrides);

  // 统治者
  const titlePair=TITLES[Math.floor(rnd()*TITLES.length)];
  const rulerGender=rnd()<0.65?0:1;
  const title=titlePair[rulerGender]||titlePair[0];
  const rulerName=genRulerName(rnd,rulerGender,seedName);
  let rulerLine=`${rulerName}${title}`;
  // 偶尔加背景
  if(rnd()<0.4){
    const reasons=[
      `前任${title}的${rulerGender?'丈夫':'妻子'}；${rulerGender?'她':'他'}代替年幼的继承人执政`,
      `通过联姻继承了王位`,
      `在一次宫廷政变中夺取了权力`,
      `是开国${title}的后裔`,
      `由贵族议会推举上任`,
      `在内战后统一了全国`,
      `从海外流亡归来后复位`,
    ];
    rulerLine+='（'+reasons[Math.floor(rnd()*reasons.length)]+'）';
  }

  // 昵称
  const nick=R(rnd,NICK_PATTERNS,NICK_A,NICK_B);

  // 纹章（与地图上绘制的程序化国徽一致）
  const emblemSpec=emblemSpecFor(P.seed,N.id);
  const emblem=emblemSpec.desc;

  // 概述
  const tDesc=terrainDesc(G,N);
  const rDesc=riverDesc(G,N);
  const nDesc=neighborDesc(G,N,overrides);
  const overview=[tDesc,rDesc,nDesc].filter(Boolean).join('');

  return {
    name:seedName,
    ruler:rulerLine,
    nickname:nick,
    emblem,
    emblemSpec,
    overview,
    capitalName:(cities.find(c=>c.region===N.id&&c.type==='capital')||{}).name||'—',
    area:areaStr(G,N),
    capitalDesc:capitalDesc(G,N,cities),
    cityDesc:cityRoadDesc(G,N,cities),
  };
}

/* 统治者姓名生成 */
function genRulerName(rnd,fem,seedName){
  const A=['奥','格','塔','洛','萨','艾','卡','德','米','索','兰','维','瑟','法',
    '珀','诺','塞','温','迦','赫','利','瑞','巴','鲁','泽','玛','希','凡','黎'];
  const B=['尔','拉','德','纳','恩','斯','瑞','洛','文','姆','克','顿','提'];
  const CF=['娅','娜','莎','琳','丝','莉','蒂','妮','芙','萝'];
  const CM=['恩','斯','尔','克','顿','特','德','姆','洛','文'];
  let n=A[Math.floor(rnd()*A.length)]+B[Math.floor(rnd()*B.length)];
  if(rnd()<0.6) n+=B[Math.floor(rnd()*B.length)];
  n+=(fem?CF:CM)[Math.floor(rnd()*(fem?CF:CM).length)];
  return n;
}

function R(rnd,patterns,A,B){
  const p=patterns[Math.floor(rnd()*patterns.length)];
  return p(rnd,A,B);
}

/* 绘制领土剪影 */
function drawTerritoryOutline(cv,G,N){
  const gw=G.gw, gh=G.gh;
  const owner=G.nations.owner;
  const bios=G.biome;
  const B=NS.biome.BIOME;
  const isLand=i=>bios[i]>=NS.biome.LAND_MIN||bios[i]===B.RIVER;

  // 找到领土边界盒
  let minX=gw,maxX=0,minY=gh,maxY=0;
  for(let i=0;i<owner.length;i++){
    if(owner[i]!==N.id||!isLand(i))continue;
    const x=i%gw, y=(i/gw)|0;
    if(x<minX)minX=x; if(x>maxX)maxX=x;
    if(y<minY)minY=y; if(y>maxY)maxY=y;
  }
  if(minX>maxX) return;
  // 扩展边距
  const pad=8;
  minX=Math.max(0,minX-pad); maxX=Math.min(gw-1,maxX+pad);
  minY=Math.max(0,minY-pad); maxY=Math.min(gh-1,maxY+pad);

  const bw=maxX-minX+1, bh=maxY-minY+1;
  const scale=Math.min(200/bw,160/bh);
  const w=Math.round(bw*scale), h=Math.round(bh*scale);
  cv.width=w; cv.height=h;
  const ctx=cv.getContext('2d');
  ctx.fillStyle='rgba(60,40,20,.12)';
  ctx.fillRect(0,0,w,h);

  // 画领土填充
  for(let y=minY;y<=maxY;y++){
    for(let x=minX;x<=maxX;x++){
      const i=y*gw+x;
      if(owner[i]===N.id&&isLand(i)){
        ctx.fillStyle='rgba(80,55,30,.7)';
        ctx.fillRect((x-minX)*scale,(y-minY)*scale,scale,scale);
      }
    }
  }

  // 找首都
  const cap=(G.cities||[]).find(c=>c.region===N.id&&c.type==='capital');
  if(cap){
    const px=(cap.x-minX)*scale, py=(cap.y-minY)*scale;
    ctx.fillStyle='#c04030'; ctx.strokeStyle='#fff'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.arc(px,py,3.5,0,Math.PI*2);
    ctx.fill(); ctx.stroke();
  }
}

/* ---------- 奇观地标（POI）档案 ---------- */
const POI_KIND_ZH={
  volcano:'火山', ruin:'古遗迹', tower:'法师塔', temple:'神殿',
  keep:'边塞要塞', mine:'矿脉', lighthouse:'灯塔', wreck:'沉船礁', lair:'巢穴'
};
const POI_DANGER=['低（LV 1–3）','中（LV 4–6）','较高（LV 7–9）','高（LV 10–13）','极高（LV 14+）'];
const POI_LEGENDS={
  volcano:['每隔百年便喷发一次，火山灰中夹杂着暗红晶屑。','地底深处传来锻锤般的轰鸣，相传有远古炉火未熄。'],
  ruin:['石柱上刻着无人能识的古铭文，月圆夜会有微弱蓝光浮现。','曾是覆灭王朝的边郡，地下密道据传直通旧王陵。'],
  tower:['高塔常年笼罩在薄雾中，偶有星界光束刺破云层。','最后一位塔主失踪前，留下了一本锁着三重咒印的星图。'],
  temple:['祭坛至今仍散发着微温，朝圣者说在这里许愿会听见回音。','殿内壁画描绘着一场连史官都不愿提及的神战。'],
  keep:['昔日守军的旗帜早已褪色，但城垛与弩台依旧完好。','扼守要道的石垒，暗哨地窖里还封存着陈年军械。'],
  mine:['矿道深处挖出了带着脉动的奇异矿石，令矿工频频做噩梦。','富产赤铁与秘银，但最深层的竖井最近被下令封闭。'],
  lighthouse:['塔顶绿焰无需添油便终年不灭，暴雨夜指引过无数迷航商船。','守塔人坚称在浓雾里看见过悬挂残破帆影的幽灵舰队。'],
  wreck:['浅礁下横陈着三艘不同年代的沉船，涨潮时偶有钟声回荡。','传闻某艘沉没的贡船货舱里，至今仍封着一顶王冠。'],
  lair:['周边商旅绕道而行，岩壁上留有巨大的爪痕与焦黑痕迹。','洞口常年飘散着硫磺与铁锈味，无人敢在入夜后靠近。']
};
const POI_HOOKS=[
  '当地商队愿出高价雇人取回遗失在此的信物。',
  '一位年轻学者正在寻找护卫，以便前去拓印古老铭文。',
  '近期有目击者称此处聚集了一伙来历不明的黑袍人。',
  '附近城镇流传着“谁能查清异象，领主便赐予爵位”的告示。',
  '一名受伤的斥候带回了残破地图，箭头直指此处最深处。'
];
function buildPoiLore(G,poi,P,overrides){
  const rnd=makeRng(((P.seed||0)^0x7e3a1^((poi.i||0)*2654435761))>>>0);
  const N=(G.nations&&poi.region>=0&&G.nations.list)?G.nations.list[poi.region]:null;
  const regionName=N?nameOf(N,overrides):'无主之地';
  const kindLabel=POI_KIND_ZH[poi.kind]||'地标';
  const dangerIdx=poi.kind==='lighthouse'?0:poi.kind==='keep'||poi.kind==='temple'?1:
    poi.kind==='volcano'||poi.kind==='lair'?3+(rnd()<0.5?1:0):1+Math.floor(rnd()*3);
  return {
    name:poi.name,
    kindLabel,
    regionName,
    danger:POI_DANGER[Math.min(POI_DANGER.length-1,dangerIdx)],
    legend:one(rnd,POI_LEGENDS[poi.kind]||POI_LEGENDS.ruin),
    hook:one(rnd,POI_HOOKS)
  };
}

/* ---------- 城市档案 ---------- */
const CITY_TYPE_ZH={capital:'首都',city:'要邑',port:'港城',town:'城镇'};
const CITY_SPECS=['精酿麦酒与谷物','皮革、羊毛与战马','铜铁兵器与甲胄','海产盐腌与造船',
  '草药、香料与染布','琉璃器皿与珠宝','木材、树脂与弓弩','古籍抄本与魔法耗材'];
const CITY_HOOKS=[
  '城内两大商会正为新税率暗中角力，亟需外乡人居中传话。',
  '近来城门口张贴了重金悬赏，追缉一伙专劫夜行的窃贼。',
  '酒馆里流传着郊外古井传来奇异歌声的怪谈。',
  '一位老铁匠宣称找到了失传矿脉的线索，但缺少可靠的同行者。',
  '城主即将举办盛大比武与集市，各路佣兵与旅人云集于此。'
];
function buildCityLore(G,city,P,overrides){
  const rnd=makeRng(((P.seed||0)^0x3c91f^((city.i||0)*2654435761))>>>0);
  const N=(G.nations&&city.region>=0&&G.nations.list)?G.nations.list[city.region]:null;
  const regionName=N?nameOf(N,overrides):'无主之地';
  const typeLabel=CITY_TYPE_ZH[city.type]||'城镇';
  let popBase=city.type==='capital'?38000:city.type==='city'?14000:city.type==='port'?7500:2600;
  popBase=Math.round(popBase*(0.65+rnd()*1.15)/100)*100;
  const desc=city.coastal?'依海而建，港湾桅杆林立。':city.mouth?'踞守河口要冲，水陆商道交汇。':
    city.choke?'扼守山地险关，易守难攻。':city.cross?'坐落驿道交汇处，商旅昼夜不息。':'街巷整洁，周边村落星罗棋布。';
  return {
    name:city.name,
    typeLabel,
    regionName,
    population:`约 ${popBase.toLocaleString()} 人`,
    specialty:one(rnd,CITY_SPECS),
    overview:desc,
    hook:one(rnd,CITY_HOOKS)
  };
}

NS.lore={buildLore,drawTerritoryOutline,emblemSpecFor,buildPoiLore,buildCityLore};

/* =========================================================
   海域档案：点击海洋/湖泊/河流时生成
   ========================================================= */
const SEA_PREFIX=['碧','沧','玄','银','青','蔚','深','渊','霜','曜','汐','冥','澄','烟'];
const SEA_MID=['涛','澜','波','潮','溟','流','湾','泽','浪','漪','泓','汐'];
const SEA_SUFFIX=['海','洋','之海','内海','湾','海峡','海域'];

function buildSeaLore(G,gi,P,overrides){
  const {gw,gh,biome,elev,sea}=G;
  const B=NS.biome.BIOME;
  const isWater=i=>biome[i]<NS.biome.LAND_MIN;
  if(!isWater(gi)) return null;
  const vis=new Uint8Array(gw*gh);
  const stack=[gi]; vis[gi]=1;
  let n=0,sumDepth=0,maxDepth=0;
  let minX=gw,maxX=-1,minY=gh,maxY=-1;
  let sumX=0,sumY=0;
  const coastNations=new Set();
  let riverCount=0,lakeCount=0;
  const owner=G.nations?G.nations.owner:null;
  while(stack.length){
    const i=stack.pop(); n++;
    const x=i%gw,y=(i/gw)|0;
    if(x<minX)minX=x; if(x>maxX)maxX=x;
    if(y<minY)minY=y; if(y>maxY)maxY=y;
    sumX+=x; sumY+=y;
    const d=Math.max(0,sea-elev[i]); sumDepth+=d; if(d>maxDepth)maxDepth=d;
    const bb=biome[i];
    if(bb===B.RIVER)riverCount++;
    else if(bb===B.LAKE)lakeCount++;
    const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
    for(let k=0;k<4;k++){
      const nx=x+dirs[k][0],ny=y+dirs[k][1];
      if(nx<0||nx>=gw||ny<0||ny>=gh)continue;
      const j=ny*gw+nx;
      if(!isWater(j)){
        if(owner&&owner[j]>=0) coastNations.add(owner[j]);
      } else if(!vis[j]){ vis[j]=1; stack.push(j); }
    }
  }
  if(n===0) return null;
  const cx=sumX/n, cy=sumY/n;
  const touchesEdge=minX<=0||maxX>=gw-1||minY<=0||maxY>=gh-1;
  let kind;
  if(riverCount>n*0.5) kind='river';
  else if(lakeCount>n*0.5) kind='lake';
  else if(touchesEdge) kind='ocean';
  else kind='sea';

  const rnd=makeRng((P.seed ^ (Math.round(cx)*7919) ^ (Math.round(cy)*104729))>>>0);
  let name=SEA_PREFIX[(rnd()*SEA_PREFIX.length)|0]+SEA_MID[(rnd()*SEA_MID.length)|0];
  if(rnd()<0.62) name+=SEA_SUFFIX[(rnd()*SEA_SUFFIX.length)|0];

  const kmPerCell=(C.TYPE_KM[G.worldType]||3000)/gw;
  const areaKm2=n*kmPerCell*kmPerCell;
  const avgD=sumDepth/n, maxD=maxDepth;
  const avgMeters=Math.round(avgD/sea*4000);
  const maxMeters=Math.round(maxD/sea*6000);
  const areaStr=areaKm2>10000?('约'+(areaKm2/10000).toFixed(1)+'万平方公里'):('约'+Math.round(areaKm2)+'平方公里');

  const nationsList=G.nations?G.nations.list:[];
  const coastNames=[...coastNations].map(id=>nationsList[id]?nameOf(nationsList[id],overrides):null).filter(Boolean);

  const parts=[];
  if(kind==='ocean') parts.push('一望无际的外海，是世界航路所经之处');
  else if(kind==='sea') parts.push('四面几乎被陆地环抱的内海');
  else if(kind==='lake') parts.push('大陆深处的一泓湖泊');
  else parts.push('蜿蜒流淌的河流水系');
  if(avgMeters>0) parts.push('平均水深约'+avgMeters+'米');
  if(maxMeters>0) parts.push('最深处可达'+maxMeters+'米');
  if(coastNames.length) parts.push('沿岸与'+coastNames.slice(0,3).join('、')+(coastNames.length>3?'等':'')+'相接');
  const overview=parts.join('，')+'。';

  return {
    name, kind,
    area:areaStr,
    depth:'平均约'+avgMeters+'米，最深约'+maxMeters+'米',
    overview,
    coast:coastNames.length?coastNames.slice(0,4).join('、'):'—',
    cx:Math.round(cx), cy:Math.round(cy),
  };
}

NS.lore.buildSeaLore=buildSeaLore;
})(typeof self!=='undefined'?self:this);
