import React, { useEffect, useState } from 'react';
import OriginalApp from './App.original';
import { LoginPage, type AuthSessionUser } from './pages/LoginPage';
import { AdminErrorPage } from './pages/AdminErrorPage';

type ActiveTab = 'workspace' | 'login' | 'admin';

const NAV_BTN =
  'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-xs active:translate-y-0 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-indigo-500/30';

export default function App(): React.JSX.Element {
  const [token, setToken] = useState<string>(() => localStorage.getItem('triage_auth_token') || '');
  const [user, setUser] = useState<AuthSessionUser | null>(() => {
    try {
      return JSON.parse(localStorage.getItem('triage_auth_user') || 'null');
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('google_auth') === '1' && params.get('token')) {
      const nextToken = params.get('token') || '';
      let parsedUser: AuthSessionUser | null = null;
      try {
        const rawUser = params.get('user');
        if (rawUser) {
          parsedUser = JSON.parse(atob(rawUser.replace(/-/g, '+').replace(/_/g, '/'))) as AuthSessionUser;
        }
      } catch {
        parsedUser = null;
      }
      localStorage.setItem('triage_auth_token', nextToken);
      setToken(nextToken);
      if (parsedUser) {
        localStorage.setItem('triage_auth_user', JSON.stringify(parsedUser));
        setUser(parsedUser);
        setActiveTab(parsedUser.role === 'admin' ? 'admin' : 'workspace');
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  async function handleLogout(): Promise<void> {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: token ? { 'x-session-token': token } : undefined,
    });
    localStorage.removeItem('triage_auth_token');
    localStorage.removeItem('triage_auth_user');
    setToken('');
    setUser(null);
    setActiveTab('login');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-5 py-3 backdrop-blur-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className={`${NAV_BTN} ${
              activeTab === 'workspace'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Email Triage
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('login')}
            className={`${NAV_BTN} ${
              activeTab === 'login'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            User Login
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className={`${NAV_BTN} ${
              activeTab === 'admin'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Admin Resolution
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {user ? (
            <>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                <strong className="font-semibold text-slate-900">{user.email}</strong> · {user.role}
                {user.provider === 'google' ? ' · Google' : ''}
              </span>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className={`${NAV_BTN} border border-slate-300 bg-white font-medium text-slate-700 hover:bg-slate-100`}
              >
                Logout
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('login')}
              className={`${NAV_BTN} bg-indigo-600 text-white hover:bg-indigo-700`}
            >
              Sign in with Email
            </button>
          )}
        </div>
      </header>

      <main className="p-4 md:p-6">
        {activeTab === 'workspace' && <OriginalApp />}
        {activeTab === 'login' && (
          <LoginPage
            onLoggedIn={(loggedUser, sessionToken) => {
              setUser(loggedUser);
              setToken(sessionToken);
              setActiveTab(loggedUser.role === 'admin' ? 'admin' : 'workspace');
            }}
          />
        )}
        {activeTab === 'admin' && <AdminErrorPage token={token} />}
      </main>
    </div>
  );
}
