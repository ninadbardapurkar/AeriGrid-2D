import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeIterationDiff,
  extractIterationMetrics,
  IterationDiffTarget,
  MetricTrend,
  suggestNextVersionTag,
} from '../engine/iterations';
import { useIterationsStore } from '../store/useIterationsStore';
import { useProjectStore } from '../store/useProjectStore';
import { canAccessFeature } from '../engine/entitlements';
import { useAuthStore } from '../store/useAuthStore';

const LIVE_TARGET_ID = '__LIVE__';

function formatSigned(value: number, decimals: number, unit = ''): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}${unit}`;
}

function formatTrendGlyph(delta: number | null): string {
  if (delta === null || Math.abs(delta) <= 1e-6) return '—';
  return delta > 0 ? '▲' : '▼';
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  } catch {
    return iso;
  }
}

export const VersionsDrawer: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);

  const iterations = useIterationsStore((s) => s.iterations);
  const activeParentIterationId = useIterationsStore(
    (s) => s.activeParentIterationId
  );
  const drawerOpen = useIterationsStore((s) => s.drawerOpen);
  const storageWarning = useIterationsStore((s) => s.storageWarning);
  const setDrawerOpen = useIterationsStore((s) => s.setDrawerOpen);
  const clearStorageWarning = useIterationsStore((s) => s.clearStorageWarning);
  const commitIteration = useIterationsStore((s) => s.commitIteration);
  const restoreIteration = useIterationsStore((s) => s.restoreIteration);
  const deleteIteration = useIterationsStore((s) => s.deleteIteration);
  const exportIterationsJson = useIterationsStore(
    (s) => s.exportIterationsJson
  );
  const importIterationsJson = useIterationsStore(
    (s) => s.importIterationsJson
  );

  const [bump, setBump] = useState<'minor' | 'major'>('minor');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [baseId, setBaseId] = useState<string>('');
  const [targetId, setTargetId] = useState<string>(LIVE_TARGET_ID);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const reversedIterations = useMemo(
    () => [...iterations].reverse(),
    [iterations]
  );

  const latestIteration =
    iterations.length > 0 ? iterations[iterations.length - 1] : null;

  useEffect(() => {
    if (iterations.length === 0) {
      setBaseId('');
      return;
    }
    const baseExists = iterations.some((i) => i.id === baseId);
    if (!baseExists && latestIteration) {
      setBaseId(latestIteration.id);
    }
  }, [iterations, baseId, latestIteration]);

  const nextVersionTag = useMemo(
    () => suggestNextVersionTag(iterations, bump),
    [iterations, bump]
  );

  const liveTarget: IterationDiffTarget = useMemo(
    () => ({
      versionTag: 'LIVE',
      snapshot: project,
      metrics: extractIterationMetrics(project, analysis),
    }),
    [project, analysis]
  );

  const resolvedBase: IterationDiffTarget | null = useMemo(() => {
    if (baseId === LIVE_TARGET_ID) return liveTarget;
    return iterations.find((i) => i.id === baseId) ?? latestIteration ?? null;
  }, [baseId, iterations, latestIteration, liveTarget]);

  const resolvedTarget: IterationDiffTarget | null = useMemo(() => {
    if (targetId === LIVE_TARGET_ID) return liveTarget;
    return iterations.find((i) => i.id === targetId) ?? liveTarget;
  }, [targetId, iterations, liveTarget]);

  const diff = useMemo(() => {
    if (!resolvedBase || !resolvedTarget) return null;
    return computeIterationDiff(resolvedBase, resolvedTarget);
  }, [resolvedBase, resolvedTarget]);

  if (!drawerOpen) return null;

  const stopPointer = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const { user, isPro, openUpgradeModal } = useAuthStore.getState();
    const access = canAccessFeature(
      { isSignedIn: Boolean(user), isPro },
      'unlimited_versions',
      iterations.length
    );
    if (!access.allowed) {
      openUpgradeModal('unlimited_versions');
      return;
    }
    const created = commitIteration({
      title: title.trim() || `Snapshot ${nextVersionTag}`,
      notes: notes.trim(),
      bump,
    });
    setTitle('');
    setNotes('');
    setBaseId(created.id);
    setTargetId(LIVE_TARGET_ID);
  };

  const handleExportHistory = () => {
    const json = exportIterationsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug =
      project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'aerogrid';
    a.href = url;
    a.download = `${slug}-iterations.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportHistory = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await importIterationsJson(file);
    if (!res.ok) {
      setImportStatus(res.error ?? 'IMPORT FAILED');
    } else {
      setImportStatus(`IMPORTED ${res.count ?? 0} ITERATION(S)`);
    }
  };

  const activeParent = activeParentIterationId
    ? iterations.find((i) => i.id === activeParentIterationId) ?? null
    : null;

  return (
    <section
      aria-label="Design Versions Drawer"
      onPointerDown={stopPointer}
      onPointerMove={stopPointer}
      onPointerUp={stopPointer}
      onMouseDown={stopPointer}
      onClick={stopPointer}
      onWheel={stopPointer}
      className="absolute inset-0 z-40 flex flex-col bg-white text-black border border-black font-mono"
    >
      {/* Drawer Header */}
      <div className="shrink-0 flex items-center justify-between border-b border-black bg-black text-white px-2.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider">
            VERSIONS ({iterations.length})
          </span>
          {activeParent && (
            <span className="border border-white px-1 py-0 text-[9px] uppercase tracking-wider truncate">
              HEAD: {activeParent.versionTag}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="border border-white bg-black px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white hover:bg-white hover:text-black"
        >
          [ × CLOSE ]
        </button>
      </div>

      {/* Quota / Storage Warning Banner */}
      {storageWarning && (
        <div
          role="alert"
          className="shrink-0 alert-hatch border-b border-black px-2.5 py-1.5 flex items-center justify-between gap-2"
        >
          <span className="bg-black px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
            {storageWarning}
          </span>
          <button
            type="button"
            onClick={clearStorageWarning}
            className="shrink-0 border border-black bg-white px-1 text-[10px] font-bold text-black"
          >
            ×
          </button>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto cad-scroll divide-y divide-black">
        {/* 1. Save New Iteration Form */}
        <form onSubmit={handleSave} className="p-2.5 space-y-2 bg-white">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              COMMIT SNAPSHOT · {nextVersionTag}
            </span>
            <div className="flex items-center border border-black">
              <button
                type="button"
                onClick={() => setBump('minor')}
                className={`px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider border-r border-black ${
                  bump === 'minor'
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                MINOR +0.1
              </button>
              <button
                type="button"
                onClick={() => setBump('major')}
                className={`px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${
                  bump === 'major'
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                MAJOR +1.0
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`TITLE (e.g. Truss Cutouts + CF Arms)`}
              aria-label="Iteration Title"
              className="w-full border border-black bg-white px-2 py-1 text-[11px] text-black placeholder:text-black/40 focus:outline-none focus:ring-1 focus:ring-black"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="NOTES (optional engineering changelog)"
              aria-label="Iteration Notes"
              rows={2}
              className="w-full resize-none border border-black bg-white px-2 py-1 text-[10.5px] text-black placeholder:text-black/40 focus:outline-none focus:ring-1 focus:ring-black"
            />
          </div>

          <button
            type="submit"
            className="w-full border border-black bg-black py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
          >
            [ + SAVE SNAPSHOT ({nextVersionTag}) ]
          </button>
        </form>

        {/* 2. Compare Panel */}
        <div className="p-2.5 space-y-2 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              COMPARE DELTAS
            </span>
            {diff && (
              <span className="text-[9.5px] uppercase tracking-wider text-black/70">
                {diff.baseTag} → {diff.targetTag}
              </span>
            )}
          </div>

          {iterations.length === 0 ? (
            <div className="border border-black/30 px-2 py-2 text-[10px] text-black/60">
              NO SAVED SNAPSHOTS YET. COMMIT A SNAPSHOT ABOVE TO COMPARE DELTAS.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="block space-y-0.5">
                  <span className="block text-[9px] uppercase tracking-wider text-black/60">
                    BASE
                  </span>
                  <select
                    aria-label="Compare Base Version"
                    value={resolvedBase?.versionTag === 'LIVE' ? LIVE_TARGET_ID : baseId}
                    onChange={(e) => setBaseId(e.target.value)}
                    className="w-full border border-black bg-white px-1.5 py-1 text-[10px] text-black focus:outline-none"
                  >
                    {reversedIterations.map((iter) => (
                      <option key={iter.id} value={iter.id}>
                        {iter.versionTag} · {iter.title}
                      </option>
                    ))}
                    <option value={LIVE_TARGET_ID}>LIVE WORKSPACE</option>
                  </select>
                </label>

                <label className="block space-y-0.5">
                  <span className="block text-[9px] uppercase tracking-wider text-black/60">
                    TARGET
                  </span>
                  <select
                    aria-label="Compare Target Version"
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full border border-black bg-white px-1.5 py-1 text-[10px] text-black focus:outline-none"
                  >
                    <option value={LIVE_TARGET_ID}>LIVE WORKSPACE</option>
                    {reversedIterations.map((iter) => (
                      <option key={iter.id} value={iter.id}>
                        {iter.versionTag} · {iter.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {diff && resolvedBase && resolvedTarget && (
                <div className="border border-black">
                  <table className="w-full border-collapse text-[10px] tabular-nums">
                    <thead>
                      <tr className="border-b border-black bg-black/5 text-[9px] uppercase tracking-wider">
                        <th className="py-1 px-1.5 text-left font-semibold">
                          METRIC
                        </th>
                        <th className="py-1 px-1.5 text-right font-semibold">
                          {diff.baseTag}
                        </th>
                        <th className="py-1 px-1.5 text-right font-semibold">
                          {diff.targetTag}
                        </th>
                        <th className="py-1 px-1.5 text-right font-semibold">
                          DELTA
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/20">
                      <DiffRow
                        label="AUW (G)"
                        baseVal={resolvedBase.metrics.auwG.toFixed(1)}
                        targetVal={resolvedTarget.metrics.auwG.toFixed(1)}
                        deltaText={formatSigned(diff.deltaAuwG, 1, ' g')}
                        glyph={formatTrendGlyph(diff.deltaAuwG)}
                        trend={diff.auwTrend}
                      />
                      <DiffRow
                        label="FRAME (G)"
                        baseVal={resolvedBase.metrics.frameMassG.toFixed(1)}
                        targetVal={resolvedTarget.metrics.frameMassG.toFixed(1)}
                        deltaText={formatSigned(diff.deltaFrameMassG, 1, ' g')}
                        glyph={formatTrendGlyph(diff.deltaFrameMassG)}
                        trend={diff.frameMassTrend}
                      />
                      <DiffRow
                        label="COM–COT (MM)"
                        baseVal={resolvedBase.metrics.comCotMm.toFixed(1)}
                        targetVal={resolvedTarget.metrics.comCotMm.toFixed(1)}
                        deltaText={formatSigned(diff.deltaComCotMm, 1, ' mm')}
                        glyph={formatTrendGlyph(diff.deltaComCotMm)}
                        trend={diff.comCotTrend}
                      />
                      <DiffRow
                        label="T:W RATIO"
                        baseVal={`${resolvedBase.metrics.twRatio.toFixed(2)}:1`}
                        targetVal={`${resolvedTarget.metrics.twRatio.toFixed(2)}:1`}
                        deltaText={formatSigned(diff.deltaTwRatio, 2, ':1')}
                        glyph={formatTrendGlyph(diff.deltaTwRatio)}
                        trend={diff.twRatioTrend}
                      />
                      <DiffRow
                        label="MIN SF"
                        baseVal={
                          resolvedBase.metrics.minSf !== null
                            ? resolvedBase.metrics.minSf.toFixed(2)
                            : 'N/A'
                        }
                        targetVal={
                          resolvedTarget.metrics.minSf !== null
                            ? resolvedTarget.metrics.minSf.toFixed(2)
                            : 'N/A'
                        }
                        deltaText={
                          diff.deltaMinSf !== null
                            ? formatSigned(diff.deltaMinSf, 2)
                            : 'N/A'
                        }
                        glyph={formatTrendGlyph(diff.deltaMinSf)}
                        trend={diff.minSfTrend}
                      />
                      <DiffRow
                        label="CUTOUTS"
                        baseVal={String(resolvedBase.metrics.chassisCutoutCount)}
                        targetVal={String(
                          resolvedTarget.metrics.chassisCutoutCount
                        )}
                        deltaText={
                          diff.deltaCutouts === 0
                            ? '0'
                            : `${diff.deltaCutouts > 0 ? '+' : ''}${diff.deltaCutouts}`
                        }
                        glyph={
                          diff.deltaCutouts === 0
                            ? '—'
                            : diff.deltaCutouts > 0
                              ? '▲'
                              : '▼'
                        }
                        trend="neutral"
                      />
                    </tbody>
                  </table>

                  {diff.structuralChanges.length > 0 && (
                    <ul className="border-t border-black bg-white px-2 py-1.5 space-y-0.5 text-[10px]">
                      {diff.structuralChanges.map((item, idx) => (
                        <li key={idx} className="leading-snug">
                          • {item}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* 3. Iteration History Timeline */}
        <div className="p-2.5 space-y-2 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              TIMELINE ({iterations.length})
            </span>
            <span className="text-[9px] uppercase tracking-wider text-black/60">
              NEWEST FIRST
            </span>
          </div>

          {reversedIterations.length === 0 ? (
            <div className="border border-black/30 px-2 py-2 text-[10px] text-black/60">
              NO ITERATIONS RECORDED.
            </div>
          ) : (
            <div className="space-y-2">
              {reversedIterations.map((iter) => {
                const isHead = iter.id === activeParentIterationId;
                const isConfirmingDel = confirmDeleteId === iter.id;
                const parentIter = iter.parentIterationId
                  ? iterations.find((p) => p.id === iter.parentIterationId)
                  : null;
                const sfLabel =
                  iter.metrics.minSf !== null
                    ? iter.metrics.minSf.toFixed(2)
                    : 'N/A';

                return (
                  <div
                    key={iter.id}
                    className={`border border-black p-2 space-y-1.5 bg-white ${
                      isHead ? 'ring-1 ring-black' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="bg-black text-white px-1.5 py-0.5 text-[10px] font-bold">
                          {iter.versionTag}
                        </span>
                        {parentIter && (
                          <span className="text-[9px] text-black/60 truncate">
                            ← {parentIter.versionTag}
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] text-black/60 tabular-nums shrink-0">
                        {formatTimestamp(iter.createdAt)}
                      </span>
                    </div>

                    <div className="text-[11px] font-semibold leading-tight">
                      {iter.title}
                    </div>

                    {iter.notes && (
                      <div className="text-[10px] text-black/75 leading-snug whitespace-pre-wrap">
                        {iter.notes}
                      </div>
                    )}

                    <div className="border-t border-black/20 pt-1 text-[9.5px] tabular-nums text-black/80">
                      AUW {iter.metrics.auwG.toFixed(0)}g · T:W{' '}
                      {iter.metrics.twRatio.toFixed(2)}:1 · SF {sfLabel}
                    </div>

                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          restoreIteration(iter.id);
                        }}
                        className="border border-black bg-white px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                      >
                        [ RESTORE ]
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBaseId(iter.id);
                          setTargetId(LIVE_TARGET_ID);
                        }}
                        className="border border-black bg-white px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                      >
                        [ COMPARE ]
                      </button>

                      {!isConfirmingDel ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(iter.id)}
                          className="ml-auto border border-black bg-white px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                        >
                          [ DEL ]
                        </button>
                      ) : (
                        <div className="ml-auto flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteIteration(iter.id);
                              setConfirmDeleteId(null);
                            }}
                            className="border border-black bg-black px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white"
                          >
                            [ CONFIRM ]
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="border border-black bg-white px-1 py-0.5 text-[9.5px] font-bold text-black"
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 4. Footer Row: Export / Import History */}
      <footer className="shrink-0 border-t border-black bg-white px-2.5 py-2 space-y-1.5">
        {importStatus && (
          <div className="flex items-center justify-between border border-black px-1.5 py-0.5 text-[9.5px]">
            <span>{importStatus}</span>
            <button
              type="button"
              onClick={() => setImportStatus(null)}
              className="font-bold"
            >
              ×
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleExportHistory}
            className="border border-black bg-white py-1 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
          >
            [ EXPORT HISTORY JSON ]
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="border border-black bg-white py-1 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
          >
            [ IMPORT HISTORY ]
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportHistory}
            className="hidden"
          />
        </div>
      </footer>
    </section>
  );
};

interface DiffRowProps {
  label: string;
  baseVal: string;
  targetVal: string;
  deltaText: string;
  glyph: string;
  trend: MetricTrend;
}

const DiffRow: React.FC<DiffRowProps> = ({
  label,
  baseVal,
  targetVal,
  deltaText,
  glyph,
  trend,
}) => {
  return (
    <tr>
      <td className="py-1 px-1.5 font-semibold">{label}</td>
      <td className="py-1 px-1.5 text-right text-black/70">{baseVal}</td>
      <td className="py-1 px-1.5 text-right">{targetVal}</td>
      <td className="py-1 px-1.5 text-right whitespace-nowrap">
        <span
          className={`inline-flex items-center gap-0.5 px-1 py-0 ${
            trend === 'improved'
              ? 'bg-black text-white font-semibold'
              : trend === 'regressed'
                ? 'border border-black text-black font-semibold'
                : 'text-black/70'
          }`}
        >
          <span>{glyph}</span>
          <span>{deltaText}</span>
        </span>
      </td>
    </tr>
  );
};
