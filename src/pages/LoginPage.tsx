import React, { useEffect, useState } from 'react';

export interface AuthSessionUser {
  email: string;
  name?: string;
  picture?: string;
  role: 'admin' | 'agent';
  provider?: 'local' | 'google';
  loggedInAt: string;
}

interface LoginPageProps {
  onLoggedIn: (user: AuthSessionUser, token: string) => void;
}

const ADMIN_DEFAULT_EMAIL = 'admin@smart-triage.local';
const SAVED_EMAILS = [
  ADMIN_DEFAULT_EMAIL,
  'support.lead@smart-triage.local',
  'triage.agent@smart-triage.local',
];

const BTN_PRIMARY =
  'transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none';

const BTN_GOOGLE =
  'transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md hover:border-slate-400 active:translate-y-0 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50';

const BTN_CHIP =
  'transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-xs active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50';

export function LoginPage({ onLoggedIn }: LoginPageProps): React.JSX.Element {
  const [recentEmails, setRecentEmails] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('triage_recent_emails') || '[]');
      return Array.isArray(saved) && saved.length > 0 ? saved : SAVED_EMAILS;
    } catch {
      return SAVED_EMAILS;
    }
  });
  const [email, setEmail] = useState<string>('support.lead@smart-triage.local');
  const [password, setPassword] = useState<string>('');
  const [autoLoginOnSelect, setAutoLoginOnSelect] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [googleLoading, setGoogleLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const isAdminAccount = normalizedEmail === ADMIN_DEFAULT_EMAIL || normalizedEmail.startsWith('admin@');

  async function performLogin(targetEmail: string, targetPassword?: string): Promise<void> {
    const cleaned = targetEmail.trim().toLowerCase();
    if (!cleaned) {
      setError('Please enter or select an email address.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleaned,
          password: targetPassword ?? password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed');
        return;
      }
      const updated = [cleaned, ...recentEmails.filter((item) => item !== cleaned)].slice(0, 8);
      setRecentEmails(updated);
      localStorage.setItem('triage_recent_emails', JSON.stringify(updated));
      localStorage.setItem('triage_auth_token', data.token);
      localStorage.setItem('triage_auth_user', JSON.stringify(data.user));
      onLoggedIn(data.user, data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to server');
    } finally {
      setLoading(false);
    }
  }

  async function startGoogleLogin(hintEmail?: string): Promise<void> {
    setGoogleLoading(true);
    setError(null);
    try {
      const query = hintEmail ? `?email=${encodeURIComponent(hintEmail)}` : '';
      const res = await fetch(`/api/auth/google/url${query}`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(
          data.error ||
            'Google OAuth not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.',
        );
        return;
      }
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Google sign-in');
    } finally {
      setGoogleLoading(false);
    }
  }

  useEffect(() => {
    if (!email) {
      setEmail(recentEmails[0] || SAVED_EMAILS[0]);
    }
  }, []);

  function handleSelectEmail(nextEmail: string): void {
    setEmail(nextEmail);
    setError(null);
    const nextNormalized = nextEmail.trim().toLowerCase();
    const needsPwd = nextNormalized === ADMIN_DEFAULT_EMAIL || nextNormalized.startsWith('admin@');
    if (autoLoginOnSelect && nextEmail.includes('@') && !needsPwd) {
      void performLogin(nextEmail, '');
    }
  }

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            Real Email &amp; Workspace Access
          </span>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">Sign In &amp; Connect Email</h1>
          <p className="mt-1 text-sm text-slate-500">
            Connect a real Google account or pick/enter an email address to sign in.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <button
          type="button"
          disabled={googleLoading || loading}
          onClick={() => void startGoogleLogin(email)}
          className={`flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs ${BTN_GOOGLE}`}
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
            G
          </span>
          <span>{googleLoading ? 'Redirecting to Google...' : 'Continue with Google (Real Email)'}</span>
        </button>
      </div>

      <div className="mt-5 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="email-selector" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Email Selection
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={autoLoginOnSelect}
              onChange={(e) => setAutoLoginOnSelect(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Auto-login non-admin email on select
          </label>
        </div>

        <select
          id="email-selector"
          value={email}
          onChange={(e) => handleSelectEmail(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs transition focus:border-indigo-500 focus:outline-none"
        >
          {recentEmails.map((addr) => (
            <option key={addr} value={addr}>
              {addr}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-2 pt-1">
          {recentEmails.map((addr) => {
            const active = email === addr;
            return (
              <button
                key={addr}
                type="button"
                disabled={loading || googleLoading}
                onClick={() => handleSelectEmail(addr)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${BTN_CHIP} ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                {addr}
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void performLogin(email, password);
        }}
        className="mt-5 space-y-4"
      >
        <div>
          <label htmlFor="direct-email-input" className="block text-sm font-medium text-slate-700">
            Email Address
          </label>
          <input
            id="direct-email-input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@gmail.com"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {isAdminAccount && (
          <div>
            <label htmlFor="admin-password-input" className="block text-sm font-medium text-slate-700">
              Admin Password
            </label>
            <input
              id="admin-password-input"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password (default: admin123)"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || googleLoading}
          className={`w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 ${BTN_PRIMARY}`}
        >
          {loading ? 'Signing in...' : isAdminAccount ? 'Login as Admin' : 'Login Now'}
        </button>
      </form>
    </div>
  );
}
