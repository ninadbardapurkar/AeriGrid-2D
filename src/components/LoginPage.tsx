import React, { useEffect, useState } from 'react';
import { isCloudConfigured } from '../lib/supabase';
import { useAuthStore } from '../store/useAuthStore';
import { AeroGridLogo } from './AeroGridLogo';
import { InteractiveCadGrid } from './InteractiveCadGrid';

export interface LoginPageProps {
  onBack: () => void;
  onSuccess: (target: '/' | '/studio') => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onBack, onSuccess }) => {
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.authLoading);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const returnRouteAfterLogin = useAuthStore((s) => s.returnRouteAfterLogin);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      onSuccess(returnRouteAfterLogin ?? '/');
    }
  }, [user, returnRouteAfterLogin, onSuccess]);

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await signInWithGoogle();
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Google sign-in failed.');
      setSubmitting(false);
    }
  };

  return (
    <div className="dashboard-matrix relative min-h-screen w-full bg-white text-black flex flex-col justify-center items-center p-4">
      <InteractiveCadGrid interactive={false} />

      <div className="relative z-10 w-full max-w-md border border-black bg-white">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-black px-4 py-3">
          <button
            type="button"
            onClick={onBack}
            className="dashboard-mono border border-black bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white"
          >
            [ ← BACK TO DASHBOARD ]
          </button>
          <span className="dashboard-mono text-[10px] font-bold uppercase tracking-wider text-[#666666]">
            EARLY ACCESS
          </span>
        </div>

        {/* Brand Header */}
        <div className="border-b border-[#E5E5E5] px-5 py-5 flex items-start gap-3">
          <AeroGridLogo size={28} className="shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h1 className="dashboard-display text-lg font-bold tracking-tight">
              AeroGrid 2D Account
            </h1>
            <p className="dashboard-mono text-[11px] text-[#666666] leading-relaxed">
              Sign in with Google to unlock Early Access, cloud sync,
              DXF/.PARAM/BOM exports, and verified reviews.
            </p>
          </div>
        </div>

        {!isCloudConfigured && (
          <div className="border-b border-black bg-[#F5F5F5] px-5 py-2.5 dashboard-mono text-[10.5px] leading-relaxed">
            LOCAL-ONLY MODE: Cloud environment keys are not configured. Use{' '}
            <button
              type="button"
              onClick={onBack}
              className="underline font-bold"
            >
              Guest Trial
            </button>{' '}
            to continue offline.
          </div>
        )}

        {/* OAuth Action Body */}
        <div className="p-5 space-y-3.5">
          {errorMsg && (
            <div
              role="alert"
              className="border border-black bg-black px-3 py-2 dashboard-mono text-[11px] font-bold text-white"
            >
              ! {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={submitting || authLoading || !isCloudConfigured}
            onClick={() => void handleGoogle()}
            className="dashboard-mono w-full border border-black bg-black py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black disabled:opacity-40"
          >
            {submitting || authLoading
              ? '[ CONNECTING TO GOOGLE... ]'
              : '[ CONTINUE WITH GOOGLE ]'}
          </button>

          <p className="dashboard-mono text-[10px] text-[#666666] text-center leading-relaxed">
            Google OAuth protects AeroGrid 2D against automated signups.
          </p>
        </div>
      </div>
    </div>
  );
};
