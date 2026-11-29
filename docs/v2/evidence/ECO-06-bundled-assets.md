# ECO-06 决策声明与实施记录：随包素材进登记 + 许可映射

> 工单：`ECO-06`（`EXTERNAL-FUSION-I-atomic-tickets.md` §阶段 1）
> 基线：`feat/whale-isle-v2` @ `37ccb9b`（2026-11-28）
> worktree：`/Users/jiaqi/Documents/vibe/ai-vtuber-workbench-eco04`

## 决策声明（AGENTS §2.1）

**采用什么**：给 `AssetRegistryV2` 加两条**引用式登记**路径——`registerReferenced`（单文件）与 `registerPackReference`（整目录），都**不复制文件**，只记路径 + 哈希。新建 `bundled-assets.ts` 把五个随包包（aboutme 1.9G / crosspet 89M / fonts 3.9M / blue-whale-maid webm 55M / voice）登记进去，包级哈希用「包内所有文件的有序归并哈希」。Gate 2 扫描器从「整树跳过 `assets/pet-packs`」改为「按扩展名收窄」：二进制不扫，但 `SYNC-MANIFEST.json` 与包内 JSON/MD 元数据仍扫。

**不采用什么**：① 不把 2GB 复制进 `snapshots/`——那是每台机器多占 2GB 且与安装包内容重复；② 不逐文件登记——aboutme 有 2624 个文件，逐个登记会让 `registry.json` 膨胀到几十 MB，而用户关心的是「这个包能不能用、什么许可」；③ 不因为 dsh/dsh1 包内有 MIT 文本就放开商用——上游明确写着「不覆盖素材限制、素材禁止商用」；④ 不在 Gate 2 里彻底跳过素材目录（那正是让 2GB 在管辖外的原因）。

**为什么**：G 差距矩阵记「`AssetRegistryV2` 登记 0 条；2GB 随包素材在管辖外；Gate 2 扫描器整树跳过」。这三件事同时成立时，「资产」页永远是空的，`exportCleanBundle('commercial_distribution')` 也无从判断这些素材该不该拦。

**验证路径**：① 五个包登记成功、资产页可见；② 篡改任一文件 → `verifyBundledAssets()` 报哈希不符；③ 商用导出拦四个 NC 包、放行原创 voice 包；④ NOTICES 数字与实盘一致（2624 / 946 文件、1.9GB 量级）；⑤ Gate 2 扫描数从 379 涨到 1507 且 0 违规。

**预算边界**：业务源码 4 个文件（asset-registry-v2 扩展、bundled-assets 新建、v2-kernel-host 装配、index.ts 传参）+ 扫描器 1 + 2 个 spec。

**失败回退方案**：`registerReferenced` / `registerPackReference` 是新增方法，不改变 `registerVersion` 行为；`petPacksRoot` / `repoRoot` 是可选参数，不传时完全跳过素材登记；扫描器改动只影响 `assets/pet-packs` 前缀内的文件。

## 实现明细

| 文件 | 改动 |
| --- | --- |
| `apps/desktop-host/src/main/asset-registry-v2.ts` | 新增 `registerReferenced`（单文件引用式）与 `registerPackReference`（整目录引用式）；`exportCleanBundle` 加包级分支（不 `copyFileSync` 目录，只写清单） |
| `apps/desktop-host/src/main/bundled-assets.ts`（新） | 五个包定义（含许可与商用标记）、`hashPackDirectory` 归并哈希、`registerBundledAssets`、`verifyBundledAssets`、`describeBundledPacks` |
| `apps/desktop-host/src/main/v2-kernel-host.ts` | 启动时登记；缺包只 warn 不阻断 |
| `apps/desktop-host/src/main/index.ts` | 传 `petPacksRoot` 与 `repoRoot` |
| `tools/mock-harness/src/license-scanner.mjs` | 整树跳过 → 按扩展名收窄（二进制跳过、JSON/MD 仍扫） |
| 2 个 spec（新） | 28 用例 |

## 包级哈希的设计

`hashPackDirectory` 对包内所有文件做「路径 + 内容 SHA-256」的有序归并：

```
outer = sha256( 对每个文件按路径排序后:
  relative_path \0 sha256(content) \n )
```

两个设计选择：
- **路径也进哈希**：文件改名应被视为变化，否则把 `a.webp` 换成 `b.webp` 检测不到。
- **按路径排序**：不同文件系统的 `readdir` 顺序不同，不排序会让同一份素材在不同机器上得到不同指纹。

代价是**不能回滚到历史版本**——随包素材跟着安装包走，本来也没有历史版本。这一点写进了 `registerPackReference` 的注释。

## 两处实现中发现的问题

1. **`exportCleanBundle` 对目录会抛错**。它原先无条件 `verifyIntegrity`（读文件算哈希）+ `copyFileSync`（复制文件），包级条目的 `snapshotPath` 是目录，两个操作都会失败。加了包级分支：只做许可判断、只写清单条目、不复制。

2. **`AssetProvenance` 的 `Omit` 陷阱**。`inputRefPaths` 与 `reviewNotes` 在 Zod 里是 `.default([])`，但 `Omit<T, 'sha256' | 'generatedAt'>` 会把它们变成必填（`Omit` 只看类型不看默认值）。三处入参类型都改成显式可选。

## 验证

**`[SIMULATION]` 已通过（2026-11-28）**：

```
pnpm exec vitest run apps/desktop-host/src/main/bundled-assets.spec.ts      → 21/21
pnpm exec vitest run apps/desktop-host/src/main/notices-consistency.spec.ts → 7/7（含实盘断言）
pnpm typecheck (tsc -b)                                                     → 零错误
pnpm verify:gate                                                            → 8 过 / 0 跳过
  Gate 2 license-scanner: 1507 个源文件 / 0 违规（原 379，素材元数据已进管）
```

**验收条对照**（I 文档 §ECO-06）：

| 验收条 | 结果 |
| --- | --- |
| ① 资产页出现 5 个随包包，各带哈希与 `dev-only-non-commercial` | `listAssets()` 返回 5 条、各带 64 位哈希（spec 断言） |
| ② 篡改任一文件 → `verifyBundledAssets()` 报错 | 改 1 字节后该包报「哈希不符」，其余包仍通过 |
| ③ `exportCleanBundle('commercial_distribution')` 拒绝含 NC 包 | 四个 NC 包全拦、原创 voice 包放行 |
| ④ NOTICES 数字与实盘一致 | **实盘验证通过**：aboutme 2624 文件、crosspet 946 文件、1.9GB 量级 |
| ⑤ Gate 2 不再跳过 `assets/pet-packs` 且通过 | 扫描数 379 → 1507，0 违规 |

**`[REAL-DEVICE]` 2026-11-29 真机收口（PASS，ECO-06 DONE）**：

资产页 UI 已落地——`v2:asset-bundled-report` 合并「登记元数据 + 实时哈希校验 + 注册表活跃版本」，`assets-panel.tsx` 只读渲染。真实 Electron（`WHALE_USER_DATA_DIR` 隔离）经 CDP 切到「资产与许可」页，实际读到：

| 包 | 文件 / 体积 | 许可 | 完整性 |
| --- | --- | --- | --- |
| bundled-aboutme-pets | 2624 个 · 1.85 GiB | CC-BY-NC-SA-4.0 · 不可商用（仅开发） | 哈希一致 |
| bundled-crosspet | 946 个 · 87.1 MiB | CC-BY-NC-SA-4.0 · 不可商用（仅开发） | 哈希一致 |
| bundled-notebook-fonts | 1 个 · 3.9 MiB | CC-BY-NC-SA-4.0 · 不可商用（仅开发） | 哈希一致 |
| bundled-blue-whale-maid-webm | 115 个 · 55.2 MiB | CC-BY-NC-SA-4.0 · 不可商用（仅开发） | 哈希一致 |
| bundled-voice-xiaojing | 2 个 · 244 KiB | original-owned · 可商用 | 哈希一致 |

5 张卡全部 `data-asset-intact="true"`，包级 SHA-256 前缀与登记一致。证据：`artifacts/eco-assets-page.json`、`artifacts/eco-assets-page.png`；可重跑 `artifacts/eco-verify/assets-page-e2e.mjs`（需先 `pnpm --filter @workbench/desktop-host build`）。

**边界（如实）**：
- 真机未做「篡改注入后点重新校验」的负向验收；该项由 `bundled-assets.spec` 的改 1 字节用例覆盖。
- 资产页只读：上传/替换/导出在桌宠工坊与生态页，不在本页。
- `fileCount` 来自版本记录 `fileName` 的「（N 个文件）」文本，`bytes` 取 `sizeBytes`；这是登记快照，不是实时目录统计（实时内容哈希仍由 `verifyBundledAssets` 重算）。

## 遗留与后续

- **资产页 UI 已随 2026-11-29 收口完成**（上表）；`listAssets` 的 5 条登记 + 实时校验在页面上直接可见。
- **包级条目不能回滚**。这是引用式登记的固有限制，已在注释与本文档写明。如果将来需要「素材包版本回滚」，得走 `registerVersion`（复制快照）那条路。
- **`SYNC-MANIFEST.json` 仍只有 `branch` 没有 `commit`**。I 文档要求升级为 `commit` + 每包 `contentHash`，但 `contentHash` 现在由 `hashPackDirectory` 运行时算（更准，因为它反映实盘），`commit` 需要 `sync-pet-packs` 改脚本并重跑 2GB 下载——留作后续，当前用包级哈希已能支撑篡改检测。
- **NOTICES 的数字是快照**。上游更新会改变文件数，届时这条测试会失败——这是设计意图（台账漂移必须被看见），不是缺陷。
