import React, { useState } from 'react';
import { getSafePortalLinks, PORTAL_CONFIG } from '../config/portal';
import { PRO_PRICE_INR } from '../engine/entitlements';

export interface LegalPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

type PolicyTab = 'terms' | 'privacy' | 'refund' | 'contact';

const TABS: Array<{ id: PolicyTab; label: string }> = [
  { id: 'terms', label: 'TERMS' },
  { id: 'privacy', label: 'PRIVACY' },
  { id: 'refund', label: 'REFUND POLICY' },
  { id: 'contact', label: 'CONTACT' },
];

export const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  open,
  onClose,
}) => {
  const [tab, setTab] = useState<PolicyTab>('terms');
  const links = getSafePortalLinks(PORTAL_CONFIG);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Legal & Compliance Policies"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 dashboard-matrix"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg border border-black bg-white text-black"
      >
        <div className="flex items-center justify-between border-b border-black bg-black px-4 py-2.5 text-white">
          <span className="dashboard-mono text-xs font-bold uppercase tracking-wider">
            AEROGRID 2D · LEGAL &amp; POLICIES
          </span>
          <button
            type="button"
            onClick={onClose}
            className="dashboard-mono border border-white px-2 py-0.5 text-[10px] font-bold uppercase hover:bg-white hover:text-black"
          >
            [ × CLOSE ]
          </button>
        </div>

        <div className="grid grid-cols-4 border-b border-black divide-x divide-black dashboard-mono">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 text-[9.5px] font-bold uppercase tracking-wider ${
                tab === t.id
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-[#F5F5F5]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-3 text-xs leading-relaxed text-black">
          {tab === 'terms' && (
            <div className="space-y-2">
              <div className="dashboard-mono font-bold uppercase">
                Terms of Service
              </div>
              <p className="text-[#666666]">
                AeroGrid 2D provides preliminary 2D CAD, Rayleigh-Ritz cantilever
                estimates, and initial ArduPilot starting tunes. Always perform
                bench checks with propellers removed and validate structural
                integrity before flight.
              </p>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-2">
              <div className="dashboard-mono font-bold uppercase">
                Privacy Policy
              </div>
              <p className="text-[#666666]">
                Guest designs are stored locally in your browser. When signed in,
                only your email, display name, saved design iterations, and
                submitted builder reviews are stored in Supabase with row-level
                security. We never sell user data.
              </p>
            </div>
          )}

          {tab === 'refund' && (
            <div className="space-y-2">
              <div className="dashboard-mono font-bold uppercase">
                Refund &amp; Cancellation Policy
              </div>
              <p className="text-[#666666]">
                During Early Access, all Pro features are unlocked free for
                signed-in builders. Once ₹{PRO_PRICE_INR} Lifetime Pro billing
                activates post-beta, full refunds are honored within 7 days of
                purchase if exports or cloud sync fail to function as documented.
              </p>
            </div>
          )}

          {tab === 'contact' && (
            <div className="space-y-2">
              <div className="dashboard-mono font-bold uppercase">
                Contact &amp; Support
              </div>
              <p className="text-[#666666]">
                Reach the AeroGrid 2D engineering team directly via GitHub
                Issues, Direct Message, or Book a Call in the Dashboard Support
                rail.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 dashboard-mono text-[10.5px]">
                {links.githubUrl && (
                  <a
                    href={links.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border border-black px-2.5 py-1 font-bold hover:bg-black hover:text-white"
                  >
                    GITHUB ↗
                  </a>
                )}
                {links.dmUrl && (
                  <a
                    href={links.dmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border border-black px-2.5 py-1 font-bold hover:bg-black hover:text-white"
                  >
                    DIRECT MESSAGE ↗
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
