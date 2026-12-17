# FROSTBITE — Android brand assets

`@capacitor/assets` 的源图目录（Capacitor 工程根为 `capacitor/`，本目录即 `capacitor/assets/`）。
所有图标/启动图均由 `public/favicon.svg` 的冰冻星标延展而来：深蓝底 `#0b2342`、冰蓝星 `#8ee7ff`、白描边 `#ffffff`、橙色圆心 `#ffb23f`。
本目录只放源图，不直接放 Android 资源；生成后的资源写入 `capacitor/android/app/src/main/res/`。

## 文件清单

| 文件 | 尺寸 / 格式 | 用途 |
| --- | --- | --- |
| `icon-only.png` | 1024×1024，RGBA，约 0.7 MB | 完整图标：深蓝圆角方（r=224，四角透明）+ 冰星。用于 legacy `ic_launcher(.round)`，也是图标母版。 |
| `icon-foreground.png` | 1024×1024，RGBA，约 0.46 MB | 自适应图标前景：透明底，仅冰星、白光晕、投影与橙色圆心。 |
| `icon-background.png` | 1024×1024，RGBA，约 0.59 MB | 自适应图标背景：不透明（alpha=255）的深蓝渐变 + 雪点/星环，无星标主体。 |
| `splash.png` | 2732×2732，RGB，约 5.9 MB | 启动图母版（深色品牌）。中央冰星 + `FROSTBITE` 字标，含 `ICE ARENA FPS` 与 `WINTER DOES NOT FORGIVE.`。 |
| `splash-dark.png` | 2732×2732，RGB，约 5.9 MB | 夜间启动图，与 `splash.png` 内容完全相同（FROSTBITE 只有深色品牌，不另做浅色版）。 |
| `README.md` | — | 本说明。 |

PNG 均为 8-bit、sRGB、无透明度的 splash 与全透明底的 foreground 已分别核对；所有文件已用 Pillow 重新打开验证可读。

## 配色与字体

| 角色 | 色值 |
| --- | --- |
| 深海军蓝（品牌主底，favicon 原值） | `#0b2342`（渐变支撑：`#123a66` → `#06172d`；splash 中心 `#1d5085` → 边缘 `#030d1b`） |
| 冰蓝（星体，favicon 原值） | `#8ee7ff`（高光 `#d8f9ff` → 暗部 `#59c6f2`） |
| 白（星描边） | `#ffffff` |
| 余烬橙（圆心，favicon 原值） | `#ffb23f`（高光 `#ffe7b0` → 暗部 `#ef9526`） |
| 辅助冰蓝 | `#78d1ff`（字标底部）、`#c9edff`（标语）、`#3c9bed`（光晕） |
| 工程窗口底色（现有 `styles.xml` / `colors.xml`） | `#081A33`（`frostbite_background`）、`#0B2342`（`frostbite_icon_background`） |

**授权字体（SIL Open Font License 1.1）**

- **Lilita One**（Juan Montoreano）— `FROSTBITE` 字标与 `ICE ARENA FPS` 上标。与游戏标题字体一致（根 `package.json` 已依赖 `@fontsource/lilita-one` ^5.3.1）。
- **Nunito Bold 700**（Vernon Adams / Cyreal / Jacques Le Bailly）— 标语 `WINTER DOES NOT FORGIVE.`。同样为根工程既有依赖 `@fontsource/nunito` ^5.3.1。
- 渲染时从上述 npm 包的 `@fontsource/*@5.3.1` tarball 取 `latin-400/700-normal.woff2`，经 Chrome headless 嵌入 `@font-face` 栅格化进 PNG；**本目录不包含、不再分发字体文件**，未使用任何其他字体。
- 文案来源：`FROSTBITE` / `ICE ARENA FPS` 来自 `index.html` 标题；`WINTER DOES NOT FORGIVE.` 来自 `src/ui/MainMenu.tsx` 的 `TITLE_LINE`。

## 推荐用法：@capacitor/assets 4.0.0

工具已在 `capacitor/package.json` 的 devDependencies 中（`@capacitor/assets` 4.0.0）。在 **Capacitor 工程根 `capacitor/`** 下执行（默认读取 `assets/`，写入 `android/app/src/main/res/`）：

```powershell
cd capacitor
npx @capacitor/assets generate --android
# 等价写法：npx capacitor-assets generate --android
```

- 必须在 `capacitor/android/` 已存在后运行；`--android` 只处理 Android（否则会连带尝试 iOS/PWA）。
- 若从仓库根执行，请先 `cd capacitor`（工具按当前工作目录定位 Capacitor 工程）；也可显式指定 `--assetPath assets`。不要把 `capacitor/assets` 当作从仓库根直接使用的默认路径。
- 生成完成后按 `capacitor/README.md` 的流程 `npm run build:apk` 构建。

**实测（2026-12-17，临时工程，`@capacitor/assets` 4.0.0）**：从这 5 张源图生成 **52 个文件**：

- `mipmap-{ldpi,mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` 下：`ic_launcher.png`、`ic_launcher_round.png`、`ic_launcher_foreground.png`、`ic_launcher_background.png`（各 6 档，共 24 张；legacy 图标尺寸 36/48/72/96/144/192 px）。
- `mipmap-anydpi-v26/ic_launcher.xml` 与 `ic_launcher_round.xml`（自适应图标，见下）。
- 启动图共 26 张：`drawable/splash.png`（320×480）+ `drawable-{port,land}-{ldpi..xxxhdpi}/splash.png`；夜间对应的 `drawable-night/splash.png` + `drawable-{port,land}-night-{ldpi..xxxhdpi}/splash.png`。其中 `drawable-port-xxxhdpi/splash.png` = 1280×1920、`drawable-land-xxxhdpi/splash.png` = 1920×1280、`drawable-port-xhdpi/splash.png` = 720×1280、`drawable-land-xhdpi/splash.png` = 1280×720。
- 工具还会把 `AndroidManifest.xml` 的 `android:icon` / `android:roundIcon` 指到 `@mipmap/ic_launcher` / `@mipmap/ic_launcher_round`（当前工程已是该值）。

### 自适应图标约定（重要）

`@capacitor/assets` 4.0.0 生成的 `mipmap-anydpi-v26/ic_launcher*.xml` 会给前景和背景**都**包一层 `inset 16.7%`：

```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background>
        <inset android:drawable="@mipmap/ic_launcher_background" android:inset="16.7%" />
    </background>
    <foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </foreground>
</adaptive-icon>
```

因此本目录的 `icon-foreground.png` / `icon-background.png` 是**按工具约定绘制的完整 1024 可见窗口**（工具 inset 后正好覆盖 72 dp 可见区），不是标准 108 dp 图层留 66 dp 安全圈的画法：

- 星标（含白描边）外接半径约 **439 px = 85.7%** 画布宽度；计入下方投影（alpha > 200）最大半径约 **452 px**。
- 工具 inset 后 1024 px ↔ 72 dp 可见窗口；66 dp 安全圆在此源图上半径 = 1024 × (66/72) / 2 ≈ **469 px**；72 dp 视口半径 ≈ 512 px。**439/452 px 均 < 469 px**，所以在圆形、圆角方形遮罩下星尖都不会被裁切，且离可见区边缘仍有约 6–7% 留白。
- **不要**给前景再自行加 padding；也没必要把星标缩到 66%。若不用本工具、而是手写不带头 inset 的标准 `<adaptive-icon>`，则需把内容按 72/108 缩小或保留等效 inset，否则星尖会被默认遮罩裁掉。直接用工具生成即可。

> 已知小细节：4.0.0 实测把 `ic_launcher_foreground/background` 也按 legacy 尺寸导出（xxxhdpi 为 192 px，而非标准 108 dp 的 432 px），系统会把 192 px 放大到 72 dp 可见区；实测圆形/圆角遮罩下观感正常。如追求极致锐度，可选用 1024 源图另出 432/324/216/162/108/81 px 的同名文件覆盖 `mipmap-*/ic_launcher_{foreground,background}.png`，**保持上述 XML 不变**即可（非必需）。

## 手动复制（不使用工具时的对照）

推荐仍用上面的工具；下列映射便于核对或应急手动放置：

1. **Legacy 图标**：把 `icon-only.png` 缩到 36/48/72/96/144/192 px，分别为 `mipmap-{ldpi,mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png`；再按圆形裁切出 `ic_launcher_round.png`（`icon-only` 的四角是透明的，圆内为不透明深蓝底）。`@capacitor/assets` 自动完成这一步。
2. **自适应**：把 `icon-foreground.png`、`icon-background.png` 按工具同款尺寸（36/48/72/96/144/192 px）缩放到对应 `mipmap-{density}/`，分别命名 `ic_launcher_foreground.png`、`ic_launcher_background.png`；并放入上面的 `mipmap-anydpi-v26/ic_launcher.xml` 与 `ic_launcher_round.xml`（**必须保留 16.7% inset**，否则会按无 inset 的标准 108 dp 解读而裁切星尖）。
3. **启动图**：`splash.png` → `drawable/splash.png` 与 `drawable-{port,land}-{density}/splash.png`；`splash-dark.png` → `drawable-night/splash.png` 与 `drawable-{port,land}-night-{density}/splash.png`。
   `port` 各档（ldpi→xxxhdpi）：240×320、320×480、480×800、720×1280、960×1600、1280×1920；
   `land` 各档：320×240、480×320、800×480、1280×720、1600×960、1920×1280；`drawable` 默认 320×480。
4. 图标改完记得 `npx cap sync android`（本工程 `npm run build:apk` 已包含）。不要只手改 `android/` 下的生成物而保留旧源图，否则下次生成会被覆盖。

## Android 12+ 启动页提示

- Android 12+ 的系统启动页使用**自适应启动图标** + `windowSplashScreenBackground`；本工程 `styles.xml` 当前是 `Theme.SplashScreen` + `windowSplashScreenBackground = @color/frostbite_background`（`#081A33`）+ `windowSplashScreenAnimatedIcon = @mipmap/ic_launcher_foreground`，图标背景为 `#0B2342`，两者同属品牌深蓝，衔接自然。因此 **4 张图标源图也是 Android 12+ 启动视觉的一部分**，请一起验收。
- `drawable*/splash.png`（`@drawable/splash`，并在 launch theme 中作为旧版 `android:windowBackground`）用于 Android 11 及更早版本的启动窗口；我们的 splash 始终是深色的，所以 `splash.png` 与 `splash-dark.png` 内容相同，浅色/夜间模式都能得到同一品牌启动页。
- 若之后改窗口底色，建议保持 `#081A33` 或 `#0B2342` 等品牌深蓝，避免自适应图标在启动瞬间出现明显色块边缘。

## Splash 构图与裁切安全区

- 2732×2732 母版；主体全部落在中央：星标 y 903–1524、上标 y 802–833、`FROSTBITE` y 1570–1729（x 833–1898）、标语 y 1860–1893、分隔装饰 y 1788–1815。装饰性雪点/星环/光晕延伸到四周，允许被裁。
- `@capacitor/assets` 对每档启动图做居中 cover 裁切：**9:16 竖屏**（如 port-xhdpi 720×1280）可见源图 x ≈ 598–2135；**16:9 横屏**（land-xhdpi 1280×720）可见源图 y ≈ 598–2135；更窄长的 20:9/21:9 手机分别只裁到 x ≈ 751–1981 / y ≈ 790–1942。主体 x 833–1898、y 802–1893 均完整落入。已用生成物（port-xxxhdpi 1280×1920、land-xxxhdpi 1920×1280）实图核对，无文字或星标被裁。

## 验收记录

- 5 个 PNG 全部存在、可由 Pillow 打开；尺寸/模式：`icon-only` 1024² RGBA、`icon-foreground` 1024² RGBA、`icon-background` 1024² RGBA、`splash` / `splash-dark` 2732² RGB。
- `icon-only`：四角 alpha=0，圆角外透明约 3.9%，主体不透明；`icon-foreground`：四角 alpha=0，透明底约 37.5%；`icon-background`：alpha 全为 255（100% 不透明）；splash 全不透明 RGB。
- 在临时工程用 `@capacitor/assets` 4.0.0 从本目录 5 张源图生成成功（52 个文件），并对生成的 `mipmap-xxxhdpi` 图标（legacy 方形/圆形、自适应 XML 模拟圆/圆角遮罩）与 `drawable-port-xxxhdpi` / `drawable-land-xxxhdpi` 启动图做了实图目视检查，星标与全部文案完整可读。
- 写入范围仅 `capacitor/assets/**`；未改动 `android/`、根 `README.md`、`package.json` 等。
