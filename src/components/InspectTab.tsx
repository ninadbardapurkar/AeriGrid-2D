import React from 'react';
import { Lock, Unlock, Trash2 } from 'lucide-react';
import {
  ChassisPreset,
  CustomRole,
  PropellerMaterialId,
  PropMountType,
  ShaftDiameterMm,
  SpinDirection,
} from '../engine/types';
import { PROPELLER_MATERIALS } from '../engine/presets';
import { sanitizeMarketUrl } from '../engine/bom';
import { useProjectStore } from '../store/useProjectStore';
import { FrameMassMaterialPanel } from './FrameMassMaterialPanel';

interface NumericInputProps {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  disabled?: boolean;
  onChange: (val: number) => void;
}

const NumericInput: React.FC<NumericInputProps> = ({
  label,
  value,
  unit,
  step = 1,
  min,
  disabled = false,
  onChange,
}) => {
  return (
    <label className="block">
      <span className="mb-0.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-black/70">
        <span>{label}</span>
        {unit && <span>{unit}</span>}
      </span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        disabled={disabled}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(min !== undefined ? Math.max(min, parsed) : parsed);
          }
        }}
        className="w-full border border-black bg-white px-2 py-1 font-mono text-xs tabular-nums text-black focus:outline-none focus:ring-1 focus:ring-black disabled:bg-black/5 disabled:text-black/40"
      />
    </label>
  );
};

export const InspectTab: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const selectedId = useProjectStore((s) => s.selectedId);
  const selectedKind = useProjectStore((s) => s.selectedKind);
  const selectPart = useProjectStore((s) => s.selectPart);
  const updateComponent = useProjectStore((s) => s.updateComponent);
  const removeComponent = useProjectStore((s) => s.removeComponent);
  const updateArm = useProjectStore((s) => s.updateArm);
  const updateChassis = useProjectStore((s) => s.updateChassis);
  const setChassisPreset = useProjectStore((s) => s.setChassisPreset);
  const updateChassisVertex = useProjectStore((s) => s.updateChassisVertex);
  const removeChassisVertex = useProjectStore((s) => s.removeChassisVertex);
  const addComponentAnnotation = useProjectStore((s) => s.addComponentAnnotation);
  const updateAnnotation = useProjectStore((s) => s.updateAnnotation);
  const deleteAnnotation = useProjectStore((s) => s.deleteAnnotation);
  const setMotorPropDiameter = useProjectStore((s) => s.setMotorPropDiameter);
  const updateMotorPropConfig = useProjectStore((s) => s.updateMotorPropConfig);
  const setPropellerMaterial = useProjectStore((s) => s.setPropellerMaterial);
  const updateEnvironment = useProjectStore((s) => s.updateEnvironment);
  const updateMotorVibrationConfig = useProjectStore(
    (s) => s.updateMotorVibrationConfig
  );
  const updateComponentMarketInfo = useProjectStore(
    (s) => s.updateComponentMarketInfo
  );

  const selectedComponent =
    selectedKind === 'component'
      ? project.components.find((c) => c.id === selectedId) ?? null
      : null;

  const selectedArm =
    selectedKind === 'arm'
      ? project.arms.find((a) => a.id === selectedId) ?? null
      : null;

  const selectedAnnotation =
    selectedKind === 'annotation'
      ? (project.annotations ?? []).find((a) => a.id === selectedId) ?? null
      : null;

  if (selectedAnnotation) {
    const ann = selectedAnnotation;
    const attachedComp = ann.targetComponentId
      ? project.components.find((c) => c.id === ann.targetComponentId) ?? null
      : null;

    return (
      <div className="p-3 space-y-3">
        <div className="flex items-center justify-between border-b border-black pb-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-black/60">
              CAD ANNOTATION · {ann.id}
            </div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wider">
              CALLOUT LABEL
            </h2>
          </div>
          <span className="border border-black bg-black px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
            {attachedComp ? 'LINKED' : 'FREE'}
          </span>
        </div>

        <label className="block">
          <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
            CALLOUT TEXT (MULTI-LINE)
          </span>
          <textarea
            rows={3}
            value={ann.text}
            onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
            className="w-full border border-black bg-white p-2 font-mono text-xs font-semibold uppercase text-black focus:outline-none focus:ring-1 focus:ring-black"
          />
        </label>

        <div>
          <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
            LEADER TERMINATION
          </span>
          <div className="grid grid-cols-2 border border-black divide-x divide-black">
            <button
              type="button"
              onClick={() => updateAnnotation(ann.id, { arrowStyle: 'arrow' })}
              className={`py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                ann.arrowStyle === 'arrow'
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
            >
              ARROW
            </button>
            <button
              type="button"
              onClick={() => updateAnnotation(ann.id, { arrowStyle: 'dot' })}
              className={`py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                ann.arrowStyle === 'dot'
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
            >
              DOT
            </button>
          </div>
        </div>

        {attachedComp && (
          <div className="border border-black p-2 space-y-1.5">
            <div className="font-mono text-[10px] text-black/70">
              TRACKING: <span className="font-bold text-black">{attachedComp.name}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateAnnotation(ann.id, {
                  targetComponentId: null,
                  anchorOffsetMm: {
                    x: attachedComp.x + ann.anchorOffsetMm.x,
                    y: attachedComp.y + ann.anchorOffsetMm.y,
                  },
                })
              }
              className="w-full border border-black bg-white px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
            >
              DETACH FROM PART
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => deleteAnnotation(ann.id)}
          className="flex w-full items-center justify-center gap-1.5 border border-black bg-white px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
          DELETE LABEL
        </button>
      </div>
    );
  }

  const isChassisSelected = selectedKind === 'chassis' && Boolean(project.chassis);

  if (isChassisSelected && project.chassis) {
    const ch = project.chassis;
    const params = ch.params ?? {};
    const chStats = analysis.chassis;

    const PRESET_LABELS: Array<{ id: ChassisPreset; label: string }> = [
      { id: 'rect', label: 'Rect' },
      { id: 'hex_reg', label: 'Reg Hex' },
      { id: 'hex_asym', label: 'Irreg Hex' },
      { id: 'octagon', label: 'Octagon' },
      { id: 'custom', label: 'Custom' },
    ];

    return (
      <div className="p-3 space-y-4">
        <div className="flex items-center justify-between border-b border-black pb-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-black/60">
              CHASSIS / HUB
            </div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wider">
              BASEPLATE DESIGNER
            </h2>
          </div>
          <span className="border border-black bg-black px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
            {ch.vertices.length} VERTS
          </span>
        </div>

        {/* Readouts: Area, Hub Mass & Cutouts */}
        <div className="grid grid-cols-3 border border-black divide-x divide-black font-mono tabular-nums">
          <div className="p-2">
            <div className="text-[9px] uppercase tracking-wider text-black/60">
              AREA
            </div>
            <div className="text-xs font-bold">
              {(chStats.areaMm2 / 100).toFixed(1)} cm²
            </div>
          </div>
          <div className="p-2">
            <div className="text-[9px] uppercase tracking-wider text-black/60">
              HUB MASS
            </div>
            <div className="text-xs font-bold">
              {chStats.totalHubMassG.toFixed(1)} g
            </div>
          </div>
          <div className="p-2">
            <div className="text-[9px] uppercase tracking-wider text-black/60">
              CUTOUTS
            </div>
            <div className="text-xs font-bold">
              {(ch.holes ?? []).length}
            </div>
          </div>
        </div>

        <p className="border border-black/40 bg-white px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-black/70">
          USE TOP-LEFT SKETCH BAR FOR RECT / CIRCLE / POLY BOOLEAN SHAPING
        </p>

        {/* Shape Preset Selector */}
        <div>
          <div className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
            SHAPE PRESET
          </div>
          <div className="grid grid-cols-5 border border-black divide-x divide-black">
            {PRESET_LABELS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setChassisPreset(p.id, params)}
                className={`py-1 font-mono text-[9px] font-semibold uppercase tracking-tight transition-none ${
                  ch.preset === p.id
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Parametric Dimensions for Active Shape */}
        {ch.preset === 'rect' && (
          <div className="grid grid-cols-2 gap-2">
            <NumericInput
              label="Width"
              unit="mm"
              min={20}
              step={5}
              value={params.widthMm ?? 90}
              onChange={(v) => setChassisPreset('rect', { ...params, widthMm: v })}
            />
            <NumericInput
              label="Length"
              unit="mm"
              min={20}
              step={5}
              value={params.lengthMm ?? 120}
              onChange={(v) => setChassisPreset('rect', { ...params, lengthMm: v })}
            />
          </div>
        )}

        {ch.preset === 'hex_reg' && (
          <NumericInput
            label="Circumradius"
            unit="mm"
            min={20}
            step={5}
            value={params.radiusMm ?? 65}
            onChange={(v) => setChassisPreset('hex_reg', { ...params, radiusMm: v })}
          />
        )}

        {ch.preset === 'hex_asym' && (
          <div className="grid grid-cols-3 gap-1.5">
            <NumericInput
              label="Front W"
              unit="mm"
              min={20}
              step={2}
              value={params.frontWidthMm ?? 80}
              onChange={(v) =>
                setChassisPreset('hex_asym', { ...params, frontWidthMm: v })
              }
            />
            <NumericInput
              label="Mid W"
              unit="mm"
              min={20}
              step={2}
              value={params.midWidthMm ?? 100}
              onChange={(v) =>
                setChassisPreset('hex_asym', { ...params, midWidthMm: v })
              }
            />
            <NumericInput
              label="Rear W"
              unit="mm"
              min={20}
              step={2}
              value={params.rearWidthMm ?? 56}
              onChange={(v) =>
                setChassisPreset('hex_asym', { ...params, rearWidthMm: v })
              }
            />
            <NumericInput
              label="Front Y"
              unit="mm"
              step={2}
              value={params.frontYMm ?? 65}
              onChange={(v) =>
                setChassisPreset('hex_asym', { ...params, frontYMm: v })
              }
            />
            <NumericInput
              label="Mid Y"
              unit="mm"
              step={2}
              value={params.midYMm ?? 10}
              onChange={(v) =>
                setChassisPreset('hex_asym', { ...params, midYMm: v })
              }
            />
            <NumericInput
              label="Rear Y"
              unit="mm"
              step={2}
              value={params.rearYMm ?? -70}
              onChange={(v) =>
                setChassisPreset('hex_asym', { ...params, rearYMm: v })
              }
            />
          </div>
        )}

        {ch.preset === 'octagon' && (
          <div className="grid grid-cols-3 gap-1.5">
            <NumericInput
              label="Width"
              unit="mm"
              min={30}
              step={5}
              value={params.widthMm ?? 110}
              onChange={(v) => setChassisPreset('octagon', { ...params, widthMm: v })}
            />
            <NumericInput
              label="Length"
              unit="mm"
              min={30}
              step={5}
              value={params.lengthMm ?? 130}
              onChange={(v) => setChassisPreset('octagon', { ...params, lengthMm: v })}
            />
            <NumericInput
              label="Chamfer"
              unit="mm"
              min={4}
              step={2}
              value={params.chamferMm ?? 24}
              onChange={(v) => setChassisPreset('octagon', { ...params, chamferMm: v })}
            />
          </div>
        )}

        {/* Toggles: X-Symmetry Lock & Single / Dual Plate */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => updateChassis({ symmetryLockX: !ch.symmetryLockX })}
            className={`border border-black px-2 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-none ${
              ch.symmetryLockX ? 'bg-black text-white' : 'bg-white text-black'
            }`}
          >
            X-SYM: {ch.symmetryLockX ? 'LOCKED' : 'FREE'}
          </button>
          <button
            type="button"
            onClick={() =>
              updateChassis({
                plateCount: ch.plateCount === 1 ? 2 : 1,
                standoffMassG: ch.plateCount === 1 ? Math.max(12, ch.standoffMassG) : 0,
              })
            }
            className={`border border-black px-2 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-none ${
              ch.plateCount === 2 ? 'bg-black text-white' : 'bg-white text-black'
            }`}
          >
            {ch.plateCount === 2 ? 'DUAL PLATE' : 'SINGLE PLATE'}
          </button>
        </div>

        {/* Material & Structural Specs */}
        <div className="space-y-2 border-t border-black pt-3">
          <FrameMassMaterialPanel target="chassis" />

          <div className="grid grid-cols-3 gap-1.5">
            <NumericInput
              label="Thick"
              unit="mm"
              min={0.5}
              step={0.5}
              value={ch.thicknessMm}
              onChange={(v) => updateChassis({ thicknessMm: v })}
            />
            <NumericInput
              label="Z-Bot"
              unit="mm"
              min={0}
              step={1}
              value={ch.zBottomMm}
              onChange={(v) => updateChassis({ zBottomMm: v })}
            />
            <NumericInput
              label="Infill"
              unit="%"
              min={20}
              step={5}
              value={Math.round(ch.infillFactor * 100)}
              onChange={(v) =>
                updateChassis({ infillFactor: Math.min(1, Math.max(0.2, v / 100)) })
              }
            />
          </div>

          {ch.plateCount === 2 && (
            <div className="grid grid-cols-2 gap-2">
              <NumericInput
                label="Deck Gap"
                unit="mm"
                min={5}
                step={1}
                value={ch.deckGapMm}
                onChange={(v) => updateChassis({ deckGapMm: v })}
              />
              <NumericInput
                label="Standoffs"
                unit="g"
                min={0}
                step={1}
                value={ch.standoffMassG}
                onChange={(v) => updateChassis({ standoffMassG: v })}
              />
            </div>
          )}
        </div>

        {/* Editable Vertex Coordinate Table */}
        <div className="border-t border-black pt-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
              VERTICES (mm)
            </span>
            <span className="font-mono text-[9px] text-black/60">
              DBL-CLICK EDGE TO ADD
            </span>
          </div>
          <div className="border border-black divide-y divide-black">
            {ch.vertices.map((v, idx) => (
              <div
                key={idx}
                className="grid grid-cols-[28px_1fr_1fr_24px] items-center gap-1 px-1.5 py-1 font-mono text-[11px] tabular-nums"
              >
                <span className="text-black/60">V{idx + 1}</span>
                <input
                  type="number"
                  step={1}
                  value={Math.round(v.x * 10) / 10}
                  onChange={(e) => {
                    const nx = parseFloat(e.target.value);
                    if (!Number.isNaN(nx)) updateChassisVertex(idx, nx, v.y);
                  }}
                  className="w-full border border-black/40 px-1 py-0.5 text-right focus:border-black focus:outline-none"
                />
                <input
                  type="number"
                  step={1}
                  value={Math.round(v.y * 10) / 10}
                  onChange={(e) => {
                    const ny = parseFloat(e.target.value);
                    if (!Number.isNaN(ny)) updateChassisVertex(idx, v.x, ny);
                  }}
                  className="w-full border border-black/40 px-1 py-0.5 text-right focus:border-black focus:outline-none"
                />
                <button
                  type="button"
                  disabled={ch.vertices.length <= 3}
                  onClick={() => removeChassisVertex(idx)}
                  title="Remove vertex (min 3)"
                  className="flex h-5 w-5 items-center justify-center border border-black/40 text-black hover:bg-black hover:text-white disabled:opacity-30"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!selectedComponent && !selectedArm) {
    return (
      <div className="p-3 space-y-3">
        <div className="border border-dashed border-black p-4 text-center">
          <div className="font-display text-xs font-bold uppercase tracking-wider">
            NO SELECTION
          </div>
          <p className="mt-1 font-sans text-xs text-black/70">
            Click a component or frame arm on the canvas, or pick one below.
          </p>
        </div>

        <div>
          <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
            QUICK SELECT
          </div>
          <div className="flex flex-wrap gap-1">
            {project.components.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectPart(c.id, 'component')}
                className="border border-black bg-white px-2 py-0.5 font-mono text-[10px] hover:bg-black hover:text-white"
              >
                {c.name}
              </button>
            ))}
            {project.arms.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => selectPart(a.id, 'arm')}
                className="border border-black bg-white px-2 py-0.5 font-mono text-[10px] hover:bg-black hover:text-white"
              >
                {a.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (selectedComponent) {
    const comp = selectedComponent;
    const isLocked = Boolean(comp.locked);
    const linkedArm =
      comp.category === 'motor'
        ? project.arms.find((a) => a.motorId === comp.id) ?? null
        : null;

    return (
      <div className="p-3 space-y-3">
        {/* Header & Lock Toggle */}
        <div className="flex items-start justify-between gap-2 border-b border-black pb-2">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-black/60">
              {comp.category} · {comp.id}
            </div>
            <input
              type="text"
              value={comp.name}
              onChange={(e) => updateComponent(comp.id, { name: e.target.value })}
              className="mt-0.5 w-full border border-black bg-white px-2 py-1 font-display text-xs font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
            />
          </div>
          <button
            type="button"
            onClick={() => updateComponent(comp.id, { locked: !isLocked })}
            className={`mt-4 flex shrink-0 items-center gap-1 border border-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${
              isLocked ? 'bg-black text-white' : 'bg-white text-black hover:bg-black/10'
            }`}
            title="Lock Datum (prevents dragging and coordinate edits)"
          >
            {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            {isLocked ? 'LOCKED' : 'LOCK'}
          </button>
        </div>

        {/* Quick Add Callout Label */}
        <button
          type="button"
          onClick={() => addComponentAnnotation(comp.id)}
          className="w-full border border-black bg-white px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
        >
          [ + ADD LABEL / ARROW ]
        </button>

        {/* Coordinates & Orientation */}
        <div>
          <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
            POSE &amp; MASS
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumericInput
              label="X"
              unit="mm"
              value={comp.x}
              disabled={isLocked}
              onChange={(val) => updateComponent(comp.id, { x: val })}
            />
            <NumericInput
              label="Y"
              unit="mm"
              value={comp.y}
              disabled={isLocked}
              onChange={(val) => updateComponent(comp.id, { y: val })}
            />
            <NumericInput
              label="Z"
              unit="mm"
              value={comp.z}
              disabled={isLocked}
              onChange={(val) => updateComponent(comp.id, { z: val })}
            />
            <NumericInput
              label="ROTATION"
              unit="deg"
              value={comp.rotationDeg}
              disabled={isLocked}
              onChange={(val) => updateComponent(comp.id, { rotationDeg: val })}
            />
              <div className="col-span-2">
                <NumericInput
                  label="MASS"
                  unit="g"
                  min={1}
                  value={comp.massG}
                  onChange={(val) => updateComponent(comp.id, { massG: val })}
                />
              </div>
              {comp.category !== 'motor' && (
                <div className="col-span-2 flex items-center justify-between border border-black px-2 py-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-black/70">
                    ALLOW OVERHANG
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const currentAllow =
                        comp.allowOverhang ?? comp.category === 'servo';
                      updateComponent(comp.id, { allowOverhang: !currentAllow });
                    }}
                    className={`border border-black px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                      (comp.allowOverhang ?? comp.category === 'servo')
                        ? 'bg-black text-white'
                        : 'bg-white text-black'
                    }`}
                  >
                    {(comp.allowOverhang ?? comp.category === 'servo') ? 'ON' : 'OFF'}
                  </button>
                </div>
              )}
            </div>
          </div>

        {/* Custom Component Metadata & Exact Dimensions */}
        {comp.category === 'custom' && (
          <div className="border-t border-black pt-2.5 space-y-2">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
              CUSTOM SPEC
            </div>
            <label className="block">
              <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-wider text-black/70">
                FUNCTIONAL CLASS
              </span>
              <select
                value={comp.customRole ?? 'payload'}
                onChange={(e) =>
                  updateComponent(comp.id, { customRole: e.target.value as CustomRole })
                }
                className="w-full border border-black bg-white px-2 py-1 font-mono text-xs text-black focus:outline-none"
              >
                <option value="power">POWER</option>
                <option value="compute">COMPUTE</option>
                <option value="rf_gps">RF/GPS</option>
                <option value="sensor">SENSOR</option>
                <option value="actuator">ACTUATOR</option>
                <option value="payload">PAYLOAD</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-wider text-black/70">
                WORK NOTE
              </span>
              <input
                type="text"
                value={comp.workNote ?? ''}
                onChange={(e) => updateComponent(comp.id, { workNote: e.target.value })}
                className="w-full border border-black bg-white px-2 py-1 font-mono text-xs text-black focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              <NumericInput
                label="W"
                unit="mm"
                min={2}
                value={comp.widthMm}
                onChange={(val) => updateComponent(comp.id, { widthMm: val })}
              />
              <NumericInput
                label="L"
                unit="mm"
                min={2}
                value={comp.lengthMm}
                onChange={(val) => updateComponent(comp.id, { lengthMm: val })}
              />
              <NumericInput
                label="H"
                unit="mm"
                min={2}
                value={comp.heightMm}
                onChange={(val) => updateComponent(comp.id, { heightMm: val })}
              />
            </div>
          </div>
        )}

        {/* Motor-Specific Controls */}
        {comp.category === 'motor' && (
          <div className="border-t border-black pt-2.5 space-y-2">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-black/70">
              PROPULSION
            </div>
            <div className="grid grid-cols-2 gap-2">
              <NumericInput
                label="PEAK THRUST"
                unit="g"
                min={1}
                step={10}
                value={comp.peakThrustG ?? 950}
                onChange={(val) => updateComponent(comp.id, { peakThrustG: val })}
              />
              <NumericInput
                label="PROP DIA"
                unit="mm"
                min={25}
                step={1}
                value={comp.propDiameterMm ?? 203}
                onChange={(val) => updateComponent(comp.id, { propDiameterMm: val })}
              />
            </div>
            <div>
              <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-black/70">
                PROPELLER BLADES
              </span>
              <div className="grid grid-cols-2 border border-black divide-x divide-black">
                {([2, 3] as Array<2 | 3>).map((b) => {
                  const active = (comp.propBlades === 3 ? 3 : 2) === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => updateMotorPropConfig(comp.id, { propBlades: b })}
                      className={`py-1 font-mono text-xs font-semibold ${
                        active
                          ? 'bg-black text-white'
                          : 'bg-white text-black hover:bg-black/10'
                      }`}
                    >
                      {b}-BLADE
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-black/70">
                SPIN DIRECTION
              </span>
              <div className="grid grid-cols-2 border border-black">
                {(['CW', 'CCW'] as SpinDirection[]).map((dir) => {
                  const active = (comp.spinDirection ?? 'CW') === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => updateComponent(comp.id, { spinDirection: dir })}
                      className={`py-1 font-mono text-xs font-semibold ${
                        active
                          ? 'bg-black text-white'
                          : 'bg-white text-black hover:bg-black/10'
                      }`}
                    >
                      {dir}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setMotorPropDiameter(comp.id, comp.propDiameterMm ?? 254, true)
              }
              className="w-full border border-black bg-black py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
            >
              APPLY DIAMETER TO ALL MOTORS
            </button>

            {/* Detachable Propeller & Motor Assembly */}
            <div className="border border-black bg-white p-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider">
                  PROPELLER SUB-ASSEMBLY
                </span>
                <span
                  className={`px-1 py-0.5 font-mono text-[8.5px] font-bold uppercase ${
                    comp.propellerAttached === false
                      ? 'bg-black text-white'
                      : 'border border-black text-black'
                  }`}
                >
                  {comp.propellerAttached === false ? 'DETACHED' : 'MOUNTED'}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateComponent(comp.id, {
                    propellerAttached: comp.propellerAttached === false,
                  })
                }
                className="w-full border border-black bg-white py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
              >
                {comp.propellerAttached === false
                  ? 'REATTACH PROPELLER'
                  : 'DETACH PROPELLER'}
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="mb-0.5 block font-mono text-[9px] uppercase text-black/70">
                    MOUNT ADAPTER
                  </span>
                  <select
                    aria-label="Mount Type"
                    value={comp.mountType ?? 'bullet_adapter'}
                    onChange={(e) =>
                      updateComponent(comp.id, {
                        mountType: e.target.value as PropMountType,
                      })
                    }
                    className="w-full border border-black bg-white px-1.5 py-1 font-mono text-[10px]"
                  >
                    <option value="bullet_adapter">Bullet Adapter</option>
                    <option value="collet">Collet</option>
                    <option value="t_mount">T-Mount</option>
                    <option value="quick_release">Quick Release</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-0.5 block font-mono text-[9px] uppercase text-black/70">
                    SHAFT DIA
                  </span>
                  <select
                    aria-label="Shaft Diameter"
                    value={comp.shaftDiameterMm ?? 5.0}
                    onChange={(e) =>
                      updateComponent(comp.id, {
                        shaftDiameterMm: Number(e.target.value) as ShaftDiameterMm,
                      })
                    }
                    className="w-full border border-black bg-white px-1.5 py-1 font-mono text-[10px]"
                  >
                    <option value={3.17}>3.17 mm</option>
                    <option value={5.0}>5.0 mm</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-0.5 block font-mono text-[9px] uppercase text-black/70">
                  PROPELLER MATERIAL
                </span>
                <select
                  aria-label="Propeller Material"
                  value={project.propellerMaterial ?? 'glass_filled_nylon'}
                  onChange={(e) =>
                    setPropellerMaterial(e.target.value as PropellerMaterialId)
                  }
                  className="w-full border border-black bg-white px-1.5 py-1 font-mono text-[10px]"
                >
                  {(Object.keys(PROPELLER_MATERIALS) as PropellerMaterialId[]).map(
                    (id) => (
                      <option key={id} value={id}>
                        {PROPELLER_MATERIALS[id].label}
                      </option>
                    )
                  )}
                </select>
              </label>

              <div className="font-mono text-[8.5px] text-black/70 space-y-0.5">
                <div>
                  Bell vs. Hub Clearance:{' '}
                  {Math.max(
                    0,
                    comp.widthMm / 2 - (comp.shaftDiameterMm ?? 5.0) / 2
                  ).toFixed(1)}{' '}
                  mm radial
                </div>
                <div>
                  {
                    PROPELLER_MATERIALS[
                      project.propellerMaterial ?? 'glass_filled_nylon'
                    ].durabilityNote
                  }
                </div>
              </div>
            </div>

            {/* Live Electronics & Battery Readout */}
            <div className="border border-black bg-white p-2 space-y-1.5">
              <div className="font-mono text-[9.5px] font-bold uppercase tracking-wider">
                PACK &amp; PROPULSION ELECTRONICS
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <NumericInput
                  label="BATTERY"
                  unit="mAh"
                  min={200}
                  step={100}
                  value={project.environment.batteryCapacityMah ?? 2200}
                  onChange={(v) => updateEnvironment({ batteryCapacityMah: v })}
                />
                <NumericInput
                  label="CELLS"
                  unit="S"
                  min={1}
                  step={1}
                  value={
                    project.environment.batteryCellCount ??
                    project.environment.batteryCellsS ??
                    3
                  }
                  onChange={(v) =>
                    updateEnvironment({
                      batteryCellCount: v,
                      batteryCellsS: v,
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9px] tabular-nums pt-1 border-t border-black/15">
                <span>
                  V: {analysis.electronics.nominalVoltageV.toFixed(1)}V /{' '}
                  {analysis.electronics.saggedVoltageV.toFixed(1)}V sag
                </span>
                <span className="text-right">
                  RPM: {Math.round(analysis.electronics.noLoadRpm)} /{' '}
                  {Math.round(analysis.electronics.loadedRpm)}
                </span>
                <span>
                  PWR: {analysis.electronics.perMotorPowerWatts.toFixed(0)}W/m ·{' '}
                  {analysis.electronics.totalPowerWatts.toFixed(0)}W
                </span>
                <span className="text-right">
                  ESC HEADROOM:{' '}
                  {analysis.electronics.escHeadroomPct !== null
                    ? `${analysis.electronics.escHeadroomPct.toFixed(0)}%`
                    : 'N/A'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <NumericInput
                label="Motor KV"
                unit="RPM/V"
                min={50}
                step={50}
                value={comp.kv ?? 1000}
                onChange={(v) =>
                  updateMotorVibrationConfig(comp.id, { kv: v }, false)
                }
              />
              <label className="block">
                <span className="mb-0.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-black/70">
                  <span>HOVER RPM</span>
                  <span>TACH</span>
                </span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  placeholder="AUTO"
                  value={
                    comp.hoverRpmOverride !== undefined &&
                    comp.hoverRpmOverride !== null
                      ? comp.hoverRpmOverride
                      : ''
                  }
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (raw === '') {
                      updateMotorVibrationConfig(comp.id, {
                        hoverRpmOverride: null,
                      });
                      return;
                    }
                    const parsed = parseFloat(raw);
                    if (!Number.isNaN(parsed)) {
                      updateMotorVibrationConfig(comp.id, {
                        hoverRpmOverride: parsed > 0 ? parsed : null,
                      });
                    }
                  }}
                  className="w-full border border-black bg-white px-2 py-1 font-mono text-xs tabular-nums text-black placeholder:text-black/40 focus:outline-none focus:ring-1 focus:ring-black"
                />
              </label>
            </div>

            {linkedArm && (
              <button
                type="button"
                onClick={() => selectPart(linkedArm.id, 'arm')}
                className="w-full border border-black bg-white py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
              >
                INSPECT LINKED ARM ({linkedArm.name}) →
              </button>
            )}
          </div>
        )}

        {/* Market / Sourcing */}
        <div className="border-t border-black pt-3 space-y-2">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider">
            MARKET / SOURCING
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-0.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-black/70">
                <span>EST. PRICE</span>
                <span>₹</span>
              </span>
              <input
                type="number"
                min={0}
                step={1}
                value={
                  comp.unitPriceInr !== undefined && comp.unitPriceInr !== null
                    ? comp.unitPriceInr
                    : ''
                }
                placeholder="N/A"
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    updateComponentMarketInfo(comp.id, { unitPriceInr: null });
                    return;
                  }
                  const parsed = parseFloat(raw);
                  if (!Number.isNaN(parsed)) {
                    updateComponentMarketInfo(comp.id, {
                      unitPriceInr: Math.max(0, parsed),
                    });
                  }
                }}
                className="w-full border border-black bg-white px-2 py-1 font-mono text-xs tabular-nums text-black placeholder:text-black/40 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-wider text-black/70">
                VENDOR
              </span>
              <input
                type="text"
                value={comp.vendorName ?? ''}
                placeholder="Robu.in / FlyRobo"
                onChange={(e) =>
                  updateComponentMarketInfo(comp.id, {
                    vendorName: e.target.value,
                  })
                }
                className="w-full border border-black bg-white px-2 py-1 font-mono text-xs text-black placeholder:text-black/40 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-wider text-black/70">
              MARKET LINK (URL)
            </span>
            <input
              type="url"
              value={comp.marketUrl ?? ''}
              placeholder="https://robu.in/..."
              onChange={(e) =>
                updateComponentMarketInfo(comp.id, {
                  marketUrl: e.target.value,
                })
              }
              className="w-full border border-black bg-white px-2 py-1 font-mono text-[11px] text-black placeholder:text-black/40 focus:outline-none focus:ring-1 focus:ring-black"
            />
          </label>

          {(() => {
            const rawUrl = (comp.marketUrl ?? '').trim();
            const safeUrl = sanitizeMarketUrl(rawUrl);
            const hasInvalidUrl = rawUrl.length > 0 && safeUrl === null;
            const matchingCount = project.components.filter(
              (c) =>
                c.name.trim().toLowerCase() === comp.name.trim().toLowerCase()
            ).length;

            return (
              <div className="space-y-1.5">
                {hasInvalidUrl && (
                  <div className="border border-black bg-black px-2 py-1 font-mono text-[9.5px] uppercase tracking-wider text-white">
                    INVALID URL — MUST START WITH HTTP:// OR HTTPS://
                  </div>
                )}

                {safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full border border-black bg-white py-1.5 text-center font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                  >
                    [ OPEN LINK ↗ ]
                  </a>
                ) : (
                  <span
                    aria-disabled="true"
                    className="block w-full border border-black/30 bg-white py-1.5 text-center font-mono text-[10px] font-semibold uppercase tracking-wider text-black/35 cursor-not-allowed"
                  >
                    [ OPEN LINK ↗ ]
                  </span>
                )}

                {matchingCount > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateComponentMarketInfo(
                        comp.id,
                        {
                          unitPriceInr: comp.unitPriceInr ?? null,
                          vendorName: comp.vendorName ?? '',
                          marketUrl: comp.marketUrl ?? '',
                        },
                        true
                      )
                    }
                    className="w-full border border-black bg-black py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
                  >
                    [ APPLY PRICE &amp; LINK TO ALL MATCHING ({matchingCount}) ]
                  </button>
                )}
              </div>
            );
          })()}
        </div>

        {/* Remove Part */}
        <div className="border-t border-black pt-3">
          <button
            type="button"
            onClick={() => removeComponent(comp.id)}
            className="flex w-full items-center justify-center gap-1.5 border border-black bg-white py-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            REMOVE PART
          </button>
        </div>
      </div>
    );
  }

  // Selected Frame Arm
  const arm = selectedArm!;
  const armAnalysis = analysis.armAnalyses.find((a) => a.armId === arm.id);

  return (
    <div className="p-3 space-y-3">
      <div className="border-b border-black pb-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-black/60">
          FRAME ARM · {arm.id}
        </div>
        <input
          type="text"
          value={arm.name}
          onChange={(e) => updateArm(arm.id, { name: e.target.value })}
          className="mt-0.5 w-full border border-black bg-white px-2 py-1 font-display text-xs font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
        />
      </div>

      {/* Frame Mass & Material */}
      <FrameMassMaterialPanel target="arm" armId={arm.id} />

      {/* Cross-Section Toggle */}
      <div>
        <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-black/70">
          CROSS-SECTION
        </span>
        <div className="grid grid-cols-2 border border-black">
          <button
            type="button"
            onClick={() => {
              if (arm.crossSection.kind !== 'RECT') {
                updateArm(arm.id, {
                  crossSection: { kind: 'RECT', widthMm: 12, heightMm: 10 },
                });
              }
            }}
            className={`py-1 font-mono text-[11px] font-semibold ${
              arm.crossSection.kind === 'RECT'
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black/10'
            }`}
          >
            RECT W×H
          </button>
          <button
            type="button"
            onClick={() => {
              if (arm.crossSection.kind !== 'TUBE') {
                updateArm(arm.id, {
                  crossSection: { kind: 'TUBE', odMm: 16, idMm: 13 },
                });
              }
            }}
            className={`py-1 font-mono text-[11px] font-semibold ${
              arm.crossSection.kind === 'TUBE'
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black/10'
            }`}
          >
            TUBE OD/ID
          </button>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2">
          {arm.crossSection.kind === 'RECT' ? (
            <>
              <NumericInput
                label="WIDTH"
                unit="mm"
                min={2}
                step={0.5}
                value={arm.crossSection.widthMm}
                onChange={(val) =>
                  updateArm(arm.id, {
                    crossSection: {
                      kind: 'RECT',
                      widthMm: val,
                      heightMm:
                        arm.crossSection.kind === 'RECT'
                          ? arm.crossSection.heightMm
                          : 10,
                    },
                  })
                }
              />
              <NumericInput
                label="HEIGHT"
                unit="mm"
                min={2}
                step={0.5}
                value={arm.crossSection.heightMm}
                onChange={(val) =>
                  updateArm(arm.id, {
                    crossSection: {
                      kind: 'RECT',
                      widthMm:
                        arm.crossSection.kind === 'RECT'
                          ? arm.crossSection.widthMm
                          : 12,
                      heightMm: val,
                    },
                  })
                }
              />
            </>
          ) : (
            <>
              <NumericInput
                label="OUTER DIA"
                unit="mm"
                min={4}
                step={0.5}
                value={arm.crossSection.odMm}
                onChange={(val) =>
                  updateArm(arm.id, {
                    crossSection: {
                      kind: 'TUBE',
                      odMm: val,
                      idMm:
                        arm.crossSection.kind === 'TUBE'
                          ? Math.min(arm.crossSection.idMm, val - 0.5)
                          : 13,
                    },
                  })
                }
              />
              <NumericInput
                label="INNER DIA"
                unit="mm"
                min={0}
                step={0.5}
                value={arm.crossSection.idMm}
                onChange={(val) =>
                  updateArm(arm.id, {
                    crossSection: {
                      kind: 'TUBE',
                      odMm:
                        arm.crossSection.kind === 'TUBE'
                          ? arm.crossSection.odMm
                          : 16,
                      idMm:
                        arm.crossSection.kind === 'TUBE'
                          ? Math.min(val, arm.crossSection.odMm - 0.5)
                          : val,
                    },
                  })
                }
              />
            </>
          )}
        </div>
      </div>

      {/* Elevation & Endpoints */}
      <div className="border-t border-black pt-2.5 grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <NumericInput
            label="Z ELEVATION"
            unit="mm"
            value={arm.z}
            onChange={(val) => updateArm(arm.id, { z: val })}
          />
        </div>
        <NumericInput
          label="START X"
          unit="mm"
          value={arm.startX}
          onChange={(val) => updateArm(arm.id, { startX: val })}
        />
        <NumericInput
          label="START Y"
          unit="mm"
          value={arm.startY}
          onChange={(val) => updateArm(arm.id, { startY: val })}
        />
      </div>

      {/* Structural Readout */}
      {armAnalysis && (
        <div
          className={`border border-black p-2 font-mono text-[11px] tabular-nums ${
            armAnalysis.safetyFactor !== null && armAnalysis.safetyFactor < 2.0
              ? 'alert-hatch'
              : 'bg-white'
          }`}
        >
          <div className="flex items-center justify-between bg-white/95 px-1.5 py-0.5">
            <span>LENGTH</span>
            <span className="font-semibold">{armAnalysis.lengthMm.toFixed(1)} mm</span>
          </div>
          <div className="flex items-center justify-between bg-white/95 px-1.5 py-0.5">
            <span>ARM MASS</span>
            <span className="font-semibold">{armAnalysis.massG.toFixed(1)} g</span>
          </div>
          <div className="flex items-center justify-between bg-white/95 px-1.5 py-0.5">
            <span>BENDING STRESS</span>
            <span className="font-semibold">{armAnalysis.bendingStressMPa.toFixed(1)} MPa</span>
          </div>
          <div className="flex items-center justify-between bg-white/95 px-1.5 py-0.5">
            <span>TIP DEFLECTION</span>
            <span className="font-semibold">
              {armAnalysis.tipDeflectionMm !== null
                ? `${armAnalysis.tipDeflectionMm.toFixed(2)} mm`
                : '—'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between bg-black px-1.5 py-0.5 text-white">
            <span>SAFETY FACTOR</span>
            <span className="font-semibold">
              {armAnalysis.safetyFactor === null
                ? 'N/A (NO YIELD)'
                : Number.isFinite(armAnalysis.safetyFactor)
                  ? armAnalysis.safetyFactor.toFixed(2)
                  : '—'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
