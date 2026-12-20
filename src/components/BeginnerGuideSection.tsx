import React, { useEffect, useState } from 'react';
import { GUIDE_STEPS } from '../engine/guide';
import { GuideCadAnimation } from './GuideCadAnimation';

export interface BeginnerGuideSectionProps {
  onLaunchStudio: () => void;
}

export const BeginnerGuideSection: React.FC<BeginnerGuideSectionProps> = ({
  onLaunchStudio,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const activeStep = GUIDE_STEPS[activeIndex] ?? GUIDE_STEPS[0];

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % GUIDE_STEPS.length);
    }, activeStep.durationMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, activeIndex, activeStep.durationMs]);

  const handleSelectStep = (idx: number) => {
    setIsPlaying(false);
    setActiveIndex(idx);
  };

  const handlePrev = () => {
    setIsPlaying(false);
    setActiveIndex((prev) => (prev - 1 + GUIDE_STEPS.length) % GUIDE_STEPS.length);
  };

  const handleNext = () => {
    setIsPlaying(false);
    setActiveIndex((prev) => (prev + 1) % GUIDE_STEPS.length);
  };

  return (
    <section
      id="beginner-guide"
      aria-label="Interactive Beginner Guide"
      className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#E5E5E5] bg-white"
    >
      {/* Left 5-col Step Controller */}
      <div className="lg:col-span-5 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E5E5E5]">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E5] px-5 py-3.5">
            <h2 className="dashboard-mono text-xs font-bold uppercase tracking-wider">
              04 // STEP-BY-STEP BEGINNER GUIDE
            </h2>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className={`dashboard-mono border border-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isPlaying
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black hover:text-white'
              }`}
            >
              {isPlaying ? '[ ❚❚ PAUSE ]' : '[ ▶ AUTO-PLAY ]'}
            </button>
          </div>

          <div className="divide-y divide-[#E5E5E5]">
            {GUIDE_STEPS.map((step, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleSelectStep(idx)}
                  className={`relative w-full px-5 py-3.5 text-left transition-none ${
                    isActive
                      ? 'bg-[#F5F5F5] text-black'
                      : 'bg-transparent text-black hover:bg-[#F5F5F5]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="dashboard-mono text-[11px] font-bold text-[#666666]">
                        {step.indexLabel}
                      </span>
                      <span className="dashboard-display text-sm font-bold truncate">
                        {step.title}
                      </span>
                    </div>
                    <span className="dashboard-mono text-xs font-bold">
                      {isActive ? '■' : '□'}
                    </span>
                  </div>
                  {isActive && (
                    <div className="mt-2 h-[2px] w-full bg-[#E5E5E5]">
                      <div className="h-full w-full bg-black" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Navigation Bar */}
        <div className="border-t border-[#E5E5E5] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrev}
              className="dashboard-mono border border-black bg-white px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
            >
              [ ← PREV ]
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="dashboard-mono border border-black bg-white px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
            >
              [ NEXT → ]
            </button>
          </div>

          <button
            type="button"
            onClick={onLaunchStudio}
            className="dashboard-mono border border-black bg-black px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
          >
            [ TRY IN STUDIO → ]
          </button>
        </div>
      </div>

      {/* Right 7-col Animated CAD Viewport */}
      <div className="lg:col-span-7 p-6 space-y-4 flex flex-col justify-center">
        <GuideCadAnimation activeStep={activeStep.id} />

        <div className="space-y-2">
          <p className="text-sm text-black leading-relaxed">
            {activeStep.summary}
          </p>
          <div className="dashboard-mono border border-black bg-[#F5F5F5] px-3 py-2 text-[11px] text-black">
            <span className="font-bold">CAD TIP:</span> {activeStep.cadTip}
          </div>
        </div>
      </div>
    </section>
  );
};
