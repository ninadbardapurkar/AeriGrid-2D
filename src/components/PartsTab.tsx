import React, { useState } from 'react';
import { Trash2, Lock, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import { CustomRole, PartCategory } from '../engine/types';
import { useProjectStore } from '../store/useProjectStore';

const CUSTOM_ROLES: Array<{ id: CustomRole; label: string; defaultOverhang: boolean }> = [
  { id: 'power', label: 'POWER', defaultOverhang: false },
  { id: 'compute', label: 'COMPUTE', defaultOverhang: false },
  { id: 'rf_gps', label: 'RF/GPS', defaultOverhang: true },
  { id: 'sensor', label: 'SENSOR', defaultOverhang: true },
  { id: 'actuator', label: 'ACTUATOR', defaultOverhang: false },
  { id: 'payload', label: 'PAYLOAD', defaultOverhang: false },
];

const PART_CATALOG: Array<{
  category: PartCategory;
  label: string;
  spec: string;
}> = [
  { category: 'motor', label: 'Brushless Motor', spec: '28mm · 45g · ₹460' },
  { category: 'fc', label: 'Flight Controller', spec: '36×36mm · 18g · ₹5,500' },
  { category: 'battery', label: 'LiPo Battery', spec: '38×110mm · 260g · ₹1,620' },
  { category: 'esc', label: 'ESC Module', spec: '36×36mm · 16g · ₹360' },
  { category: 'servo', label: 'Tilt Servo', spec: '24×32mm · 22g · ₹499' },
  { category: 'payload', label: 'Payload / Cam', spec: '50×50mm · 120g · Custom ₹' },
];

export const PartsTab: React.FC = () => {
  const components = useProjectStore((s) => s.project.components);
  const arms = useProjectStore((s) => s.project.arms);
  const selectedId = useProjectStore((s) => s.selectedId);
  const selectedKind = useProjectStore((s) => s.selectedKind);
  const addComponent = useProjectStore((s) => s.addComponent);
  const customTemplates = useProjectStore((s) => s.customTemplates);
  const addCustomTemplate = useProjectStore((s) => s.addCustomTemplate);
  const spawnCustomTemplate = useProjectStore((s) => s.spawnCustomTemplate);
  const deleteCustomTemplate = useProjectStore((s) => s.deleteCustomTemplate);
  const selectPart = useProjectStore((s) => s.selectPart);
  const removeComponent = useProjectStore((s) => s.removeComponent);

  const [customOpen, setCustomOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cRole, setCRole] = useState<CustomRole>('rf_gps');
  const [cNote, setCNote] = useState('');
  const [cW, setCW] = useState(22);
  const [cL, setCL] = useState(22);
  const [cH, setCH] = useState(10);
  const [cMass, setCMass] = useState(18);
  const [cPrice, setCPrice] = useState('');
  const [cAllowOverhang, setCAllowOverhang] = useState(true);

  const handleRoleChange = (role: CustomRole) => {
    setCRole(role);
    const meta = CUSTOM_ROLES.find((r) => r.id === role);
    if (meta) setCAllowOverhang(meta.defaultOverhang);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cName.trim();
    if (!trimmed) return;
    const parsedPrice = cPrice.trim() !== '' ? parseFloat(cPrice) : NaN;
    const unitPriceInr =
      !Number.isNaN(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null;
    addCustomTemplate(
      {
        name: trimmed,
        customRole: cRole,
        workNote: cNote.trim(),
        widthMm: Math.max(2, cW),
        lengthMm: Math.max(2, cL),
        heightMm: Math.max(2, cH),
        massG: Math.max(0.5, cMass),
        allowOverhang: cAllowOverhang,
        unitPriceInr,
      },
      true
    );
    setCName('');
    setCNote('');
    setCPrice('');
  };

  return (
    <div className="p-3 space-y-4">
      {/* Baseplate / Hub Quick Edit Button */}
      <button
        type="button"
        onClick={() => selectPart('chassis', 'chassis')}
        className={`w-full border border-black px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider transition-none ${
          selectedKind === 'chassis'
            ? 'bg-black text-white'
            : 'bg-white text-black hover:bg-black hover:text-white'
        }`}
      >
        [ EDIT BASEPLATE / HUB ]
      </button>

      {/* Collapsible Custom Component Builder */}
      <div className="border border-black bg-white">
        <button
          type="button"
          onClick={() => setCustomOpen((o) => !o)}
          className="flex w-full items-center justify-between px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-black hover:bg-black/5"
        >
          <span>[ + CUSTOM COMPONENT ]</span>
          {customOpen ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>

        {customOpen && (
          <form
            onSubmit={handleCreateCustom}
            className="border-t border-black p-2.5 space-y-2.5"
          >
            <label className="block">
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                NAME *
              </span>
              <input
                type="text"
                required
                placeholder="e.g. GPS M8N"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="w-full border border-black bg-white px-2 py-1 font-mono text-xs text-black focus:outline-none"
              />
            </label>

            <div>
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                FUNCTIONAL CLASS
              </span>
              <div className="grid grid-cols-3 border border-black divide-x divide-y divide-black">
                {CUSTOM_ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleRoleChange(r.id)}
                    className={`py-1 font-mono text-[9px] font-semibold uppercase tracking-tight transition-none ${
                      cRole === r.id
                        ? 'bg-black text-white'
                        : 'bg-white text-black hover:bg-black/10'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                WORK / FUNCTION NOTE
              </span>
              <input
                type="text"
                placeholder="e.g. GNSS + Compass"
                value={cNote}
                onChange={(e) => setCNote(e.target.value)}
                className="w-full border border-black bg-white px-2 py-1 font-mono text-xs text-black focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-3 gap-1.5">
              <label className="block">
                <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                  W (mm)
                </span>
                <input
                  type="number"
                  min={2}
                  step={1}
                  value={cW}
                  onChange={(e) => setCW(parseFloat(e.target.value) || 2)}
                  className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                  L (mm)
                </span>
                <input
                  type="number"
                  min={2}
                  step={1}
                  value={cL}
                  onChange={(e) => setCL(parseFloat(e.target.value) || 2)}
                  className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                  H (mm)
                </span>
                <input
                  type="number"
                  min={2}
                  step={1}
                  value={cH}
                  onChange={(e) => setCH(parseFloat(e.target.value) || 2)}
                  className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5 items-end">
              <label className="block">
                <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                  MASS (g)
                </span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={cMass}
                  onChange={(e) => setCMass(parseFloat(e.target.value) || 0.5)}
                  className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-wider text-black/70">
                  COST (₹)
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="Opt"
                  value={cPrice}
                  onChange={(e) => setCPrice(e.target.value)}
                  className="w-full border border-black bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums placeholder:text-black/35 focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => setCAllowOverhang((v) => !v)}
                className={`border border-black px-1.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                  cAllowOverhang ? 'bg-black text-white' : 'bg-white text-black'
                }`}
              >
                {cAllowOverhang ? 'OVH: ALLOW' : 'OVH: FLAG'}
              </button>
            </div>

            <button
              type="submit"
              className="w-full border border-black bg-black px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black transition-none"
            >
              SAVE &amp; ADD TO CANVAS
            </button>

            {customTemplates.length > 0 && (
              <div className="border-t border-black pt-2 space-y-1">
                <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-black/60">
                  SAVED CUSTOM LIBRARY ({customTemplates.length})
                </div>
                {customTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between border border-black px-2 py-1"
                  >
                    <div className="min-w-0 pr-1">
                      <div className="truncate font-mono text-[10px] font-semibold">
                        {tpl.name}
                      </div>
                      <div className="font-mono text-[9px] text-black/60 tabular-nums">
                        {tpl.widthMm}×{tpl.lengthMm}×{tpl.heightMm}mm · {tpl.massG}g
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => spawnCustomTemplate(tpl.id)}
                        className="border border-black px-1.5 py-0.5 font-mono text-[9px] font-semibold hover:bg-black hover:text-white"
                      >
                        + ADD
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomTemplate(tpl.id)}
                        aria-label={`Delete ${tpl.name}`}
                        className="border border-black/40 px-1.5 py-0.5 font-mono text-[9px] hover:bg-black hover:text-white"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>
        )}
      </div>

      {/* Part Catalog */}
      <div>
        <div className="mb-2 flex items-center justify-between border-b border-black pb-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider">
            PART CATALOG
          </h2>
          <span className="font-mono text-[10px] text-black/60">6 TYPES</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {PART_CATALOG.map((item) => (
            <div
              key={item.category}
              className="flex items-center justify-between border border-black bg-white px-2.5 py-1.5"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-tight text-black">
                  {item.label}
                </div>
                <div className="font-mono text-[10px] text-black/60 tabular-nums">
                  {item.spec}
                </div>
              </div>
              <button
                type="button"
                onClick={() => addComponent(item.category)}
                className="ml-2 flex shrink-0 items-center gap-1 border border-black bg-white px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
              >
                <Plus className="h-3 w-3" />
                ADD
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Placed Components */}
      <div>
        <div className="mb-2 flex items-center justify-between border-b border-black pb-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider">
            PLACED COMPONENTS
          </h2>
          <span className="font-mono text-[10px] tabular-nums text-black/60">
            {components.length}
          </span>
        </div>
        {components.length === 0 ? (
          <div className="border border-dashed border-black/40 p-3 text-center font-mono text-[11px] text-black/60">
            NO COMPONENTS PLACED
          </div>
        ) : (
          <div className="space-y-1">
            {components.map((comp) => {
              const isSelected =
                selectedKind === 'component' && selectedId === comp.id;
              return (
                <div
                  key={comp.id}
                  className={`flex items-center justify-between border border-black px-2 py-1.5 ${
                    isSelected ? 'bg-black text-white' : 'bg-white text-black'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectPart(comp.id, 'component')}
                    className="flex min-w-0 flex-1 items-center justify-between text-left"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5 truncate text-xs font-semibold">
                        <span className="truncate">{comp.name}</span>
                        {comp.locked && <Lock className="h-3 w-3 shrink-0" />}
                      </div>
                      <div
                        className={`font-mono text-[10px] tabular-nums ${
                          isSelected ? 'text-white/80' : 'text-black/60'
                        }`}
                      >
                        {comp.category.toUpperCase()} · {comp.massG}g · ({comp.x}, {comp.y})
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeComponent(comp.id)}
                    className={`ml-1.5 shrink-0 border p-1 transition-none ${
                      isSelected
                        ? 'border-white text-white hover:bg-white hover:text-black'
                        : 'border-black/30 text-black hover:border-black hover:bg-black hover:text-white'
                    }`}
                    title={`Remove ${comp.name}`}
                    aria-label={`Remove ${comp.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Frame Arms */}
      <div>
        <div className="mb-2 flex items-center justify-between border-b border-black pb-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider">
            FRAME ARMS
          </h2>
          <span className="font-mono text-[10px] tabular-nums text-black/60">
            {arms.length}
          </span>
        </div>
        {arms.length === 0 ? (
          <div className="border border-dashed border-black/40 p-3 text-center font-mono text-[11px] text-black/60">
            NO FRAME ARMS
          </div>
        ) : (
          <div className="space-y-1">
            {arms.map((arm) => {
              const isSelected = selectedKind === 'arm' && selectedId === arm.id;
              return (
                <button
                  key={arm.id}
                  type="button"
                  onClick={() => selectPart(arm.id, 'arm')}
                  className={`flex w-full items-center justify-between border border-black px-2 py-1.5 text-left ${
                    isSelected ? 'bg-black text-white' : 'bg-white text-black hover:bg-black/5'
                  }`}
                >
                  <span className="text-xs font-semibold truncate">{arm.name}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isSelected ? 'text-white/80' : 'text-black/60'
                    }`}
                  >
                    {arm.material} · {arm.crossSection.kind}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
