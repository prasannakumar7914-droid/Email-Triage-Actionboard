import React, { useEffect, useState } from 'react';

type ResolutionTab = 'email_errors' | 'project_issues' | 'system_health' | 'overdue_tickets';

interface AdminErrorPageProps {
  token: string;
}

export function AdminErrorPage({ token }: AdminErrorPageProps): React.JSX.Element {
  const [tab, setTab] = useState<ResolutionTab>('email_errors');
  const [emailErrors, setEmailErrors] = useState<Array<Record<string, unknown>>>([]);
  const [projectIssues, setProjectIssues] = useState<Array<Record<string, unknown>>>([]);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [overdue, setOverdue] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-session-token': token,
  };

  async function loadAdminData(): Promise<void> {
    setRefreshing(true);
    setError(null);
    try {
      const [errRes, issRes, healthRes, ovRes] = await Promise.all([
        fetch('/api/admin/email-errors', { headers: authHeaders }),
        fetch('/api/admin/project-issues', { headers: authHeaders }),
        fetch('/api/admin/system-health', { headers: authHeaders }),
        fetch('/api/admin/overdue-tickets', { headers: authHeaders }),
      ]);
      if (!errRes.ok) {
        const body = await errRes.json();
        setError(body.error || 'Admin privileges required.');
        return;
      }
      setEmailErrors((await errRes.json()).items ?? []);
      setProjectIssues((await issRes.json()).items ?? []);
      setHealth(await healthRes.json());
      setOverdue((await ovRes.json()).items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load admin diagnostics');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadAdminData();
  }, [token]);

  async function markEmailErrorResolved(id: string): Promise<void> {
    await fetch(`/api/admin/email-errors/${id}/resolve`, { method: 'POST', headers: authHeaders });
    await loadAdminData();
  }

  async function setIssueStatus(id: string, status: 'open' | 'investigating' | 'resolved'): Promise<void> {
    await fetch(`/api/admin/project-issues/${id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    await loadAdminData();
  }

  async function toggleOverdueFlag(ticketId: string): Promise<void> {
    await fetch(`/api/admin/overdue-tickets/${ticketId}/flag`, { method: 'POST', headers: authHeaders });
    await loadAdminData();
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
            Admin Console
          </span>
          <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900">
            Email &amp; Project Error Resolution
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Inspect and resolve email ingestion errors, project runtime issues, system health, and overdue SLA tickets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAdminData()}
          disabled={refreshing}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          {refreshing ? 'Refreshing...' : 'Refresh Diagnostics'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <div className="font-semibold">{error}</div>
          <p className="mt-1 text-xs">
            Sign in on the Login tab using <span className="font-mono">admin@smart-triage.local</span> (or your configured{' '}
            <span className="font-mono">ADMIN_EMAIL</span>).
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['email_errors', `Email Errors (${emailErrors.length})`],
            ['project_issues', `Project Issues (${projectIssues.length})`],
            ['system_health', 'System Health'],
            ['overdue_tickets', `Overdue Tickets (${overdue.length})`],
          ] as Array<[ResolutionTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === id
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'email_errors' && (
        <div className="space-y-3">
          {emailErrors.map((item) => {
            const isResolved = String(item.status) === 'resolved';
            return (
              <div
                key={String(item.id)}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">{String(item.id)}</span>
                    <span className="text-sm font-semibold text-slate-900">{String(item.subject)}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isResolved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {String(item.status)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Sender: <span className="font-mono">{String(item.sender)}</span> — {String(item.reason)}
                  </div>
                </div>
                {!isResolved && (
                  <button
                    type="button"
                    onClick={() => void markEmailErrorResolved(String(item.id))}
                    className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'project_issues' && (
        <div className="space-y-3">
          {projectIssues.map((issue) => (
            <div
              key={String(issue.id)}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">{String(issue.id)}</span>
                  <span className="text-sm font-semibold text-slate-900">{String(issue.title)}</span>
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                    {String(issue.status)}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Area: <strong>{String(issue.area)}</strong> | Severity: <strong>{String(issue.severity)}</strong>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void setIssueStatus(String(issue.id), 'investigating')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Investigating
                </button>
                <button
                  type="button"
                  onClick={() => void setIssueStatus(String(issue.id), 'resolved')}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'system_health' && (
        <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
          {JSON.stringify(health, null, 2)}
        </pre>
      )}

      {tab === 'overdue_tickets' && (
        <div className="space-y-3">
          {overdue.map((t) => {
            const flagged = Boolean(t.flagged);
            return (
              <div
                key={String(t.ticketId)}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">{String(t.ticketId)}</span>
                    <span className="text-sm font-semibold text-slate-900">{String(t.subject)}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        flagged ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {flagged ? 'FLAGGED' : 'UNFLAGGED'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Category: <strong>{String(t.category)}</strong> | Overdue by{' '}
                    <strong>{String(t.overdueByMinutes)} min</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleOverdueFlag(String(t.ticketId))}
                  className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                >
                  {flagged ? 'Unflag Ticket' : 'Flag Overdue'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
