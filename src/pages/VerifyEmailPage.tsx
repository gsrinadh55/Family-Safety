import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { formatAuthError, useAuth } from '../contexts/AuthContext';

export const VerifyEmailPage: React.FC = () => {
  const { firebaseUser, resendVerificationEmail, refreshVerificationStatus, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCheck = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const ok = await refreshVerificationStatus();
      if (ok) {
        navigate('/dashboard');
      } else {
        setMessage('Email is not verified yet. Please click the verification link in your inbox and try again.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setError(null);
    try {
      await resendVerificationEmail();
      setMessage('Verification link resent! Please check your inbox and spam folder.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
        <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-5">
          <MailCheck className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Verify your email address
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
          To protect your family&apos;s location privacy, Firestore security rules require a verified
          email address before accessing family data. We sent a verification link to{' '}
          <strong className="text-slate-900 dark:text-white">{firebaseUser?.email}</strong>.
        </p>

        {message && (
          <div className="mb-4 p-3.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="mb-4 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-xs">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleCheck}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            I&apos;ve Verified My Email — Continue
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="w-full py-2.5 px-4 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Resend Verification Email
          </button>

          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out or use Google Sign-In instead
          </button>
        </div>
      </div>
    </div>
  );
};
