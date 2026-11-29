# Capability SDK（ECO-20）

> 状态：**可用**。校验器 + 五类组件脚手架 + 示例模板。`game-mod` 与 `asset-pack`
> 没有统一声明契约，CLI 明确拒绝生成，不发明字段。公开市场仍不建——第三方插件
> 当前「仅发现，不可启用」。

## 是什么

让第三方作者按**与内置包完全相同的契约**写能力组件：

| 类型 | 生成文件 | 契约 |
| --- | --- | --- |
| `plugin` | `manifest.json` | `PluginManifestSchema`（id kebab-case、extensions、permissions） |
| `skill` | `SKILL.md` | `AgentSkillManifestSchema` + `SkillHost` 同款解析与安全扫描 |
| `mcp-server` | `mcp-server.json` | `McpServerConfigSchema`（另校验 transport 必填项） |
| `provider` | `provider.json` | `ModelProviderConfigSchema`（明文 Key 直接阻断） |
| `capability-pack` | `capability-pack.json` | `CapabilityPackManifestSchema`（依赖是否存在交给 packs 解析器） |

## 命令

```bash
pnpm sdk help

# 校验文件或目录（目录递归；跳过 node_modules/.git/dist）
pnpm sdk validate docs/examples
pnpm sdk validate docs/examples/plugins/hello-whale/manifest.json --json

# 初始化示例工作区（空目录）：README + hello-whale 插件 + hello-skill
pnpm sdk init ./my-capability

# 生成单个组件到 ./my-capability/<id>/<文件名>
pnpm sdk new plugin my-plugin --dir ./my-capability
pnpm sdk new skill my-skill --dir ./my-capability
pnpm sdk new mcp-server my-mcp --dir ./my-capability
pnpm sdk new provider my-provider --dir ./my-capability
pnpm sdk new capability-pack my-pack --dir ./my-capability
```

退出码：`0` 全部通过；`1` 有阻断错误；`2` 参数错误（含未知组件类型）。

`--json` 输出逐文件 `{ path, ok, kind, errors[], warnings[] }`，便于 CI 消费。

## 校验规则

| 类别 | 阻断（`ok:false`） | 警告（不拦但可见） |
| --- | --- | --- |
| plugin | JSON 损坏、id 非 kebab-case、扩展点不在白名单 | 空 description、未声明 permissions |
| skill | 安全扫描 `blocked`（如声明 vault/shell 权限）、契约不符 | license 未声明、安全扫描 warning |
| mcp-server | 缺 command（stdio）/ 缺 endpoint（http） | 同时声明 command 与 endpoint |
| provider | 空凭据引用、**疑似明文 API Key**、契约不符 | 无 variants、discoveredModels 为空 |
| capability-pack | 契约不符（含 requires 为空） | id 非 kebab-case、entrypoints 为空 |

「可解析 ≠ 可连接」：MCP 的 transport 必填项、Provider 的明文 Key 都属于
schema 管不到但运行期必然出问题的语义，CLI 按阻断处理。

## 三条不变纪律（H §8）

1. Skill / MCP 工具描述 / 第三方文档**不能提升权限**——`PolicyBroker` 只认 manifest 声明与用户授予。
2. 第三方插件当前信任级别为「仅发现，不可启用」——隔离加强（ECO-16，Node `--permission` 模型）完成前不开放。
3. 模板内容与示例**完全自写**，无上游代码搬运。

## 示例

- 插件：`docs/examples/plugins/hello-whale/manifest.json`
- Skill：`docs/examples/skills/hello-skill/SKILL.md`
- 运行期 `pnpm sdk init` 会在目标目录生成同一套可过校验的模板。

## 维护入口

- 校验规则：`packages/ecosystem-catalog/src/validate.ts`（宿主与 CLI 共用，禁止 CLI 另写一套）
- 脚手架：`tools/capability-sdk/src/scaffold.ts`
- 参数/目录/输出：`tools/capability-sdk/src/sdk.ts`
- 进程入口：`tools/capability-sdk/src/cli.ts`
