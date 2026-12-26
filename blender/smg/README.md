# 蒸汽朋克 SMG（Blender 程序化高精度建模）

根据参考图 `weapon_submachinegun.jpeg`（蒸汽朋克 / 柴油朋克风格冲锋枪：多孔散热筒 + 铜管 + 鼓形弹匣 + 胡桃木护木/枪托 + 黄铜仪表与配件）在 Blender 5.3 中用 Python 程序化搭建的 1:1 比例展示级模型。

- **总长** 0.88 m（枪口 `x=0` → 枪托底板 `x=0.886`），**全高** 0.288 m（准星顶 `z=+0.067` → 弹鼓底 `z=-0.221`），**全宽** 0.172 m（弹鼓吊架两侧），枪膛轴线 `z=0`，左右对称 `y=±`（参考图一侧为 `-Y`）。
- **几何规模**：323 个网格对象 / **144,576 三角面** / 15 个程序化 PBR 材质；无外部贴图依赖（全部程序化节点：金属旧化/边缘磨损/AO/微划痕、胡桃木纹理等）。
- **渲染**：Cycles（Metal GPU）+ AgX Medium High Contrast + OIDN 降噪，2560×1440 棚拍/参考侧面图 + 细节特写。

## 主要结构（坐标按参考图量取，单位米）

| 部件 | 位置 / 尺寸 | 建模要点 |
|---|---|---|
| 喇叭形枪口 | `x 0.000–0.052`，最大半径 0.0313 | 旋转体轮廓（内膛 + 外轮廓一体化），内嵌深色膛口 |
| 前准星 | `x 0.063–0.092`，顶高 `z=+0.067` | 黄铜准星座（2 颗半球铆钉）+ 弧形准星片 + 顶部卷边珠 |
| 前铜箍 | `x 0.063–0.092`，半径 0.0374 | 车削轮廓 + 双凸缘 + 侧面开槽螺钉 + 下挂副管卡箍（2 铆钉） |
| 辅助导气管 | `z=-0.0527`，`x 0.044–0.154` | 滚花端帽（菱形滚花）、黄铜套筒、钢管、端部钢环 |
| 多孔散热筒 | `x 0.092–0.265`，外径 0.069 | 空心管体布尔切出 **8 排 × 8 孔（64 孔，交错排列）**，内见枪管；前后黄铜箍与阶梯钢套 |
| 后黄铜箍 + 顶部滚花旋钮 | 箍 `x 0.265–0.288`；旋钮 `x=0.302`，顶 `z=+0.066` | 旋钮底座、台阶、立柱、菱形滚花轮（192 段）、顶盖 |
| 大钢制前箍 | `x 0.318–0.343`，半径 0.0446 | 阶梯倒角 + 双凸环 |
| 铜管系统 | 沿散热筒 `z≈0` 两条主/支管 | 3D 曲线扫掠圆管（16 段）：散热筒主铜管 → T 形黄铜三通 → 向下弯管 → 前段黄铜接头 → 机匣；另有侧面 3 段回路铜管（端口法兰、橄榄环、底部接头） |
| 上机匣 | `x 0.343–0.600`，`z -0.004…+0.0365` | 倒角盒体 + 后部抬高台阶；侧面布尔凹槽（浅凹 + 胶囊槽/长拉机柄槽，内衬深色腔体）；黄铜大拉机柄旋钮 |
| 下机匣 | `x 0.343–0.618` | 侧面轮廓拉伸 + 侧板（4 螺钉）、矩形开窗露出枪机圆柱（带加强环、黄铜端环）、黄铜竖夹板（2 螺钉） |
| 枪机/调节机构 | 机匣侧面 `x 0.446–0.549`，`z≈-0.0375` | 黄铜轴套、钢杆、黄铜双环、钢圆柱、收口黄铜环、铜管接头；两侧对称 |
| 压力表 | 中心 `(0.564, -0.0475)`，外径 0.043 | 黄铜表圈、凹陷表盘（40 刻度 + 红色区 + 指针 + 表轴）、玻璃镜片 |
| 选择杆 | 枢轴 `(0.540, -0.067)` | 钢底板 + 小/大螺钉 + 扳杆 |
| 扳机护圈 & 双扳机 | `x 0.491–0.565`，底 `z=-0.136` | 圆角方截面沿路径扫掠护圈；两片细长弧形钢扳机 |
| 表尺 | `x 0.468–0.563`，顶 `z=+0.067` | 底座、表尺片（侧面凹槽 + 铆钉）、枢轴凸台 + 开槽大螺钉、带缺口立片 |
| 机匣尾盖 | `x 0.585–0.654` | 钢环 + 黄铜阶梯尾盖 + 黄铜旋钮（多层车削轮廓） |
| 鼓形弹匣 | 中心 `(0.385, -0.148)`，半径 0.073，宽 0.09 | 车削鼓体 + 两道凸箍 + 两端盖（同心凸环、6+4 颗铆钉、轴销、右侧上弦旋钮） |
| 弹匣吊架 | `x 0.352–0.416` | 环形抱箍（±75° 包覆弹鼓顶部）+ 顶部黄铜座 + 两侧圆角吊板（各 2 颗开槽螺钉）+ 铰链销 |
| 胡桃木前护木 | `x 0.146–0.345` | 超椭圆截面放样（30 段环 × 36 采样）+ 圆鼻 + 黄铜开槽螺钉 |
| 胡桃木握把 | `z -0.070…-0.199` | 沿 Z 放样，后倾轮廓、掌托鼓形、握把纹理旋转 76° 沿握把方向；2 颗黄铜螺钉 + 黄铜底盖 |
| 胡桃木枪托 | `x 0.598–0.866` | 16 段截面放样：握把颈部、贴腮凹槽/凸峰、下斜托底；木纹沿枪长 |
| 黄铜托底板 & 耳片 | `x 0.862–0.886` | 实体弧形托底 + 上下包边 + 圆角螺钉耳片（2 颗开槽螺钉） |
| 背带环 & 侧板 | `x 0.607–0.712` | 圆角矩形黄铜背带环（扫掠方条）+ 锥形长侧板（2 螺钉）+ 铰链座/销 + 托颈黄铜顶片 |

## 细节精度

- **真实穿孔**：散热筒 64 个通孔为布尔切割（非贴图假孔），孔壁保留厚度，内部有枪管与铜管。
- **车削轮廓**：枪口、各铜箍、滚花旋钮、压力表表圈、尾盖、弹鼓（含端盖/凸环/轴销）均为多段倒角车削网格，不是基础圆柱。
- **滚花**：顶部旋钮与导气管端帽使用菱形滚花网格（径向谐波位移生成交叉网纹）。
- **紧固件**：约 60+ 颗开槽螺钉/半球铆钉/六角螺栓，全部为带真实槽口或凸起的几何体，朝向左右两侧镜像。
- **管路**：铜管采用 Catmull-Rom 曲线 + 平行输运标架扫掠（非折线），弯头圆滑并插入黄铜端口/三通/接头。
- **仪表**：黄铜表圈、表盘凹陷、40 条刻度（4 主刻度 + 红区）、指针与玻璃罩。
- **材质**：15 套程序化 PBR——发蓝钢（3 档粗糙度/磨损）、做旧黄铜、铜、胡桃木（2 套纹理方向）、表盘/油墨/红漆/玻璃/深腔；利用 Pointiness 做边缘磨亮、AO 做缝隙压暗、多频噪声做旧化斑驳与微划痕，全部可继续调节。
- **倒角/法线**：硬表面全部按角度倒角并标记锐边（BMesh bevel + sharp edge），木材放样面平滑过渡。

## 文件

| 文件 | 说明 |
|---|---|
| `build_smg.py` | 主构建脚本：所有零件、材质、装配、保存 `smg.blend` |
| `smg_lib.py` | 建模工具库：车削旋转体、放样、扫掠圆管/方条、布尔、倒角/锐边、滚花 |
| `smg_materials.py` | 程序化材质库（金属旧化 / 木纹 / 表盘 / 玻璃） |
| `render_views.py` | 9 个机位渲染（参考侧视 + 3/4 前/后 + 俯视 + 5 个细节特写） |
| `render_clay.py` | 素模（Clay）与线框（Wireframe）几何展示渲染 |
| `render_turntable.py` | 36 帧 360° 转台渲染（合成 `turntable.gif`） |
| `smg.blend` | Blender 工程（最终展示级模型 + 程序化材质，可继续编辑） |
| `bake_game.py` | 游戏版管线：低模构建（LOD=0.18）→ 合并/UV 展开 → 高模烘焙 PBR（BaseColor/Normal/Roughness/Metallic） |
| `export_game.py` | 拆分弹鼓、坐标规范化（真实米制、-Z 枪口、+Y 向上）、合成 ORM、创建烘焙材质并导出 `smg_castle.glb` |
| `smg_low.blend` / `smg_bake.blend` / `smg_game.blend` | 低模 / 烘焙中间工程 / 游戏版工程（2 个网格，含烘焙材质） |
| `game/` | 烘焙贴图中间件：`bake_base.png`、`bake_normal.png`、`bake_rough.png`、`bake_metal.png`、`bake_orm.png` |
| `renders/` | 最终渲染图（2560×1440，另含 clay/wire、对比图、总览拼图与转台 GIF），以及 `game_de_castle_*.png` 游戏内实拍 |

## 渲染图一览（`renders/`）

- `hero_side.png`：正交侧视（参考图同款紫色背景，可直接与参考图对比）
- `hero_3q_front.png` / `hero_3q_rear.png`：3/4 棚拍主图（前左 / 后右）
- `hero_top.png`：俯视
- `detail_front.png`：枪口/散热筒/铜管/护木特写
- `detail_receiver.png`：机匣机构/压力表/铜管特写
- `detail_drum_grip.png`：弹鼓/吊架/扳机/握把特写
- `detail_stock.png`：枪托/托底板/背带板特写
- `detail_sight.png`：表尺/拉机柄/机匣顶部特写
- `clay_3q.png` / `clay_side.png`：无贴图素模（检查几何/倒角/装配）
- `wire_3q.png`：线框叠加素模（展示拓扑/布线/车削与滚花结构）
- `turntable.gif`：360° 转台 GIF（36 帧，1024×576 渲染降采样）
- `_reference_vs_model.jpg`：参考图与模型 `hero_side.png` 上下对比
- `_contact_sheet.jpg`：全部彩色渲染总览拼图

## 复现命令

```bash
# 方式 A：独立 Blender（后台模式）
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/smg/build_smg.py
SMG_SAMPLES=96 /Applications/Blender.app/Contents/MacOS/Blender --background blender/smg/smg.blend --python blender/smg/render_views.py

# 方式 B：Blender MCP（本仓库开发时使用，端口 9876）
python3 blender/de_castle/bl_mcp.py exec /tmp/smg_build.py 240
python3 blender/de_castle/bl_mcp.py exec /tmp/smg_render_final.py 1800
```

渲染脚本环境变量：`SMG_OUT`（输出目录）、`SMG_ONLY`（逗号分隔机位名）、`SMG_SAMPLES`、`SMG_SCALE`、`SMG_PREFIX`。

## 游戏版接入（仅 `de-castle` 专用 SMG）

游戏内 `src/assets/models/weapons/smg_castle.glb` 由本工程烘焙导出，只在**第 4 张 TDM 地图 de-castle** 的 SMG（RATTLER）第一人称视图替换原版 `smg.glb`；前三张 TDM 地图及其它模式保持原 SMG 不变，其它武器也不受影响。

### 优化结果

| 指标 | 展示级高模 | 游戏版 GLB |
|---|---|---|
| 三角面 | 140,516 | **21,130**（枪体 19,954 + 弹鼓 1,176） |
| 网格对象 / 绘制调用 | 316 个对象 | **2 个节点 / 2 次 draw call**（`smg_castle` + 可拆卸 `smg_magazine`） |
| 材质 | 15 套程序化材质 | **1 个 PBR 材质 + 3 张 WebP 贴图** |
| 贴图 | 无（程序化） | BaseColor 1024、Normal 1024、ORM 512（R=AO, G=Roughness, B=Metallic） |
| 文件大小 | — | **1.35 MB**（WebP 内嵌于 GLB） |
| 加载策略 | — | 仅在 `prepareMap('de-castle')` 时懒加载（与地图 GLB 并行），其它地图不下载 |
| 移动端实机 | — | 城堡地图 1280×720 触控模拟 60 FPS（无报错） |

优化手段：
- 低模直接用 `SMG_LOD=0.18` 生成：车削/放样/扫掠/布尔孔按比例降段，小螺钉、铆钉、刻度、细滚边等 115 个微小件从低模移除（其外观由烘焙法线/基础色保留）。
- 高模（140,516 面、316 对象）作为烘焙源：Cycles Selected-to-Active 烘焙切线空间 Normal、Roughness、Metallic（Emission 法）与 BaseColor（Emission 法，避免金属漫反射丢失）。
- 弹鼓单独成网并设枢轴在鼓顶中心，沿用现有 `smg_magazine` 换弹/备用弹鼓动画；其余全部合并为单网格。

### 代码改动（仅 5 个文件）

- `src/game/weaponGlbModels.ts`：新增懒加载 `preloadCastleSmgModel()`、`CASTLE_SMG_ANCHORS`、`createWeaponGlbModel(weapon, mapId)`；城堡版使用专属锚点/材质参数（烘焙贴图不套旧武器的 1.4 法线增强）。
- `src/game/weaponModels.ts`：`GunOptions` 增加 `mapId`；城堡 SMG 不叠加原全息瞄具红点（使用机械瞄具）。
- `src/game/viewmodel.ts`：跟踪当前 `mapId`，切换地图时重建 SMG 视图；新增 `CASTLE_SMG_HIP / CASTLE_SMG_ADS / CASTLE_SMG_RELOAD_MOTION`（腰射、机瞄、弹鼓换弹姿态）。
- `src/game/Game.ts`：`prepareMap('de-castle')` 并行预载地图 GLB 与 `smg_castle.glb`。
- `src/ui/Hud.tsx`：城堡 SMG 使用机械瞄具，ADS 时保留 2D 准星（其它地图 SMG 逻辑不变）。

### 复现游戏版导出（Blender MCP）

```bash
python3 blender/de_castle/bl_mcp.py exec /tmp/smg_bake_run.py 600   # 低模 + UV + 4 张 PBR 烘焙
# 系统 Python 合成 ORM 512（R=255, G=rough, B=metal）→ blender/smg/game/bake_orm.png
python3 blender/de_castle/bl_mcp.py exec /tmp/smg_export_run.py 180 # 拆分弹鼓/规范化坐标/导出 GLB
```

## 已知说明 / 后续可做

1. 展示级高模 `smg.blend` 仍保留；游戏版为烘焙 GLB，已替换 de-castle 玩家第一人称 SMG。为控制移动端开销，敌方/Bot 手中的枪模保持原低模，未替换为 21k 面版本。
2. 参考图是单侧视图，另一侧按对称细节补齐（铜管/仪表/机构左右同构），如需还原“另一侧更简洁”可单独关闭部分零件。
3. 未做可动部件绑定（扳机/枪机可单独拆分；弹鼓已拆分用于换弹动画）。
