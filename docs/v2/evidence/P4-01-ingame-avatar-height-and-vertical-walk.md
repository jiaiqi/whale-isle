# P4-01：游戏内形象偏矮偏小 + 上下走横向滑移（Mod 侧修复）

> 证据等级：`[REAL-DEVICE]` 用户截图反馈 + 素材实测；编译已通过，**游戏内视觉效果待重启验收后人工目视确认**
> 记录时间：2026-11-28
> 反馈原文：「防裁切算法画出来的游戏内的形象有点太矮太小了，对比游戏原版角色形象看看怎么优化。还有生成的像素图走路的动作有点不自然，左右走还稍微好点，上下走很奇怪」

## 1. 实测：不是"感觉矮"，是真的只有 86% 身高

对当前随包精灵表（`Mods/WhaleIsleAvatar/stardew-sprite-deacac6b.png`，4x 档 `768×512`，单格 `128×128`）做逐行 alpha 统计：

| 朝向行 | 出墨 y 范围（格内） | 出墨高度 | 占格比 |
| --- | --- | --- | --- |
| row0 下 | 13–127 | 115 | 89.8% |
| row1 右 | 18–127 | 110 | 85.9% |
| row2 上 | 14–127 | 114 | 89.1% |
| row3 左 | 16–127 | 112 | 87.5% |

流水线 `placeCell()` 的目标是「身体占格高 90%」（`TARGET_FILL_HEIGHT_RATIO = 0.9`），
理论上应该刚好，但 Mod 绘制时按 **整格** 归一：

```csharp
float baseDrawScale = (128f / cellH) * scale;   // cellH = 128
```

于是身体在屏幕上只画到 `115/128 × 128 = 115px`，比原版农夫（≈128px 视觉身高）矮 10%~14%。
用户看到的就是「又矮又小」。同时 `pivotOrigin = (cellW/2, cellH)` 把格底当脚底，
而格底下方还有 0~1px 留白、上方 13~18px 是空的，视觉上人也偏「浮」。

## 2. 修复

| 改动 | 内容 |
| --- | --- |
| `MeasureBody(texture, cellH)` | 贴图加载后逐行统计 alpha，量出**四向统一的**出墨高度 `_bodyHeight` 与底边 `_bodyBottom`（四向取最满的一带，保证四个朝向身高一致，不会走起来一高一矮） |
| `baseDrawScale` | `128f / bodyH * scale` —— 按**身体**而不是格子对齐原版 128px 身高，实测放大约 11%~16% |
| `pivotOrigin` | `(cellW/2, bodyBottom)` —— 脚底（身体底边）钉在原版脚底位置，上方留白被吃掉 |
| 兜底 | 测量失败或 `_bodyHeight == 0` 时退回原来的整格缩放，并打 Warn 日志，绝不因测量失败画不出人 |

### 上下走"很奇怪"的根因

原版 `animationFrame.xOffset` 是为**左右走**准备的横向位移。旧代码对四个朝向一律套用：

```csharp
var frameOffset = isMoving ? new Vector2(animationFrame.xOffset * 4f, 0f) : ...
```

上下走时人物会被这个横向位移推着左右横滑，看起来像"平移滑动"而不是迈步。
已改为上下走（FacingDirection 0/2）不采用 `xOffset`，起伏只交给按步态相位驱动的 `bounceY`
（迈步相位 -2.2px 轻抬 + 0.988/1.018 轻微挤压），左右走保持原样。

## 3. 验证进度（诚实分栏）

- [x] `dotnet build -c Release` 零警告零错误，已复制到 `mods/stardew-avatar-sync/publish/WhaleIsleAvatar.dll`
- [x] 素材实测数据（上表，脚本 `zlib`+PNG 逐行解码，可复算）
- [ ] **游戏内目视确认**：需重启验收实例让 App 重新安装 Mod，再截游戏内形象与原版农夫并排对比 —— 未完成
- [ ] 上下走连续录像抽帧确认无横滑 —— 未完成

> 因此本项当前只能标 `IMPLEMENTED_UNVERIFIED`，不得写成 DONE。
