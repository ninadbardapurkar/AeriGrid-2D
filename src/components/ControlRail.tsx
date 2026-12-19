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

const PRESETS: Array<{ id: PresetId; label: string }> = [
  { id: 'edhitha-y3-120', label: 'Edhitha Y3-120 (800g Target)' },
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
  const setActiveTab = useProjectStore((s) => s.setActiveTab);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const exportProjectJson = useProjectStore((s) => s.exportProjectJson);
  const importProjectJson = useProjectStore((s) => s.importProjectJson);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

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
    <div className="flex h-full flex-col bg-white text-black">
      {/* Pinned Compact Header */}
      <header className="shrink-0 border-b border-black px-2.5 py-2 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap bg-black px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white">
            <AeroGridLogo size={20} inverted className="shrink-0" />
            <span>AEROGRID 2D</span>
          </span>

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
              onClick={() => exportBaseplateDxf(project, analysis)}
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

        {/* Preset Selector */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-black/60 shrink-0">
            PRESET
          </span>
          <select
            aria-label="Preset Configuration"
            value={project.presetId}
            onChange={(e) => {
              const val = e.target.value;
              if (val !== 'custom') {
                setImportError(null);
                loadPreset(val as PresetId);
              }
            }}
            className="w-full border border-black bg-white px-2 py-1 font-mono text-[11px] text-black focus:outline-none focus:ring-1 focus:ring-black"
          >
            {project.presetId === 'custom' && (
              <option value="custom">Custom ({project.name})</option>
            )}
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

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
    </div>
  );
};
