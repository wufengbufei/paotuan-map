/* =========================================================
   西幻世界地图 / lore — 王国、城邦、奇观与海域档案生成器
   点击地图上的领土、城市、地标或海域时弹出羊皮纸详情卡片
   ========================================================= */
(function(root){
"use strict";
const NS = root.FMAP = root.FMAP || {};
const C = NS.core;
const {makeRng} = C;

/* ---------- 西幻统治者头衔与姓名 ---------- */
const TITLES=[
  ['国王','女王'],['皇帝','女皇'],['大公','女大公'],['公爵','女公爵'],
  ['侯爵','女侯爵'],['亲王','公主'],['大团长','女大团长'],['大主教','女大主教'],
  ['执政官','女执政官'],['领主','女领主'],['大法师','女大法师'],['摄政王','摄政女王']
];
const one=(r,arr)=>arr[Math.floor(r()*arr.length)];

const RULER_MALE=[
  '亚瑟','罗兰','理查德','格雷戈里','塞巴斯蒂安','爱德华','威廉','亨利',
  '莱昂纳多','瓦伦丁','阿尔弗雷德','马库斯','加雷斯','兰斯洛特','西格蒙德',
  '奥古斯都','卢修斯','卡斯帕','埃里克','达里乌斯','费迪南德','莫德雷德',
  '托马斯','维克托','戈德里克','布兰登','提里昂','阿尔萨斯'
];
const RULER_FEMALE=[
  '艾琳娜','薇薇安','伊莎贝拉','卡桑德拉','伊丽莎白','维多利亚','格温妮薇尔',
  '阿德莱德','塞拉菲娜','埃莉诺','奥萝拉','梅丽莎','克莱尔','莉莉丝',
  '西尔维娅','安娜贝尔','贝阿特丽丝','弗蕾雅','海伦娜','约瑟芬','玛格丽特',
  '罗莎琳德','瓦莱丽娅','菲奥娜','艾米莉亚','索菲亚'
];
const HOUSE_SURNAMES=[
  '狮心','银冠','黑棘','温德尔','格雷文','奥古斯特','铁锤','星歌','金鹰',
  '霜狼','白橡','赤焰','风行','高塔','瓦伦','法尔肯','圣盾','暗影',
  '红玫瑰','灰岩','龙裔','晨曦','凛冬','兰尼斯特','霍恩','贝尔蒙特','斯特恩'
];

const EPITHET_PATTERNS=[
  (r,A,B)=>one(r,A)+'之'+one(r,B),
  (r,A,B)=>one(r,A)+one(r,B)+'的守护者',
  (r,A,B)=>one(r,B)+'的裁决者',
  (r,A,B)=>one(r,A)+'的征服者',
  (r,A,B)=>one(r,A)+'守望者',
  (r,A,B)=>one(r,A)+one(r,B)+'之主',
];
const EPITHET_A=['烈焰','凛冬','雷霆','暗影','黎明','暮光','星辰','圣光',
  '风暴','铁血','黄金','白银','秘银','翡翠','琥珀','猩红',
  '北境','苍穹','磐石','狮心','奥术','不屈','银翼','赤金'];
const EPITHET_B=['王座','冠冕','圣剑','坚盾','战旗','巨龙','雪狼','白鹰',
  '雄狮','狮鹫','高塔','圣殿','要塞','长夜','暴风','星辰','誓言','铁冠'];

/* ---------- 程序化纹章规格（地图盾徽与档案卡片共用） ---------- */
const EMBLEM_BG=[
  ['皇家深蓝','#244062'],['猩红','#7a2320'],['森林绿','#24543c'],['曜石黑','#26282b'],
  ['王室紫','#4c2b63'],['钴蓝','#2b3b70'],['赤陶红','#803824'],['青铜褐','#6c4620']
];
const EMBLEM_FG=[
  ['赤金','#e2bd5f'],['秘银白','#ece9df'],['冷银','#cbd0d6'],['琥珀金','#dfa248']
];
const EMBLEM_SHAPES=['盾形','菱形','尖盾形','圆盾形'];
const EMBLEM_DIVS=[
  ['solid','纯色'],['pale','纵分'],['fess','横分'],['bend','斜分'],
  ['chevron','人字纹'],['cross','十字'],['saltire','斜十字']
];
const EMBLEM_CHARGES=[
  ['star','八芒星'],['crown','王冠'],['sword','长剑'],['sun','烈日'],
  ['moon','新月'],['tower','堡塔'],['tree','圣树'],['diamond','菱钻']
];

function emblemSpecFor(seed,nationId){
  const rnd=makeRng(((seed||0)^0x51a7e9^((nationId|0)*2654435761))>>>0);
  const bg=one(rnd,EMBLEM_BG);
  const fg=one(rnd,EMBLEM_FG);
  const shape=one(rnd,EMBLEM_SHAPES);
  const divPair=one(rnd,EMBLEM_DIVS);
  const chPair=one(rnd,EMBLEM_CHARGES);
  const trimHex=fg[1];
  const divText=divPair[0]==='solid'?'':`饰以${divPair[1]}，`;
  return {
    shape,
    bgHex:bg[1],
    fgHex:fg[1],
    trimHex,
    div:divPair[0],
    charge:chPair[0],
    desc:`${shape}纹章，${bg[0]}为底，${divText}中央绘${fg[0]}${chPair[1]}。`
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
    const x=i%gw, y=(i/gw)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(x+dx<0||x+dx>=gw||y+dy<0||y+dy>=gh)continue;
      if(bios[(y+dy)*gw+x+dx]<=2){coastal++; break;}
    }
  }
  if(total===0) return '这是一片人迹罕至的荒芜边疆。';
  const parts=[];
  if(coastal/total>0.3) parts.push('拥有绵长而曲折的海岸线');
  else if(coastal/total>0.15) parts.push('坐拥数座天然良港');
  if(mountain/total>0.25) parts.push('险峻群山构筑起天然屏障');
  if(forest/total>0.3) parts.push('古老茂密的林海覆盖大半领土');
  if(desert/total>0.2) parts.push('广袤的灼热沙海绵延于内陆');
  if(plains/total>0.4) parts.push('肥沃的谷物平原与牧场连绵不绝');
  if(parts.length===0) parts.push('地势开阔，水土丰饶');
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
  if(count===1) return '一条大河蜿蜒流经全境，滋养沿岸庄园。';
  if(count===2) return '两条主要河流贯穿领地，舟楫商旅不绝。';
  return `${count}条大河在境内交织成网，水运发达。`;
}

/* 邻国描述（支持名字覆盖联动） */
function neighborDesc(G,N,overrides){
  const nations=G.nations;
  const own=nations.owner, gw=G.gw, gh=G.gh;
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
  if(neighbors.length===1) return `陆疆与${neighbors[0]}接壤。`;
  return `陆疆与${neighbors.slice(0,2).join('、')}${neighbors.length>2?'等邻邦':''}接壤。`;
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
  if(areaKm2>10000) return `约 ${Math.round(areaKm2/10000)} 万平方公里`;
  return `约 ${areaKm2.toLocaleString()} 平方公里`;
}

/* 首都位置描述 */
function capitalDesc(G,N,cities){
  const cap=cities.find(c=>c.region===N.id&&c.type==='capital');
  if(!cap) return '王都方位尚未考证。';
  const parts=[];
  if(cap.coastal) parts.push('依海而筑，帆影蔽日');
  else if(cap.mouth) parts.push('踞守河口要冲，商船云集');
  const bios=G.biome;
  const i=cap.i;
  const biomeNames=['深海','外海','浅海','湖畔','河谷','沙滩','沙漠','干草原','稀树草原',
    '丰饶平原','灌丛','沼泽湿地','温带森林','热带雨林','北方针叶林','冰原苔原','峻峭岩山','终年雪峰','极地冰原'];
  if(i>=0&&i<bios.length&&bios[i]>=5) parts.push(`坐落于${biomeNames[bios[i]]||'内陆腹地'}`);
  if(parts.length===0) parts.push('矗立于王国腹心');
  return '首都'+cap.name+'，'+parts[0]+'。';
}

/* 城市与商道描述 */
function cityRoadDesc(G,N,cities){
  const myCities=cities.filter(c=>c.region===N.id);
  const junctionCities=myCities.filter(c=>c.cross);
  if(junctionCities.length) return '商队行会在国王大道的交汇处举办盛大集市。';
  const roadCities=myCities.filter(c=>c.choke);
  if(roadCities.length) return '骑士团扼守险峻隘口，向往来商旅征收通行税。';
  const portCities=myCities.filter(c=>c.coastal||c.type==='port');
  if(portCities.length) return '自由港与远洋商船维系着全境的财富与香料贸易。';
  return '城堡与自治城镇由石砌商道紧密相连。';
}

/* 生成国家档案 */
function buildLore(G,N,cities,P,overrides){
  const rnd=makeRng((P.seed^0x10a3b^(N.id*2654435761))>>>0);
  const seedName=nameOf(N,overrides);

  // 统治者
  const titlePair=TITLES[Math.floor(rnd()*TITLES.length)];
  const rulerGender=rnd()<0.62?0:1;
  const title=titlePair[rulerGender]||titlePair[0];
  const rulerName=genRulerName(rnd,rulerGender);
  let rulerLine=`${rulerName}${title}`;
  if(rnd()<0.45){
    const reasons=[
      `代年幼王储执掌摄政权杖`,
      `通过两大贵族家族联姻继承王位`,
      `在铁血内战后重铸王冠、一统诸侯`,
      `开国先王直系血脉，深受骑士团拥戴`,
      `由选帝侯与贵族议会加冕推举`,
      `在抵御魔潮入侵的战役中立下赫赫战功后登基`,
      `从海外流亡归来，借佣兵团之力光复王庭`
    ];
    rulerLine+='（'+one(rnd,reasons)+'）';
  }

  // 尊号
  const nick=R(rnd,EPITHET_PATTERNS,EPITHET_A,EPITHET_B);

  // 纹章（与地图上绘制的程序化盾徽一致）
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

/* 西幻统治者姓名生成（名·家族姓） */
function genRulerName(rnd,fem){
  const first=one(rnd,fem?RULER_FEMALE:RULER_MALE);
  const house=one(rnd,HOUSE_SURNAMES);
  return `${first}·${house}`;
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

  let minX=gw,maxX=0,minY=gh,maxY=0;
  for(let i=0;i<owner.length;i++){
    if(owner[i]!==N.id||!isLand(i))continue;
    const x=i%gw, y=(i/gw)|0;
    if(x<minX)minX=x; if(x>maxX)maxX=x;
    if(y<minY)minY=y; if(y>maxY)maxY=y;
  }
  if(minX>maxX) return;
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

  for(let y=minY;y<=maxY;y++){
    for(let x=minX;x<=maxX;x++){
      const i=y*gw+x;
      if(owner[i]===N.id&&isLand(i)){
        ctx.fillStyle='rgba(80,55,30,.7)';
        ctx.fillRect((x-minX)*scale,(y-minY)*scale,scale,scale);
      }
    }
  }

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
  volcano:'活火山', ruin:'古代遗迹', tower:'奥术高塔', temple:'圣殿教堂',
  keep:'边防要塞', mine:'古老矿脉', lighthouse:'海岸灯塔', wreck:'沉船暗礁', lair:'魔物巢穴'
};
const POI_DANGER=['低（LV 1–3）','中（LV 4–6）','较高（LV 7–9）','高（LV 10–13）','极高（LV 14+）'];
const POI_LEGENDS={
  volcano:['地心深处不时传来矮人锻锤般的轰鸣，传说远古火元素熔炉仍未熄灭。','每逢血月便喷涌灼热火山灰，山脚常能拾获蕴含魔力的黑曜晶屑。'],
  ruin:['倒塌的石柱镌刻着古精灵符文，满月之夜会泛起幽微的星界蓝光。','曾是旧帝国边疆重镇的残垣，地底密道据说直通被封印的先王陵墓。'],
  tower:['尖塔常年笼罩在秘法迷雾中，午夜偶有奥术光柱刺破云霄。','最后一位大法师离奇失踪前，在塔顶封存了记录位面裂隙的星图。'],
  temple:['大理石祭坛至今散发微温，圣骑士与朝圣者坚称在此祈祷能得神谕回应。','彩绘玻璃与壁画记录着诸神黄昏般的远古圣战，教会严禁外人擅闯地窖。'],
  keep:['城垛上昔日骑士团的旗帜虽已褪色，但石砌箭塔与绞盘吊桥依旧森严。','扼守边境商道的要塞堡垒，地下军械库据传封存着附魔精钢武器。'],
  mine:['深层矮人矿道近日挖出了脉动着微光的未知魔矿，矿工频频陷入噩梦。','盛产秘银与赤铁，但最深处的竖井在一次地底异响后被领主下令封锁。'],
  lighthouse:['塔顶绿焰由永燃法阵维持，暴雨夜曾为无数迷航商船指引归途。','老守塔人发誓在浓雾中见过悬挂破烂黑帆的幽灵战舰缓缓驶过。'],
  wreck:['浅滩暗礁间横陈着数艘旧帝国武装商船，退潮时可涉水登船寻宝。','酒馆里的水手盛传，沉船船长室内至今锁着一顶镶嵌海蓝宝石的王冠。'],
  lair:['岩壁留有骇人的巨龙爪痕与焦黑吐息痕迹，过往商队皆绕道百里而行。','洞口终年弥漫硫磺与腐骨气息，曾有整支冒险者小队深入后再无音讯。']
};
const POI_HOOKS=[
  '商人工会愿出重金悬赏，雇佣冒险者取回遗落在此的家族徽章。',
  '一位年轻的奥术学者正招募可靠护卫，前去拓印此地的古代符文。',
  '游侠斥候报告称，近来有一伙身披黑袍的邪教徒在此频繁出没。',
  '附近领主已贴出羊皮纸告示：查明异象源头者将获赐骑士爵位与封地。',
  '一名负伤逃回酒馆的吟游诗人交出半张藏宝图，标记直指此地最深处。'
];
function buildPoiLore(G,poi,P,overrides){
  const rnd=makeRng(((P.seed||0)^0x7e3a1^((poi.i||0)*2654435761))>>>0);
  const N=(G.nations&&poi.region>=0&&G.nations.list)?G.nations.list[poi.region]:null;
  const regionName=N?nameOf(N,overrides):'无主荒野';
  const kindLabel=POI_KIND_ZH[poi.kind]||'奇观地标';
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
const CITY_TYPE_ZH={capital:'王都',city:'要塞大城',port:'自由港',town:'自治城镇'};
const CITY_SPECS=[
  '矮人黑啤、蜜酒与大麦','精纺羊毛、皮革与重装战马','精钢长剑、板甲与弩具',
  '海盐腌鱼、琥珀与远洋帆船','炼金草药、异域香料与染布','彩绘琉璃、银器与宝石工艺',
  '红橡木材、紫杉长弓与马车','羊皮古籍、奥术卷轴与魔药耗材'
];
const CITY_HOOKS=[
  '城内两大商人工会正为新颁布的港口关税暗中角力，亟需外乡人居中传信。',
  '卫队长在广场告示牌贴出高额悬赏，通缉一伙专劫贵族马车的盗贼行会成员。',
  '橡木桶酒馆里流传着郊外古墓传出低沉咏唱的怪谈，吟游诗人已将其编成歌谣。',
  '一名矮人铁匠宣称找到了失落秘银矿脉的入口，正在寻觅值得信赖的同行者。',
  '领主即将举办盛大的骑士比武大会与丰收集市，各路佣兵与旅人云集于此。'
];
function buildCityLore(G,city,P,overrides){
  const rnd=makeRng(((P.seed||0)^0x3c91f^((city.i||0)*2654435761))>>>0);
  const N=(G.nations&&city.region>=0&&G.nations.list)?G.nations.list[city.region]:null;
  const regionName=N?nameOf(N,overrides):'自由荒野';
  const typeLabel=CITY_TYPE_ZH[city.type]||'城镇';
  let popBase=city.type==='capital'?38000:city.type==='city'?14000:city.type==='port'?7500:2600;
  popBase=Math.round(popBase*(0.65+rnd()*1.15)/100)*100;
  const desc=city.coastal?'依海港而建，石砌防波堤内桅杆林立。':city.mouth?'踞守河口要冲，水陆商路在此交汇。':
    city.choke?'扼守险峻山关，城墙厚重、易守难攻。':city.cross?'坐落国王大道十字交汇处，商队与旅人昼夜不息。':'红瓦半木屋鳞次栉比，周边农庄与风车星罗棋布。';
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
   海域档案：点击海洋/湖泊/河流时生成（西幻航海命名）
   ========================================================= */
const SEA_COMP=['风暴','翡翠','银帆','霜牙','塞壬','白鸥','暗礁','秘银','鲸歌','暮光','碎冰','黄金','星辉','黑帆','寒潮','白鲸','蓝宝石','怒涛'];
const SEA_SUFFIX={
  ocean:['大洋','之海','外海','海域'],
  sea:['内海','之海','海湾','海峡'],
  lake:['圣湖','镜湖','大湖','冰湖'],
  river:['大河','河','长河','溪']
};

function buildSeaLore(G,gi,P,overrides){
  const {gw,gh,biome,elev,sea}=G;
  const B=NS.biome.BIOME;
  const wrapX=!!G.wrap;
  const isWater=i=>biome[i]<NS.biome.LAND_MIN;
  if(!isWater(gi)) return null;
  const clickX=(gi%gw)+0.5, clickY=((gi/gw)|0)+0.5;
  const wdist=(x1,y1,x2,y2)=>{
    let dx=Math.abs(x1-x2);
    if(wrapX&&dx>gw/2) dx=gw-dx;
    return Math.hypot(dx,y1-y2);
  };
  const vis=new Uint8Array(gw*gh);
  const stack=[gi]; vis[gi]=1;
  let n=0,sumDepth=0,maxDepth=0;
  let minX=gw,maxX=-1,minY=gh,maxY=-1;
  let sumX=0,sumY=0;
  const coastNations=new Set();
  let riverCount=0,lakeCount=0;
  const owner=G.nations?G.nations.owner:null;
  const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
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
    for(let k=0;k<4;k++){
      let nx=x+dirs[k][0];
      const ny=y+dirs[k][1];
      if(ny<0||ny>=gh)continue;
      if(wrapX) nx=(nx+gw)%gw;
      else if(nx<0||nx>=gw)continue;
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

  /* 匹配当前水域对应的地图标签（优先命中点击点附近标签，再按水域主类型优先级回退） */
  const inComp=(lx,ly)=>{
    const bx=Math.floor(lx), by=Math.floor(ly);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      let nx=bx+dx; const ny=by+dy;
      if(ny<0||ny>=gh)continue;
      if(wrapX) nx=(nx+gw)%gw;
      else if(nx<0||nx>=gw)continue;
      if(vis[ny*gw+nx]) return true;
    }
    return false;
  };
  const WATER_KINDS={ocean:1,bay:1,lake:1,river:1};
  const srcList=(G._visibleLabels&&G._visibleLabels.length)
    ?G._visibleLabels
    :(G.labels||[]).map(L=>({L,gx:L.x,gy:L.y}));
  const compLabels=srcList.filter(it=>it&&it.L&&WATER_KINDS[it.L.kind]&&inComp(it.L.x,it.L.y));
  const nearThresh=Math.max(20,gw*0.085);
  let matched=null;
  let bestDist=nearThresh;
  for(const it of compLabels){
    const d=wdist(clickX,clickY,it.gx,it.gy);
    if(d<=bestDist){ bestDist=d; matched=it.L; }
  }
  if(!matched&&compLabels.length){
    const wantKind=kind==='lake'?'lake':kind==='river'?'river':'ocean';
    const sameKind=compLabels.filter(it=>it.L.kind===wantKind);
    if(sameKind.length){
      sameKind.sort((a,b)=>((b.L.priority||0)-(a.L.priority||0))||(wdist(clickX,clickY,a.gx,a.gy)-wdist(clickX,clickY,b.gx,b.gy)));
      matched=sameKind[0].L;
    } else {
      compLabels.sort((a,b)=>wdist(clickX,clickY,a.gx,a.gy)-wdist(clickX,clickY,b.gx,b.gy));
      matched=compLabels[0].L;
    }
  }

  let name, entityId=null;
  if(matched){
    entityId=matched.entityId||null;
    name=(overrides&&entityId&&overrides[entityId])?overrides[entityId]:matched.text;
    if(matched.kind==='bay') kind='bay';
  } else {
    const rnd=makeRng((P.seed ^ (Math.round(cx)*7919) ^ (Math.round(cy)*104729))>>>0);
    const sufList=SEA_SUFFIX[kind]||SEA_SUFFIX.ocean;
    name=one(rnd,SEA_COMP)+one(rnd,sufList);
  }

  const kmPerCell=(C.TYPE_KM[G.worldType]||3000)/gw;
  const areaKm2=n*kmPerCell*kmPerCell;
  const avgD=sumDepth/n, maxD=maxDepth;
  const avgMeters=Math.round(avgD/sea*4000);
  const maxMeters=Math.round(maxD/sea*6000);
  const areaStr=areaKm2>10000?('约 '+(areaKm2/10000).toFixed(1)+' 万平方公里'):('约 '+Math.round(areaKm2)+' 平方公里');

  const nationsList=G.nations?G.nations.list:[];
  const coastNames=[...coastNations].map(id=>nationsList[id]?nameOf(nationsList[id],overrides):null).filter(Boolean);

  const parts=[];
  if(kind==='bay') parts.push('深入陆地或扼守航道的海湾与海峡');
  else if(kind==='ocean') parts.push('浩瀚无垠的外海，远洋商船与冒险舰队往来穿梭');
  else if(kind==='sea') parts.push('群陆环抱的内海，沿岸港邦贸易兴盛');
  else if(kind==='lake') parts.push('大陆深处澄澈的淡水湖泊');
  else parts.push('蜿蜒奔流的内陆河流水系');
  if(avgMeters>0) parts.push('平均水深约 '+avgMeters+' 米');
  if(maxMeters>0) parts.push('最深处可达 '+maxMeters+' 米');
  if(coastNames.length) parts.push('沿岸与'+coastNames.slice(0,3).join('、')+(coastNames.length>3?'等邦国':'')+'毗邻');
  const overview=parts.join('，')+'。';

  return {
    name, kind, entityId,
    area:areaStr,
    depth:'平均约 '+avgMeters+' 米，最深约 '+maxMeters+' 米',
    overview,
    coast:coastNames.length?coastNames.slice(0,4).join('、'):'—',
    cx:Math.round(cx), cy:Math.round(cy),
  };
}

NS.lore.buildSeaLore=buildSeaLore;
})(typeof self!=='undefined'?self:this);
