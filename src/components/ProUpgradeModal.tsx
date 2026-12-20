import React from 'react';
import {
  FREE_TRIAL_MAX_VERSIONS,
  PRO_PRICE_INR,
  ProFeatureKey,
} from '../engine/entitlements';
import { useAuthStore } from '../store/useAuthStore';

export interface ProUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  onGoToLogin?: () => void;
}

const FEATURE_ROW_KEY: Record<ProFeatureKey, string> = {
  cloud_sync: 'Multi-Device Cloud Sync',
  unlimited_versions: 'Version Snapshots',
  dxf_export: '1:1 mm Onshape .DXF Export',
  ardupilot_param: 'ArduPilot .PARAM Tune Export',
  bom_csv: 'Indian BOM .CSV Export',
};

const COMPARISON_ROWS: Array<{
  key?: ProFeatureKey;
  feature: string;
  free: string;
  pro: string;
}> = [
  { feature: '1:1 mm 2D CAD & Physics', free: 'UNLIMITED', pro: 'UNLIMITED' },
  {
    key: 'unlimited_versions',
    feature: 'Version Snapshots',
    free: `UP TO ${FREE_TRIAL_MAX_VERSIONS} LOCAL`,
    pro: 'UNLIMITED + CLOUD',
  },
  {
    key: 'dxf_export',
    feature: '1:1 mm Onshape .DXF Export',
    free: 'LOCKED',
    pro: 'UNLOCKED',
  },
  {
    key: 'ardupilot_param',
    feature: 'ArduPilot .PARAM Tune Export',
    free: 'LOCKED',
    pro: 'UNLOCKED',
  },
  {
    key: 'bom_csv',
    feature: 'Indian BOM .CSV Export',
    free: 'LOCKED',
    pro: 'UNLOCKED',
  },
  {
    key: 'cloud_sync',
    feature: 'Multi-Device Cloud Sync',
    free: 'LOCAL ONLY',
    pro: 'SUPABASE CLOUD',
  },
];

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({
  open,
  onClose,
  onGoToLogin,
}) => {
  const user = useAuthStore((s) => s.user);
  const isPro = useAuthStore((s) => s.isPro);
  const upgradeModalFeature = useAuthStore((s) => s.upgradeModalFeature);

  if (!open) return null;

  const isSignedIn = Boolean(user);
  const highlightedFeature = upgradeModalFeature
    ? FEATURE_ROW_KEY[upgradeModalFeature]
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Early Access & Pro Features"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 dashboard-matrix"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg border border-black bg-white text-black"
      >
        <div className="flex items-center justify-between border-b border-black bg-black px-4 py-2.5 text-white">
          <span className="dashboard-mono text-xs font-bold uppercase tracking-wider">
            AEROGRID 2D · EARLY ACCESS &amp; PRO (₹{PRO_PRICE_INR})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="dashboard-mono border border-white px-2 py-0.5 text-[10px] font-bold uppercase hover:bg-white hover:text-black"
          >
            [ × CLOSE ]
          </button>
        </div>

        <div className="p-4 space-y-4">
          {highlightedFeature && !isSignedIn && !isPro && (
            <div className="border border-black bg-[#F5F5F5] px-3 py-2 dashboard-mono text-[11px]">
              <span className="font-bold">{highlightedFeature}</span> is
              unlocked free during Early Access when you sign in.
            </div>
          )}

          <table className="w-full border-collapse border border-black dashboard-mono text-[10.5px]">
            <thead>
              <tr className="border-b border-black bg-[#F5F5F5]">
                <th className="py-2 px-2.5 text-left font-bold uppercase">
                  CAPABILITY
                </th>
                <th className="py-2 px-2.5 text-left font-bold uppercase">
                  GUEST TRIAL
                </th>
                <th className="py-2 px-2.5 text-left font-bold uppercase bg-black text-white">
                  EARLY ACCESS / PRO
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {COMPARISON_ROWS.map((row) => {
                const isHighlighted =
                  upgradeModalFeature && row.key === upgradeModalFeature;
                return (
                  <tr
                    key={row.feature}
                    className={isHighlighted ? 'bg-[#F5F5F5]' : undefined}
                  >
                    <td className="py-2 px-2.5 font-medium">{row.feature}</td>
                    <td className="py-2 px-2.5 text-[#666666]">{row.free}</td>
                    <td className="py-2 px-2.5 font-bold">{row.pro}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {isPro ? (
            <div className="border border-black bg-black px-3 py-2.5 text-center dashboard-mono text-xs font-bold uppercase tracking-wider text-white">
              [ PRO LIFETIME ACTIVE ✓ ]
            </div>
          ) : isSignedIn ? (
            <div className="space-y-2">
              <div className="border border-black bg-black px-3 py-2.5 text-center dashboard-mono text-xs font-bold uppercase tracking-wider text-white">
                [ EARLY ACCESS ACTIVE ✓ ]
              </div>
              <p className="dashboard-mono text-[10px] text-[#666666] leading-relaxed">
                All Pro exports and Supabase cloud sync are unlocked free during
                Early Access. ₹{PRO_PRICE_INR} Razorpay Lifetime Pro billing
                activates after beta.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {onGoToLogin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToLogin();
                  }}
                  className="dashboard-mono w-full border border-black bg-black py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
                >
                  [ SIGN IN FOR FREE EARLY ACCESS → ]
                </button>
              )}
              <p className="dashboard-mono text-[10px] text-[#666666] leading-relaxed">
                Sign in with Email or Google to unlock DXF, BOM CSV, ArduPilot
                .PARAM, and unlimited cloud-synced versions free during beta.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
