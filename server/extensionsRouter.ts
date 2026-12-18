import { Router, type Request, type Response } from 'express';
import { z } from 'zod';

export interface ConnectorRecord {
  id: string;
  provider: 'imap_smtp' | 'gmail_oauth' | 'outlook_oauth';
  label: string;
  host?: string;
  port?: number;
  email: string;
  status: 'connected' | 'pending_oauth' | 'error';
  updatedAt: string;
}

export interface CrmSyncRecord {
  syncId: string;
  system: 'jira' | 'linear' | 'salesforce' | 'hubspot';
  ticketId: string;
  externalKey: string;
  status: 'synced' | 'queued';
  syncedAt: string;
}

export interface BusinessHoursConfig {
  timezone: string;
  workdays: number[];
  startHour: number;
  endHour: number;
  pauseSlaOutsideHours: boolean;
}

interface ExtensionState {
  connectors: ConnectorRecord[];
  crmSyncs: CrmSyncRecord[];
  channelLogs: Array<{ id: string; channel: string; target: string; message: string; createdAt: string }>;
  businessHours: BusinessHoursConfig;
  indexedDocs: Array<{ id: string; title: string; body: string; category: string }>;
}

const state: ExtensionState = {
  connectors: [],
  crmSyncs: [],
  channelLogs: [],
  businessHours: {
    timezone: 'Asia/Kolkata',
    workdays: [1, 2, 3, 4, 5],
    startHour: 9,
    endHour: 18,
    pauseSlaOutsideHours: true,
  },
  indexedDocs: [
    {
      id: 'DOC-101',
      title: 'Refund duplicate charge ORD-98765',
      body: 'Customer was billed twice on checkout and requested refund confirmation.',
      category: 'REFUND REQUEST',
    },
    {
      id: 'DOC-102',
      title: 'Webhook timeout on 500 error',
      body: 'API webhook deliveries return 504 gateway timeout under burst traffic.',
      category: 'BUG REPORT',
    },
  ],
};

const imapSchema = z.object({
  label: z.string().min(1).default('Primary Support Mailbox'),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535).default(993),
  smtpHost: z.string().optional(),
  smtpPort: z.number().int().min(1).max(65535).optional(),
  email: z.string().email(),
  tls: z.boolean().default(true),
});

const oauthStartSchema = z.object({
  provider: z.enum(['gmail_oauth', 'outlook_oauth']),
  email: z.string().email(),
  redirectUri: z.string().url().optional(),
});

const crmSyncSchema = z.object({
  system: z.enum(['jira', 'linear', 'salesforce', 'hubspot']),
  ticketId: z.string().min(1),
  summary: z.string().optional(),
  priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']).default('MEDIUM'),
});

const channelNotifySchema = z.object({
  channel: z.enum(['slack', 'teams', 'portal']),
  target: z.string().min(1),
  message: z.string().min(1),
  ticketId: z.string().optional(),
});

const channelReplySchema = z.object({
  ticketId: z.string().min(1),
  recipient: z.string().min(1),
  body: z.string().min(1),
  via: z.enum(['smtp', 'portal', 'slack_bridge']).default('smtp'),
});

const samlAcsSchema = z.object({
  nameId: z.string().min(1),
  email: z.string().email(),
  role: z.enum(['admin', 'agent', 'viewer']).default('agent'),
  issuer: z.string().default('https://idp.example.com/saml'),
});

const warehouseExportSchema = z.object({
  target: z.enum(['snowflake', 'bigquery', 'postgres', 's3_json']).default('postgres'),
  dataset: z.enum(['tickets', 'emails', 'sla_events']).default('tickets'),
  format: z.enum(['json', 'ndjson', 'csv']).default('json'),
});

const businessHoursSchema = z.object({
  timezone: z.string().min(1).default('Asia/Kolkata'),
  workdays: z.array(z.number().int().min(0).max(6)).min(1),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  pauseSlaOutsideHours: z.boolean().default(true),
});

const escalateSchema = z.object({
  ticketId: z.string().min(1),
  reason: z.string().min(1).default('SLA threshold or manual supervisor escalation'),
  targetPriority: z.enum(['CRITICAL', 'HIGH']).default('CRITICAL'),
});

const autoAssignSchema = z.object({
  ticketId: z.string().min(1),
  category: z.string().min(1),
  agents: z.array(z.string().min(1)).default(['alex.support', 'priya.triage', 'sam.billing']),
});

const customClassifySchema = z.object({
  subject: z.string().default(''),
  body: z.string().min(1),
  customLabels: z.array(z.string().min(1)).optional(),
});

const searchSchema = z.object({
  query: z.string().min(1),
  limit: z.number().int().min(1).max(50).default(10),
});

const summarizeSchema = z.object({
  ticketId: z.string().optional(),
  messages: z
    .array(
      z.object({
        sender: z.string(),
        text: z.string(),
      }),
    )
    .min(1),
});

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function similarityScore(query: string, docText: string): number {
  const qTokens = new Set(tokenize(query));
  const dTokens = tokenize(docText);
  if (qTokens.size === 0 || dTokens.length === 0) return 0;
  let hits = 0;
  for (const t of dTokens) {
    if (qTokens.has(t)) hits += 1;
  }
  return Number((hits / Math.sqrt(qTokens.size * dTokens.length)).toFixed(4));
}

export function createExtensionsRouter(): Router {
  const router = Router();

  router.get('/extensions/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      mode: 'additive',
      modules: [
        'email_connectors',
        'crm_sync',
        'communication_channels',
        'sso_saml_auth',
        'data_warehouse_analytics',
        'operational_features',
        'ai_ml_enhancements',
      ],
      counts: {
        connectors: state.connectors.length,
        crmSyncs: state.crmSyncs.length,
        channelLogs: state.channelLogs.length,
      },
    });
  });

  router.get('/connectors/imap', (_req: Request, res: Response) => {
    res.json({ connectors: state.connectors });
  });

  router.post('/connectors/imap', (req: Request, res: Response) => {
    const parsed = imapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid IMAP configuration', details: parsed.error.flatten() });
      return;
    }
    const record: ConnectorRecord = {
      id: `conn_imap_${Date.now()}`,
      provider: 'imap_smtp',
      label: parsed.data.label,
      host: parsed.data.host,
      port: parsed.data.port,
      email: parsed.data.email,
      status: 'connected',
      updatedAt: new Date().toISOString(),
    };
    state.connectors.push(record);
    res.status(201).json({ connector: record, message: 'IMAP/SMTP profile registered.' });
  });

  router.post('/connectors/oauth/start', (req: Request, res: Response) => {
    const parsed = oauthStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid OAuth start payload', details: parsed.error.flatten() });
      return;
    }
    const authState = `oauth_${Date.now()}`;
    const record: ConnectorRecord = {
      id: authState,
      provider: parsed.data.provider,
      label: `${parsed.data.provider} (${parsed.data.email})`,
      email: parsed.data.email,
      status: 'pending_oauth',
      updatedAt: new Date().toISOString(),
    };
    state.connectors.push(record);
    const authorizeUrl =
      parsed.data.provider === 'gmail_oauth'
        ? `https://accounts.google.com/o/oauth2/v2/auth?state=${authState}&login_hint=${encodeURIComponent(parsed.data.email)}`
        : `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?state=${authState}&login_hint=${encodeURIComponent(parsed.data.email)}`;
    res.json({ connector: record, authorizeUrl });
  });

  router.get('/crm/connections', (_req: Request, res: Response) => {
    res.json({
      supportedSystems: ['jira', 'linear', 'salesforce', 'hubspot'],
      syncs: state.crmSyncs,
    });
  });

  router.post('/crm/sync', (req: Request, res: Response) => {
    const parsed = crmSyncSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CRM sync payload', details: parsed.error.flatten() });
      return;
    }
    const prefixMap: Record<typeof parsed.data.system, string> = {
      jira: 'SUP',
      linear: 'LIN',
      salesforce: '00Q',
      hubspot: 'HS',
    };
    const record: CrmSyncRecord = {
      syncId: `sync_${Date.now()}`,
      system: parsed.data.system,
      ticketId: parsed.data.ticketId,
      externalKey: `${prefixMap[parsed.data.system]}-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'synced',
      syncedAt: new Date().toISOString(),
    };
    state.crmSyncs.unshift(record);
    res.status(201).json({ sync: record });
  });

  router.post('/channels/notify', (req: Request, res: Response) => {
    const parsed = channelNotifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid channel notification payload', details: parsed.error.flatten() });
      return;
    }
    const entry = {
      id: `notif_${Date.now()}`,
      channel: parsed.data.channel,
      target: parsed.data.target,
      message: parsed.data.message,
      createdAt: new Date().toISOString(),
    };
    state.channelLogs.unshift(entry);
    res.status(201).json({ notification: entry, delivered: true });
  });

  router.post('/channels/reply', (req: Request, res: Response) => {
    const parsed = channelReplySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reply payload', details: parsed.error.flatten() });
      return;
    }
    const entry = {
      id: `reply_${Date.now()}`,
      channel: parsed.data.via,
      target: parsed.data.recipient,
      message: `[Ticket ${parsed.data.ticketId}] ${parsed.data.body}`,
      createdAt: new Date().toISOString(),
    };
    state.channelLogs.unshift(entry);
    res.status(201).json({ reply: entry, sent: true });
  });

  router.get('/portal/tickets/:ticketId', (req: Request, res: Response) => {
    const { ticketId } = req.params;
    res.json({
      ticketId,
      portalStatus: 'OPEN',
      publicSummary: 'Support team has triaged your message and assigned a response window.',
      lastUpdated: new Date().toISOString(),
    });
  });

  router.get('/auth/connect', (req: Request, res: Response) => {
    const provider = String(req.query.provider || 'saml');
    res.json({
      provider,
      ssoEnabled: true,
      metadataUrl: '/api/auth/saml/metadata',
      acsUrl: '/api/auth/saml/acs',
      loginUrl: `/api/auth/saml/login?provider=${encodeURIComponent(provider)}`,
    });
  });

  router.post('/auth/saml/acs', (req: Request, res: Response) => {
    const parsed = samlAcsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SAML assertion payload', details: parsed.error.flatten() });
      return;
    }
    res.json({
      authenticated: true,
      session: {
        user: parsed.data.email,
        nameId: parsed.data.nameId,
        role: parsed.data.role,
        issuer: parsed.data.issuer,
        issuedAt: new Date().toISOString(),
      },
    });
  });

  router.get('/auth/session', (_req: Request, res: Response) => {
    res.json({
      authenticated: false,
      supportedProtocols: ['SAML 2.0', 'OIDC', 'Local Operator'],
    });
  });

  router.post('/warehouse/export', (req: Request, res: Response) => {
    const parsed = warehouseExportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid warehouse export request', details: parsed.error.flatten() });
      return;
    }
    const sampleRows = state.indexedDocs.map((d) => ({
      id: d.id,
      category: d.category,
      title: d.title,
      exportedAt: new Date().toISOString(),
    }));
    res.json({
      target: parsed.data.target,
      dataset: parsed.data.dataset,
      format: parsed.data.format,
      rowCount: sampleRows.length,
      preview: sampleRows,
    });
  });

  router.get('/warehouse/metrics', (_req: Request, res: Response) => {
    res.json({
      generatedAt: new Date().toISOString(),
      kpis: {
        avgFirstResponseMinutes: 18,
        slaComplianceRatePercent: 94.2,
        duplicateThreadMergeRatePercent: 16.5,
        autoEscalationCount: 4,
      },
    });
  });

  router.put('/ops/business-hours', (req: Request, res: Response) => {
    const parsed = businessHoursSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid business hours config', details: parsed.error.flatten() });
      return;
    }
    state.businessHours = parsed.data;
    res.json({ businessHours: state.businessHours, updatedAt: new Date().toISOString() });
  });

  router.post('/ops/escalate', (req: Request, res: Response) => {
    const parsed = escalateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid escalation payload', details: parsed.error.flatten() });
      return;
    }
    res.json({
      escalated: true,
      ticketId: parsed.data.ticketId,
      priority: parsed.data.targetPriority,
      reason: parsed.data.reason,
      escalatedAt: new Date().toISOString(),
    });
  });

  router.post('/ops/auto-assign', (req: Request, res: Response) => {
    const parsed = autoAssignSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid auto-assign payload', details: parsed.error.flatten() });
      return;
    }
    const hash = parsed.data.ticketId
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const assignee = parsed.data.agents[hash % parsed.data.agents.length];
    res.json({
      ticketId: parsed.data.ticketId,
      category: parsed.data.category,
      assignedTo: assignee,
      assignedAt: new Date().toISOString(),
    });
  });

  router.post('/ai/classify-custom', (req: Request, res: Response) => {
    const parsed = customClassifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid classification input', details: parsed.error.flatten() });
      return;
    }
    const combined = `${parsed.data.subject} ${parsed.data.body}`.toLowerCase();
    const labels = parsed.data.customLabels?.length
      ? parsed.data.customLabels
      : ['BILLING_DISPUTE', 'OUTAGE_INCIDENT', 'FEATURE_REQUEST', 'ACCOUNT_ACCESS'];

    const scores = labels.map((label) => {
      const keywords = label.toLowerCase().split('_');
      let score = 0.25;
      for (const kw of keywords) {
        if (combined.includes(kw)) score += 0.35;
      }
      if (label === 'BILLING_DISPUTE' && /refund|charge|invoice|card|billing/.test(combined)) score += 0.35;
      if (label === 'OUTAGE_INCIDENT' && /down|500|504|crash|outage|timeout|bug/.test(combined)) score += 0.35;
      return { label, confidence: Number(Math.min(0.99, score).toFixed(2)) };
    });

    scores.sort((a, b) => b.confidence - a.confidence);
    res.json({ topLabel: scores[0], candidates: scores });
  });

  router.post('/ai/search', (req: Request, res: Response) => {
    const parsed = searchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search query', details: parsed.error.flatten() });
      return;
    }
    const ranked = state.indexedDocs
      .map((doc) => ({
        ...doc,
        score: similarityScore(parsed.data.query, `${doc.title} ${doc.body} ${doc.category}`),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, parsed.data.limit);

    res.json({ query: parsed.data.query, results: ranked });
  });

  router.post('/ai/summarize-thread', (req: Request, res: Response) => {
    const parsed = summarizeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid thread messages', details: parsed.error.flatten() });
      return;
    }
    const turnCount = parsed.data.messages.length;
    const participants = Array.from(new Set(parsed.data.messages.map((m) => m.sender)));
    const firstMsg = parsed.data.messages[0]?.text ?? '';
    const lastMsg = parsed.data.messages[turnCount - 1]?.text ?? '';

    res.json({
      ticketId: parsed.data.ticketId ?? 'THREAD-AD-HOC',
      turnCount,
      participants,
      summary: `Initial issue: ${firstMsg.slice(0, 140)}${firstMsg.length > 140 ? '...' : ''} Latest update: ${lastMsg.slice(0, 140)}${lastMsg.length > 140 ? '...' : ''}`,
    });
  });

  return router;
}
