/* =========================================================
   西幻世界地图 / names — 西幻中文地名生成器
   模板与词根拼接：同种子永远生成相同地名。
   支持 4 种西幻文化：经典西幻 / 北境维京 / 精灵秘法 / 古帝国
   ========================================================= */
(function(root){
"use strict";
const NS = root.FMAP = root.FMAP || {};
const {makeRng} = NS.core;

/* ---------- 4 种西幻文化词根 ---------- */
const CULTURE_DATA={
  fantasy:{
    roots:[
      '阿瓦隆','瓦伦','艾尔登','格雷文','温德尔','卡尔萨','诺德兰','洛丹伦',
      '奥斯特','法尔肯','瑞文','布莱克','斯特恩','罗兰','塞拉','贝尔蒙',
      '维斯特','哈伦','莫里亚','加尔文','德拉克','弗雷','安度因','凯尔',
      '莱恩','索尔德','马洛','克莱门','达拉然','泰瑞亚','艾德文','阿尔托',
      '霍恩','费伦','柯米尔','桑比亚','卡林','阿斯卡','米尔','利维亚'
    ],
    sylA:['阿','艾','奥','格','卡','洛','维','塞','法','诺','温','瑞','巴','赫','索','兰','德','马','贝尔','弗'],
    sylB:['瓦','伦','尔','文','德','拉','斯','恩','林','罗','提','蒙','克','莱','特','萨','利','维'],
    sylC:['隆','顿','亚','恩','斯','姆','克','尔','兰','特','德','堡','威'],
    mod1:['白','黑','银','金','灰','红','翠','霜','铁','风','星','月','龙','狮','狼','鸦','鹰','橡','松','石','雾','光','暗','圣','古','寒','冬','炎','血','钢'],
    comp:[
      '白狼','银松','红橡','灰石','狮心','鸦羽','铁砧','金穗','黑水','霜冠',
      '断剑','圣盾','凛冬','龙脊','翡翠','晨光','高崖','琥珀','秘银','赤焰',
      '荆棘','风语','静水','月影','暮光','星辉','黑曜','白塔','寒铁','雄狮',
      '猎鹰','白鹿','赤铜','灰岩','圣光','深林','怒涛','白帆','雾港','金冠'
    ],
    poss:[
      '巨龙','王者','先民','骑士','贤者','矮人','精灵','风暴','寒霜','烈焰',
      '星辰','圣光','暗影','海妖','猎手','远征者','狮鹫','独角兽','泰坦','白鹰',
      '晨曦','冬神','铁匠','航海家','德鲁伊','巫师','游侠','守望者','古王','圣徒'
    ],
    adj:[
      '失落的','冰封的','古老的','苍翠的','风暴肆虐的','迷雾笼罩的','铁血的',
      '辉煌的','荒芜的','神圣的','被遗忘的','永冬的','翡翠色的','白银的',
      '灰烬覆盖的','巨龙栖息的','群星照耀的','荆棘缠绕的','险峻的','丰饶的'
    ]
  },
  nordic:{
    roots:[
      '弗约德','斯卡格','哈尔根','乌尔夫','维尔海姆','阿斯加','布伦希','托尔芬',
      '朗纳尔','格伦','比约恩','西格德','海姆达','奥丁森','诺斯','卡尔德',
      '斯瓦尔','约顿','芬里尔','瓦尔哈','达格','英格瓦','索尔海姆','冰牙',
      '克劳斯','埃里克','赫尔格','法夫纳','沃尔松','斯坎迪','莱夫','古纳尔'
    ],
    sylA:['弗','斯','哈','乌','维','阿','托','朗','格','比','西','海','奥','诺','卡','约','芬','瓦'],
    sylB:['约','卡','尔','夫','海','加','芬','纳','伦','恩','格','姆','丁','斯','德','顿','里','尔'],
    sylC:['德','格','根','姆','尔','恩','克','森','斯','顿','瓦','兰'],
    mod1:['霜','冰','雪','狼','鸦','熊','铁','寒','灰','黑','风','雷','海','松','岩','鲸','骨','斧','盾','北'],
    comp:[
      '霜牙','冰峡','鸦盾','寒铁','狼嚎','雪松','极光','怒涛','黑松','巨斧',
      '白熊','冰川','冻原','鲸骨','风暴','长船','灰狼','铁锤','凛冬','寒风',
      '黑礁','断斧','冰壁','雪原','霜狼','战歌','北境','寒鸦','铁盾','冰海'
    ],
    poss:[
      '冰霜巨人','维京王','战神','霜狼','渡鸦','北境领主','矮人铁匠','狂战士',
      '航海者','冰龙','寒冬','风暴','巨熊','白鲸','盾女','先祖','符文匠','猎鲸人'
    ],
    adj:[
      '冰封的','永冻的','暴雪的','北境的','霜覆盖的','巨浪拍打的','苍白的',
      '铁铸的','荒寒的','狂风的','远古的','被雪掩埋的','凛冽的','粗犷的'
    ]
  },
  arcane:{
    roots:[
      '艾兰迪','西尔维','洛瑞安','阿莱斯','塞琳娜','菲奥娜','奥瑞安','伊露维',
      '米斯兰','卡拉德','泰瑞亚','莉安娜','埃尔隆','加拉德','莱戈拉','瑟兰迪',
      '阿尔温','艾露恩','达纳苏','奎尔萨','辛多雷','苏拉玛','法罗迪','阿苏纳',
      '瓦尔莎','银月','星歌','流光','微风','奥兰多','赛尔维','露米娜'
    ],
    sylA:['艾','西','洛','阿','塞','菲','奥','伊','米','卡','泰','莉','埃','加','瑟','奎','苏','露'],
    sylB:['兰','尔','瑞','莱','琳','奥','露','斯','拉','安','隆','戈','温','纳','罗','莎','米'],
    sylC:['迪','维','安','斯','娜','亚','隆','德','恩','玛','兰','雅','尔'],
    mod1:['星','月','银','翠','光','风','露','晶','玉','羽','泉','林','白','青','梦','幻','圣','秘','曦','灵'],
    comp:[
      '星歌','月影','银叶','晨曦','秘银','圣泉','水晶','翡翠','光辉','星界',
      '白塔','风语','流光','银月','古树','苍穹','星尘','微风','月桂','白鹿',
      '奥术','明镜','花谷','圣林','蓝晶','银羽','暮星','晨露','圣歌','天穹'
    ],
    poss:[
      '精灵王','星辰','月神','大法师','先知','独角兽','银龙','森林守护者',
      '奥术师','织星者','白鹿','晨曦','秘法','风之子','古树','咏唱者','圣灵'
    ],
    adj:[
      '永恒的','星光洒满的','秘法缭绕的','银辉的','苍翠的','宁静的','神圣的',
      '水晶般的','古老精灵的','月光沐浴的','繁花盛开的','群星庇佑的','璀璨的'
    ]
  },
  imperial:{
    roots:[
      '奥古斯','瓦莱里','凯撒利','阿瑞斯','马库斯','图拉真','康斯坦','提比略',
      '弗拉维','塞维鲁','尤利安','维克托','卢修斯','克劳迪','哈德良','马克西',
      '安东尼','奥勒留','卡拉卡','君士坦','拉丁姆','罗慕路','阿格里','西庇阿',
      '提图斯','尼禄斯','瓦伦丁','雷古勒','昆图斯','塞内卡','帕拉丁','多米提'
    ],
    sylA:['奥','瓦','凯','阿','马','图','康','提','弗','塞','尤','维','卢','克','哈','安','罗','帕'],
    sylB:['古','莱','撒','瑞','库','拉','斯','比','维','利','克','修','劳','德','东','慕','格'],
    sylC:['斯','里','亚','坦','略','鲁','安','托','迪','良','尼','留','丁','勒','卡','蒂'],
    mod1:['金','赤','铁','圣','皇','雄','白','紫','烈','钢','红','石','盾','冠','鹰','狮','剑','荣','凯','帝'],
    comp:[
      '金鹰','红狮','铁冠','圣焰','荣光','凯旋','雄狮','紫袍','帝盾','烈阳',
      '白石','铁壁','狮鹫','金冠','圣剑','红旗','大理石','铁骑','雄鹰','王权',
      '战车','铜墙','绯红','圣殿','金矛','古道','凯歌','龙旗','白银','磐石'
    ],
    poss:[
      '皇帝','大公','圣骑士','元老院','军团','狮鹫','金鹰','征服者','裁决者',
      '执政官','战神','太阳王','铸剑师','护国公','圣殿骑士','先皇','律法'
    ],
    adj:[
      '不朽的','荣光的','神圣的','铁血的','雄伟的','凯旋的','黄金的','绯红的',
      '高贵的','威严的','古老帝国的','不屈的','烈阳照耀的','坚不可摧的'
    ]
  }
};

/* ---------- 地理类型后缀（纯西幻舆图风格） ---------- */
const HEADS={
  town:    {bare:['堡','镇','城','港','谷','桥镇','高地','庄园'],
            of:['堡','城','镇','港','哨站','关隘','圣城','修道院','尖塔'],
            title:['自由城','港城','要塞','圣堂城','塔城','堡垒','贸易港','古堡','修道院','骑士堡']},
  state:   {bare:['王国','帝国','公国','大公国','侯国','伯国','自由邦','联邦','同盟','骑士团领','教廷领','共和国','城邦同盟'],
            of:['王国','帝国','公国','领地','王庭','同盟','自由邦'],
            title:['王国','帝国','大公国','自由邦','城邦同盟','骑士团领','教廷领']},
  range:   {bare:['山脉','群峰','山岭','高地','山脊','雪峰','岩峰','峻岭'],
            of:['山脉','群峰','之脊','绝壁','高地','尖峰','山岭'],
            title:['山脉','高地','群峰','山岭']},
  sea:     {bare:['海','大洋','外海','内海','海域','深海'],
            of:['海','大洋','海域','深海','外海'],
            title:['海','大洋','海域']},
  seaSmall:{bare:['海','海峡','海湾','浅海','水道','滩'],
            of:['海','海峡','海湾','水道'],
            title:['海峡','海湾','海']},
  lake:    {bare:['湖','大湖','冰湖','圣湖','镜湖','泊'],
            of:['湖','大湖','圣湖','镜湖','沼泽'],
            title:['湖','大湖']},
  river:   {bare:['河','大河','溪','长河','水系'],
            of:['河','大河','之水','溪流'],
            title:['河','大河']},
  isle:    {bare:['岛','群岛','诸岛','屿','礁','环礁'],
            of:['岛','群岛','诸岛','礁岛'],
            title:['岛','群岛','诸岛']},
  desert:  {bare:['沙漠','荒漠','沙海','砾漠','焦土','荒原'],
            of:['沙漠','荒漠','沙海','焦土'],
            title:['大沙漠','荒漠','沙海']},
  forest:  {bare:['森林','密林','古林','幽林','林地','黑森林'],
            of:['森林','密林','古林','林地'],
            title:['大森林','密林','古林']},
  bay:     {bare:['湾','海湾','港湾','峡湾'],
            of:['湾','海湾','港湾','峡湾'],
            title:['海湾','港湾']}
};

const STATE_SUFFIX=['王国','帝国','公国','大公国','侯国','伯国','联邦','同盟','共和国','自由邦','骑士团领','教廷领','城邦同盟'];

const POI_TAIL={
  volcano:['火山','熔岩峰','末日山','龙焰峰','焦岩峰'],
  ruin:['遗迹','废墟','古堡残垣','失落圣城','先民石阵'],
  tower:['法师塔','奥术高塔','观星塔','秘法尖塔','黑曜塔'],
  temple:['大教堂','神殿','圣堂','修道院','先知祭坛'],
  keep:['要塞','堡垒','边防堡','铁壁堡','骑士堡'],
  mine:['矿脉','秘银矿','矮人矿井','晶石矿坑','赤铁矿'],
  lighthouse:['灯塔','望海塔','引航灯塔','崖顶灯塔'],
  wreck:['沉船湾','骸骨暗礁','沉船残骸','黑帆礁'],
  lair:['龙巢','巨兽巢穴','幽暗地穴','魔物巢穴','深渊裂隙']
};

function makeNamer(seed, culture){
  // 兼容旧存档/分享链接中的 xianxia，自动映射为经典西幻
  const key=(culture&&CULTURE_DATA[culture])?culture:'fantasy';
  const CD=CULTURE_DATA[key];
  const rnd=makeRng(seed);
  const used=new Set();
  const pickR=(rg,a)=>a[Math.floor(rg()*a.length)];

  /* 生成自然、不叠字的西幻词根 */
  function stemR(rg){
    if(rg()<0.62) return pickR(rg,CD.roots);
    const a=pickR(rg,CD.sylA);
    let b=pickR(rg,CD.sylB);
    for(let t=0;t<4&&b===a;t++) b=pickR(rg,CD.sylB);
    let n=a+b;
    if(rg()<0.55){
      let c=pickR(rg,CD.sylC);
      for(let t=0;t<4&&(c===b||c===a);t++) c=pickR(rg,CD.sylC);
      if(c!==b&&c!==a) n+=c;
    }
    return n;
  }

  /* 防止拼接产生重复字（如“白塔塔”或“阿瓦隆堡堡”） */
  function joinClean(head, tail){
    if(!head) return tail;
    if(!tail) return head;
    if(head.endsWith(tail[0])) return head+tail.slice(1);
    return head+tail;
  }

  /* 去掉后缀开头的“之”，避免拼出“X之之Y” */
  function joinOf(owner, tail){
    const cleanTail=tail.replace(/^之/,'');
    return owner+'之'+cleanTail;
  }

  function uniq(kind){
    const H=HEADS[kind]||HEADS.town;
    const gen=()=>{
      const rg=makeRng(Math.floor(rnd()*1e9));
      const w=rg();
      if(w<0.36) return joinClean(pickR(rg,CD.comp), pickR(rg,H.bare));
      if(w<0.66) return joinClean(stemR(rg), pickR(rg,H.bare));
      if(w<0.82) return joinOf(pickR(rg,CD.poss), pickR(rg,H.of));
      if(w<0.92) return pickR(rg,CD.adj)+pickR(rg,H.bare);
      return pickR(rg,H.title)+'·'+stemR(rg);
    };
    for(let g=0;g<24;g++){
      const v=gen();
      if(!used.has(v)){ used.add(v); return v; }
    }
    return gen();
  }

  function state(){
    const rg=makeRng(Math.floor(rnd()*1e9));
    const w=rg();
    let v;
    for(let g=0;g<16;g++){
      if(w<0.58) v=joinClean(stemR(rg), pickR(rg,STATE_SUFFIX));
      else if(w<0.82) v=joinClean(pickR(rg,CD.comp), pickR(rg,['王国','公国','帝国','侯国','自由邦','同盟','骑士团领']));
      else v=joinOf(pickR(rg,CD.poss), pickR(rg,['王国','公国','帝国','同盟','领地']));
      if(!used.has(v)){ used.add(v); return v; }
    }
    return v;
  }

  function capitalFor(stateName){
    const rg=makeRng(Math.floor(rnd()*1e9));
    const m=stateName.match(/(.+?)(城邦同盟|骑士团领|大公国|教廷领|自由邦|共和国|王国|帝国|公国|侯国|伯国|联邦|同盟|领地|领|国)$/);
    let core=m?m[1]:stateName;
    core=core.replace(/之$/,'');
    if(/帝国/.test(stateName)) return '帝都·'+core;
    if(/王国/.test(stateName)) return '王都·'+core;
    if(/教廷领/.test(stateName)) return '圣城·'+core;
    if(/骑士团领/.test(stateName)) return '圣殿堡·'+core;
    if(/自由邦|城邦同盟|共和国/.test(stateName)) return '自由城·'+core;
    return joinClean(core, pickR(rg,['堡','城','高堡','王城']));
  }

  function placeName(i,traits){
    const rg=makeRng((seed^0x51a7e^(i*2654435761))>>>0);
    const useComp=rg()<0.48;
    const base=useComp?pickR(rg,CD.comp):stemR(rg);
    if(rg()<0.78){
      if(traits.cross)  return rg()<0.5?('十字镇·'+stemR(rg)):joinClean(base,pickR(rg,['商镇','十字堡','集镇']));
      if(traits.choke)  return rg()<0.5?('铁关·'+stemR(rg)):joinClean(base,pickR(rg,['关堡','要塞','隘口堡']));
      if(traits.port)   return joinClean(base,pickR(rg,['港','海港','湾镇','帆港']));
      if(traits.desert) return joinClean(base,pickR(rg,['绿洲','沙堡','泉镇','商站']));
      if(traits.snow)   return joinClean(base,pickR(rg,['霜堡','寒镇','雪堡','冬港']));
      if(traits.lake)   return joinClean(base,pickR(rg,['湖镇','水畔','湖堡','浅湾']));
      if(traits.forest) return joinClean(base,pickR(rg,['林镇','橡堡','林地镇','猎村']));
      if(traits.high)   return joinClean(base,pickR(rg,['高堡','岩堡','峰镇','石垒']));
    }
    return joinClean(base, pickR(rg,['堡','镇','城','谷','桥镇','领','庄园']));
  }

  function wild(){
    const rg=makeRng(Math.floor(rnd()*1e9));
    const w=rg();
    if(w<0.5) return joinClean(pickR(rg,CD.comp), pickR(rg,['荒原','边疆','旷野','荒境','冻原']));
    return joinOf(pickR(rg,CD.poss), pickR(rg,['荒原','旷野','边疆','高地','废土']));
  }

  function title(worldType){
    const rg=makeRng(Math.floor(rnd()*1e9));
    const rootName=rg()<0.65?stemR(rg):pickR(rg,CD.comp);
    const names={
      world:()=>rootName+pickR(rg,['诸国全图','世界舆图','诸王国','世界']),
      continent:()=>rootName+pickR(rg,['大陆','诸国大陆','次大陆']),
      peninsula:()=>joinClean(rootName,'半岛'),
      archipelago:()=>rootName+pickR(rg,['群岛','诸岛']),
      island:()=>joinClean(rootName,'岛'),
      inland:()=>joinClean(rootName,'内海'),
      interior:()=>rootName+pickR(rg,['腹地','诸行省'])
    };
    return (names[worldType]||names.continent)();
  }

  function poiName(kind){
    const tails=POI_TAIL[kind]||POI_TAIL.ruin;
    const rg=makeRng(Math.floor(rnd()*1e9));
    let v;
    for(let g=0;g<14;g++){
      const t=pickR(rg,tails);
      const w=rg();
      if(w<0.46) v=joinClean(pickR(rg,CD.comp), t);
      else if(w<0.78) v=joinClean(stemR(rg), t);
      else v=joinOf(pickR(rg,CD.poss), t);
      if(!used.has(v)){ used.add(v); return v; }
    }
    return v;
  }

  return {
    state, capitalFor, placeName, poiName, wild, title,
    town:()=>uniq('town'),     range:()=>uniq('range'),
    sea:()=>uniq('sea'),       seaSmall:()=>uniq('seaSmall'),
    lake:()=>uniq('lake'),     river:()=>uniq('river'),
    isle:()=>uniq('isle'),     desert:()=>uniq('desert'),
    forest:()=>uniq('forest'), bay:()=>uniq('bay')
  };
}

NS.names={makeNamer,CULTURES:[
  {v:'fantasy', label:'经典西幻'},
  {v:'nordic',  label:'北境维京'},
  {v:'arcane',  label:'精灵秘法'},
  {v:'imperial',label:'古帝国'}
]};
})(typeof self!=='undefined'?self:this);
