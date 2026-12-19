import React from 'react';
import { useProjectStore } from '../store/useProjectStore';

export const AlertBanner: React.FC = () => {
  const analysis = useProjectStore((s) => s.analysis);

  const hasPropClip = analysis.propClips.length > 0;
  const hasLowSf =
    analysis.minSafetyFactor !== null && analysis.minSafetyFactor < 2.0;
  const hasUnstableHover = analysis.unstableHover;
  const overhangCount = analysis.chassis.overhangIds.length;
  const hasOverhang = overhangCount > 0;
  const hasSelfIntersection = analysis.chassis.isSelfIntersecting;

  if (
    !hasPropClip &&
    !hasLowSf &&
    !hasUnstableHover &&
    !hasOverhang &&
    !hasSelfIntersection
  ) {
    return null;
  }

  const maxOverlapMm = hasPropClip
    ? Math.max(...analysis.propClips.map((c) => c.overlapMm))
    : 0;

  return (
    <div
      role="alert"
      className="alert-hatch border-b border-black px-3 py-2 flex flex-wrap items-center gap-1.5 shrink-0"
    >
      {hasSelfIntersection && (
        <span className="bg-black text-white font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 tabular-nums">
          SELF-INTERSECTING HUB
        </span>
      )}
      {hasOverhang && (
        <span className="bg-black text-white font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 tabular-nums">
          OVERHANG ×{overhangCount}
        </span>
      )}
      {hasPropClip && (
        <span className="bg-black text-white font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 tabular-nums">
          PROP CLIP ×{analysis.propClips.length} ({maxOverlapMm.toFixed(1)}mm)
        </span>
      )}
      {hasLowSf && analysis.minSafetyFactor !== null && (
        <span className="bg-black text-white font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 tabular-nums">
          ARM SF {analysis.minSafetyFactor.toFixed(2)} &lt; 2.0
        </span>
      )}
      {hasUnstableHover && (
        <span className="bg-black text-white font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 tabular-nums">
          UNSTABLE HOVER
        </span>
      )}
    </div>
  );
};
