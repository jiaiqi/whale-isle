# ECO-20 · Capability SDK 收口（校验 CLI + 五类脚手架）

> 状态：**DONE（2026-11-29）**。范围相对 I 文档收敛：7 类模板中 **5 类有统一声明契约**，可生成且可校验；
> `game-mod` 与 `asset-pack` **明确拒绝生成**（没有统一契约，拒绝发明裸 JSON）。

## 开工前查出的文档-代码缺口

I 文档与 `CAPABILITY-SDK.md` 都写着 CLI 入口：

```
node --experimental-strip-types tools/capability-sdk/src/validate.ts <file>
```

实际 `tools/capability-sdk/src/` 是**空目录**——只有纯函数 `validateFile`，没有任何 CLI、没有 `pnpm sdk` 脚本。
也就是说文档承诺的校验命令从未存在。本单先把这条补成真命令，再补 `init` / `new`。

## 采用

1. **校验规则不复制**：CLI 直接调 `@workbench/ecosystem-catalog` 的 `validateFile`；宿主与命令行同一套 schema、同一套安全扫描。
2. **补齐三类有契约但未接校验器的声明**：
   - `mcp-server.json`（`McpServerConfigSchema`）：按 transport 卡 `command` / `endpoint`——「可解析 ≠ 可连接」。
   - `provider.json`（`ModelProviderConfigSchema`）：空凭据引用阻断；**疑似明文 API Key 阻断**（`sk-…` 等模式），模板只写 `vault:` 引用。
   - `capability-pack.json`（`CapabilityPackManifestSchema`）：id 非 kebab-case、entrypoints 全空只警告；依赖是否真实存在交给 packs 解析器，不在 SDK 越权。
3. **五类脚手架**：`plugin / skill / mcp-server / provider / capability-pack`。模板生成后**当场能过校验器**（测试逐类写盘再 `validateFile`）。
4. **`init`**：空目录生成 README + hello-whale 插件 + hello-skill；已存在空目录允许；非空目录拒绝（`--force` 只覆盖 SDK 生成的文件）。
5. **可测性**：参数解析 / 目录收集 / 退出码在 `sdk.ts`，IO 注入；`cli.ts` 只做 `process.argv → runCli` 转发（进程入口不计覆盖率）。

## 不采用

- **不为 `game-mod` / `asset-pack` 造模板**：SMAPI `manifest.json`、DST `modinfo.lua`、素材包登记字段都没有跨游戏统一契约；生成一个「能过自家校验器」的假 schema 正是本仓反复禁止的伪造状态。
- **不另写一套 CLI 校验规则**：双标准必然漂移。
- **不建公开市场**：第三方插件仍「仅发现，不可启用」（ECO-16 隔离加固未完成）。
- **不自动安装/启用生成物**：脚手架只写声明文件，权限仍走各域授予流程。

## 验证

### 单测（39 用例）

```
pnpm exec vitest run packages/ecosystem-catalog/src/validate.spec.ts tools/capability-sdk/src --coverage.enabled=false
 ✓ validate.spec.ts  18 tests
 ✓ scaffold.spec.ts   8 tests
 ✓ sdk.spec.ts       13 tests
 Test Files 3 passed / Tests 39 passed
```

覆盖点：五类模板逐类过校验器、provider 不写明文 Key、id 规则、重复生成拒绝 / `--force`、`init` 空目录与非空目录、目录递归跳过 `node_modules/.git/dist`、`--json` 可解析、退出码 0/1/2。

### 真实 CLI 冒烟（`artifacts/eco-sdk-cli.txt`）

```
$ pnpm sdk validate docs/examples
✓ plugin  docs/examples/plugins/hello-whale/manifest.json
✓ skill   docs/examples/skills/hello-skill/SKILL.md
汇总：2 通过 / 0 失败 / 0 有警告          exit=0

$ pnpm sdk init <tmp>/ws                  # README + 插件 + Skill
$ pnpm sdk new {plugin,skill,mcp-server,provider,capability-pack} demo-* --dir <tmp>/ws
$ pnpm sdk validate <tmp>/ws
汇总：7 通过 / 0 失败 / 4 有警告          exit=0
  （警告均为模板刻意留的 TODO：空 permissions / 空 discoveredModels / 空 entrypoints）

$ pnpm sdk new game-mod x
参数错误：未知组件类型：game-mod（可选 plugin / skill / mcp-server / provider / capability-pack）  exit=2
```

### 门禁

`pnpm verify:gate`：**8 过 / 0 跳过 / 0 待接线**（详见 `docs/VERIFY.md` 对应行）。
第一次门禁曾因测试自身的两个缺陷失败（`mkdirSync` 未导入；相对路径 `SKILL.md` 的 id 回落断言错误），
修复后重跑通过——失败记录保留在 `.verify-gate/`（gitignored），不以重试代替修复。

## 诚实边界

- **没有真实第三方作者验收**：本单只证明「模板 + CLI 自己闭环」，不等于社区可无门槛接入。
- **模板是起点不是成品**：description / permissions / models / entrypoints 均留 TODO，校验会如实给警告。
- **`game-mod` / `asset-pack` 不可生成**：需要先有跨游戏声明契约，属于新契约工单，不在本单偷偷造。
- **校验是静态的**：不验证 MCP 真能连上、Provider 真能出 token、插件真能加载；那些需要各自的真机流程。
- **公开市场、签名、版本迁移指南**（I 文档 ECO-20 的后半段）仍未做；当前定位是本地作者工具。

## 文件

- `packages/ecosystem-catalog/src/validate.ts`（新增 3 个校验器 + 文件名分派）
- `packages/ecosystem-catalog/src/validate.spec.ts`
- `tools/capability-sdk/src/scaffold.ts` / `scaffold.spec.ts`
- `tools/capability-sdk/src/sdk.ts` / `sdk.spec.ts`
- `tools/capability-sdk/src/cli.ts`
- `tools/capability-sdk/package.json` / `tsconfig.json`
- `docs/v2/CAPABILITY-SDK.md`
- 根 `package.json`（`pnpm sdk`）、根 `tsconfig.json`（project reference）、`vitest.config.mts`（入口排除）
