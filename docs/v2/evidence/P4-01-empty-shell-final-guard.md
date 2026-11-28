# P4-01 空气泡（只剩图标的空壳气泡）最终防线

日期：2026-11-28 18:26（本地）
工单：V2-P4-01
状态：**IMPLEMENTED_UNVERIFIED**（渲染层已加固并有单测证据；真机会话复验待本轮新构建跑够时间）

## 1. 用户报告

「经常会有空气泡」（2026-11-28 13:19 截图）：粉色爱心 reaction 气泡外壳正常绘制、徽标在左上角，正文区域一片空白。同一天 12:0x 的另一张截图里，同款粉色气泡有正常正文，说明**外壳与样式没问题，是正文内容丢了**。

## 2. 已有三层防线（2026-11-28 15:10 那笔）

1. `cleanBubbleText` 剔除零宽/方向标记/BOM/软连字符；
2. `showKind` 入口 `hasVisibleGlyph` 判空即拒弹；
3. `renderLayout` 布局阶段对当前文本再判一次。

三层都只覆盖「传进来的文本本身就是无墨字符」这一种成因。

## 3. 本轮新发现的可达路径

`renderLayout` 的打字机分支里，页码取文本用的是

```ts
const pageText = presentation.pages[presentation.page] ?? '';
```

`presentation.page` 是可变状态（分页推进、布局重算重建 presentation 都会写它）。一旦页码越界（重算时页数变少、`readPrefix` 拼接路径把 page 置 1 而 pages 只剩一页），`?? ''` 会把**空串**交给打字机：`glyphs = []` → `revealed = 0` → `textContent = ''`，而外壳尺寸是按真实文本算出来的（`computeSmartBubbleLayout` 用的是 `currentItems` 里的完整文本），于是正好画出「外壳 + 徽标 + 空白正文」，并且会停留 `bubblePageReadingMs('')` 的 1.8 秒——与截图完全一致。

另外 `hasVisibleGlyph` 旧的判据是「剔掉 U+200B–U+200F/U+202A–U+202E/U+2060–U+2064/U+FEFF/U+00AD 与 U+FE00–FE0F/U+0300–036F/U+20D0–20FF 后还剩非空白码位」，漏掉了 Unicode Cf 全集（含 emoji 语言标签 U+E0000–E007F、`U+200E/200F` 之外的方向控制组合）与「占码位不出墨」的填充符（Braille 空白 U+2800、Hangul 填充符 U+115F/U+1160/U+3164/U+FFA0、蒙古文元音分隔符 U+180E）。

## 4. 本轮改动（3 个业务文件）

| 文件 | 改动 |
|---|---|
| `widgets/bubble-text.ts` | 新增 `NO_INK_RE = /[\p{Cf}\p{M}\u2800\u115f\u1160\u3164\uffa0\u180e]/gu`，`hasVisibleGlyph` 改用该全集；展示清洗 `stripInvisibleChars` 口径不变（继续保留 emoji ZWJ 主体），注释写明两者职责不同 |
| `widgets/bubbles.ts` | ① 页码越界不再回退空串，改为「末页 → 完整原文」兜底；② `revealPage()` 之后加**输出防线**：`textContent` 若一个字都没揭示出来，立刻 `display:none` 收壳、置 `blocked`、保留 `currentItems` 等下次布局重试，并打一条 `[bubble] empty-shell` 带 `fullText/pages/page/revealed` 的现场日志（同 kind+文本只记一次） |
| `widgets/bubbles.spec.ts` | 补 6 条断言：emoji 语言标签、Braille 空白、Hangul 填充符、`U+200E/2064/00AD` 均判无墨；`U+2800 + 中文` 仍判有墨；`stripInvisibleChars` 对 ZWJ 的既有口径固定下来 |

## 5. 验证

- `pnpm typecheck`：通过（`tsc -b` 零错误）。
- `vitest run bubbles.spec.ts bubble-pages.spec.ts`：**33/33 通过**。
- `pnpm verify:gate`：见提交记录（8 道全过才允许提交）。
- 验收脚本同步升级探测口径（`scratch/real-two-season-soak.mjs`，非仓库文件）：空壳判定与渲染层 `NO_INK_RE` 同口径，并把渲染层 `[bubble] empty-shell` 的控制台日志原样打进 `soak-latest.log`，一旦真机再出现空壳，日志里会带上**整段原始文本与分页状态**，可直接定位。

## 6. 仍未验证

- 真机上「空壳不再出现」需要本轮新构建跑够时长后看 `bubble-empty-*.jsonl` 是否持续为空（此前 `EMPTY 0` 是因为探测扫的是 `#stage` 内部元素、而截图里的空壳可能处在扫描窗口之间，故必须靠渲染层日志补强）。
- 若 `[BUBBLE_WARN]` 出现但 `fullText` 本身正常，则说明还有第四条更深的成因（例如字体缺字导致的「有码位但不出墨」），届时按日志里的 `fullText` 码位逐字核对字体覆盖。
