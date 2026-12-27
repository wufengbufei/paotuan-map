# 跑团世界地图 · 中文 TTRPG 七合一地图工作台

面向跑团主持人（DM / KP）的纯前端地图生成套件，已将原 [ttrpg-map-generator](https://github.com/wufengbufei/ttrpg-map-generator) 六合一 VTT 战棋地图编辑器合并到同一仓库与顶部标签栏中，无需后端、无需构建，所有生成与导出均在浏览器本地完成。

**在线试用**：https://wufengbufei.github.io/paotuan-map/

## 包含工具（顶部 Tab 一键切换）

| 工具 | 路径 | 说明 |
|---|---|---|
| **世界地图**（默认） | `index.html` | 板块构造与侵蚀地形、气候与生物群系、水文河湖、国家省界、9 类奇观地标与可编辑档案、程序化国徽、纯海洋航向线、跑团测距与行程时间、手绘编辑、3D 立体视图、PNG 4K / SVG / GeoJSON / 高度图导出 |
| 地牢 | `generators/dungeon/` | 古墓 / 幽暗地底 / 熔岩三种氛围；方形、八角与圆形房间；陷阱、宝藏、火盆光源 |
| 洞穴 / 林间 | `generators/cave/` | 四种空间格局；矢量岩壁轮廓；网格仅铺在可行走地面 |
| 住所 | `generators/dwelling/` | 民居 / L 型庄园 / 酒馆；门厅直连正门；按功能布置家具；外墙开窗 |
| 城市 | `generators/city/` | 城墙、城门、环路与小巷；河流过城或海港；城外农田与林地 |
| 村庄 | `generators/village/` | 十字路 / 三岔口 / 斜向弯道路网；水井广场、溪流、农田与功能建筑 |
| 海岸 | `generators/coast/` | 海湾 / 群岛 / 岬角；陆地占比可调；矢量岸线、浪花、等高线与探索据点 |
| 总览 | `overview.html` | 全部 7 款生成器的可视化入口卡片 |

## 世界地图画风

- **全彩**：深浅海渐层、浅海微亮、瑞士风格多向连续晕渲、高山雾化
- **羊皮纸**：暖色纸纹、三道海岸波纹、复古国境与分度边框
- **绘地图**：暖色手绘色板、自动绘制山脉/森林/沙丘/丘陵象形符号
- **水墨**：宣纸肌理、炭墨晕渲与淡等高线、朱砂红国境与首都标记
- **黑白**：高对比黑白测绘等高线与纯净线稿

## 本地预览与自检

```bash
python3 -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/
# VTT 生成器自检页：http://127.0.0.1:8765/tests/index.html
```

## 目录结构

```
index.html             世界地图生成器（默认入口 Tab）
overview.html          七合一工具总览页
src/                   世界地图核心算法、渲染、3D 视图与交互
css/                   世界地图界面样式
assets/                VTT 战棋引擎、共享导航 UI、样式与自托管字体
generators/<name>/     地牢 / 洞穴与林间 / 住所 / 城市 / 村庄 / 海岸
tests/index.html       VTT 生成器浏览器自检页
```

## 技术栈

原生 HTML / CSS / JavaScript + Canvas（3D 视图按需加载 Three.js），零构建步骤，可直接部署于 GitHub Pages 或任意静态托管。
