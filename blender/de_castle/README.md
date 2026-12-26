# DE_CASTLE — 50m × 50m 写实非对称城堡地图（Blender / GLB）

基于两张参考图在 Blender 5.3（经 Blender MCP 驱动）中程序化搭建的第一版可玩城堡地图。
世界观参考《城堡防线 DE_CASTLE 5v5 竞技地图预览》：城门楼、水井庭院、拱顶大厅 B 点、
水井庭院旁的 A 点庭院、中路、城墙走道、地窖通道、铁匠铺、干涸护城河与木桥、蓝/红出生点。

## 坐标与尺寸

- 地图范围：X（东+ / 西−）、Y（北+ / 南−），平面 50m × 50m，原点在地图中心；Z 向上。
- 游戏坐标换算：`x_game = x_blender`，`z_game = -y_blender`，`y_game = z_blender`。
- 主要高度：
  - 城内地面 `z = 0`（石板铺地）
  - 干护城河河底 `z = -1.7`（可走，配 3 处碎石坡道）
  - 北城墙走道 `z = 4.6`（两处石阶上楼：水井庭院西侧、A 庭院西侧）
  - B 点拱顶大厅：柱廊 + 桶形拱顶，拱顶最高约 `z = 6.2`
  - A 点石台 `z = 0.95`（两级台阶）
  - 城门塔楼顶部 `z = 7.1 ~ 8.7`

## 布局对应（对照俯视图）

| 参考图区域 | Blender 坐标（x, y） | 说明 |
|---|---|---|
| 蓝方出生点 CT Spawn | 西北城外 `x∈[-24.8,-21], y∈[13.4,24.8]` | 10 个出生点；石铺平台、木箱、木桶 |
| 蓝方入城木桥/城门 | 西墙 `y=12.6`，木桥 `x∈[-21,-18.5]` | 跨干护城河，两侧圆形门塔、拱券 |
| 主城门 Main Gate | 西墙 `y≈5.6`，双圆塔 `(-19.2, 2.75 / 8.45)` | 装饰性城门：拱门 + 铁闸门（关闭）+ 石桥残段 + 木栅栏 |
| 外城墙 / 塔楼 | 四周 `|x|,|y| = 18.5`，厚 1.5m | 四角圆塔带垛口；北墙走道 + 垛口；扶壁 |
| 城墙走道 Rampart Walk | 北墙顶 `y∈[17.0,18.5], z=4.6` | 两处 14 级石阶上墙，可俯视水井庭院 / A 点 |
| 水井庭院 Well Courtyard | 北中 `x∈[-8.1,9.1], y∈[8.55,17]` | 四柱木棚水井（绞盘/吊桶）、木脚手架、火把、木箱木桶 |
| A 包点 Bombsite A | 东北 `x∈[9.9,17], y∈[3.4,17]` | 圆形石砌水槽、木箱掩体、石台阶高台（0.95m）、可上城墙 |
| 地下地窖 Crypt Tunnel | 东墙内侧 `x∈[14.5,17], y∈[-3,3]` | 石拱顶暗道，连接 A 庭院与东侧通道/东门，2 处火把 |
| 木桥 Wooden Bridge | 东墙 `y=-1.0`，桥面 `x∈[18.5,21], y∈[-2.3,0.3]` | 东门 + 双圆塔 + 跨护城河木桥 |
| 铁匠铺 Blacksmith | 东岸 `x∈[22.2,24.9], y∈[-8.8,-3.8]` | 敞开式木柱棚屋：锻炉（发光加热）、烟囱、铁砧、工具架、木桶木箱 |
| 中路 Middle | 中央 `x∈[-8.1,9.1], y∈[-7.4,7.9]` | 连接南北东西，低石墙/木箱/木桶掩体；北端 5m 大拱门通水井庭院 |
| B 包点 Bombsite B | 西南室内 `x∈[-17,-8.9], y∈[-17,-0.4]` | 拱顶大厅：6 根石柱、桶形拱顶 + 横向拱肋、高窗、火把、木箱木桶、木栅栏 |
| 中央门楼 Gatehouse Pass | 南墙 `x≈2.0`，内横墙 `y=-13.6` | 外门楼双塔桥楼 + 木桥；内侧带垛口横墙形成瓮城 |
| 红方出生点 T Spawn | 东南城外 `x∈[20.6,24.8], y∈[-24.8,-18.6]` | 10 个出生点；往北走东岸小路到铁匠铺/东桥，或往西走南岸路到中央门楼 |
| 干涸护城河 Moat | 西/南/东外侧宽 2.5m，`z=-1.7` | 有石砌挡墙；3 处碎石坡道可走出；3 座桥跨过 |
| 远景 | 50m 边界外 | 草坡、低模树/灌木、远山背景（可视需要剔除） |

## 文件

- `build_castle.py`：地图主构建脚本（布局、道具、灯光、世界、保存 `.blend`、输出 `layout.json`）
- `bl_geo.py`：几何/材质/灯光工具库（累积网格、拱门、塔楼、垛口、楼梯、道具等）
- `gen_textures.py`：可平铺 PBR 贴图生成器（系统 Python + PIL/numpy），输出到 `textures/`
- `render_views.py` + `render_queue.txt`：多角度 EEVEE 预览渲染
- `export_glb.py`：导出 `de_castle.glb`（仅网格 + 材质，内嵌贴图）
- `bl_mcp.py`：Blender MCP socket 小客户端
- `layout.json`：出生点、包点、桥、护城河、城墙走道等元数据
- `colliders.json` / `circles.json`：由 `build_castle.py` 在构建时导出（317 个碰撞盒 + 12 个圆塔圆形碰撞），供游戏碰撞/寻路使用
- `gen_castle_ts.py`：读取 `colliders.json` / `circles.json`，生成 `src/game/world/castleColliders.ts`
- `de_castle.blend`：Blender 工程文件（含相机、25 盏点光源、太阳光、HDRI 世界）
- `de_castle.glb`：PNG 基线归档 GLB（25 网格 / 25 材质 / 127,778 三角面 / 28 张内嵌 PNG / 21.4MB）
- `de_castle_webp.glb`：桌面 Web 版（全 1K WebP / 127,778 三角面 / 8.5MB）
- `de_castle_mobile_webp.glb`：移动端默认版（移动贴图 + 植被 LOD / 86,282 三角面 / 5.35MB）
- `renders/`：预览图（`_contact_sheet.png` 为总览；`ingame_mobile.png` 为游戏内实机截图）

### 游戏接入文件（仓库 `src/`）
- `src/game/world/castleData.ts`：出生点、地面高度函数、A 点平台/楼梯/护城河、寻路排除规则、机器人 lane 目标、小地图轮廓数据
- `src/game/world/castleColliders.ts`：自动生成的碰撞盒 + 圆塔圆形碰撞（勿手改）
- `src/game/world/buildDeCastle.ts`：GLB 异步预加载 / 缓存 / 克隆、贴图与阴影设置、桌面/移动变体选择
- `src/game/world/World.ts`：`de-castle` 分支（碰撞、NavGrid、灯光/天空、射线、出生点、地面高度、边界）
- `src/game/Game.ts` / `src/App.tsx`：异步 `prepareMap`（加载幕布内预载 GLB）、环境/小地图/画质档位联动
- `src/ui/Minimap.tsx`：城堡小地图（护城河、桥、城墙、塔楼、房间分区、A/B 地标）
- `public/maps/de_castle.glb`、`public/maps/de_castle_mobile.glb`：游戏运行时资源
- `src/game/__tests__/castleMap.test.ts`：碰撞/高度/出生点/寻路/射线/小地图测试

## 游戏内接入说明（TDM 第 4 张图 `de-castle`）

- **模式与定位**：现有 TDM 团队死斗的第 4 张图；地图名 `Castle Defense`，尺寸 `50×50m`，标签 `Asymmetric · Castle`；蓝方 CT（西北露台）vs 红方 T（东南露台），各 10 个出生点（默认 5v5 / 可调至 10v10）。A/B 目前为区域地标（小地图标注），不启用埋包。
- **可玩路线**：
  - 蓝方：CT 露台 → 西木桥 → 西门洞（`z∈[-13.7,-11.5]`）→ 西北庭院 → B 厅 / 中路 / 水井庭院 / A 庭院；
  - 红方：T 露台 → 东岸小路 → 东木桥 → 东门 → 东巷/A 庭院；或南岸小路 → 中央门楼桥 → 瓮城 → 中/南通道；
  - 玩家可下干护城河（`-1.7m`）并沿 3 处碎石坡道爬出（南、西、东）；可走两处石阶上北城墙走道（`4.6m`，狙击位）；可踏上 A 点石台（`0.95m`，两级台阶）。装饰性主城门保持关闭（铁闸实心）。
- **碰撞与高度**：
  - 317 个盒体（`solid` 阻挡玩家+子弹 / `ray` 仅子弹与顶部装饰）+ 12 个圆塔圆形碰撞（更贴合圆形塔楼，避免方形盒堵住斜向通路）；门洞上方过梁/桥楼/烟囱为 `ray`，只挡子弹不挡人。
  - `castleGroundHeightAt(x,z)` 统一处理：地面 0、护城河 -1.7、3 处坡道线性插值、4 座桥面 0、北城墙走道 4.6、两处楼梯线性 0→4.6、A 平台 0.95 与 0.45→0.62→0.95 台阶；`World.groundHeight` / `surfaceAt`（石质）/ `raycast`（含护城河底面）均接入。
- **Bot 寻路**：`NavGrid` 0.8m 网格、49.6m 边界；`extraBlocked` 排除护城河、坡道、城墙走道、两处楼梯与圆塔内部；A 点平台/台阶对 bot 视为不可达（保留给玩家）；3 条 lane 目标（B 厅 / 中路+水井 / A 庭院+东巷）+ 队伍专属狙击位；单测验证蓝/红出生点到 B 厅、水井、A、东巷、中路均有路径。
- **光照/环境**：GLB 不含灯光/相机；游戏内重建太阳（西南偏南暖光，2048 阴影，覆盖 ±34m）、环境/半球/补光、4 盏无阴影暖色点光（B 厅火把×2、锻炉、水井拱门）；环境贴图复用 `qwantani_afternoon_puresky_1k.hdr`（强度 0.92）；天空穹顶与雾按城堡暖日光调色；移动端低画质关闭环境贴图时靠增强的半球/环境光保持暗部可读。
- **资源加载与画质档位**：`Game.prepareMap` 改为异步，在 `// LOADING SECTOR` 幕布内 `await preloadCastleGltf(variant)` 后再同步构建 `World`；`touchMode || tier==='low'` 用 5.1MB 移动版（`de_castle_mobile.glb`），否则用 7.7MB 全量版（`de_castle.glb`）；GLB 几何标记 `userData.shared` 以便切换地图缓存/销毁安全；`realisticWorldMaterials` 对 `de-castle` 跳过，保留 Blender 作者的 PBR/自发光/旗帜材质。
- **验证结果**：
  - `npm run typecheck`、`npm test`（144 项测试，含 `castleMap.test.ts` 9 项）、`npm run build` 全部通过；
  - Headless Chrome 实机：桌面（1280×720，加载 `de_castle.glb`）与移动模拟（iPhone UA + 触摸，加载 `de_castle_mobile.glb`）均可从主菜单 → TDM → CASTLE DEFENSE → 选职业 → 进入对局，控制台 0 报错；移动模拟 1280×720 约 60 FPS；小地图渲染护城河/桥/墙/塔/分区与 A/B 地标；触摸摇杆前进与拖动视角正常。
- **已知限制 / 后续可调**：
  1. 子弹对圆塔仍用保守方盒（玩家碰撞用圆），塔边射击判定略偏保守；楼梯/坡道表面未加子弹碰撞盒（子弹会穿到下方地面）。
  2. Bot 不上城墙/护城河/A 高台（路径规则限制），A 点为玩家优势位；如要提高 Bot 立体性需扩展 NavGrid 支持高差格子或跳落。
  3. 默认 5v5 只用到 10 个出生点中的一部分；10v10 也可用。
  4. 移动端贴图仍为 WebP（约 53MB VRAM 含 mip），后续可接带 mip 链的 KTX2 进一步降到 20–30MB；GLB 尚未做按区域拆 mesh/剔除。
  5. 干护城河坡道/楼梯为视觉几何，玩家的地面高度由 `castleGroundHeightAt` 精确给出；Bot 与物理都以该函数为准。

## 重新生成 / 渲染 / 导出

需保持 Blender 打开并启用 Blender MCP（127.0.0.1:9876）：

```bash
# 1) 贴图（改了 gen_textures.py 后）
python3 blender/de_castle/gen_textures.py

# 2) 重建场景（约 0.5s）
python3 blender/de_castle/bl_mcp.py exec "$PWD/blender/de_castle/build_castle.py"

# 3) 渲染预览（在 render_queue.txt 写 all 或视图名列表）
python3 blender/de_castle/bl_mcp.py exec "$PWD/blender/de_castle/render_views.py"

# 4) 导出 GLB
python3 blender/de_castle/bl_mcp.py exec "$PWD/blender/de_castle/export_glb.py"
```

## 当前状态与后续

已完成：
- 50×50m 可玩布局、写实石材/石板/木料/瓦片贴图与法线、暖日光氛围；
- 城门、水井庭院、A/B 点、拱顶大厅、地窖通道、铁匠铺、城墙走道、护城河与 4 座桥、两处上墙楼梯、3 处坡道；
- 圆塔/垛口/拒马/木箱木桶/脚手架/马车/干草等道具与碰撞；12 个圆塔圆形碰撞；
- 三档贴图/几何资产（PNG 归档、1K WebP 桌面、移动 WebP+LOD）；
- **已正式接入游戏**为 TDM 第 4 张图 `de-castle`（碰撞、高度、NavGrid、小地图、光照/天空、异步加载与画质档位、单测与实机验证，详见上一节）；
- 多角度 EEVEE 渲染（`renders/`）。

后续可选：
1. **玩法**：A/B 埋包模式（当前仅地标）；如做 5v5 爆破可隐藏部分出生点并加入包点逻辑。
2. **美术**：更破损的墙面、彩窗/旗帜更丰富纹章、树木可换更细模型；主城门可做开启动画（当前关闭）。
3. **性能**：KTX2（带 mip 链）移动端贴图、按区域拆 mesh 做剔除、可选降低植被面数；Bot 上城墙/护城河的立体寻路。
4. **射击精度**：圆塔/楼梯/坡道加入更精确的子弹碰撞（当前用方盒/地面平面近似）。

## 贴图分辨率、Mipmap LOD 与导出变体

### 1) 自动 Mipmap LOD（已启用）
- 当前 GLB 的 sampler 为 `magFilter=9729 (LINEAR)`、`minFilter=9987 (LINEAR_MIPMAP_LINEAR)`（三线性 mipmap）。
- GLB 内只保存 mip level 0 图片；WebGL/Three.js 上传纹理时自动生成完整 mip 链（1024→512→256→…→1），按像素屏幕导数（距离/角度）自动切换，远处采样更小的 mip，降低纹理带宽/缓存压力并减少闪烁。Blender EEVEE 渲染同样自动使用 mipmap。
- 接入游戏时建议在 Three.js 里补各向异性过滤（GLB 无法表达）：`texture.anisotropy = renderer.capabilities.getMaxAnisotropy()`（8~16x），对地面/斜视角墙面提升明显。
- 注意：mipmap 降低的是**采样带宽/缓存/锯齿**，不减小 GLB 体积，显存还会因 mip 链增加约 33%。

### 2) 贴图分辨率与当前产物
| 变体 | 文件 | 体积 | 贴图规格 | 说明 |
|---|---|---|---|---|
| 基线 PNG | `de_castle.glb` | 21.37 MB | 20×1024² + 7×512² + 1×512×1024（28 张） | 默认工程 `de_castle.blend` 使用 |
| 1K WebP | `de_castle_webp.glb` | 8.51 MB | 同上 1K | `EXT_texture_webp`，下载体积约 -60%，分辨率/采样不变 |
| HD WebP | `de_castle_hd_webp.glb` | 8.60 MB | 14×2048²（石墙×3、铺地、木板、木箱、瓦片 的 base+normal）+ 其余 1K/512 | `textures_hd/` + `de_castle_hd.blend`，近看细节略好 |
| KTX2 试验 | （临时导出） | 32 MB（KTX2 部分 11.7 MB + PNG fallback 14.1 MB） | 28× KTX2（`KHR_texture_basisu`）+ fallback | 需 Three.js `KTX2Loader`，适合移动端显存优化；导出后应剔除 fallback PNG |

- 近处清晰度对比：`renders/_tex_2k_vs_1k.png`（左 1K / 右 2K hero，同一近景墙面对比）。当前程序化贴图颗粒偏柔和，2K 在 1~2m 内提升较细微；若追求更明显近景锐度，需要提高贴图高频细节（更细石纹/划痕/砌缝）或缩小 tile，而不只是提高分辨率。
- 高清 hero 贴图生成：`python3 blender/de_castle/gen_hd_textures.py`（2048²，输出到 `textures_hd/`，其余贴图从 `textures/` 复制，约 11s）。
- 环境变量（通过 `bl_mcp.py exec` 脚本里 `os.environ` 设置后执行 `build_castle.py` / `export_glb.py`）：
  - `DE_CASTLE_TEXDIR`：指定贴图目录（如 `textures_hd`）
  - `DE_CASTLE_BLEND`：指定保存的 .blend 文件名
  - `DE_GLB_OUT` / `DE_GLB_FMT`（`PNG` / `WEBP` / `JPEG` / `AUTO`）/ `DE_GLB_QUALITY`
- 说明：Blender 进程内 `os.environ` 会保留到下次执行，切换回 1K 时需先 `os.environ.pop("DE_CASTLE_TEXDIR", None)` 再重建。

### 3) 如果要做"近 2K / 远 512"的显式 LOD
- 同一材质的像素级距离 LOD 由 mipmap 自动完成，无需手动切换贴图（手动切还会产生跳变）。
- 若目标是降低显存/分辨率档位，更合适的做法是：KTX2/Basis 压缩（含 mip 链、GPU 原生压缩）、按区域拆 mesh 做距离剔除、或做画质档位切换整套贴图；而不是同一网格上按距离替换纹理。
- 移动端建议：KTX2（UASTC/ETC1S）+ mipmap + 4 档画质；桌面端可用 HD WebP。

## 画质档位选型（已定，面向移动端浏览器平衡清晰度与帧率）

### 结论：默认交付三档
| 档位 | 文件 | 体积 | 三角面 | 贴图 VRAM（含 mip 链） | 用途 |
|---|---|---|---|---|---|
| **移动端（推荐默认）** | `de_castle_mobile_webp.glb` + `de_castle_mobile.blend` | **5.35 MB** | **86,282** | **≈53 MB** | 移动端浏览器；1K 主墙/地面/木/瓦 base + 512 normal + 512/256 次要贴图；植被 LOD |
| 桌面 Web | `de_castle_webp.glb` | 8.51 MB | 127,778 | ≈119 MB | 桌面浏览器默认；全 1K 贴图 + 完整植被 |
| 高分 / 存档 | `de_castle.glb`（PNG 基线）、`de_castle_hd_webp.glb`（2K hero） | 21.37 / 8.60 MB | 127,778 | ≈119 / ≈343 MB | 归档 / 高端桌面；不建议移动端用 2K（显存过高） |

三档使用同一场景、同一 UV、同一 GLB sampler（`minFilter=9987` 三线性 mipmap），**远处都自动走 mip 小图**，只是源图分辨率和植被面数不同。

### 移动端具体做法
1. **贴图分辨率分级**（`textures_mobile/`，由 `gen_mobile_textures.py` 从 `textures/` 缩放生成）：
   - Base Color：主墙 3 种 + 铺地 + 木板 + 瓦片 = 1024²；木箱/泥地/草地/铁 = 512²；树叶 3 种 = 256²；彩窗 512×1024；玫瑰窗 512²。
   - Normal Map：主材质 = 512²；次要 = 256²；树叶 = 256²。
   - 不改变主视觉：`renders/wall_closeup_mobile.png`、`well_courtyard_mobile.png` 与全 1K 版本基本无差别。
2. **植被几何 LOD**（构建时 `DE_CASTLE_GEO=mobile`）：树叶团簇/柏树/灌木/藤蔓降细分与密度；植被三角面 77.5k → 36k（-53%），全图 127.5k → 86.0k（-33%）。
3. **采样**：保留三线性 mipmap；接入 Three.js 后建议各向异性过滤：移动端 4x、桌面 8~16x（见下方示例）。
4. **未采用 KTX2**：Blender 5.3 导出的 KTX2 `levelCount=1`（**没有 mip 链**），会破坏 mipmap LOD，故不用于当前交付；后续若装 KTX-Software / gltf-transform 可生成带 mip 链的 KTX2（进一步把移动端贴图 VRAM 从 ~53MB 降到 ~20-30MB，下载也更小），但需在游戏里接入 `KTX2Loader` + basis transcoder，属于接入游戏阶段的优化项。

### 重建命令（环境变量方式）
```bash
# 移动端全套（贴图 + 几何 LOD）→ de_castle_mobile.blend
# 在 Blender MCP 执行环境中设置：
#   DE_CASTLE_TEXDIR=<...>/textures_mobile
#   DE_CASTLE_BLEND=de_castle_mobile.blend
#   DE_CASTLE_GEO=mobile
# 导出：
#   DE_GLB_OUT=<...>/de_castle_mobile_webp.glb  DE_GLB_FMT=WEBP  DE_GLB_QUALITY=85
# 注意：Blender 进程内 os.environ 会保留，切回默认需 pop 这三个变量后重建。
```

### 接入 Three.js 的贴图设置示例（接入阶段使用）
```ts
const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches;
const maxAniso = renderer.capabilities.getMaxAnisotropy();
gltf.scene.traverse((obj) => {
  if (!obj.isMesh) return;
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  for (const m of mats) {
    for (const key of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap']) {
      const t = m[key];
      if (!t) continue;
      // mipmap 已由 GLB sampler（9987）默认启用，保持 generateMipmaps=true / minFilter 默认
      t.anisotropy = mobile ? 4 : Math.min(8, maxAniso);
      t.needsUpdate = true;
    }
  }
});
// 移动端加载 de_castle_mobile_webp.glb，桌面加载 de_castle_webp.glb
```
