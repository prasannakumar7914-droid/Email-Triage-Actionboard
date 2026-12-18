import React, { useState } from 'react';

export function ExtensionsView(): React.JSX.Element {
  const [imapEmail, setImapEmail] = useState('support@company.com');
  const [imapHost, setImapHost] = useState('imap.company.com');
  const [crmSystem, setCrmSystem] = useState<'jira' | 'linear' | 'salesforce' | 'hubspot'>('jira');
  const [ticketId, setTicketId] = useState('TCK-1001');
  const [searchQuery, setSearchQuery] = useState('refund duplicate charge');
  const [output, setOutput] = useState<string>('Ready - trigger an integration, ops rule, or AI/ML action.');
  const [loading, setLoading] = useState(false);

  async function callApi(path: string, method: 'GET' | 'POST' | 'PUT', body?: unknown): Promise<void> {
    setLoading(true);
    try {
      const res = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      setOutput(JSON.stringify(json, null, 2));
    } catch (err) {
      setOutput(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-6 p-6" aria-label="Extensions and Integrations">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h2 className="text-xl font-semibold">Platform Extensions &amp; Integrations</h2>
          <p className="text-sm text-slate-600">
            Additive connectors, CRM sync, channels, SSO, warehouse export, business hours, and AI/ML tools.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void callApi('/api/extensions/health', 'GET')}
          className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white"
        >
          Check Extension Health
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="rounded border p-4 space-y-3">
          <h3 className="font-semibold">1. Email Connectors (IMAP / OAuth)</h3>
          <input
            type="text"
            value={imapHost}
            onChange={(e) => setImapHost(e.target.value)}
            placeholder="IMAP Host"
            className="w-full rounded border px-2 py-1 text-sm"
          />
          <input
            type="email"
            value={imapEmail}
            onChange={(e) => setImapEmail(e.target.value)}
            placeholder="Mailbox Email"
            className="w-full rounded border px-2 py-1 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void callApi('/api/connectors/imap', 'POST', { host: imapHost, email: imapEmail })}
              className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"
            >
              Connect IMAP
            </button>
            <button
              type="button"
              onClick={() =>
                void callApi('/api/connectors/oauth/start', 'POST', { provider: 'gmail_oauth', email: imapEmail })
              }
              className="rounded border px-3 py-1.5 text-xs font-medium"
            >
              Start OAuth
            </button>
          </div>
        </div>

        <div className="rounded border p-4 space-y-3">
          <h3 className="font-semibold">2. CRM Sync &amp; 3. Channels</h3>
          <select
            value={crmSystem}
            onChange={(e) => setCrmSystem(e.target.value as 'jira' | 'linear' | 'salesforce' | 'hubspot')}
            className="w-full rounded border px-2 py-1 text-sm"
          >
            <option value="jira">Jira</option>
            <option value="linear">Linear</option>
            <option value="salesforce">Salesforce</option>
            <option value="hubspot">HubSpot</option>
          </select>
          <input
            type="text"
            value={ticketId}
            onChange={(e) => setTicketId(e.target.value)}
            placeholder="Ticket ID"
            className="w-full rounded border px-2 py-1 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void callApi('/api/crm/sync', 'POST', { system: crmSystem, ticketId })}
              className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
            >
              Sync CRM
            </button>
            <button
              type="button"
              onClick={() =>
                void callApi('/api/channels/notify', 'POST', {
                  channel: 'slack',
                  target: '#support-triage',
                  message: `Update on ${ticketId}`,
                  ticketId,
                })
              }
              className="rounded border px-3 py-1.5 text-xs font-medium"
            >
              Notify Slack
            </button>
          </div>
        </div>

        <div className="rounded border p-4 space-y-3">
          <h3 className="font-semibold">4. SSO, 5. Warehouse, 6. Ops &amp; 7. AI</h3>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Semantic search query"
            className="w-full rounded border px-2 py-1 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void callApi('/api/ai/search', 'POST', { query: searchQuery })}
              className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
            >
              Semantic Search
            </button>
            <button
              type="button"
              onClick={() =>
                void callApi('/api/warehouse/export', 'POST', { target: 'postgres', dataset: 'tickets', format: 'json' })
              }
              className="rounded border px-3 py-1.5 text-xs font-medium"
            >
              Export Warehouse
            </button>
            <button
              type="button"
              onClick={() => void callApi('/api/auth/connect?provider=saml', 'GET')}
              className="rounded border px-3 py-1.5 text-xs font-medium"
            >
              SSO Config
            </button>
          </div>
        </div>
      </div>

      <div className="rounded bg-slate-950 p-4 text-xs text-slate-100">
        <div className="mb-1 text-slate-400">{loading ? 'Calling API...' : 'Response'}</div>
        <pre className="overflow-x-auto">{output}</pre>
      </div>
    </section>
  );
}
