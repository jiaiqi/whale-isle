# V2-P2-11J · 动作 Manifest 注册 → 桌宠实际播放 → 资产版本与回滚

- **工单**：`V2-P2-11J`（`V2-P2-11`「小星（Gemini 娘）动画资产生产」的子切片）
- **状态**：`IMPLEMENTED_UNVERIFIED`（代码 + 单测 + **`[REAL-DEVICE]` Electron E2E** 已完成；**整应用人工验收未做**，理由见 §6）
- **分支**：`feat/whale-isle-v2`
- **本轮改动文件（5 个）**：
  | 文件 | 性质 | 说明 |
  | --- | --- | --- |
  | `apps/desktop-host/src/main/pet-action-registration.ts` | 新增 | 注册 / 注销 / 回滚动作片段 |
  | `apps/desktop-host/src/main/pet-action-registration.spec.ts` | 新增 | 单测 11 例 |
  | `apps/desktop-host/src/renderer/pet-stage/video-factory.ts` | 新增（纯提取） | 舞台视频工厂从 `main.ts` 抽出，行为不变 |
  | `apps/desktop-host/src/renderer/pet-stage/main.ts` | 修改（2 行） | 改为 import 抽出的工厂 |
  | `apps/desktop-host/e2e/pet-action-registration.e2e.spec.ts` | 新增 | `[REAL-DEVICE]` E2E 3 例 |

---

## 1. 背景：闭环的最后一段是空的

V2-P2-11H 把「处理段」跑通了（探测 → 抠像 → 归一化 → 转码 → **像素级 alpha 实测**），
V2-P2-11I 把「导出段」跑通了（114 条提示词 + 参考图 → 外部平台生成 → 导回处理）。

但两段之间、以及处理段之后**都没有落地**：

1. 处理好的 WebM 落在普通目录里，**没有任何东西告诉桌宠「这段就是待机动作」**——
   `PetAvatarManifestSchema` 里没有小星的条目，`character-registry` 列不出这个角色，桌宠自然不会播；
2. 角色级清单没写进磁盘 → 中控台里**选不到**这个角色；
3. 片段没有版本记录 → 重新生成一版之后，**回不去**上一版。

「注册 Manifest → 实际播放 → 版本与回滚」正是需求书闭环链条的第 13 项，本轮补的就是这一段。

## 2. 决策声明

### 2.1 采用什么

| 决策 | 理由 |
| --- | --- |
| **清单里的 `webmPath` 写绝对 `file://` URL** | 舞台页是 `file://` 页面，用户自产素材在 userData 下（**不在** `./assets` 里），渲染层只改写 `assets/` 前缀 → 必须给绝对 URL。沿用仓内既有先例（`custom-character.ts` 的姿态图用 `pathToFileURL(...)`），**不改渲染层、不新建媒体服务器**。真机实测见 §5。 |
| **注册进来的片段默认 `mirrorAllowed: false`** | 小星「观察者左紫右金」异色瞳 + 不对称服装一旦被运行时 `scaleX(-1)` 镜像即违反身份锁。默认取安全侧，要放开必须显式传 true。 |
| **权重按 placement 分尺度** | 契约本就分尺度：槽位片段 `weight` 0..1（睡眠三段：循环段 1 / 进出段 0），氛围池 `weight` 0..100。实测与 114 项清单、既有 `blue-whale-maid` 清单**同口径**。跨尺度直接拒绝。 |
| **先校验后落盘 + 失败补偿** | 入参 / WebM 魔数 / 权重区间 / 契约全部在**落盘之前**校验；任一步失败把角色资产文件恢复原样 —— 不留孤儿文件、不留半写清单。 |
| **资产版本同步登记并激活** | 清单是「桌宠播什么」的事实源，`AssetRegistryV2` 是「这个片段有哪几版、当前哪版生效」的事实源。两者若指向不同版本就是**新旧双写状态并存**（AGENTS.md §V2-4 明令禁止）。注册时登记 `avatar_webm` 版本并走 `approved → published`（`published` 强制跑 `verifyIntegrity` SHA-256 比对，是真校验不是打标签）。 |
| **把舞台 `videoFactory` 抽成独立模块** | E2E 必须用**生产代码**证明「注册进来的片段真的会被播出来」。抄一份近似实现会漂移，漂移的证据等于没有证据。抽取是**纯提取**（逐字搬移 + 一行 import），生产舞台行为逐位不变。 |

### 2.2 不采用什么（以及为什么）

| 不采用 | 理由 |
| --- | --- |
| 改渲染层 / 新建媒体服务器 | 绝对 `file://` 已被真实 Chromium 证明可播（§5），改动面越小越好。 |
| 在注册时自动推断「已产出 / 已审核」 | 11I 的纪律：文件存在 ≠ 已产出。注册是**人工选定后的动作**，模块不猜。 |
| 在注册时写 `scripts`（动作剧本） | 剧本编排（触发条件 / 时间轴 / 冷却）是另一条正交轴，涉及触发事件词表与主进程桥接，**另有工单**。本轮 `scripts: []` —— 契约成立、既有行为逐位不变。 |
| 注销时删除用户产出的素材文件 | 片段是 Owner 在外部平台产出的素材，注销只是「不再播它」。删除是破坏性动作 → 由调用方显式决定（`unregisterActionClip` 返回被移除片段的路径）。 |
| 自己写一套角色元数据格式 | 直接复用 `PetCharacterSchema` + `character-registry` 的既有约定（自定义角色 `manifestPath` 必须是**绝对路径**，契约注释写明）。 |
| 碰并发会话在飞的 `v2-kernel-host.ts` | IPC 注册留后续切片，避免与并行会话冲突（11H 同一纪律）。 |

### 2.3 回退方案

- 全部新增逻辑集中在 1 个新模块 + 1 个新模块化提取，**回退 = 删除这两个文件 + 还原 `main.ts` 的 2 行**；
- 注册不写任何既有文件（只写 `userData/pet-characters/` 下的新文件），删掉 userData 里的角色目录即完全复原；
- `AssetRegistryV2` 的登记是既有能力，**不新增表、不改 schema**，回退无需迁移。

## 3. 实现要点

### 3.1 目录布局

```
<userData>/pet-characters/<id>.json              # 角色元数据（character-registry 靠它列角色）
<userData>/pet-characters/<id>/manifest.json    # 角色清单（PetAvatarManifestSchema）
<userData>/pet-characters/<id>/assets/*.webm    # 片段文件
<userData>/asset-registry/snapshots/<assetId>/vN/…  # 版本快照（AssetRegistryV2 既有布局）
```

- `assetId` 由 `actionAssetId(characterId, clipId)` 确定性推导（sha256 前 10 位）→ 回滚时按同一规则反查，不需要额外索引；
- 片段文件名 `sanitizePoseId(clipId).webm`（保留中文，仓内既有清洗函数）。

### 3.2 校验顺序（全在落盘前）

```
角色 id 合法 → placement=slot 必须给 actionState → 源文件存在 → 非空 → **WebM 魔数**（1A 45 DF A3）
→ 权重区间（按 placement 分尺度）→ 读清单 → **首个注册必须是槽位动作** → 合并 → 过真实契约 → 才落盘
```

- **WebM 魔数门禁**：清单 `renderer` 是 `webm-alpha`，塞 mp4/mov 会让桌宠播不出来 → 直接拒绝并提示先走 11H/11I 处理段；
- **首个注册必须是槽位**：清单契约要求 `actions` 至少 1 条，只有氛围片段的清单**过不了契约** → 当场拒绝，而不是写出去再炸；
- **失败不留痕**：失败时角色资产目录都不会被创建。

### 3.3 资产版本与激活

```ts
registerVersion({ assetId, category: 'avatar_webm', initialStatus: 'candidate', … })
  → transitionStatus(approved)   // 记 reviewNotes：来源是「人工导入并选定后注册」
  → transitionStatus(published)  // 强制 verifyIntegrity（SHA-256 比对快照）→ 激活
```

- `published` 时 `activeVersionId` 指向本版本、`previousActiveVersionId` 留作回滚目标；
- **诚实标注**：这里的「审批」来自**手动生产闭环的人工环节**（用户在 11H 候选池里选定产物后才注册），**不是自动 QA 判定**；`provenance.reviewNotes` 里如实写明来源。

### 3.4 回滚

```
rollbackAsset(assetId)              // 资产登记表切激活版本（目标快照强制重验 SHA-256）
  → 快照复制回角色资产目录          // 路径不变、内容回退
  → 清单里该片段的 webmPath 重写     // 指向同一个绝对 file:// URL
```

- 磁盘文件与清单指向**同时**回到旧版本（单测断言文件内容与 `activeVersionId`）；
- 没有历史版本时**如实报错**，不假装回滚成功。

### 3.5 契约事实：氛围池没有片段级镜像开关

`PetAvatarManifestSchema.ambientPool[]` 的字段比 `actions[].clips[]` **少**：
**没有 `mirrorAllowed` / `kind` / `segmentRole`**。
所以氛围片段的禁镜像只能靠**角色级一票否决**（清单顶层 `mirrorAllowed: false`，AND 语义）兜底 ——
这是角色级闸门存在的意义，**不是遗漏**，已写进模块头注释。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| 单测 `pet-action-registration.spec.ts` | **11 / 11 通过**（仓根跑） |
| `[REAL-DEVICE]` Electron E2E `pet-action-registration.e2e.spec.ts` | **3 / 3 通过** |
| `pnpm typecheck`（顶层 `tsc -b`，strict） | **零错误** |
| `pnpm lint:deps`（dependency-cruiser） | **零违规**（1255 modules / 3034 dependencies） |

单测覆盖的不变量：

1. 注册后清单**过真实契约**、`webmPath` 是绝对 `file://` URL、角色元数据落盘；
2. 身份锁安全侧：角色级与片段级**默认都** `mirrorAllowed: false`；
3. 氛围动作进 `ambientPool`、不占语义槽位、`category`/`weight` 按契约落盘；
4. 新角色首个注册必须是槽位动作，且**不留孤儿文件**；
5. 非法角色 id / 缺 `actionState` / 源文件缺失 / **非 WebM** / **权重越界** 全部如实报错；
6. 重复注册 = 覆盖 + 新版本并**激活**（`activeVersionId=v2`、`previousActiveVersionId=v1`）+ `verifyIntegrity` 通过；
7. 注销后清单里不再有该片段，但**磁盘文件保留**；
8. 注销最后一个槽位动作被拒（契约要求至少一个 action slot）；
9. 回滚后磁盘文件与清单指向都回到旧版本；
10. 没有历史版本时如实报错。

## 5. 真机实测（`[REAL-DEVICE]`）

E2E 用**真实 Electron + 真实 Chromium**，三段证据：

1. **角色可被发现**：真实 `createCharacterRegistry` 把 `gemini-astral` 列出来（`builtin=false`），
   `manifestPath` 是绝对路径，`manifestOf` 能读回清单与片段；
2. **桌宠真的播得出**：真实 `WebmVideoRenderer` + **生产 `videoFactory`** 在 `file://` 页面里
   拿到清单里的绝对 `file://` URL → **实测 `videoWidth=640` / `videoHeight=360`**（不是 0 = 真解出来了）、
   `readyState ≥ 2`、`paused=false`，且 **1.2 秒后 `currentTime` 真的推进**（时间轴在走，不是定格首帧）；
3. **反向对照（证明断言非恒真）**：把片段路径指向不存在的文件 → **播放必须失败并抛错**，还原后全绿。

素材用的是 ffmpeg 合成的真实 640×360@24fps WebM（代替外部平台产物）；
**没有**用小星真实资产 —— 那 114 份还没产出。

## 6. 诚实边界

1. **未用小星真实资产**：E2E 用 ffmpeg 合成素材；小星 114 份 WebM **仍未产出**；
2. **未做整应用人工验收**：本轮验的是「注册 → 角色可被发现 → 渲染器能解码播放」；
   **没有**在中控台 UI 里人工选角、也**没有人眼看片**（工坊 UI 面板未接线）→ 故工单状态为 `IMPLEMENTED_UNVERIFIED`；
3. **资产版本的「审批」来自人工环节**（11H 候选池选定后注册），**不是自动 QA 判定** —— `reviewNotes` 已如实写明来源，
   不得被解读为「机器已审核通过」；
4. **回滚只覆盖单片段**：角色级批量回滚、`scripts` 剧本、注册 IPC 接线均未做；
5. **注销保留磁盘文件**（用户素材不因注销被销毁），删除需调用方显式执行；
6. **WebM 魔数只验容器不验编码**：不会去核「是不是 VP9 Alpha / 640×360 / 24fps」——
   那是 11H 处理段报告的职责，本模块信任上游产物（但拒绝非 WebM 容器）；
7. **中文片段名会被 `pathToFileURL` 百分号编码**：URL 能还原成真实路径（单测已锁），
   但**任何按 URL 反查文件的代码必须用 `fileURLToPath`，不能字符串剥 `file://`**（本轮测试自己踩过这个坑）；
8. **本轮无 dsh-pet 移植**：全部为鲸屿自研实现；`video-factory.ts` 是**纯提取**（逐字搬移 + 一行 import），不改行为。

## 7. 🔴 仍阻塞

1. **114 项动作清单待 Owner 逐项确认**（`DRAFT_AWAITING_OWNER_RATIFICATION`，19 项改名/角色专属替换未冻结）；
2. **视频生成 Provider 未指定**（豆包 / Flow / 即梦 / PixVerse 账号仅 Owner 有；API 与 Local 模式**零适配器**；未指定前不得批量消耗付费额度）；
3. **权利人授权未取得** → 商用 / 直播 / 再分发三开关一律 `false`；
4. **Gemini 名称商标与授权审查未做**（不得宣称 Google 官方授权 / 合作 / 背书）。

## 8. 下一切片建议

- **工坊 UI 接线**：把「导入产物 → 注册 → 选中角色 → 看桌宠播」搬进软件（当前注册只有模块/API，**没有 UI 入口**）；
- **注册 IPC**：`v2-kernel-host.ts`（并发会话在飞，需协调后再接）；
- **免费额度台账 / 平台授权台账**；
- **本地生成实验**（mlx-video / Wan 2.2 / LTX-Video）。

---

*生成于 2026-11-29 · 提交前实测记录见本文件 §4/§5*
