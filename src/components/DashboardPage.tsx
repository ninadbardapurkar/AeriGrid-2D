import React, { useMemo, useState } from 'react';
import { getSafePortalLinks, PORTAL_CONFIG } from '../config/portal';
import {
  APP_VERSION,
  getDesktopReleaseUrls,
  isDesktopRuntime,
} from '../config/release';
import { buildBomSummary, formatInr } from '../engine/bom';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useAuthStore } from '../store/useAuthStore';
import { useIterationsStore } from '../store/useIterationsStore';
import { useProjectStore } from '../store/useProjectStore';
import { AeroGridLogo } from './AeroGridLogo';
import { AssembleText } from './AssembleText';
import { BeginnerGuideSection } from './BeginnerGuideSection';
import { InteractiveCadGrid } from './InteractiveCadGrid';
import { LegalPolicyModal } from './LegalPolicyModal';
import { ProUpgradeModal } from './ProUpgradeModal';
import { ReviewsSection } from './ReviewsSection';

export interface DashboardPageProps {
  onLaunchStudio: () => void;
  onOpenLogin: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onLaunchStudio,
  onOpenLogin,
}) => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const iterations = useIterationsStore((s) => s.iterations);

  const user = useAuthStore((s) => s.user);
  const isPro = useAuthStore((s) => s.isPro);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const syncErrorMessage = useAuthStore((s) => s.syncErrorMessage);
  const signOut = useAuthStore((s) => s.signOut);

  const { canInstall, isStandalone, promptInstall } = usePwaInstall();
  const desktopRuntime = isDesktopRuntime() || isStandalone;

  const [replayKey, setReplayKey] = useState(0);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [pwaHintOpen, setPwaHintOpen] = useState(false);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const bomSummary = useMemo(
    () => buildBomSummary(project, analysis),
    [project, analysis]
  );

  const releaseUrls = useMemo(
    () => getDesktopReleaseUrls(PORTAL_CONFIG.githubRepoSlug),
    []
  );
  const portalLinks = useMemo(() => getSafePortalLinks(PORTAL_CONFIG), []);

  const hasIssues =
    analysis.propClips.length > 0 ||
    analysis.unstableHover ||
    analysis.chassis.overhangIds.length > 0 ||
    analysis.vibration.worstStatus === 'RESONANCE' ||
    (analysis.minSafetyFactor !== null && analysis.minSafetyFactor < 2.0);
  const statusLabel = hasIssues ? 'CHECK ALERTS' : 'FLIGHT READY';

  const isSignedIn = Boolean(user);
  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email ||
    'Guest Builder';
  const tierBadge = isPro
    ? 'PRO ✓'
    : isSignedIn
      ? 'EARLY ACCESS'
      : 'GUEST TRIAL';
  const syncBadge =
    syncStatus === 'synced'
      ? 'CLOUD SYNCED'
      : syncStatus === 'syncing'
        ? 'SYNCING...'
        : syncStatus === 'error'
          ? 'SYNC ERROR'
          : 'LOCAL';

  return (
    <div className="dashboard-matrix relative min-h-screen w-full bg-white text-black overflow-x-hidden">
      <InteractiveCadGrid />

      {/* Main 12-Column Swiss Hairline Matrix */}
      <div className="relative z-10 mx-auto max-w-[1440px] min-h-screen flex flex-col border-x border-[#E5E5E5]">
        {/* ROW 1 — Split Header */}
        <header className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#E5E5E5] bg-white/80">
          <div className="lg:col-span-4 flex items-center justify-between gap-2 px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-[#E5E5E5]">
            <div className="flex items-center gap-2.5 min-w-0">
              <AeroGridLogo
                key={`logo-${replayKey}`}
                size={24}
                className="shrink-0"
              />
              <span className="dashboard-display text-lg font-bold tracking-tight truncate">
                <AssembleText text="AeroGrid 2D" replayKey={replayKey} />
              </span>
              <span className="dashboard-mono shrink-0 border border-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                v{APP_VERSION}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              title="Replay assembly animation"
              aria-label="Replay assembly animation"
              className="dashboard-mono shrink-0 border border-black bg-white px-2 py-0.5 text-xs font-bold text-black hover:bg-black hover:text-white"
            >
              ↻
            </button>
          </div>

          <div className="lg:col-span-8 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <button
              type="button"
              onClick={onLaunchStudio}
              className="dashboard-mono text-xs tabular-nums space-y-0.5 min-w-0 text-left hover:underline"
            >
              <div className="font-bold uppercase tracking-wider truncate">
                LAST EDITED: {project.name}
              </div>
              <div className="text-[#666666]">
                {Math.round(analysis.auwG)}g · {analysis.twRatio.toFixed(2)}:1
                T:W · {statusLabel}
              </div>
            </button>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isSignedIn ? (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="dashboard-mono border border-black bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                >
                  [ SIGN IN ]
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="dashboard-mono border border-black bg-black px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white max-w-[180px] truncate">
                    {displayName} · {isPro ? 'PRO' : 'EARLY ACCESS'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="dashboard-mono border border-black bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                  >
                    [ SIGN OUT ]
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onLaunchStudio}
                className="dashboard-mono border border-black bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
              >
                Resume in Studio →
              </button>
            </div>
          </div>
        </header>

        {/* ROW 2 — Hero Cell (8 cols) + Account & Support Rail (4 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 flex-1 border-b border-[#E5E5E5]">
          {/* Left Hero Cell */}
          <div className="lg:col-span-8 flex flex-col justify-center px-6 py-12 lg:px-12 lg:py-16 border-b lg:border-b-0 lg:border-r border-[#E5E5E5] bg-white/75">
            <div className="max-w-2xl space-y-6">
              <div className="dashboard-mono text-[11px] uppercase tracking-widest text-[#666666]">
                PARAMETRIC UAV CAD &amp; PHYSICS WORKBENCH
              </div>

              <h1 className="dashboard-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-black">
                <AssembleText
                  text="Design and test your drone before you build."
                  replayKey={replayKey}
                />
              </h1>

              <p className="text-base sm:text-lg text-[#666666] leading-relaxed max-w-xl">
                1:1 mm 2D CAD, structural physics, Indian BOM costing, and
                ArduPilot tuning in one place.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onLaunchStudio}
                  className="dashboard-mono border border-black bg-black px-5 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
                >
                  Launch CAD Studio →
                </button>

                <a
                  href={releaseUrls.releasesPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dashboard-mono border border-black bg-white px-5 py-3 text-xs font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                >
                  Download Windows .EXE
                </a>
              </div>

              <div className="pt-1">
                {desktopRuntime ? (
                  <span className="dashboard-mono text-xs text-[#666666]">
                    Installed · Running in standalone mode ✓
                  </span>
                ) : canInstall ? (
                  <button
                    type="button"
                    onClick={() => void promptInstall()}
                    className="dashboard-mono text-xs underline underline-offset-4 text-black hover:bg-black hover:text-white px-1 py-0.5 -ml-1"
                  >
                    Install as an offline browser app (PWA)
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setPwaHintOpen((v) => !v)}
                      className="dashboard-mono text-xs underline underline-offset-4 text-[#666666] hover:text-black"
                    >
                      Install as an offline browser app (PWA)
                    </button>
                    {pwaHintOpen && (
                      <div className="dashboard-mono border border-black bg-white px-3 py-1.5 text-[11px] text-black max-w-md">
                        Use your browser address bar Install icon to install
                        offline.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Account & Support Rail */}
          <aside className="lg:col-span-4 flex flex-col justify-between bg-white/85 divide-y divide-[#E5E5E5]">
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="dashboard-display text-base font-bold break-words">
                    {displayName}
                  </div>
                  {isSignedIn && user?.email && (
                    <div className="dashboard-mono text-[10px] text-[#666666] break-all">
                      {user.email}
                    </div>
                  )}
                </div>
                <span
                  className={`dashboard-mono shrink-0 border border-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    isSignedIn || isPro
                      ? 'bg-black text-white'
                      : 'bg-white text-black'
                  }`}
                >
                  [ {tierBadge} ]
                </span>
              </div>

              <div className="dashboard-mono border border-[#E5E5E5] divide-y divide-[#E5E5E5] text-xs">
                <div className="px-3 py-2 space-y-0.5">
                  <span className="block text-[10px] uppercase tracking-wider text-[#666666]">
                    ACTIVE FRAME
                  </span>
                  <span className="block font-bold break-words">
                    {project.name}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 tabular-nums">
                  <span className="text-[#666666]">Saved Versions</span>
                  <span className="font-bold">{iterations.length}</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 tabular-nums">
                  <span className="text-[#666666]">Est. BOM</span>
                  <span className="font-bold">
                    {formatInr(bomSummary.totalBuildCostInr)}
                  </span>
                </div>
                <div
                  className="flex items-center justify-between gap-2 px-3 py-2"
                  title={
                    syncStatus === 'error' && syncErrorMessage
                      ? syncErrorMessage
                      : undefined
                  }
                >
                  <span className="text-[#666666]">Sync Status</span>
                  <span className="font-bold">{syncBadge}</span>
                </div>
              </div>

              <div className="space-y-2">
                {!isSignedIn ? (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="dashboard-mono w-full border border-black bg-black py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
                  >
                    [ SIGN IN / REGISTER ]
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="dashboard-mono w-full border border-black bg-white py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                  >
                    [ SIGN OUT ]
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setProModalOpen(true)}
                  className="dashboard-mono w-full border border-black bg-white py-2 text-[11px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                >
                  [ EARLY ACCESS · PRO FEATURES ]
                </button>
              </div>
            </div>

            <div className="p-6 space-y-3">
              <div className="dashboard-mono text-[10px] font-bold uppercase tracking-widest text-[#666666]">
                Support links
              </div>
              <div className="flex flex-col divide-y divide-[#E5E5E5] border border-[#E5E5E5]">
                {portalLinks.youtubeUrl && (
                  <a
                    href={portalLinks.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dashboard-mono flex items-center justify-between px-3 py-2.5 text-xs font-medium hover:bg-[#F5F5F5]"
                  >
                    <span>YouTube Guide</span>
                    <span>↗</span>
                  </a>
                )}
                {portalLinks.dmUrl && (
                  <a
                    href={portalLinks.dmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dashboard-mono flex items-center justify-between px-3 py-2.5 text-xs font-medium hover:bg-[#F5F5F5]"
                  >
                    <span>Direct Message</span>
                    <span>↗</span>
                  </a>
                )}
                {portalLinks.callUrl && (
                  <a
                    href={portalLinks.callUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dashboard-mono flex items-center justify-between px-3 py-2.5 text-xs font-medium hover:bg-[#F5F5F5]"
                  >
                    <span>Book a Call</span>
                    <span>↗</span>
                  </a>
                )}
              </div>
            </div>
          </aside>
        </section>

        {/* ROW 3 — 3-Cell Hairline Capability Matrix */}
        <section className="grid grid-cols-1 md:grid-cols-3 border-b border-[#E5E5E5] bg-white/75 divide-y md:divide-y-0 md:divide-x divide-[#E5E5E5]">
          <div className="p-6 space-y-2 hover:bg-[#F5F5F5]/80 transition-none">
            <div className="dashboard-mono text-xs font-bold uppercase tracking-wider">
              01 · 2D CAD &amp; DXF
            </div>
            <p className="text-sm text-[#666666] leading-relaxed">
              Shape custom frames, verify prop clearance, and export 1:1 mm DXF
              for Onshape.
            </p>
          </div>
          <div className="p-6 space-y-2 hover:bg-[#F5F5F5]/80 transition-none">
            <div className="dashboard-mono text-xs font-bold uppercase tracking-wider">
              02 · Stress &amp; Vibration
            </div>
            <p className="text-sm text-[#666666] leading-relaxed">
              Check live COM balance, arm bending gradients, and resonance
              frequencies.
            </p>
          </div>
          <div className="p-6 space-y-2 hover:bg-[#F5F5F5]/80 transition-none">
            <div className="dashboard-mono text-xs font-bold uppercase tracking-wider">
              03 · BOM &amp; ArduPilot
            </div>
            <p className="text-sm text-[#666666] leading-relaxed">
              Track Indian component costs in ₹ and export ready-to-tune .param
              files.
            </p>
          </div>
        </section>

        {/* Sprint 2.2: Interactive Beginner Guide & Builder Reviews */}
        <BeginnerGuideSection onLaunchStudio={onLaunchStudio} />
        <ReviewsSection />

        {/* ROW 4 — Footer Strip */}
        <footer className="bg-white px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 dashboard-mono text-xs text-[#666666]">
          <span>AeroGrid 2D · Built for UAV engineers</span>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => scrollToSection('beginner-guide')}
              className="hover:text-black underline underline-offset-4"
            >
              Beginner Guide
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('customer-reviews')}
              className="hover:text-black underline underline-offset-4"
            >
              Customer Reviews
            </button>
            <button
              type="button"
              onClick={() => setLegalModalOpen(true)}
              className="hover:text-black underline underline-offset-4"
            >
              Terms · Privacy · Refunds
            </button>
            {portalLinks.githubUrl && (
              <a
                href={portalLinks.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-black underline underline-offset-4"
              >
                GitHub ↗
              </a>
            )}
          </div>
        </footer>
      </div>

      <ProUpgradeModal
        open={proModalOpen}
        onClose={() => setProModalOpen(false)}
        onGoToLogin={onOpenLogin}
      />
      <LegalPolicyModal
        open={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
      />
    </div>
  );
};
