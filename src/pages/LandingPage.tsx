import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  Clock,
  Lock,
  MapPin,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { EMERGENCY_PRESETS } from '../types/safety';

const HERO_IMG = '/src/assets/images/hero_family_safety_1796746624816.jpg';
const ELDERLY_IMG = '/src/assets/images/elderly_care_mobile_1796746628447.jpg';
const PEACE_IMG = '/src/assets/images/family_peace_mind_1796746627935.jpg';

export const LandingPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-[#0F2140] dark:text-white whitespace-nowrap shrink-0"
          >
            Family Safety
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#how-it-works" className="hover:text-[#0F2140] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#features" className="hover:text-[#0F2140] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#emergency" className="hover:text-[#0F2140] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Emergency SOS
            </a>
            <a href="#privacy" className="hover:text-[#0F2140] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Privacy
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={firebaseUser ? '/dashboard' : '/register'}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
            >
              {firebaseUser ? 'Open Dashboard' : 'Get Started'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-4">
              Consent-First Family Location & Emergency Platform
            </p>
            <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight leading-[1.1] text-[#0F2140] dark:text-white text-balance mb-6">
              Your Family&apos;s Safety, Always Connected.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
              Stay connected with your loved ones through consent-based location sharing and instant
              emergency assistance. Built for parents, elderly family members, and caregivers who
              need clarity without surveillance.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                to={firebaseUser ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
              >
                {firebaseUser ? 'Go to Dashboard' : 'Get Started'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              {!firebaseUser && (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
                >
                  Log In
                </Link>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900 relative">
              <img
                src={HERO_IMG}
                alt="Multigenerational family walking comfortably together along a sunlit neighborhood walkway"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6 text-white">
                <p className="text-sm font-semibold">
                  Explicit permission at every step
                </p>
                <p className="text-xs text-slate-200 mt-1">
                  Parents and elders choose when to share live GPS and can stop with one tap.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Architectural Guarantees Strip */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-b border-slate-200 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="py-6 sm:px-6 first:sm:pl-0">
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2140] dark:text-white">
              100%
            </p>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-1">
              Opt-In Consent
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Administrators can never secretly enable another member&apos;s location.
            </p>
          </div>
          <div className="py-6 sm:px-6">
            <p className="text-2xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400">
              5 Presets
            </p>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-1">
              Non-Verbal SOS
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Large high-contrast buttons for elders and users unable to speak.
            </p>
          </div>
          <div className="py-6 sm:px-6">
            <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
              4 Stages
            </p>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-1">
              Verified Response
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Track SOS Sent, Received, Assistance Acknowledged, and Resolved.
            </p>
          </div>
          <div className="py-6 sm:px-6 last:sm:pr-0">
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2140] dark:text-white">
              Zero-Trust
            </p>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-1">
              Scoped Database Rules
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Firestore rules enforce per-contact authorization on every read and write.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-2">
              How It Works
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2140] dark:text-white text-balance">
              Four clear steps from invitation to peace of mind
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01.',
                title: 'Create Trusted Accounts',
                body: 'Parents register as Family Members and caregivers register as Family Administrators using verified authentication.',
              },
              {
                num: '02.',
                title: 'Invite & Accept',
                body: 'Send an email invitation. Connections only become active after the invited family member explicitly accepts.',
              },
              {
                num: '03.',
                title: 'Choose What to Share',
                body: 'Each person controls their own live GPS toggle and decides individually which contacts may view location or receive SOS alerts.',
              },
              {
                num: '04.',
                title: 'Respond Instantly',
                body: 'View clearly labeled LIVE or LAST KNOWN locations on OpenStreetMap and acknowledge SOS alerts in real time.',
              },
            ].map((step) => (
              <div key={step.num} className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <p className="text-sm font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 mb-3">
                  {step.num}
                </p>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Features Asymmetric Bento */}
      <section id="features" className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-2">
            Platform Capabilities
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2140] dark:text-white text-balance">
            Built for clarity when every minute matters
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-between">
            <div>
              <MapPin className="w-6 h-6 text-teal-700 dark:text-teal-400 mb-4" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
                Interactive Live Family Map
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                View authorized family members on an interactive Google Map with distinct markers,
                exact timestamps, GPS accuracy in meters, and one-tap navigation. Stale or paused
                coordinates are always marked as LAST KNOWN LOCATION — never misrepresented as live.
              </p>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 aspect-[16/9] bg-slate-100 dark:bg-slate-800">
              <img
                src={PEACE_IMG}
                alt="Family administrator calmly reviewing live family status on smartphone"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 flex-1">
              <UserCheck className="w-6 h-6 text-[#0F2140] dark:text-teal-400 mb-4" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                Granular Contact Permissions
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Separately toggle who can view your live location and who receives emergency SOS
                notifications. Revoking a contact takes effect immediately in Firestore security
                rules.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 flex-1">
              <Clock className="w-6 h-6 text-[#0F2140] dark:text-teal-400 mb-4" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                Transparent Location History
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                No hidden surveillance logs. Review shared check-ins with date, time, and map view,
                set a 7, 14, or 30-day retention preference, or delete any history record permanently.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Emergency SOS & Non-Verbal Accessibility Section */}
      <section id="emergency" className="bg-[#0F2140] text-white py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="inline-flex items-center gap-2 text-red-300 text-sm font-semibold mb-3">
                <AlertOctagon className="w-4 h-4" />
                Accessible Non-Verbal Emergency Assistance
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance mb-4">
                Designed for moments when calling or typing is too difficult
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
                Switch on Easy-Read mode for extra-large typography and high-contrast controls. One
                tap sends a clear emergency message with live GPS coordinates — and even if GPS is
                unavailable indoors, the SOS still delivers immediately.
              </p>

              <div className="space-y-2.5 mb-8">
                {EMERGENCY_PRESETS.map((preset) => (
                  <div
                    key={preset.type}
                    className="px-4 py-3 rounded-lg bg-white/10 border border-white/15 flex items-center justify-between gap-4"
                  >
                    <span className="text-sm font-bold tracking-wide text-white">
                      {preset.label}
                    </span>
                    <span className="text-xs text-slate-300 shrink-0">One-tap alert</span>
                  </div>
                ))}
              </div>

              <div>
                <Link
                  to={firebaseUser ? '/sos' : '/register'}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors whitespace-nowrap"
                >
                  Set Up Emergency Contacts
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-white/15 bg-slate-900">
                <img
                  src={ELDERLY_IMG}
                  alt="Older parent seated by a sunlit window comfortably using a high-contrast large-text safety screen on a smartphone"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Security Transparency */}
      <section id="privacy" className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-2">
              Privacy & Security Architecture
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2140] dark:text-white text-balance mb-4">
              Honest browser safeguards with zero hidden tracking
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              We are transparent about how web geolocation works and enforce strict database
              isolation so your family&apos;s location never leaves your approved circle.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                No Secret Activation
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Location sharing starts OFF by default for every new connection. Only the account
                owner can enable GPS updates or grant viewing access.
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <Lock className="w-5 h-5 text-teal-700 dark:text-teal-400 mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                Browser Tracking Disclosure
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Web-based GPS updates run only while Family Safety is open in your browser with
                location permission granted. Tracking pauses automatically if the browser is closed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-10">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="text-base font-bold text-[#0F2140] dark:text-white">Family Safety</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Consent-based live location sharing & non-verbal emergency assistance. Not a
              replacement for local 911 / emergency medical dispatch.
            </p>
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-600 dark:text-slate-300">
            <Link to="/login" className="hover:text-[#0F2140] dark:hover:text-white transition-colors whitespace-nowrap">
              Log In
            </Link>
            <Link to="/register" className="hover:text-[#0F2140] dark:hover:text-white transition-colors whitespace-nowrap">
              Create Account
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
