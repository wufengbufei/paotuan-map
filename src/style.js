/* =========================================================
   西幻世界地图 / style — 5种画风（全彩 / 羊皮纸 / 手绘彩图 / 炭墨版画 / 黑白）
   ========================================================= */
(function(root){
"use strict";
const NS = root.FMAP = root.FMAP || {};

const PAL_REAL=[
  [38,72,100],[56,102,134],[104,152,175],[86,140,170],[96,152,186],
  [226,212,170],[228,208,152],[208,200,142],[201,189,118],[158,187,112],[176,185,120],
  [120,152,118],[96,142,90],[56,110,72],[74,118,98],[170,174,152],[150,140,124],
  [242,244,242],[228,236,240]
];
const PAL_ANTIQUE=[
  [204,187,148],[212,196,158],[223,207,169],[203,195,165],[196,188,156],
  [228,214,178],[222,206,160],[214,198,148],[208,190,138],[200,180,132],[196,176,128],
  [186,172,132],[176,153,104],[156,132,86],[166,146,104],[212,200,172],[150,128,92],
  [232,224,204],[228,222,206]
];
const PAL_PICT=[
  [148,176,186],[168,192,198],[194,210,206],[154,184,192],[146,178,188],
  [234,222,186],[229,205,152],[214,202,150],[206,196,138],[186,196,142],[194,194,140],
  [158,174,136],[144,166,122],[118,148,104],[126,150,120],[204,202,186],[168,152,128],
  [244,240,228],[236,236,228]
];
const PAL_SUMI=[
  [196,196,188],[212,210,200],[228,225,214],[204,204,196],[184,186,180],
  [244,240,228],[232,226,208],[220,214,196],[214,208,192],[204,200,184],[196,192,178],
  [178,180,170],[162,164,154],[144,148,138],[152,154,146],[216,214,204],[132,130,124],
  [250,248,242],[242,240,234]
];
const PAL_BW=[
  [220,220,220],[230,230,230],[240,240,240],[235,235,235],[225,225,225],
  [250,250,249],[230,228,224],[210,208,204],[190,188,184],[170,170,168],[160,160,158],
  [140,140,140],[120,120,120],[100,100,100],[110,110,110],[185,185,182],[140,138,134],
  [255,255,255],[245,245,245]
];

const hex=c=>'#'+c.map(v=>Math.max(0,Math.min(255,v|0)).toString(16).padStart(2,'0')).join('');
const rgba=(c,a)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;

const STYLES={
  realistic:{
    id:'realistic', label:'全彩', base:'raster', pal:PAL_REAL,
    ice:{col:[232,241,247],a:0.92,dot:'rgba(222,236,244,.85)'},
    paper:[30,46,60], shade:true, texture:'ground', haze:true, vignette:'cool',
    shadeTint:{sun:[255,248,230],shadow:[34,54,82]},
    ripple:{color:'rgba(210,238,248,0.28)',isobath:'rgba(24,52,74,0.24)'},
    coast:{color:'#2b3d49',width:1.4}, lakeEdge:{color:'#3f6b86',width:1.0},
    river:{color:'#6aa6c8',width:2.6,dark:'#3f7ea3'},
    border:{color:'rgba(60,30,20,.60)',dash:[7,5],width:1.6,fill:0.10},
    ink:'#2b2218',
    textStyle:{fill:'#1b2b36',halo:'rgba(255,255,255,.88)',
               water:'#e6f1f8',waterHalo:'rgba(10,26,42,.74)'},
    frame:{color:'#cbd8e0',accent:'#e2c48d'}
  },
  antique:{
    id:'antique', label:'羊皮纸', base:'raster', pal:PAL_ANTIQUE,
    ice:{col:[233,225,203],a:0.80,dot:'rgba(120,100,64,.38)'},
    paper:[223,207,169], shade:true, texture:'grain', haze:false, vignette:'warm',
    shadeTint:{sun:[250,238,206],shadow:[82,60,34]},
    ripple:{color:'rgba(98,78,46,0.34)',count:3},
    coast:{color:'rgba(90,72,42,.92)',width:2.0,halo:'rgba(120,100,64,.32)',haloWidth:7},
    lakeEdge:{color:'rgba(90,72,42,.85)',width:1.4},
    river:{color:'#93805f',width:2.3,dark:'#79684a'},
    border:{color:'rgba(120,60,40,.72)',dash:[8,4,2,4],width:1.7,fill:0.12,
            nationS:0.26,nationL:0.56},
    ink:'#4a3a20', textStyle:{fill:'#3e2f18',halo:'rgba(244,234,206,.88)'},
    frame:{color:'#5a482a',accent:'#a8854f'}
  },
  pictorial:{
    id:'pictorial', label:'手绘彩图', base:'raster', pal:PAL_PICT,
    autoSymbols:true,
    ice:{col:[238,242,240],a:0.86,dot:'rgba(100,118,118,.38)'},
    paper:[226,218,196], shade:true, shadeStrength:0.45, texture:'grain', haze:false, vignette:'warm',
    shadeTint:{sun:[252,244,220],shadow:[92,76,54]},
    ripple:{color:'rgba(88,74,52,0.34)',count:3},
    coast:{color:'#4d3e28',width:1.8,halo:'rgba(116,136,138,.28)',haloWidth:5.5},
    lakeEdge:{color:'#4f6c72',width:1.2},
    river:{color:'#6c9aa4',width:2.4,dark:'#476e78'},
    border:{color:'rgba(138,58,36,.72)',dash:[7,4],width:1.5,fill:0.09,
            nationS:0.32,nationL:0.54},
    ink:'#3b2e1e',
    textStyle:{fill:'#2c2114',halo:'rgba(246,239,220,.92)',
               water:'#25424e',waterHalo:'rgba(226,238,240,.85)'},
    frame:{color:'#564428',accent:'#b87e3c'}
  },
  sumi:{
    id:'sumi', label:'炭墨版画', base:'raster', pal:PAL_SUMI,
    ice:{col:[246,245,240],a:0.78,dot:'rgba(70,74,78,.28)'},
    paper:[236,232,218], shade:true, shadeStrength:0.82, texture:'washi', haze:true, vignette:'none',
    shadeTint:{sun:[246,244,236],shadow:[44,48,52]},
    ripple:{color:'rgba(48,52,56,0.30)',count:3},
    contour:{color:'rgba(46,48,50,0.12)',major:'rgba(28,30,32,0.26)',width:0.42},
    coast:{color:'#242628',width:1.9,halo:'rgba(60,62,64,.22)',haloWidth:5},
    lakeEdge:{color:'#3a3e40',width:1.1},
    river:{color:'#6e7476',width:2.1,dark:'#3c4042'},
    border:{color:'rgba(168,50,38,.78)',dash:[8,4,2,4],width:1.6,fill:0.06,
            nationS:0.58,nationL:0.42},
    ink:'#262626',
    textStyle:{fill:'#1d1d1b',halo:'rgba(244,241,232,.92)',
               water:'#222628',waterHalo:'rgba(234,232,224,.88)'},
    frame:{color:'#2a2824',accent:'#a83226'}
  },
  blank:{
    id:'blank', label:'黑白', base:'raster', pal:PAL_BW,
    ice:{col:[240,240,240],a:0.3,dot:'rgba(0,0,0,.15)'},
    paper:[252,252,250], shade:true, shadeStrength:0.38, texture:'none', haze:false, vignette:'none',
    shadeTint:{sun:[255,255,255],shadow:[110,110,110]},
    ripple:{color:'rgba(30,30,30,0.28)',count:3},
    contour:{color:'rgba(40,40,40,0.16)',major:'rgba(20,20,20,0.34)',width:0.45},
    coast:{color:'#000',width:2.0}, lakeEdge:{color:'#000',width:1.3},
    river:{color:'#000',width:1.5,dark:'#000'},
    border:{color:'rgba(0,0,0,.8)',dash:[4,4],width:1.5,fill:0},
    ink:'#000', textStyle:{fill:'#000',halo:'rgba(255,255,255,.95)'},
    frame:{color:'#000',accent:'#000'}
  }
};
const STYLE_LIST=['realistic','antique','pictorial','sumi','blank'];

function get(id){ return STYLES[id]||STYLES.realistic; }
function paper(id){ return hex(get(id).paper); }

NS.style={STYLES,STYLE_LIST,get,paper,hex,rgba,
          PAL_REAL,PAL_ANTIQUE,PAL_PICT,PAL_SUMI};
})(typeof self!=='undefined'?self:this);
