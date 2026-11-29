/**
 * 动作片段注册面板（V2-P2-11K）：把「外部平台产物 → 注册 → 桌宠真的会播」搬进软件。
 *
 * ── 为什么要有这一屏 ──
 * V2-P2-11H（处理段）/ 11I（提示词导出）/ 11J（注册与回滚）都只到模块与 CLI，
 * 用户要手动拼路径、改 JSON 才用得上。这屏把三段接成一条**软件内可走通**的路径：
 *   选素材文件 → 选动作（114 项清单） → 选归属（语义槽位 / 氛围池） → 注册 → 桌宠就会播。
 *
 * ── 诚实边界（界面上必须写出来，不能只写在文档里）──
 * ① 素材一律按**非商用**登记：商用 / 直播 / 再分发三开关默认关闭，界面**不提供**放开入口
 *    （放开需要权利人授权 + 商标审查，是人工决策，不是 UI 一点就放的事）；
 * ② 114 项动作清单当前是 `DRAFT_AWAITING_OWNER_RATIFICATION`（**未冻结**），界面如实挂状态徽标；
 * ③ 内置角色的清单**随包只读**（同名随包/内置清单优先于 userData 版本）→ 禁止往内置角色注册，
 *    必须先在「创作中心」克隆或创建**自定义角色**，否则注册了也不会被播；
 * ④ 「回滚」只回滚**单个片段**的资产版本，角色级批量回滚未做。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Copy, FileVideo2, History, Play, RotateCcw, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { PetActionState } from '@workbench/shared-protocol';
import type {
  PetActionCatalogItem,
  PetActionCatalogResponse,
  PetCharacterForkResponse,
  PetActionClipListResponse,
  PetActionClipView,
} from '../../../main/pet-action-host';

const PLACEMENT_LABEL: Record<'slot' | 'ambient', string> = {
  slot: '语义槽位',
  ambient: '氛围池',
};

export function ActionClipPanel(props: {
  characterId: string;
  characterName: string;
  /** 内置角色的清单随包只读 → 禁止注册 */
  builtin: boolean;
  /** 114 项动作清单目录（由页签统一拉取，两个面板共用一份） */
  catalog: PetActionCatalogResponse | null;
  /** 语义槽位全集（取自契约） */
  slots: string[];
  /** 已注册片段变化时由父级触发刷新 */
  reloadToken?: number;
}): React.JSX.Element {
  const { characterId, characterName, builtin, catalog, slots, reloadToken } = props;
  const [clips, setClips] = useState<PetActionClipView[]>([]);
  const [search, setSearch] = useState('');
  const [actionId, setActionId] = useState('');
  const [placement, setPlacement] = useState<'slot' | 'ambient'>('slot');
  const [actionState, setActionState] = useState<PetActionState>('idle');
  const [category, setCategory] = useState('');
  const [weight, setWeight] = useState('1');
  const [path, setPath] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // V2-P2-11T：内置角色 → 可写副本（内置清单只读，注册前必须先 fork 一份）
  const [forkId, setForkId] = useState('blue-whale-maid-copy');
  const [forkResult, setForkResult] = useState<PetCharacterForkResponse | null>(null);

  const reloadClips = useCallback(async (): Promise<void> => {
    if (characterId === '') return;
    const res = await window.directorBridge.petActionClips(characterId) as PetActionClipListResponse;
    if (!res.ok) {
      setError(res.error ?? '读取片段清单失败');
      return;
    }
    setError(null);
    setClips(res.clips);
  }, [characterId]);

  /**
   * V2-P2-11T：把当前内置角色 fork 成 userData 下的可写副本。
   * 内置清单随包只读 → 往内置角色注册的动作不会被播；副本清单可写，才能在这里注册新动作。
   */
  const runFork = useCallback(async (): Promise<void> => {
    setBusy(true);
    setForkResult(null);
    try {
      const res = await window.directorBridge.petCharacterFork({
        builtinId: characterId,
        newId: forkId.trim(),
        promoteAmbientToAction: true,
      });
      setForkResult(res);
      if (res.ok) {
        // 角色注册表变了 → 让上层重新拉角色列表（副本才会出现在角色条上）
        window.dispatchEvent(new Event('pet:characters-changed'));
        toast.success(`已克隆为可写副本：${res.characterId}`);
      } else {
        toast.error(res.error ?? '克隆失败');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setForkResult({
        ok: false,
        error: message,
        characterId: '',
        manifestPath: '',
        actionCount: 0,
        clipCount: 0,
        promotedAmbientCount: 0,
        assetsShared: true,
      });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }, [characterId, forkId]);

  useEffect(() => {
    void reloadClips();
  }, [reloadClips, reloadToken]);

  const filtered = useMemo<PetActionCatalogItem[]>(() => {
    const items = catalog?.items ?? [];
    const key = search.trim();
    if (key === '') return items;
    return items.filter((item) =>
      item.actionId.includes(key) || item.displayName.includes(key) || (item.category ?? '').includes(key));
  }, [catalog, search]);

  const pickAction = (id: string): void => {
    setActionId(id);
    const item = (catalog?.items ?? []).find((entry) => entry.actionId === id);
    if (item === undefined) return;
    setPlacement(item.placement);
    if (item.actionState !== undefined) setActionState(item.actionState as PetActionState);
    if (item.category !== undefined) setCategory(item.category);
    if (item.weight !== undefined) setWeight(String(item.weight));
  };

  const submit = async (): Promise<void> => {
    if (busy) return;
    if (actionId.trim() === '') {
      setError('请先选择动作');
      return;
    }
    if (path.trim() === '') {
      setError('请先选择处理好的 WebM 素材文件');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await window.directorBridge.petActionClipImport({
        characterId,
        actionId: actionId.trim(),
        placement,
        ...(placement === 'slot' ? { actionState } : {}),
        sourceFilePath: path.trim(),
        ...(placement === 'ambient' && category.trim() !== '' ? { category: category.trim() } : {}),
        weight: Number(weight),
      });
      if (!res.ok) {
        setError(res.error ?? '注册失败');
        toast.error(res.error ?? '注册失败');
        return;
      }
      toast.success(`已注册「${actionId.trim()}」${res.versionId === undefined || res.versionId === '' ? '' : `（${res.versionId}）`}`);
      setPath('');
      await reloadClips();
    } catch (reason: unknown) {
      const message = reason instanceof Error ? reason.message : String(reason);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const rollback = async (clipId: string): Promise<void> => {
    const res = await window.directorBridge.petActionClipRollback({ characterId, clipId });
    if (!res.ok) {
      toast.error(res.error ?? '回滚失败');
      return;
    }
    toast.success(`「${clipId}」已回滚到 ${res.versionId ?? '上一版'}`);
    await reloadClips();
  };

  /**
   * V2-P2-11U：预览某一条片段。
   *
   * ★ 走**精确**通道（`pet:preview-clip`）而不是既有的 `petsPreview`（全窗广播）：
   *   预览必须只让**这个角色**的桌宠播，而且播的是**Owner 点的那一条**——
   *   槽位内多片段时按权重随机挑会「点 A 播 B」，那等于预览无效。
   */
  const previewClip = async (clipId: string): Promise<void> => {
    const res = await window.directorBridge.petPreviewClip({ characterId, clipId });
    if (!res.ok) {
      toast.error(res.error ?? '预览失败');
      return;
    }
    toast.success(`已请求播放「${clipId}」`);
  };

  const unregister = async (clipId: string): Promise<void> => {
    const res = await window.directorBridge.petActionClipUnregister({ characterId, clipId });
    if (!res.ok) {
      toast.error(res.error ?? '注销失败');
      return;
    }
    toast.success(`「${clipId}」已从清单移除（磁盘素材保留）`);
    await reloadClips();
  };

  const pickFile = async (): Promise<void> => {
    const res = await window.directorBridge.petActionPickVideo();
    if (!res.ok || res.path === undefined) return;
    setPath(res.path);
  };

  const slotClips = clips.filter((clip) => clip.placement === 'slot');
  const ambientClips = clips.filter((clip) => clip.placement === 'ambient');
  const draftLabel = catalog?.status === 'DRAFT_AWAITING_OWNER_RATIFICATION'
    ? '清单未冻结 · 待 Owner 逐项确认'
    : (catalog?.status ?? '');

  return (
    <div data-action-clip-panel className="grid gap-4 lg:grid-cols-[minmax(320px,380px)_1fr]">
      <section
        className="rounded-2xl p-4"
        style={{ border: '1px solid var(--stroke)', background: 'var(--surface)' }}
      >
        <header className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">注册动作片段</h2>
          <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>
            当前角色：{characterName}（{characterId}）
          </span>
          {draftLabel !== '' && (
            <span
              data-action-list-status
              className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
              style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-2)' }}
              title={catalog?.statusNote ?? ''}
            >
              {draftLabel}
            </span>
          )}
        </header>

        {builtin && (
          <p
            data-action-clip-builtin-hint
            className="mb-3 rounded-xl px-3 py-2 text-[11.5px]"
            style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-2)' }}
          >
            <AlertTriangle size={12} className="mr-1 inline" />
            内置角色的清单<strong>随包只读</strong>（同名随包清单优先于本机版本）→ 这里注册了也不会被播。
            请先在「创作中心」克隆或创建自定义角色，再回到本页注册。
          </p>
        )}

        {builtin && (
          <div
            data-action-clip-fork
            className="mb-3 rounded-xl px-3 py-2 text-[11.5px]"
            style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-2)' }}
          >
            <div className="mb-1 flex flex-wrap items-center gap-1">
              <Copy size={12} className="inline" />
              <strong>克隆为可写副本</strong>
              <span className="opacity-70">（内置清单只读 → 副本清单可写，才能在这里注册新动作）</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                data-action-clip-fork-id
                value={forkId}
                onChange={(event) => setForkId(event.target.value)}
                placeholder="副本角色 id（例：blue-whale-maid-copy）"
                className="min-w-[220px] flex-1 rounded-lg px-2 py-1.5"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--stroke-2)', color: 'var(--text-1)' }}
              />
              <button
                data-action-clip-fork-submit
                className="btn-pill"
                disabled={busy || forkId.trim() === ''}
                onClick={() => void runFork()}
              >
                {busy ? '克隆中…' : '克隆为可写副本'}
              </button>
            </div>
            <p className="mt-1 opacity-80">
              素材<strong>零复制</strong>：副本清单仍指向随包 assets（渲染层改写成 <code>./assets/…</code>），
              114 份 WebM 一个字节都不复制；代价是副本<strong>不是素材快照</strong>，随包素材升级后副本会跟着变。
            </p>
            {forkResult !== null && (
              <p data-action-clip-fork-result className="mt-1">
                {forkResult.ok ? (
                  <>
                    已克隆 <strong>{forkResult.characterId}</strong>：{forkResult.actionCount} 个动作槽位 / {forkResult.clipCount} 个片段
                    {forkResult.promotedAmbientCount > 0 && (
                      <>（其中 {forkResult.promotedAmbientCount} 个氛围片段已提升为正式动作位 <code>ambient_pool</code>）</>
                    )}
                    。请在角色列表切换到该副本，再回到本页注册新动作。
                  </>
                ) : (
                  <>克隆失败：{forkResult.error}</>
                )}
              </p>
            )}
          </div>
        )}

        <label className="mb-2 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
          搜索动作（{catalog?.items.length ?? 0} 项）
          <input
            data-action-clip-search
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="动作名 / 类别"
            className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
            style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
          />
        </label>

        <label className="mb-2 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
          动作
          <select
            data-action-clip-select
            value={actionId}
            onChange={(event) => pickAction(event.target.value)}
            className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
            style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
          >
            <option value="">— 选择动作 —</option>
            {filtered.map((item) => (
              <option key={item.actionId} value={item.actionId}>
                {item.displayName}（{item.actionId}·{PLACEMENT_LABEL[item.placement]}）
              </option>
            ))}
          </select>
        </label>

        <div className="mb-2 grid grid-cols-2 gap-2">
          <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            归属
            <select
              data-action-clip-placement
              value={placement}
              onChange={(event) => setPlacement(event.target.value === 'ambient' ? 'ambient' : 'slot')}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            >
              <option value="slot">语义槽位</option>
              <option value="ambient">氛围池</option>
            </select>
          </label>
          <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            语义槽位
            <select
              data-action-clip-slot
              value={actionState}
              disabled={placement !== 'slot'}
              onChange={(event) => setActionState(event.target.value as PetActionState)}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none disabled:opacity-50"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            >
              {slots.map((slot) => (
                <option key={slot} value={slot}>{slot}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mb-2 grid grid-cols-2 gap-2">
          <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            类别（氛围池）
            <input
              data-action-clip-category
              value={category}
              disabled={placement !== 'ambient'}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none disabled:opacity-50"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            />
          </label>
          <label className="block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
            权重（槽位 0~1 / 氛围 0~100）
            <input
              data-action-clip-weight
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            />
          </label>
        </div>

        <label className="mb-3 block text-[11.5px]" style={{ color: 'var(--text-2)' }}>
          素材文件（V2-P2-11H 处理段产出的 640×360 VP9 WebM）
          <div className="mt-1 flex gap-2">
            <input
              data-action-clip-path
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder="绝对路径"
              className="min-w-0 flex-1 rounded-xl px-3 py-1.5 text-[12px] outline-none"
              style={{ border: '1px solid var(--stroke-2)', background: 'var(--bg-elev)', color: 'var(--text-1)' }}
            />
            <button
              type="button"
              data-action-clip-pick
              className="btn-pill ghost"
              onClick={() => { void pickFile(); }}
            >
              <FileVideo2 size={12} />选择…
            </button>
          </div>
        </label>

        {error !== null && (
          <p data-action-clip-error className="mb-2 text-[11.5px]" style={{ color: 'var(--red)' }}>
            {error}
          </p>
        )}

        <button
          type="button"
          data-action-clip-submit
          className="btn-pill primary"
          disabled={busy || builtin}
          onClick={() => { void submit(); }}
        >
          <Upload size={12} />{busy ? '注册中…' : '注册为动作'}
        </button>

        <p className="mt-3 text-[11px] leading-relaxed" style={{ color: 'var(--text-3)' }}>
          权利口径：素材按<strong>非商用</strong>登记，商用 / 直播 / 再分发三开关默认关闭，界面不提供放开入口
          （需权利人授权 + 商标审查）。注册后片段默认<strong>禁镜像</strong>（异色瞳角色的身份锁要求）。
        </p>
      </section>

      <section
        className="rounded-2xl p-4"
        style={{ border: '1px solid var(--stroke)', background: 'var(--surface)' }}
      >
        <header className="mb-3 flex items-center gap-2">
          <h2 className="text-sm font-semibold">已注册片段</h2>
          <span className="text-[11px]" style={{ color: 'var(--text-3)' }}>
            {clips.length} 条 · 语义槽位 {slotClips.length} / 氛围池 {ambientClips.length}
          </span>
        </header>

        {clips.length === 0 ? (
          <p className="text-[11.5px]" style={{ color: 'var(--text-3)' }}>
            该角色还没有注册任何动作片段 —— 注册后桌宠舞台就会播它。
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {([
              { title: '语义槽位', items: slotClips },
              { title: '氛围池', items: ambientClips },
            ]).map((group) => (
              <div key={group.title}>
                <h3 className="mb-1.5 text-[11.5px] font-semibold" style={{ color: 'var(--text-2)' }}>
                  {group.title}（{group.items.length}）
                </h3>
                {group.items.length === 0 ? (
                  <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>（空）</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {group.items.map((clip) => (
                      <li
                        key={`${clip.placement}:${clip.clipId}`}
                        data-action-clip-item={clip.clipId}
                        className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-[11.5px]"
                        style={{ border: '1px solid var(--stroke-2)', background: 'var(--inset)' }}
                      >
                        <span className="font-semibold" style={{ color: 'var(--text-1)' }}>{clip.clipId}</span>
                        {clip.actionState !== undefined && (
                          <span className="rounded-full px-2 py-0.5 text-[10.5px]" style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}>
                            {clip.actionState}
                          </span>
                        )}
                        {clip.kind !== undefined && (
                          <span className="rounded-full px-2 py-0.5 text-[10.5px]" style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}>
                            {clip.kind}
                          </span>
                        )}
                        {clip.category !== undefined && (
                          <span className="rounded-full px-2 py-0.5 text-[10.5px]" style={{ border: '1px solid var(--stroke-2)', color: 'var(--text-3)' }}>
                            {clip.category}
                          </span>
                        )}
                        <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>权重 {clip.weight}</span>
                        <span data-action-clip-versions className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>
                          <History size={11} className="mr-1 inline" />
                          {clip.versionCount} 版{clip.activeVersionId === undefined ? '' : ` · 当前 ${clip.activeVersionId}`}
                        </span>
                        <span className="ml-auto flex items-center gap-1.5">
                          <button
                            type="button"
                            data-action-clip-preview={clip.clipId}
                            className="btn-pill ghost"
                            title="让该角色的桌宠播这一条（播完约 6 秒回待机）"
                            onClick={() => { void previewClip(clip.clipId); }}
                          >
                            <Play size={11} />预览
                          </button>
                          <button
                            type="button"
                            data-action-clip-rollback={clip.clipId}
                            className="btn-pill ghost"
                            disabled={clip.versionCount < 2}
                            title={clip.versionCount < 2 ? '没有历史版本可回滚' : '回滚到上一版'}
                            onClick={() => { void rollback(clip.clipId); }}
                          >
                            <RotateCcw size={11} />回滚
                          </button>
                          <button
                            type="button"
                            data-action-clip-unregister={clip.clipId}
                            className="btn-pill ghost"
                            title="从清单移除（磁盘素材保留）"
                            onClick={() => { void unregister(clip.clipId); }}
                          >
                            <Trash2 size={11} />注销
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
