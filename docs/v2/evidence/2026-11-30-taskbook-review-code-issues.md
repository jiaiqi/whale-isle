## P0（阻断）：无

未发现崩溃级 / 数据损坏 / 安全漏洞级缺陷。

## P1（应修，3 条）

**1. webm `play()` 绕过 clipQueue，与排队中的 `playClipNow` 并发换片（竞态）**
- 位置：`packages/pet-renderer/src/webm-renderer.ts:228`（play 只查 `switching` 不入队）、`:186`（`if (this.switching) this.switching = false;` 残留复位放大竞态）；对照 `:175-176` playClip 的排队实现。
- 依据：playClip 入队后到 `playClipNow` 启动前存在微任务窗口，此时 `switching=false`；同 tick 内 `play()` 通过检查并置 `switching=true`，随后队内任务复位 switching 并入场的两个 swap 并发，互相 `hideVideo/detachVideo` 对方的 standby/active，`activeAction` 与 `active` 错位。真实触发链：`main.ts:1078-1081` `onPetSay` → `wakeUp()`（→`triggerScript('sleep_exit')`→`playClip` 入队，main.ts:1598）+ 同 tick `renderer.play('happy_maid')`；`patHeadOnce`（main.ts:1649/1673）同理。
- 修复：`play()` 与 `playClip` 共用同一串行队列；删除“残留接管复位”，改由队列自身保证串行。

**2. 跨渲染器切换“先拆旧再播新”：失败保旧不成立，idle 加载失败后舞台永久空白**
- 位置：`apps/desktop-host/src/renderer/pet-stage/main.ts:683`（`renderer.dispose()`）→ `:688`（`media.remove()`）→ `:699`（`await nextRenderer.play('idle')`）→ catch 中 `nextRenderer.dispose()`。
- 依据：旧画面在 `play('idle')` 成功前已被拆；play 失败时 `renderer` 已指向被 dispose 的实例（`manifestState=null`），5 秒自愈门 `renderer.manifest !== null`（main.ts:2062 附近）永不触发 → 空白持续到下次切角色。即使成功，webm/pose-skin/pose-live 在新 idle/底图就绪前也有一段空窗（livliv 除外：load 内 renderReady 后才拆旧，时序正确）。
- 修复：旧渲染器延迟到新画面首次真实上屏后再 dispose；`play('idle')` 失败时回滚 `renderer` 引用（并让自愈门兼容 `manifest===null` 场景）。

**3. livliv `load()` 无世代守卫，重入会误杀新 player/canvas（违背自身契约）**
- 位置：`packages/pet-renderer/src/livliv-renderer.ts:110`（load 开头 `this.dispose()`）、`:135`（`await this.player.load(...)` 无 AbortSignal）、catch `:139-142`（`this.player.dispose()` 不校验对象身份）；`recoverFromContextLost` `:304-312` 同样只查 `disposed/manifestValue===null`，不校验 manifest 身份。
- 依据：types.ts 契约明文“重复装载以最后一次为准”，SDK 语义也是“新 load 替换旧 load（AbortError）+ 失败保旧”。同实例并发 load 时，第一次 load 的 catch 会 dispose 第二次 load 刚创建的 player 并 `canvasHandle.detach()`，第二次 await 返回后在 `this.canvasHandle.setVisible(true)` 处 TypeError，状态全坏。当前宿主每切一次 new 新实例故未触发，但契约与 10D 快速切角色设计均允许同实例重装载。
- 修复：引入 loadSeq（与 `manifestLoadSeq` 同语义），await 后校验世代；catch 内只处置本次创建的 player/canvas。

## P2（记录，15 条）

**4. webm `loadEpoch` 只在 `dispose()` 递增，`load()` 不递增** — `webm-renderer.ts:135-171`（load 不动 epoch）vs `:186` 注释声称“清单重载 → epoch 失效”、`:188/:241` 的世代守卫对 load 重载是死分支，`:282` 是唯一递增点。修复：load() 亦 `loadEpoch += 1`。

**5. livliv `applyCommand` 忽略 `target.generation/petInstanceId/embodimentInstanceId`，上报 `generation` 恒 0** — `livliv-renderer.ts:211`（只比 assetVersion）、`:376`（`generation: 0`）；契约 `realtime-performance.ts:126-131` 明文“过期命令/快照直接丢弃”。当前无生产消费方（仅 E2E hook `main.ts:2236-2242` 未过 Zod 直传），10F 接线前必须补。

**6. `ParametricRenderer.onReport` 从未实现：`reportHandlers` 永远为空，`emitReport` 无受众；`motionCompletion` 一经写入永久滞留 report** — `livliv-renderer.ts:89/:391/:398-406`；E2E `getReport()` 轮询（main.ts:2225）无法区分新完成事件。补 onReport 或在下次上报前清空 motionCompletion。

**7. 表情动作 `setExpression` 返回 false 时静默吞掉，不播也不上报**；契约 `MotionCompletionStatusSchema` 的 `'failed'` 全仓从未使用 — `livliv-renderer.ts:152-158`。

**8. livliv `load()` 开头先拆旧模型画布，SDK 的“失败保旧”被丢弃；失败后 `manifestValue` 残留为新清单（`manifest`/`devWatermark` getter 说谎）** — `livliv-renderer.ts:110/:138-142`。

**9. pose-skin `if (this.loading) return;` 并发播放请求静默丢弃** — `pose-skin.ts:168/:218`；11Y 在 webm 修掉的“点了没反应”同类缺陷，pose-skin 未修。修复：排队或排队后重放。

**10. `safePlayAction` 用 `err.message.includes('禁止并发切换')` 识别 `SWITCH_IN_PROGRESS`** — `main.ts:597`；错误码体系存在却靠中文字符串匹配，改文案即静默失效。改用 `PetRendererError.code`。

**11. D5 徽标豁免只覆盖 video host：`livlivMeshHost.setDevBadge` 照常显示 DEV-ASSET-ONLY 徽标** — `main.ts:281-286`（video host 强制隐藏）vs `:1470-1475`（livliv host 显示）。两处口径取其一（注意 recovery 提示也走此通道）。

**12. livliv 观测状态跨重载/dispose 不清空** — `observeFrame` 的 `lastFrameParams/eyeSamples/lastPose`（`livliv-renderer.ts:455-470` 附近）在模型切换与 `dispose()`（`:344-356`）后残留，E2E `livlivPose` 可读到旧模型姿态（1.2s 窗自愈，影响有限）。

**13. alpha 探针 `force()` 注入后无法撤销** — `alpha-probe.ts:81-84`，`forcedAlpha` 永久覆盖真实采样、无 unforce；E2E 专用通道但测试间互相污染。

**14. 常驻轮询密度** — alpha 探针 50ms×2 IPC（`main.ts:1546`）+ 巡逻 66ms×2 IPC（`:2111`，步行时每 tick 都 `winPosition+screenBounds`）；睡眠/省电不停。建议事件驱动或降频。

**15. `speakWithEmotion`/`visemeTimelines` 是无调用方骨架** — `main.ts:2111-2160`（grep 全文件仅定义无调用）；若接线，其 adapter tick 每帧 `safePlayAction('idle')` 会打满播放通道；`visemeTimelines` Map 无 delete（泄漏隐患随死代码一并休眠）。

**16. pose-live：无 parallax 头层时 `blinkZones` 整体静默失效**（`pose-live.ts:237` `(head !== null ? config.blinkZones : [])`，lidRegion 配置被忽略）；帧循环每帧 `geometryOf` 重算 + 全量 `setStyle`（`:456`，量级轻微）。

**17. pose-live 渲染器硬编码小星专属眼影渐变 `rgba(96,64,128,…)`** — `pose-live.ts:314`；第二个 pose-live 角色复用即错，应入 manifest/标定数据。

**18. 渲染进程 manifest 信任边界不一致 + 路径归一化保留 `../`** — `webm-renderer.ts:138` 有 `PetAvatarManifestSchema.parse`，而 `pose-live.ts:174`/pose-skin/livliv 的 load 均不 parse（只信主进程校验）；`normalizeHref`（pose-live.ts:127-130）不拦 `../`。来源为主进程校验过的清单，风险低，建议统一在渲染层入口 parse 一次。

## 安全专项结论

- **命令注入面：无。** 渲染层无 child_process；E2E 中的 `execSync`（pose-live-proto.e2e.spec.ts）参数均为常量或 `process.pid` 数字插值，无注入面。
- **路径注入面：低。** 所有素材路径来自主进程校验后的 manifest → 渲染层 `./` 前缀归一化；`normalizeHref` 不拦 `../` 但来源可信（见 #18）。
- 契约核对补充：`rangesOf` 硬编码 `default: 0` 经对照 `docs/REFERENCE-livliv-player.md:97` 记录的 SDK PARAM_RANGES（15 参数量程全部含 0）**不会**产出违反 superRefine 的量程，且 SDK 键 `browLY/browRY` 不在 `RealtimeParameterId` 内会被正确过滤——此项核实为非缺陷；12A `closedScale=1` 导致的 `lidDrop` NaN（pose-live.ts:492）被契约上限 `max(0.5)`（live-puppet.ts）在主进程校验边界挡住，亦非生产缺陷。

**审查范围**：①线 7 个 pet-renderer 焦点文件全文 + main.ts 2408 行全文 + realtime-performance.ts 全文 + alpha-probe.ts；②线 pose-live.ts/live-puppet.ts/manifest-proto.json/E2E spec 全文 + main.ts pose-live 接线段 + 证据文档。只读，未改任何源码。
