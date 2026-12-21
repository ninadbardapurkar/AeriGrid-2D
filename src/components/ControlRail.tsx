import React, { useRef, useState } from 'react';
import { Undo2, Redo2, Upload, Download, FileImage } from 'lucide-react';
import { PresetId } from '../engine/types';
import { useProjectStore } from '../store/useProjectStore';
import { exportBlueprintPng } from '../utils/exportBlueprint';
import { exportBaseplateDxf } from '../utils/exportDxf';
import { exportProjectPdf } from '../utils/exportPdf';
import { TelemetryMatrix } from './TelemetryMatrix';
import { AlertBanner } from './AlertBanner';
import { PartsTab } from './PartsTab';
import { InspectTab } from './InspectTab';
import { SolverTab } from './SolverTab';
import { AeroGridLogo } from './AeroGridLogo';
import { VersionsDrawer } from './VersionsDrawer';
import { BomDrawer } from './BomDrawer';
import { useIterationsStore } from '../store/useIterationsStore';
import { haveProjectStatesDiverged } from '../engine/iterations';
import { buildBomSummary, formatInr } from '../engine/bom';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { isDesktopRuntime } from '../config/release';
import { canAccessFeature } from '../engine/entitlements';
import { useAuthStore } from '../store/useAuthStore';

const PRESETS: Array<{ id: PresetId; label: string }> = [
  { id: 'edhitha-y3-120', label: 'Demo Design Y3-120 (800g Target)' },
  { id: 'tricopter-y3-120', label: 'Y3-120 Tricopter' },
  { id: 'tricopter-y3-asym', label: 'Y3 Asymmetric Test' },
  { id: 'quad-x-450', label: 'Quad-X 450mm' },
];

const TABS: Array<{ id: 'parts' | 'inspect' | 'solver'; label: string }> = [
  { id: 'parts', label: '[PARTS]' },
  { id: 'inspect', label: '[INSPECT]' },
  { id: 'solver', label: '[SOLVER]' },
];

export const ControlRail: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const activeTab = useProjectStore((s) => s.activeTab);
  const sideViewProjection = useProjectStore((s) => s.sideViewProjection);
  const showAnnotations = useProjectStore((s) => s.showAnnotations);
  const cursorWorld = useProjectStore((s) => s.cursorWorld);
  const historyPast = useProjectStore((s) => s.historyPast);
  const historyFuture = useProjectStore((s) => s.historyFuture);
  const loadPreset = useProjectStore((s) => s.loadPreset);
  const createNewDesign = useProjectStore((s) => s.createNewDesign);
  const savedPresets = useProjectStore((s) => s.savedPresets);
  const saveProjectAsPreset = useProjectStore((s) => s.saveProjectAsPreset);
  const loadSavedPreset = useProjectStore((s) => s.loadSavedPreset);
  const deleteSavedPreset = useProjectStore((s) => s.deleteSavedPreset);
  const setActiveTab = useProjectStore((s) => s.setActiveTab);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const exportProjectJson = useProjectStore((s) => s.exportProjectJson);
  const importProjectJson = useProjectStore((s) => s.importProjectJson);

  const iterations = useIterationsStore((s) => s.iterations);
  const activeParentIterationId = useIterationsStore(
    (s) => s.activeParentIterationId
  );
  const drawerOpen = useIterationsStore((s) => s.drawerOpen);
  const setDrawerOpen = useIterationsStore((s) => s.setDrawerOpen);
  const toggleDrawer = useIterationsStore((s) => s.toggleDrawer);

  const bomDrawerOpen = useProjectStore((s) => s.bomDrawerOpen);
  const setBomDrawerOpen = useProjectStore((s) => s.setBomDrawerOpen);
  const toggleBomDrawer = useProjectStore((s) => s.toggleBomDrawer);

  const bomSummary = React.useMemo(
    () => buildBomSummary(project, analysis),
    [project, analysis]
  );

  const { canInstall, promptInstall } = usePwaInstall();
  const showInstallBtn = canInstall && !isDesktopRuntime();

  const latestIteration =
    iterations.length > 0 ? iterations[iterations.length - 1] : null;
  const activeParent = activeParentIterationId
    ? iterations.find((i) => i.id === activeParentIterationId) ?? null
    : null;
  const compareRef = activeParent ?? latestIteration;
  const hasUnsavedChanges = compareRef
    ? haveProjectStatesDiverged(project, compareRef.snapshot)
    : false;
  const modifiedFromParent = activeParent
    ? haveProjectStatesDiverged(project, activeParent.snapshot)
    : false;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [savePresetOpen, setSavePresetOpen] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');

  const activeSavedPreset = savedPresets.find((p) => p.id === project.id) ?? null;
  const authUser = useAuthStore((s) => s.user);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const syncErrorMessage = useAuthStore((s) => s.syncErrorMessage);
  const selectValue = activeSavedPreset
    ? `saved:${activeSavedPreset.id}`
    : project.presetId;

  const handleExportJson = () => {
    const json = exportProjectJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'project';
    a.href = url;
    a.download = `${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importProjectJson(text);
      if (!res.ok) {
        setImportError(res.error ?? 'Invalid project JSON');
      } else {
        setImportError(null);
      }
    } catch {
      setImportError('Failed to read JSON file');
    }
  };

  return (
    <div className="relative flex h-full flex-col bg-white text-black">
      {/* Pinned Compact Header */}
      <header className="shrink-0 border-b border-black px-2.5 py-2 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap bg-black px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white">
            <AeroGridLogo size={20} inverted className="shrink-0" />
            <span>AEROGRID 2D</span>
          </span>
          {authUser && (
            <span
              title={syncErrorMessage ?? undefined}
              className={`shrink-0 border px-1 py-[1px] font-mono text-[8.5px] font-bold uppercase tracking-wider ${
                syncStatus === 'error'
                  ? 'border-red-600 bg-red-50 text-red-700'
                  : syncStatus === 'syncing'
                    ? 'border-black bg-black/10 text-black'
                    : 'border-black bg-white text-black'
              }`}
            >
              {syncStatus === 'syncing'
                ? 'SAVING'
                : syncStatus === 'synced'
                  ? 'SYNCED'
                  : syncStatus === 'error'
                    ? 'SYNC ERROR'
                    : 'LOCAL'}
            </span>
          )}

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={undo}
              disabled={historyPast.length === 0}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="border border-black bg-white p-[3px] text-black hover:bg-black hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-black"
            >
              <Undo2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={historyFuture.length === 0}
              title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
              aria-label="Redo"
              className="border border-black bg-white p-[3px] text-black hover:bg-black hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-black"
            >
              <Redo2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import Project JSON"
              aria-label="Import JSON"
              className="border border-black bg-white p-[3px] text-black hover:bg-black hover:text-white"
            >
              <Upload className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              title="Export Project JSON"
              aria-label="Export JSON"
              className="border border-black bg-white p-[3px] text-black hover:bg-black hover:text-white"
            >
              <Download className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => void exportProjectPdf(project, analysis, sideViewProjection)}
              title="Export Monochrome Engineering Spec & Blueprint PDF"
              aria-label="Export PDF"
              className="border border-black bg-white px-1 py-[2px] font-mono text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => {
                const { user, isPro, openUpgradeModal } =
                  useAuthStore.getState();
                const access = canAccessFeature(
                  { isSignedIn: Boolean(user), isPro },
                  'dxf_export'
                );
                if (!access.allowed) {
                  openUpgradeModal('dxf_export');
                  return;
                }
                const res = exportBaseplateDxf(project, analysis);
                if (!res.ok) {
                  setImportError(res.error ?? 'DXF export failed validation');
                } else {
                  setImportError(null);
                }
              }}
              title="Export 1:1 mm Baseplate DXF for Onshape"
              aria-label="Export DXF"
              className="border border-black bg-white px-1 py-[2px] font-mono text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
            >
              DXF
            </button>
            <button
              type="button"
              onClick={() =>
                void exportBlueprintPng(
                  project,
                  analysis,
                  sideViewProjection,
                  showAnnotations
                )
              }
              title="Export Monochrome Blueprint PNG"
              aria-label="Export PNG Blueprint"
              className="flex items-center gap-0.5 border border-black bg-black px-1 py-[2px] font-mono text-[9.5px] font-semibold uppercase tracking-wider text-white hover:bg-white hover:text-black"
            >
              <FileImage className="h-3 w-3" />
              <span>PNG</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Line 1: Preset Selector + Save Preset + New Design (+ NEW) */}
        <div className="flex items-center gap-1">
          <span className="font-mono text-[10px] uppercase tracking-wider text-black/60 shrink-0">
            PRESET
          </span>
          <select
            aria-label="Preset Configuration"
            value={selectValue}
            onChange={(e) => {
              const val = e.target.value;
              setImportError(null);
              if (val.startsWith('saved:')) {
                loadSavedPreset(val.slice(6));
              } else if (val !== 'custom') {
                loadPreset(val as PresetId);
              }
            }}
            className="flex-1 min-w-0 border border-black bg-white px-2 py-1 font-mono text-[11px] text-black focus:outline-none focus:ring-1 focus:ring-black"
          >
            {project.presetId === 'custom' && !activeSavedPreset && (
              <option value="custom">Custom ({project.name})</option>
            )}
            {savedPresets.length > 0 && (
              <optgroup label="SAVED PRESETS">
                {savedPresets.map((sp) => (
                  <option key={sp.id} value={`saved:${sp.id}`}>
                    ★ {sp.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="BUILT-IN PRESETS">
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            type="button"
            onClick={() => {
              setPresetNameInput(project.name);
              setSavePresetOpen((o) => !o);
            }}
            title="Save current design progress as a Preset"
            aria-label="Save to Preset"
            className={`shrink-0 border border-black px-1.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
              savePresetOpen
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black hover:text-white'
            }`}
          >
            SAVE
          </button>
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setSavePresetOpen(false);
              createNewDesign();
            }}
            title="Start a blank custom design"
            aria-label="New Design"
            className="shrink-0 border border-black bg-white px-1.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white whitespace-nowrap"
          >
            + NEW
          </button>
        </div>

        {/* Inline Save-to-Preset Form */}
        {savePresetOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveProjectAsPreset(presetNameInput);
              setSavePresetOpen(false);
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              placeholder="Preset name..."
              aria-label="Preset Name"
              className="flex-1 min-w-0 border border-black bg-white px-2 py-0.5 font-mono text-[10.5px] text-black focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 border border-black bg-black px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-white hover:bg-white hover:text-black"
            >
              ✓ SAVE
            </button>
            {activeSavedPreset && (
              <button
                type="button"
                onClick={() => {
                  deleteSavedPreset(activeSavedPreset.id);
                  setSavePresetOpen(false);
                }}
                title="Delete this saved preset"
                className="shrink-0 border border-black bg-white px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-black hover:bg-black hover:text-white"
              >
                DEL
              </button>
            )}
            <button
              type="button"
              onClick={() => setSavePresetOpen(false)}
              className="shrink-0 border border-black bg-white px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-black hover:bg-black hover:text-white"
            >
              ×
            </button>
          </form>
        )}

        {/* Line 2: Versions & BOM Drawers (+ optional PWA Install) */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!drawerOpen) setBomDrawerOpen(false);
              toggleDrawer();
            }}
            aria-expanded={drawerOpen}
            aria-label="Toggle Design Versions Drawer"
            className={`flex-1 border border-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap ${
              drawerOpen
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black hover:text-white'
            }`}
          >
            [ VERSIONS ({iterations.length}){hasUnsavedChanges ? ' •' : ''} ]
          </button>
          <button
            type="button"
            onClick={() => {
              if (!bomDrawerOpen) setDrawerOpen(false);
              toggleBomDrawer();
            }}
            aria-expanded={bomDrawerOpen}
            aria-label="Toggle Bill of Materials Drawer"
            className={`flex-1 border border-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider tabular-nums whitespace-nowrap ${
              bomDrawerOpen
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black hover:text-white'
            }`}
          >
            [ BOM · {formatInr(bomSummary.totalBuildCostInr)} ]
          </button>
          {showInstallBtn && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              title="Install AeroGrid 2D Desktop PWA"
              aria-label="Install AeroGrid 2D"
              className="shrink-0 border border-black bg-white px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white whitespace-nowrap"
            >
              [ INSTALL ]
            </button>
          )}
        </div>

        {activeParent && modifiedFromParent && (
          <div className="font-mono text-[9.5px] uppercase tracking-wider text-black/75">
            MODIFIED FROM {activeParent.versionTag}
          </div>
        )}

        {importError && (
          <div className="alert-hatch border border-black px-2 py-1 flex items-center justify-between">
            <span className="bg-black px-1 py-0.5 font-mono text-[10px] text-white">
              {importError}
            </span>
            <button
              type="button"
              onClick={() => setImportError(null)}
              className="bg-white px-1 font-mono text-[10px] font-bold text-black border border-black"
            >
              ×
            </button>
          </div>
        )}
      </header>

      {/* Pinned 2x2 Telemetry Matrix */}
      <TelemetryMatrix />

      {/* Pinned AlertBanner (renders only when active) */}
      <AlertBanner />

      {/* Pinned 3-Tab Switcher */}
      <nav
        aria-label="Control Rail Tabs"
        className="grid grid-cols-3 shrink-0 border-b border-black bg-white"
      >
        {TABS.map((tab, idx) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 font-mono text-[11px] font-semibold tracking-wider transition-none ${
                idx < TABS.length - 1 ? 'border-r border-black' : ''
              } ${
                active
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Active Tab Body */}
      <div className="flex-1 overflow-y-auto cad-scroll min-h-0">
        {activeTab === 'parts' && <PartsTab />}
        {activeTab === 'inspect' && <InspectTab />}
        {activeTab === 'solver' && <SolverTab />}
      </div>

      {/* Pinned Bottom Datum Footer */}
      <footer className="shrink-0 border-t border-black bg-white px-3 py-1.5 font-mono text-[10px] tabular-nums text-black/80 flex items-center justify-between gap-2">
        <span className="truncate">
          {cursorWorld
            ? `XY (${cursorWorld.x.toFixed(1)}, ${cursorWorld.y.toFixed(1)})`
            : 'DATUM: Z=0 · MM/G'}
        </span>
        <span className="shrink-0">
          COM ({analysis.com.x.toFixed(1)}, {analysis.com.y.toFixed(1)},{' '}
          {analysis.com.z.toFixed(1)})
        </span>
      </footer>

      <VersionsDrawer />
      <BomDrawer />
    </div>
  );
};
