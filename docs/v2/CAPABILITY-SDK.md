# Capability SDK（ECO-20 骨架）

> 状态：**骨架**（校验器 + 示例模板 + 本文档）。`init` / `new-component` 脚手架命令按 I 文档 ECO-20 定义在 Pack 真机通过后补齐——不在核心能力稳定前建公开市场。

## 是什么

让第三方作者按**与内置包完全相同的契约**写插件与 Skill：

- 插件：`manifest.json`（`PluginManifestSchema`——id kebab-case、extensions、permissions）
- Skill：`SKILL.md`（frontmatter：name/description/license，正文即说明）

校验器在 `packages/ecosystem-catalog/src/validate.ts`（纯函数），CLI 入口：

```bash
# 逐文件校验（manifest.json 或 SKILL.md）
node --experimental-strip-types tools/capability-sdk/src/validate.ts docs/examples/plugins/hello-whale/manifest.json
node --experimental-strip-types tools/capability-sdk/src/validate.ts docs/examples/skills/hello-skill/SKILL.md
```

输出：`ok / kind / errors[] / warnings[]`。**阻断**（JSON 损坏、契约不符、安全扫描 blocked）vs **警告**（空描述、license 未声明）分层——警告不拦但必须可见。

## 校验规则

| 类别 | 规则 |
| --- | --- |
| 插件 | id kebab-case；permissions 声明走 `PolicyBroker` 资源前缀；空 description/permissions 警告 |
| Skill | frontmatter 解析与 `SkillHost` 同款；**vault/shell 权限 → 安全扫描 blocked（ok:false）**；license 未声明警告 |

## 三条不变纪律（H §8）

1. Skill / MCP 工具描述 / 第三方文档**不能提升权限**——`PolicyBroker` 只认 manifest 声明与用户授予。
2. 第三方插件当前信任级别为「仅发现，不可启用」——隔离加强（ECO-16，Node `--permission` 模型）完成前不开放。
3. 模板内容与示例**完全自写**，无上游代码搬运。

## 示例

- 插件：`docs/examples/plugins/hello-whale/manifest.json`
- Skill：`docs/examples/skills/hello-skill/SKILL.md`
