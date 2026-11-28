/**
 * 【临时穷举 spec】空气泡（外壳可见、正文零墨）状态序列 fuzz。
 *
 * 为什么不用 jsdom：仓库未安装 jsdom，且 jsdom 无排版，所有 clientHeight/scrollHeight 恒为 0，
 * mountBubbleWidgets 会 100% 走 `blocked` 分支直接收壳，永远复现不出真机状态。
 * 这里用一个可注入的 DOM + 排版仿真 stub（真实 Chromium 行为的确定性近似），
 * 才能把 fontScale / stage 尺寸 / 分页阈值这些状态推到临界点上。
 *
 * 标识：本 spec 是 [SIMULATION]，不代表真机实测。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountBubbleWidgets } from './bubbles';
import type { BubbleKind } from './bubble-types';
import type { StageBox } from './bubble-layout';

const NO_INK = /[\p{Cf}\p{M}\u2800\u115f\u1160\u3164\uffa0\u180e\s]/gu;
const inkLeft = (s: string): string => s.replace(NO_INK, '');

/* ------------------------------------------------------------------ *
 * 1. 极简 DOM stub（只为 mountBubbleWidgets 服务）
 * ------------------------------------------------------------------ */

type FakeStyle = Record<string, unknown> & {
  cssText: string;
  setProperty(k: string, v: string): void;
};

function makeStyle(): FakeStyle {
  const map: Record<string, string> = {};
  const target: Record<string, unknown> = {
    setProperty(k: string, v: string) {
      map[k] = String(v);
    },
    getPropertyValue(k: string) {
      return map[k] ?? '';
    },
  };
  Object.defineProperty(target, 'cssText', {
    get: () => Object.entries(map).map(([k, v]) => `${k}:${v}`).join(';'),
    set: (v: unknown) => {
      for (const k of Object.keys(map)) delete map[k];
      for (const decl of String(v).split(';')) {
        const i = decl.indexOf(':');
        if (i > 0) map[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
      }
    },
    enumerable: true,
  });
  return new Proxy(target, {
    get(t, p: string) {
      if (p in t) return t[p];
      return map[p] ?? '';
    },
    set(t, p: string, v) {
      if (p === 'cssText') {
        (t.cssText as unknown) = v;
        return true;
      }
      map[p] = String(v);
      return true;
    },
    has: () => true,
  }) as unknown as FakeStyle;
}

const FONT_SCALE = { value: 1 };
/**
 * body 高度压缩系数（1 = 与文本等高）。
 * 真机 2026-11-28 冬13 采到 body=18px / linePx=18.46px（0.975），导致 availableH=0 的空气泡。
 */
const BODY_SQUEEZE = { value: 1 };

function graphemeWidth(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0;
  const wide =
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x3fffd);
  return wide ? 1 : 0.55;
}

function wrapText(text: string, availW: number, em: number): { lines: number; maxW: number } {
  if (text === '') return { lines: 0, maxW: 0 };
  const glyphs = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (e) => e.segment);
  if (availW <= 0) return { lines: glyphs.length, maxW: glyphs.reduce((m, g) => Math.max(m, graphemeWidth(g) * em), 0) };
  let lines = 1;
  let x = 0;
  let maxW = 0;
  for (const g of glyphs) {
    const w = graphemeWidth(g) * em;
    if (g === '\n') {
      lines += 1;
      x = 0;
      continue;
    }
    if (x + w > availW && x > 0) {
      maxW = Math.max(maxW, x);
      lines += 1;
      x = w;
    } else {
      x += w;
    }
  }
  maxW = Math.max(maxW, x);
  return { lines, maxW };
}

function px(value: unknown): number {
  const m = /-?[\d.]+/.exec(String(value ?? ''));
  return m === null ? 0 : Number.parseFloat(m[0]);
}

class FakeElement {
  tagName: string;
  className = '';
  dataset: Record<string, string> = {};
  style = makeStyle();
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  private own = '';
  private useOwnText = false;
  private html = '';

  constructor(tagName: string) {
    this.tagName = tagName;
  }

  get classList() {
    return {
      add: (c: string) => {
        this.className = `${this.className} ${c}`.trim();
      },
      remove: (c: string) => {
        this.className = this.className.split(/\s+/).filter((x) => x !== c).join(' ');
      },
    };
  }

  get textContent(): string {
    if (this.useOwnText) return this.own;
    return this.children.map((c) => c.textContent).join('');
  }

  set textContent(v: string) {
    this.own = String(v);
    this.useOwnText = true;
    this.children = [];
    measureCache.delete(this);
  }

  get innerHTML(): string {
    return this.html;
  }

  set innerHTML(v: string) {
    this.html = String(v);
    if (this.html === '') {
      this.children = [];
      this.useOwnText = false;
      this.own = '';
    }
  }

  appendChild(child: FakeElement): FakeElement {
    child.parentElement = this;
    this.children.push(child);
    measureCache.delete(this);
    return child;
  }

  append(...kids: FakeElement[]): void {
    for (const k of kids) this.appendChild(k);
  }

  replaceChildren(...kids: FakeElement[]): void {
    this.children = [];
    for (const k of kids) this.appendChild(k);
  }

  setAttribute(_k: string, _v: string): void {
    /* 纯装饰属性，仿真不需要 */
  }

  private closestRoot(): FakeElement | null {
    let cur: FakeElement | null = this;
    while (cur !== null) {
      if (cur.className.split(/\s+/).includes('pet-bubble')) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  private sibling(className: string): FakeElement | null {
    if (this.parentElement === null) return null;
    return this.parentElement.children.find((c) => c.className.split(/\s+/).includes(className)) ?? null;
  }

  private get metrics(): { clientW: number; clientH: number; scrollW: number; scrollH: number } {
    const cached = measureCache.get(this);
    if (cached !== undefined) return cached;
    const root = this.closestRoot();
    let out = { clientW: 0, clientH: 0, scrollW: 0, scrollH: 0 };
    if (root !== null && this.className.includes('pet-bubble__text')) {
      const rootW = px(root.style.width);
      const [padY, padX] = String(root.style.padding).split(/\s+/).map(px);
      const icon = this.sibling('pet-bubble__icon');
      const iconW = icon !== null && icon.style.display !== 'none' ? 14 : 0;
      const availW = Math.max(0, rootW - (padX ?? 0) * 2 - iconW - (iconW > 0 ? 6 : 0));
      const fontPx = px(root.style.fontSize) || 13;
      const lineHeight = px(root.style.lineHeight) || 1.4;
      const em = fontPx * FONT_SCALE.value;
      const linePx = em * lineHeight;
      const wrap = wrapText(this.textContent, availW, em);
      const explicitH = this.style.height === '' ? null : px(this.style.height);
      const clientH = explicitH ?? wrap.lines * linePx;
      out = {
        clientW: availW,
        clientH,
        scrollW: wrap.maxW,
        scrollH: wrap.lines * linePx,
      };
      void padY;
    } else if (root !== null && this.className.includes('pet-bubble__body')) {
      const text = this.children.find((c) => c.className.includes('pet-bubble__text'));
      const maxH = this.style.maxHeight === '' ? Number.POSITIVE_INFINITY : px(this.style.maxHeight);
      // 真机 2026-11-28 冬13 现场：body 实测 18px、行高 18.46px（差 0.46px）；
      // 而此时 text 的 style.height 还没被写好，所以 body 高度必须由**自然行高**推出，
      // 不能读 text 的显式 height（那会自证）。
      const natural = text === undefined
        ? { clientH: 0 }
        : ((() => {
            const rootW = px(root.style.width);
            const [padY, padX] = String(root.style.padding).split(/\s+/).map(px);
            void padY;
            const icon = text.sibling('pet-bubble__icon');
            const iconW = icon !== null && icon.style.display !== 'none' ? 14 : 0;
            const availW = Math.max(0, rootW - (padX ?? 0) * 2 - iconW - (iconW > 0 ? 6 : 0));
            const fontPx = px(root.style.fontSize) || 13;
            const lineHeight = px(root.style.lineHeight) || 1.4;
            const wrap = wrapText(text.textContent, availW, fontPx * FONT_SCALE.value);
            return { clientH: wrap.lines * fontPx * FONT_SCALE.value * lineHeight };
          })());
      const h = Math.min(natural.clientH * BODY_SQUEEZE.value, maxH);
      out = { clientW: 0, clientH: h, scrollW: 0, scrollH: natural.clientH };
    } else if (root !== null && root === this) {
      const rootW = px(this.style.width);
      const [padY, padX] = String(this.style.padding).split(/\s+/).map(px);
      const body = this.children.find((c) => c.className.includes('pet-bubble__body'));
      const bodyH = body?.metrics.clientH ?? 0;
      const maxH = this.style.maxHeight === '' ? Number.POSITIVE_INFINITY : px(this.style.maxHeight);
      const contentH = (padY ?? 0) * 2 + Math.max(12, bodyH);
      out = {
        clientW: rootW,
        clientH: Math.min(contentH, maxH),
        scrollW: rootW,
        scrollH: contentH,
      };
      void padX;
    }
    measureCache.set(this, out);
    return out;
  }

  get clientWidth(): number {
    return this.metrics.clientW;
  }
  get clientHeight(): number {
    return this.metrics.clientH;
  }
  get scrollWidth(): number {
    return this.metrics.scrollW;
  }
  get scrollHeight(): number {
    return this.metrics.scrollH;
  }
  get offsetWidth(): number {
    return this.metrics.clientW;
  }
  get offsetHeight(): number {
    return this.metrics.clientH;
  }
}

const measureCache = new WeakMap<FakeElement, { clientW: number; clientH: number; scrollW: number; scrollH: number }>();
const allRoots: FakeElement[] = [];
const allElements: FakeElement[] = [];
let fontReadyResolve: (() => void) | null = null;
let fontLoadingDone: (() => void) | null = null;

function installDom(): { stage: FakeElement; warns: string[] } {
  allRoots.length = 0;
  allElements.length = 0;
  fontReadyResolve = null;
  fontLoadingDone = null;
  const warns: string[] = [];
  const head = new FakeElement('head');
  const byId = new Map<string, FakeElement>();

  const makeElement = (tag: string): FakeElement => {
    const el = new FakeElement(tag);
    allElements.push(el);
    if (tag === 'style') {
      let styleId = '';
      Object.defineProperty(el, 'id', {
        get: () => styleId,
        set: (v: string) => {
          styleId = v;
          byId.set(styleId, el);
        },
      });
    }
    return el;
  };

  const doc = {
    head,
    getElementById(id: string) {
      return byId.get(id) ?? null;
    },
    createElement: makeElement,
    createElementNS(_ns: string, tag: string) {
      return makeElement(tag);
    },
    fonts: {
      ready: new Promise<void>((resolve) => {
        fontReadyResolve = resolve;
      }),
      addEventListener(type: string, cb: () => void) {
        if (type === 'loadingdone') fontLoadingDone = cb;
      },
    },
  };

  const stage = new FakeElement('div');
  stage.className = 'pet-stage';
  (globalThis as Record<string, unknown>).document = doc;
  (globalThis as Record<string, unknown>).window = {
    matchMedia: () => ({ matches: false }),
  };
  console.warn = (...args: unknown[]) => {
    warns.push(args.map((a) => String(a)).join(' '));
  };

  const origStageAppend = stage.appendChild.bind(stage);
  stage.appendChild = (child: FakeElement) => {
    const out = origStageAppend(child);
    if (child.className.split(/\s+/).includes('pet-bubble')) allRoots.push(child);
    return out;
  };
  return { stage, warns };
}

function uninstallDom(): void {
  delete (globalThis as Record<string, unknown>).document;
  delete (globalThis as Record<string, unknown>).window;
}

/* ------------------------------------------------------------------ *
 * 2. 不变量检查
 * ------------------------------------------------------------------ */

interface Violation {
  opIndex: number;
  op: string;
  kind: string;
  display: string;
  text: string;
  fullText: string;
  page: string | undefined;
  pageText: string | undefined;
  readingBlocked: string | undefined;
  rect: { w: number; h: number };
  seq: string[];
}

function snapshotViolations(seq: string[], opIndex: number, op: string): Violation[] {
  const out: Violation[] = [];
  for (const root of allRoots) {
    const display = String(root.style.display ?? '');
    if (display === 'none') continue;
    const text = root.children.find((c) => c.className.includes('pet-bubble__body'))
      ?.children.find((c) => c.className.includes('pet-bubble__text'));
    if (text === undefined) continue;
    if (inkLeft(text.textContent) === '') {
      out.push({
        opIndex,
        op,
        kind: root.dataset.bubbleKind ?? '?',
        display,
        text: text.textContent,
        fullText: root.dataset.fullText ?? '',
        page: root.dataset.page,
        pageText: root.dataset.pageText,
        readingBlocked: root.dataset.readingBlocked,
        rect: { w: px(root.style.width), h: px(root.style.height) },
        seq: [...seq],
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * 3. 状态序列 fuzz
 * ------------------------------------------------------------------ */

const STAGES: StageBox[] = [
  { width: 400, height: 260 },
  { width: 300, height: 180 },
  { width: 299, height: 179 },
  { width: 240, height: 180 },
  { width: 400, height: 100 },
  { width: 560, height: 364 },
  { width: 320, height: 64 },
];

const TEXTS = [
  '哼～你终于戳我了！',
  '哼哼',
  '❤️',
  '好\u2800\u2800\u2800好',
  '\u3164',
  '戳我干嘛啦…',
  '本鱼才没有偷懒，鱼片你再乱叫今晚不给你浇菜了！',
  'a',
  '😳',
];

type Op =
  | { t: 'show'; kind: BubbleKind; text: string; mood?: string; instant?: boolean; voiceManaged?: boolean }
  | { t: 'tick'; ms: number }
  | { t: 'stage'; box: StageBox }
  | { t: 'ctx'; fontScale: number; xRatio?: number }
  | { t: 'hide'; kind: BubbleKind }
  | { t: 'hideAll' }
  | { t: 'fonts' }
  | { t: 'font'; id: 'rounded' };

function describeOp(op: Op): string {
  switch (op.t) {
    case 'show':
      return `show(${op.kind}, ${JSON.stringify(op.text)}, ${op.mood ?? '-'}${op.instant === true ? ',instant' : ''})`;
    case 'tick':
      return `tick(${op.ms})`;
    case 'stage':
      return `stage(${op.box.width}x${op.box.height})`;
    case 'ctx':
      return `ctx(fontScale=${op.fontScale},x=${op.xRatio ?? '-'})`;
    case 'hide':
      return `hide(${op.kind})`;
    case 'hideAll':
      return 'hideAll()';
    case 'fonts':
      return 'fonts.ready';
    case 'font':
      return `setFont(${op.id})`;
  }
}

async function runSequence(ops: Op[], squeeze = 1, beforeTeardown?: () => void): Promise<Violation[]> {
  const { stage } = installDom();
  vi.useFakeTimers();
  FONT_SCALE.value = 1;
  BODY_SQUEEZE.value = squeeze;
  const widgets = mountBubbleWidgets(stage as unknown as HTMLElement, { width: 400, height: 260 });
  const seq: string[] = [];
  const found: Violation[] = [];
  const check = (i: number, label: string): void => {
    const v = snapshotViolations([...seq], i, label);
    if (v.length > 0) found.push(...v);
  };
  check(-1, 'mount');
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i]!;
    const label = describeOp(op);
    switch (op.t) {
      case 'show':
        widgets.show(op.kind, op.text, {
          ...(op.mood !== undefined ? { mood: op.mood as never } : {}),
          ...(op.instant === true ? { instant: true } : {}),
          ...(op.voiceManaged === true ? { voiceManaged: true } : {}),
        });
        break;
      case 'tick': {
        // 打字机 interval 是 32ms：按 16ms 子步推进，逐帧检查（避免只在 op 边界抽样漏掉中间空帧）
        let left = op.ms;
        while (left > 0) {
          const step = Math.min(16, left);
          vi.advanceTimersByTime(step);
          left -= step;
          seq.push(`\u21b3+${step}ms`);
          check(i, `${label} +${step}ms`);
        }
        break;
      }
      case 'stage':
        widgets.setStageBox(op.box);
        break;
      case 'ctx':
        FONT_SCALE.value = op.fontScale;
        widgets.setContext({
          fontScale: op.fontScale,
          ...(op.xRatio !== undefined ? { anchor: { xRatio: op.xRatio } } : {}),
        });
        break;
      case 'hide':
        widgets.hide(op.kind);
        break;
      case 'hideAll':
        widgets.hideAll();
        break;
      case 'fonts':
        fontReadyResolve?.();
        fontLoadingDone?.();
        break;
      case 'font':
        widgets.setFont(op.id);
        break;
    }
    seq.push(label);
    // fonts/font 之后让 document.fonts.ready 的微任务回调真正落地（refreshFonts 会重排版）
    await Promise.resolve();
    await Promise.resolve();
    check(i, label);
  }
  beforeTeardown?.();
  widgets.hideAll();
  vi.clearAllTimers();
  vi.useRealTimers();
  uninstallDom();
  return found;
}

function describeViolation(v: Violation): string {
  return [
    `kind=${v.kind} display=${v.display} text=${JSON.stringify(v.text)}`,
    `fullText=${JSON.stringify(v.fullText)} page=${v.page} pageText=${JSON.stringify(v.pageText)} blocked=${v.readingBlocked} rect=${v.rect.w}x${v.rect.h}`,
    `seq: ${v.seq.join(' -> ')}`,
  ].join('\n    ');
}

describe('空气泡 fuzz（外壳可见 / 正文零墨）[SIMULATION]', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('确定性组合：poke 撒娇 reaction 路径的状态序列不得出现空气泡', async () => {
    const violations: Violation[] = [];
    // A. 单次 show + 逐帧推进（pokeLine 到达即 show('reaction', line, {mood:'coquettish'})）
    for (const text of TEXTS) {
      for (const stage of STAGES) {
        violations.push(
          ...(await runSequence([
            { t: 'stage', box: stage },
            { t: 'show', kind: 'reaction', text, mood: 'coquettish' },
            { t: 'tick', ms: 32 },
            { t: 'tick', ms: 32 },
            { t: 'tick', ms: 2_000 },
          ])),
        );
      }
    }
    expect(violations.map(describeViolation).slice(0, 12), `${violations.length} 处空气泡`).toEqual([]);
  });

  it('B. 打字机推进中改 stage / fontScale / 字体加载刷新', async () => {
    const violations: Violation[] = [];
    for (const text of TEXTS) {
      for (const stage of STAGES) {
        for (const scale of [0.6, 1, 1.8]) {
          violations.push(
            ...(await runSequence([
              { t: 'show', kind: 'reaction', text, mood: 'coquettish' },
              { t: 'tick', ms: 64 },
              { t: 'stage', box: stage },
              { t: 'ctx', fontScale: scale },
              { t: 'tick', ms: 96 },
              { t: 'fonts' },
              { t: 'tick', ms: 1_900 },
              { t: 'stage', box: { width: 400, height: 260 } },
            ])),
          );
        }
      }
    }
    expect(violations.map(describeViolation).slice(0, 12), `${violations.length} 处空气泡`).toEqual([]);
  });

  it('C. 重复 show 同/不同文本 + hide + 分页推进', async () => {
    const violations: Violation[] = [];
    const long = '本鱼才没有偷懒，鱼片你再乱叫今晚不给你浇菜了！'.repeat(3);
    const combos: Op[][] = [
      [
        { t: 'show', kind: 'reaction', text: long, mood: 'coquettish' },
        { t: 'tick', ms: 2_500 },
        { t: 'show', kind: 'reaction', text: '哼哼', mood: 'coquettish' },
        { t: 'tick', ms: 2_500 },
      ],
      [
        { t: 'show', kind: 'dialog', text: long },
        { t: 'tick', ms: 500 },
        { t: 'hide', kind: 'dialog' },
        { t: 'tick', ms: 4_000 },
        { t: 'show', kind: 'dialog', text: '短句' },
      ],
      [
        { t: 'show', kind: 'reaction', text: '好\u2800\u2800\u2800好', mood: 'coquettish' },
        { t: 'stage', box: { width: 320, height: 64 } },
        { t: 'tick', ms: 200 },
        { t: 'stage', box: { width: 560, height: 364 } },
        { t: 'tick', ms: 2_200 },
      ],
      [
        { t: 'show', kind: 'reaction', text: '戳我干嘛啦…', mood: 'coquettish' },
        { t: 'show', kind: 'dialog', text: long },
        { t: 'tick', ms: 300 },
        { t: 'hideAll' },
        { t: 'show', kind: 'reaction', text: '\u3164', mood: 'coquettish' },
      ],
      [
        { t: 'show', kind: 'reaction', text: '❤️', mood: 'coquettish' },
        { t: 'fonts' },
        { t: 'font', id: 'rounded' },
        { t: 'tick', ms: 3_000 },
      ],
    ];
    for (const combo of combos) violations.push(...(await runSequence(combo)));
    expect(violations.map(describeViolation).slice(0, 12), `${violations.length} 处空气泡`).toEqual([]);
  });

  it('E. body 高度被压到略小于行高（真机 18px / 18.46px）不得产生空气泡', async () => {
    // 真机 2026-11-28 冬13 14:30 现场（这条日志由 3348b50 新增，首次抓到真机现场）：
    //   [bubble] empty-shell {"kind":"reaction","reason":"blocked-no-room",
    //     "fullText":"矿洞探险顺利！","availableH":0,"linePx":18.46,
    //     "textBox":{"width":101,"height":0},"body":{"width":120,"height":18}}
    // body 实测 18px、行高 18.46px —— 只差 0.46px，floor((18+0.01)/18.46)=0 就判成
    // 「连一个字都放不下」：正文区高度被设成 0、textContent 清空，外壳却按估算尺寸
    // 照常画出 → 屏幕上就是「外壳很高、正文全白」的空气泡。文本本身完全正常。
    //
    // 反向验证过：把修复回退成 floor 版，本用例会红
    // （textStyleH='0px'、textContent=''、readingBlocked='true'）。
    const v = await runSequence([
      { t: 'stage', box: { width: 400, height: 260 } },
      { t: 'show', kind: 'reaction', text: '矿洞探险顺利！', mood: 'happy' as never, voiceManaged: true },
      { t: 'tick', ms: 400 },
    ], 0.975);
    const rb = allRoots.find((r) => r.dataset.bubbleKind === 'reaction');
    expect(rb, 'reaction 气泡应被创建').toBeDefined();
    const body = rb!.children.find((c) => c.className.includes('pet-bubble__body'));
    const text = body?.children.find((c) => c.className.includes('pet-bubble__text'));
    expect(rb!.dataset.readingBlocked, '不得被判成 blocked-no-room').not.toBe('true');
    expect(text?.style.height, '正文区必须拿到一整行高度').not.toBe('0px');
    expect(text?.textContent, '正文不得被清空').not.toBe('');
    expect(v.map(describeViolation).slice(0, 6), `${v.length} 处空气泡`).toEqual([]);
  });

  it('F. 页首是无墨字符时，气泡要能显示出来而不是被整条吞掉', async () => {
    // cleanBubbleText 只剥零宽/方向标记；Braille 空白 U+2800、Hangul 填充符
    // U+FFA0/U+115F、蒙古文元音分隔符 U+180E、纯组合记号都会留在正文里且不出墨。
    // 揭示位置若固定从第 1 个字起，页首正好是这些字符时首帧零墨，
    // 函数末尾的最终输出防线会把整条气泡收起（display:none + readingBlocked=true），
    // 主人的观感是「这条台词根本没出现」。修复后揭示位置直接推进到第一个有墨字符。
    // 反向验证过：把 revealed 改回「固定 1 个字」，本用例必红（气泡被隐藏）。
    const cases: Array<{ text: string; stage: StageBox }> = [
      { text: '\u2800\u2800好', stage: { width: 400, height: 260 } },
      { text: '\uffa0\u115f哼～', stage: { width: 400, height: 260 } },
      { text: '\u180e\u180e呀', stage: { width: 400, height: 260 } },
      { text: '\u1160\u3164戳我', stage: { width: 320, height: 180 } },
    ];
    for (const { text, stage } of cases) {
      let seen: { display: string; blocked: string | undefined; ink: number } | null = null;
      const violations = await runSequence(
        [
          { t: 'stage', box: stage },
          { t: 'show', kind: 'reaction', text, mood: 'coquettish' },
        ],
        1,
        () => {
          const root = allRoots.find((r) => r.dataset.bubbleKind === 'reaction');
          const textEl = root?.children.find((c) => c.className.includes('pet-bubble__body'))
            ?.children.find((c) => c.className.includes('pet-bubble__text'));
          seen = {
            display: String(root?.style.display ?? ''),
            blocked: root?.dataset.readingBlocked,
            ink: inkLeft(textEl?.textContent ?? '').length,
          };
        },
      );
      expect(seen, `${JSON.stringify(text)} 应创建 reaction 气泡`).not.toBeNull();
      expect(seen!.display, `${JSON.stringify(text)} 气泡不得被隐藏`).not.toBe('none');
      expect(seen!.blocked, `${JSON.stringify(text)} 不得被判 blocked`).not.toBe('true');
      expect(seen!.ink, `${JSON.stringify(text)} 正文必须出墨`).toBeGreaterThan(0);
      expect(violations.map(describeViolation).slice(0, 6), `${violations.length} 处空气泡`).toEqual([]);
    }
  });

  it('D. 随机序列 fuzz（固定种子，可复现）', async () => {
    let seed = 0x5eed;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) % 0x1_0000_0000;
      return seed / 0x1_0000_0000;
    };
    const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)] as T;
    const kinds: BubbleKind[] = ['reaction', 'dialog', 'hint', 'thought', 'legacy', 'notice'];
    const violations: Violation[] = [];
    for (let round = 0; round < 60; round += 1) {
      const ops: Op[] = [];
      for (let i = 0; i < 18; i += 1) {
        const r = rnd();
        if (r < 0.34) {
          ops.push({ t: 'show', kind: pick(kinds), text: pick(TEXTS), mood: pick(['coquettish', 'happy', 'shy'] as const) });
        } else if (r < 0.55) {
          ops.push({ t: 'tick', ms: pick([0, 32, 64, 300, 1_900, 2_500]) });
        } else if (r < 0.68) {
          ops.push({ t: 'stage', box: pick(STAGES) });
        } else if (r < 0.78) {
          ops.push({ t: 'ctx', fontScale: pick([0.5, 1, 1.6, 2.2]) });
        } else if (r < 0.86) {
          ops.push({ t: 'hide', kind: pick(kinds) });
        } else if (r < 0.92) {
          ops.push({ t: 'hideAll' });
        } else if (r < 0.97) {
          ops.push({ t: 'fonts' });
        } else {
          ops.push({ t: 'font', id: 'rounded' });
        }
      }
      violations.push(...(await runSequence(ops)));
    }
    expect(violations.map(describeViolation).slice(0, 12), `${violations.length} 处空气泡`).toEqual([]);
  });
});
