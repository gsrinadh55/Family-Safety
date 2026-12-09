import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, KeyRound, Moon, Save, Shield, Sun } from 'lucide-react';
import { useAuth, formatAuthError } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { useTheme } from '../contexts/ThemeContext';
import { Avatar } from '../components/Avatar';
import { UserRole } from '../types/safety';

export const ProfileSettingsPage: React.FC = () => {
  const { profile, updateMyProfile, sendPasswordReset } = useAuth();
  const { pushToast } = useSafetyData();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl || '');
  const [role, setRole] = useState<UserRole>(profile?.role || 'member');
  const [accessibilityMode, setAccessibilityMode] = useState(
    Boolean(profile?.accessibilityMode)
  );
  const [retentionDays, setRetentionDays] = useState<7 | 14 | 30>(
    profile?.retentionDays || 14
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setPhone(profile.phone);
    setPhotoUrl(profile.photoUrl);
    setRole(profile.role);
    setAccessibilityMode(profile.accessibilityMode);
    setRetentionDays(profile.retentionDays);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedBanner(false);
    try {
      await updateMyProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        photoUrl: photoUrl.trim(),
        role,
        accessibilityMode,
        retentionDays,
      });
      setSavedBanner(true);
      pushToast({
        tone: 'success',
        title: 'Settings saved',
        body: 'Your profile and safety preferences have been updated.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!profile?.email) return;
    setError(null);
    setResetMsg(null);
    try {
      await sendPasswordReset(profile.email);
      setResetMsg(`Password reset email sent to ${profile.email}.`);
    } catch (err) {
      setError(formatAuthError(err));
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <Avatar name={fullName || profile?.fullName || 'User'} photoUrl={photoUrl} size="xl" />
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Personal Profile & Safety Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Account email: <span className="font-mono">{profile?.email}</span>
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-sm">
            {error}
          </div>
        )}

        {savedBanner && (
          <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Profile preferences saved to Firestore.</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label htmlFor="prof-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Phone number (for family contact & SOS)
            </label>
            <input
              id="prof-phone"
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555-0199"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-role" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Primary workspace role
            </label>
            <select
              id="prof-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="member">Family Member / Location Sharer</option>
              <option value="admin">Family Administrator / Monitor</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-retention" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Location history retention window
            </label>
            <select
              id="prof-retention"
              value={retentionDays}
              onChange={(e) => setRetentionDays(Number(e.target.value) as 7 | 14 | 30)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="prof-photo" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Profile photo URL (optional)
          </label>
          <input
            id="prof-photo"
            type="url"
            maxLength={500}
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={accessibilityMode}
            onChange={(e) => setAccessibilityMode(e.target.checked)}
            className="mt-1 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
          />
          <span className="text-sm text-slate-700 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-teal-600" />
              Easy-Read & Non-Verbal Accessibility Mode
            </strong>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enlarges typography, buttons, and spacing across all pages for elderly users or people
              with visual/communication difficulties.
            </span>
          </span>
        </label>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Appearance & Account Security */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
            Appearance
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Choose Light Mode or Dark Mode for comfortable viewing day or night.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                theme === 'light'
                  ? 'bg-[#0F2140] text-white border-[#0F2140]'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Sun className="w-4 h-4" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                theme === 'dark'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Moon className="w-4 h-4" />
              Dark Mode
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-600" />
            Password & Security
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Send a Firebase password reset link to your registered email address.
          </p>
          <button
            type="button"
            onClick={handlePasswordReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Send Password Reset Email
          </button>
          {resetMsg && (
            <p className="text-xs text-teal-700 dark:text-teal-400 mt-3 font-medium">{resetMsg}</p>
          )}
        </div>
      </div>
    </div>
  );
};
