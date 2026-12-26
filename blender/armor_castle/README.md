# de-castle 骑士角色（armor_castle.glb）

将提供的静态 `armor.glb`（中世纪骑士板甲，原始 7.5 MB、单网格 8,392 三角面、无骨骼无动画、3 张 2048² 贴图）绑定到游戏现有人形骨架并接入 `de-castle` 地图。

![蓝队骑士](renders/knight_blue_front.png)

## 需求范围

- 仅 **de-castle** 地图：蓝/红双方 Bot 角色 + 玩家第一人称手臂，全部替换为 `armor.glb` 骑士。
- 其它 TDM 地图、Shipment、Ice Arena、Zombie、Destiny 模式仍使用原 Exigent/其它角色，**不下载** `armor_castle.glb`。
- 第一张/其它地图的 SMG 与武器逻辑不改动。

## 骨架与蒙皮（重点：头不歪）

`armor.glb` 本身没有骨骼，原模型是 A-pose。本管线在 Blender 中按盔甲实际关节位置重新搭建一套与现有 Exigent **ValveBiped 同名骨骼**（`Bip01_Pelvis_`、`Bip01_Spine4_`、`Bip01_Neck1_`、`Bip01_Head1_`、四肢/锁骨，共 21 骨），因此可无缝复用游戏现有的 `applyPose` 重定位、IK、步态、受击、死亡与第一人称手臂系统。

蒙皮策略（`rig_armor.py`）：

- 849 个连通甲片逐件分析，按部件分配权重：
  - 独立硬甲片/肩甲/护臂/护腿 → 单骨刚性权重（不弯折）；
  - 链甲/袖子/裤腿 → 沿手臂/腿骨链平滑混合；
  - 披风、战袍与侧摆 → 沿脊柱链高度混合，下摆仅给少量大腿跟随，避免撕裂；
  - **头盔、面甲与羽饰 100% 绑定 `Bip01_Head1_`**，颈甲过渡到 `Neck1`，头骨枢轴落在颈部，所有动画/瞄准下头部保持端正（修正之前头歪的问题）。
- 过程中修过两个分类问题：手臂链甲被误判成披风导致袖子脱离、腿部后侧布料被误判成披风导致下摆飞散；已通过先判手臂、披风需满足高度/范围条件修正。

## 优化结果

| 指标 | 原始 armor.glb | 游戏版 armor_castle.glb |
|---|---|---|
| 大小 | 7.5 MB | **861 KB** |
| 网格 | 1 个静态网格（无骨骼） | 1 个骨架 + 2 个蒙皮网格：`armor_body`（8,392 tris，Bot 用）+ `armor_fp_arms`（2,183 tris，第一人称手臂） |
| 骨骼 | 无 | 21 根 ValveBiped 兼容骨骼 |
| 材质 | 1 材质 + 3×2048² WebP | 1 材质 + 3 张 WebP：BaseColor 1024²、Normal 512²、ORM 512² |
| 每 Bot 渲染 | — | 1 次 draw call（隐藏重复的 `armor_fp_arms`） |
| 队伍区分 | 仅蓝金配色 | 运行时按阵营重着色：蓝队保留原蓝色战袍/披风/羽饰，红队 HSV 旋转为深红色；微弱点阵边缘光 |
| 加载策略 | — | 仅 `prepareMap('de-castle')` 时与地图/SMG 并行懒加载，其它地图零额外下载 |
| 移动端实测 | — | 1280×720 触控模拟 60 FPS，无报错 |

> 注：原始贴图为金属度工作流（银甲金属度较高，平均亮度偏低），游戏内将材质金属度/粗糙度标量调整为 0.55 / 0.85，使银色板甲在无环境贴图的场景下仍能读清细节；第一人称手臂材质单独压暗以融入 viewmodel 光照。

## 游戏内改动（仅 5 个源码文件）

- `src/game/exigentCharacter.ts`
  - 新增 `CharacterVariant = 'exigent' | 'castle'` 与模板字典；`preloadCastleCharacter()` 懒加载 `armor_castle.glb`；
  - `convertArmorMaterials()`：蓝/红阵营材质（PBR 贴图 + 红队战袍 HSV 重着色 + 柔化边缘光）；
  - `createExigentCharacter(team, variant)` / `createExigentFirstPersonArms(team, variant)`：城堡版 Bot 只显示完整盔甲，第一人称只显示 `armor_fp_arms`；
  - 修正第一人称手臂的骨骼朝向推导：不再假设骨骼局部 +X 沿手臂，而是用肩→肘→腕子骨位置计算局部轴，兼容原 Exigent 与新骑士骨架（避免护手扭转/飘走）。
- `src/game/characterModel.ts` / `src/game/bot.ts`：`createBotRig` 接收 `characterVariant`；Bot 按 `game.world.mapId === 'de-castle'` 使用 `'castle'`，其余地图保持 `'exigent'`；重生/换职业也保持该阵营模型。
- `src/game/viewmodel.ts`：地图切换时同步重建第一人称手臂（de-castle 用骑士护手，其它地图用 Exigent 手臂）。
- `src/game/Game.ts`：`prepareMap('de-castle')` 并行预载地图、城堡 SMG 与 `preloadCastleCharacter()`；加载遮罩期间 warmup 城堡角色材质。

## 文件

| 文件 | 说明 |
|---|---|
| `armor_source.glb` | 用户提供的原始模型（7.5 MB，保留作源文件） |
| `rig_armor.py` | Blender 管线：导入源模型 → 建 ValveBiped 兼容骨架 → 连通件分析 + 蒙皮权重（含头部/披风/腿布修正）→ 导出 `armor_body` / `armor_fp_arms` → 导出 GLB |
| `armor_rigged.blend` | 绑定后的 Blender 工程（可继续改权重/骨架） |
| `game/armor_base.png` / `armor_normal.png` / `armor_orm.png` | 降采样后的烘焙贴图（1024 / 512 / 512） |
| `renders/` | 游戏内实拍：蓝/红骑士近景、红队小队、第一人称护手与城堡 SMG |

## 复现

```bash
# 在 Blender MCP 内执行 rig_armor.py（重新生成 src/assets/models/armor_castle.glb）
python3 blender/de_castle/bl_mcp.py exec /tmp/armor_rig_run.py 240
```

游戏内验证：`npm run typecheck && npm test && npm run build`；浏览器测试确认仅进入 de-castle 时请求 `armor_castle.glb`，前三张 TDM 地图及 Shipment 仍为原 Exigent 角色与旧 SMG。
