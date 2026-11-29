/**
 * 资产与许可（ECO-06）：五个随包素材的只读台账——许可范围、商用/直播/分发边界、
 * 文件数与包级哈希、按需重算的篡改检测。不做上传/替换（那些在桌宠工坊与生态页）。
 *
 * 诚实口径：目录缺失就写「目录缺失 + sync:pet-packs」；哈希不符展示登记/实际前缀，
 * 不把「未登记/未校验」渲染成「通过」。
 */
import { useCallback, useEffect, useState } from 'react';
import { Image as ImageIcon, Package, RefreshCw, ShieldCheck, ShieldAlert } from 'lucide-react';
import { PageHead } from './shell/page-head';

interface BundledPackView {
  assetId: string;
  displayName: string;
  present: boolean;
  license: string;
  allowCommercial: boolean;
  path: string;
  fileCount: number;
  bytes: number;
  sha256: string | null;
  intact: boolean;
  reason: string;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '—';
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GiB`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MiB`;
  return `${Math.round(bytes / 1024)} KiB`;
}

export function AssetsPanel(): React.JSX.Element {
  const [packs, setPacks] = useState<BundledPackView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback((): void => {
    setBusy(true);
    void window.directorBridge.v2AssetBundledReport()
      .then((report) => {
        setPacks(report.packs);
        setError(report.ok ? null : (report.error ?? '资产台账不可用'));
      })
      .catch((err: unknown) => setError(String(err)))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const intactCount = packs.filter((p) => p.intact).length;
  const nonCommercial = packs.filter((p) => !p.allowCommercial).length;

  return (
    <div className="wb-page" data-assets-page>
      <PageHead
        eyebrow="能力 · 资产"
        eyebrowIcon={ImageIcon}
        title="资产与许可"
        description={`${packs.length} 个随包素材 · 哈希一致 ${intactCount} · 非商用 ${nonCommercial} · 本页只读（替换/导入在桌宠工坊与生态页）`}
      />

      <div className="mb-3 flex items-center gap-2">
        <button className="pill" data-assets-refresh onClick={refresh} disabled={busy} title="重算包级哈希并与登记值比对">
          <RefreshCw size={11} />{busy ? '校验中…' : '重新校验'}
        </button>
        <span className="text-[10.5px]" style={{ color: 'var(--text-3)' }}>
          包级哈希 = 路径 + 内容 SHA-256 有序归并；素材文件在 <span className="mono">assets/pet-packs</span>（不入库，需 <span className="mono">pnpm sync:pet-packs</span>）
        </span>
      </div>

      {error !== null && (
        <div className="card mb-3 px-4 py-3 text-[11px]" style={{ color: 'var(--red)' }}>{error}</div>
      )}

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))' }}>
        {packs.map((pack) => {
          const blocked = !pack.present;
          const licensed = pack.allowCommercial ? { label: '可商用', cls: 'green' } : { label: '不可商用（仅开发）', cls: 'amber' };
          return (
            <section key={pack.assetId} data-asset-pack={pack.assetId} data-asset-intact={pack.intact ? 'true' : 'false'} className="card px-4 py-3.5">
              <div className="flex items-center gap-2">
                <Package size={14} />
                <span className="text-[12.5px] font-semibold">{pack.displayName}</span>
                <div className="flex-1" />
                <span className={`pill pill-${licensed.cls}`} style={{ fontSize: 9, padding: '1px 8px' }}>{licensed.label}</span>
                <span className={`pill pill-${pack.intact ? 'green' : blocked ? 'red' : 'amber'}`} style={{ fontSize: 9, padding: '1px 8px' }} title={pack.reason}>
                  {pack.intact ? <ShieldCheck size={10} /> : <ShieldAlert size={10} />}
                  {pack.intact ? '哈希一致' : blocked ? '目录缺失' : '未通过'}
                </span>
              </div>
              <div className="mono mt-1.5 text-[10px]" style={{ color: 'var(--text-3)' }}>{pack.assetId}</div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10.5px]">
                <div className="inset px-2 py-1.5"><span style={{ color: 'var(--text-3)' }}>许可</span><div className="mono mt-0.5" style={{ color: 'var(--text-1)' }}>{pack.license}</div></div>
                <div className="inset px-2 py-1.5"><span style={{ color: 'var(--text-3)' }}>文件 / 体积</span><div className="mono mt-0.5" style={{ color: 'var(--text-1)' }}>{pack.fileCount} 个 · {formatBytes(pack.bytes)}</div></div>
                <div className="inset col-span-2 px-2 py-1.5"><span style={{ color: 'var(--text-3)' }}>包级 SHA-256</span><div className="mono mt-0.5 truncate" title={pack.sha256 ?? ''} style={{ color: 'var(--text-1)' }}>{pack.sha256 === null ? '—' : `${pack.sha256.slice(0, 24)}…`}</div></div>
              </div>
              <p className="mt-2 text-[10.5px]" style={{ color: blocked ? 'var(--red)' : 'var(--text-3)' }}>{pack.reason}</p>
              <p className="mono mt-1 truncate text-[9.5px]" title={pack.path} style={{ color: 'var(--text-3)' }}>{pack.path}</p>
            </section>
          );
        })}
      </div>

      {!busy && packs.length === 0 && error === null && (
        <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>没有随包资产台账（petPacksRoot/repoRoot 未配置）。</p>
      )}
    </div>
  );
}
