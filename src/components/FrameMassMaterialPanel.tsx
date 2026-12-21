import React from 'react';
import {
  ARM_MATERIALS,
  DEFAULT_CUSTOM_MATERIAL,
  mapLegacyMaterialToArmMaterial,
  resolveMaterialsMap,
} from '../engine/presets';
import { formatInr, resolveFrameMaterialCostSpec } from '../engine/bom';
import { ArmMaterialId, MaterialId } from '../engine/types';
import { useProjectStore } from '../store/useProjectStore';

const MATERIAL_BUTTONS: Array<{ id: MaterialId; shortLabel: string }> = [
  { id: 'PLA', shortLabel: 'PLA' },
  { id: 'PETG', shortLabel: 'PETG' },
  { id: 'CF_TUBE', shortLabel: 'CF' },
  { id: 'AL_6061', shortLabel: 'AL6061' },
  { id: 'CUSTOM', shortLabel: 'CUSTOM' },
];

interface FrameMassMaterialPanelProps {
  target: 'chassis' | 'arm';
  armId?: string;
}

export const FrameMassMaterialPanel: React.FC<FrameMassMaterialPanelProps> = ({
  target,
  armId,
}) => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const updateChassis = useProjectStore((s) => s.updateChassis);
  const updateArm = useProjectStore((s) => s.updateArm);
  const updateCustomMaterial = useProjectStore((s) => s.updateCustomMaterial);
  const setFrameWeightMode = useProjectStore((s) => s.setFrameWeightMode);
  const setManualFrameMassG = useProjectStore((s) => s.setManualFrameMassG);
  const setFrameCostPerKgInr = useProjectStore((s) => s.setFrameCostPerKgInr);
  const applyMaterialToAllFrame = useProjectStore((s) => s.applyMaterialToAllFrame);
  const setArmMaterial = useProjectStore((s) => s.setArmMaterial);

  const selectedArmMaterialId: ArmMaterialId =
    project.armMaterial ?? mapLegacyMaterialToArmMaterial(project.arms[0]?.material);
  const selectedArmMatSpec = ARM_MATERIALS[selectedArmMaterialId];

  const frameCostSpec = resolveFrameMaterialCostSpec(project);

  const weightMode = project.frameWeightMode ?? 'calculated';
  const customMat = project.customMaterial ?? DEFAULT_CUSTOM_MATERIAL;
  const materials = resolveMaterialsMap(customMat);

  const activeArm =
    target === 'arm' && armId
      ? project.arms.find((a) => a.id === armId)
      : undefined;

  const activeMaterialId: MaterialId =
    target === 'chassis'
      ? project.chassis?.materialId ?? 'PETG'
      : activeArm?.material ?? 'CF_TUBE';

  const handleSelectMaterial = (matId: MaterialId) => {
    if (target === 'chassis') {
      const defaultInfill = matId === 'PLA' || matId === 'PETG' ? 0.55 : 1.0;
      updateChassis({ materialId: matId, infillFactor: defaultInfill });
    } else if (activeArm) {
      updateArm(activeArm.id, { material: matId });
    }
  };

  const hubMassG = analysis.chassis.totalHubMassG;
  const armsMassG = analysis.armAnalyses.reduce((sum, a) => sum + a.massG, 0);
  const totalFrameMassG = analysis.frameMassG;

  return (
    <div className="border border-black bg-white p-2.5 space-y-2.5">
      <div className="flex items-center justify-between border-b border-black pb-1">
        <span className="font-display text-[11px] font-bold uppercase tracking-wider">
          FRAME MASS &amp; MATERIAL
        </span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-black/60">
          {materials[activeMaterialId].densityGPerCm3.toFixed(2)} g/cm³
        </span>
      </div>

      {/* Mode toggle: BY MATERIAL DENSITY | MANUAL WEIGHT (G) */}
      <div className="grid grid-cols-2 border border-black">
        <button
          type="button"
          onClick={() => setFrameWeightMode('calculated')}
          className={`py-1 px-1 font-mono text-[9px] font-semibold uppercase tracking-wider transition-none ${
            weightMode === 'calculated'
              ? 'bg-black text-white'
              : 'bg-white text-black hover:bg-black/10'
          }`}
        >
          BY MATERIAL DENSITY
        </button>
        <button
          type="button"
          onClick={() => setFrameWeightMode('manual')}
          className={`border-l border-black py-1 px-1 font-mono text-[9px] font-semibold uppercase tracking-wider transition-none ${
            weightMode === 'manual'
              ? 'bg-black text-white'
              : 'bg-white text-black hover:bg-black/10'
          }`}
        >
          MANUAL WEIGHT (G)
        </button>
      </div>

      {/* Material Selector Pills + Apply to All */}
      <div>
        <span className="mb-1 block font-mono text-[9px] uppercase tracking-wider text-black/70">
          {target === 'chassis' ? 'HUB MATERIAL' : 'ARM MATERIAL'}
        </span>
        <div className="grid grid-cols-5 border border-black divide-x divide-black">
          {MATERIAL_BUTTONS.map((m) => {
            const active = activeMaterialId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMaterial(m.id)}
                className={`py-1 font-mono text-[10px] font-semibold transition-none ${
                  active
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                {m.shortLabel}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => applyMaterialToAllFrame(activeMaterialId)}
          className="mt-1.5 w-full border border-black bg-white py-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
        >
          APPLY {MATERIAL_BUTTONS.find((b) => b.id === activeMaterialId)?.shortLabel} TO HUB &amp; ALL ARMS
        </button>
      </div>

      {/* Arm Material Profile Selector */}
      <div className="border-t border-black/15 pt-2">
        <div className="flex items-center justify-between mb-1">
          <span className="font-mono text-[9px] uppercase tracking-wider text-black/70">
            ARM MATERIAL PROFILE
          </span>
          <span className="font-mono text-[8.5px] font-semibold uppercase text-black/60">
            STIFFNESS: {selectedArmMatSpec.stiffnessRating}
          </span>
        </div>
        <select
          aria-label="Arm Material"
          value={selectedArmMaterialId}
          onChange={(e) => setArmMaterial(e.target.value as ArmMaterialId)}
          className="w-full border border-black bg-white px-2 py-1 font-mono text-[10px] text-black focus:outline-none focus:ring-1 focus:ring-black"
        >
          {(Object.keys(ARM_MATERIALS) as ArmMaterialId[]).map((id) => (
            <option key={id} value={id}>
              {ARM_MATERIALS[id].label} ({ARM_MATERIALS[id].densityGPerCm3.toFixed(2)} g/cm³)
            </option>
          ))}
        </select>
        <div className="mt-1 font-mono text-[8.5px] text-black/60">
          {selectedArmMatSpec.flexNote}
        </div>
      </div>

      {/* Custom Material Inputs */}
      {activeMaterialId === 'CUSTOM' && (
        <div className="border border-black bg-white p-2 space-y-2">
          <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-black/70">
            CUSTOM MATERIAL SPEC
          </div>
          <label className="block">
            <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
              MATERIAL NAME
            </span>
            <input
              type="text"
              value={customMat.name}
              onChange={(e) => updateCustomMaterial({ name: e.target.value })}
              placeholder="Custom Frame"
              className="w-full border border-black bg-white px-2 py-1 font-mono text-xs text-black focus:outline-none focus:ring-1 focus:ring-black"
            />
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            <label className="block">
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                DENSITY (g/cm³)
              </span>
              <input
                type="number"
                min={0.05}
                step={0.05}
                value={customMat.densityGPerCm3}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) {
                    updateCustomMaterial({ densityGPerCm3: Math.max(0.05, v) });
                  }
                }}
                className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums text-black focus:outline-none focus:ring-1 focus:ring-black"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                YIELD (MPa)
              </span>
              <input
                type="number"
                min={0}
                step={5}
                placeholder="Opt"
                value={customMat.yieldStrengthMpa ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    updateCustomMaterial({ yieldStrengthMpa: null });
                    return;
                  }
                  const v = parseFloat(raw);
                  if (!Number.isNaN(v)) {
                    updateCustomMaterial({ yieldStrengthMpa: v > 0 ? v : null });
                  }
                }}
                className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums text-black placeholder:text-black/30 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                MODULUS E (GPa)
              </span>
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="Opt"
                value={customMat.youngsModulusGpa ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    updateCustomMaterial({ youngsModulusGpa: null });
                    return;
                  }
                  const v = parseFloat(raw);
                  if (!Number.isNaN(v)) {
                    updateCustomMaterial({ youngsModulusGpa: v > 0 ? v : null });
                  }
                }}
                className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums text-black placeholder:text-black/30 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </label>
          </div>
        </div>
      )}

      {/* Manual Weight Input */}
      {weightMode === 'manual' && (
        <div className="border border-black bg-white p-2">
          <label className="block">
            <span className="mb-0.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-black/70">
              <span>TOTAL FRAME MASS (G)</span>
              <span>MEASURED</span>
            </span>
            <input
              type="number"
              min={0}
              step={1}
              value={project.manualFrameMassG ?? Math.round(totalFrameMassG)}
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (raw === '') {
                  setManualFrameMassG(0);
                  return;
                }
                const v = parseFloat(raw);
                if (!Number.isNaN(v)) {
                  setManualFrameMassG(Math.max(0, v));
                }
              }}
              className="w-full border border-black bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums text-black focus:outline-none focus:ring-1 focus:ring-black"
            />
          </label>
        </div>
      )}

      {/* Frame Material Cost (₹/kg) */}
      <div className="flex items-center justify-between gap-2 border-t border-black pt-2">
        <label className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[9px] uppercase tracking-wider text-black/70 shrink-0">
            COST (₹/KG)
          </span>
          <input
            type="number"
            min={0}
            step={50}
            aria-label="Frame Material Cost per Kg INR"
            value={Math.round(frameCostSpec.ratePerKgInr)}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                setFrameCostPerKgInr(Math.max(0, v));
              }
            }}
            className="w-20 border border-black bg-white px-1.5 py-0.5 text-right font-mono text-xs tabular-nums text-black focus:outline-none focus:ring-1 focus:ring-black"
          />
        </label>
        <span className="font-mono text-[10px] font-bold tabular-nums shrink-0">
          EST: {formatInr(Math.round((totalFrameMassG / 1000) * frameCostSpec.ratePerKgInr))}
        </span>
      </div>

      {/* Live Breakdown Strip */}
      <div className="border-t border-black pt-1.5 font-mono text-[10px] font-semibold tabular-nums text-black">
        HUB: {hubMassG.toFixed(1)}g · ARMS: {armsMassG.toFixed(1)}g · TOTAL FRAME: {totalFrameMassG.toFixed(1)}g
      </div>
    </div>
  );
};
