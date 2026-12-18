import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';

export interface SessionUser {
  email: string;
  name?: string;
  picture?: string;
  role: 'admin' | 'agent';
  provider?: 'local' | 'google';
  googleAccessToken?: string;
  loggedInAt: string;
}

interface EmailErrorItem {
  id: string;
  sender: string;
  subject: string;
  reason: string;
  status: 'unresolved' | 'resolved';
  createdAt: string;
}

interface ProjectIssueItem {
  id: string;
  title: string;
  area: string;
  severity: 'critical' | 'high' | 'medium';
  status: 'open' | 'investigating' | 'resolved';
  updatedAt: string;
}

interface OverdueTicketItem {
  ticketId: string;
  subject: string;
  category: string;
  overdueByMinutes: number;
  flagged: boolean;
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@smart-triage.local').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI =
  process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/google/callback';
const GOOGLE_SCOPES =
  process.env.GOOGLE_OAUTH_SCOPES ||
  'openid email profile https://www.googleapis.com/auth/gmail.readonly';

const sessions = new Map<string, SessionUser>();

const emailErrors: EmailErrorItem[] = [
  {
    id: 'ERR-101',
    sender: 'bulk-upload@customer.org',
    subject: 'CSV import row 14 malformed timestamp',
    reason: 'Invalid date format in timestamp column',
    status: 'unresolved',
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: 'ERR-102',
    sender: 'empty-body@client.io',
    subject: 'Empty message body after HTML strip',
    reason: 'No plain-text or non-empty content detected',
    status: 'unresolved',
    createdAt: new Date(Date.now() - 1800_000).toISOString(),
  },
];

const projectIssues: ProjectIssueItem[] = [
  {
    id: 'ISS-201',
    title: 'Port 3000 EADDRINUSE when previous server process is active',
    area: 'Server / Port 3000',
    severity: 'medium',
    status: 'open',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'ISS-202',
    title: 'Optional external connector credentials not set in .env',
    area: 'Integrations & Connectors',
    severity: 'high',
    status: 'investigating',
    updatedAt: new Date().toISOString(),
  },
];

const overdueTickets: OverdueTicketItem[] = [
  {
    ticketId: 'TCK-904',
    subject: 'Production checkout error affecting customer orders',
    category: 'BUG REPORT',
    overdueByMinutes: 42,
    flagged: false,
  },
  {
    ticketId: 'TCK-912',
    subject: 'Duplicate charge refund request',
    category: 'REFUND REQUEST',
    overdueByMinutes: 18,
    flagged: true,
  },
];

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().optional(),
});

export function extractToken(req: Request): string {
  const headerToken = req.header('x-session-token');
  if (headerToken && headerToken.trim().length > 0) return headerToken.trim();
  const authHeader = req.header('authorization');
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7).trim();
  return 'active-session';
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = sessions.get(extractToken(req));
  if (!user || user.role !== 'admin') {
    res.status(403).json({
      error: 'Admin privileges required',
      configuredAdminEmail: ADMIN_EMAIL,
    });
    return;
  }
  next();
}

function buildGoogleAuthUrl(loginHint?: string): string {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    access_type: 'offline',
    prompt: 'select_account',
  });
  if (loginHint && loginHint.includes('@')) {
    params.set('login_hint', loginHint.trim().toLowerCase());
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function exchangeGoogleCodeForSession(code: string): Promise<{ token: string; user: SessionUser }> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: GOOGLE_REDIRECT_URI,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Google token exchange failed: ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Google OAuth response did not include access_token');
  }

  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userInfoRes.ok) {
    throw new Error('Failed to fetch Google userinfo profile');
  }

  const profile = (await userInfoRes.json()) as {
    email?: string;
    name?: string;
    picture?: string;
  };

  const email = (profile.email || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Google account did not return an email address');
  }

  const role: 'admin' | 'agent' = email === ADMIN_EMAIL ? 'admin' : 'agent';
  const token = `gtok_${Buffer.from(`${email}:${Date.now()}`).toString('base64url')}`;
  const user: SessionUser = {
    email,
    name: profile.name,
    picture: profile.picture,
    role,
    provider: 'google',
    googleAccessToken: tokenData.access_token,
    loggedInAt: new Date().toISOString(),
  };

  sessions.set(token, { ...user });
  return {
    token,
    user: {
      email: user.email,
      name: user.name,
      picture: user.picture,
      role: user.role,
      provider: user.provider,
      loggedInAt: user.loggedInAt,
    },
  };
}

export function createAuthAndAdminRouter(): Router {
  const router = Router();

  router.post('/auth/login', (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const isAdminEmail = email === ADMIN_EMAIL;

    if (isAdminEmail) {
      if (!parsed.data.password || parsed.data.password !== ADMIN_PASSWORD) {
        res.status(401).json({
          error: 'Invalid admin password for admin account.',
        });
        return;
      }
    }

    const role: 'admin' | 'agent' = isAdminEmail ? 'admin' : 'agent';
    const token = `tok_${Buffer.from(email).toString('base64url')}`;
    const user: SessionUser = {
      email,
      role,
      provider: 'local',
      loggedInAt: new Date().toISOString(),
    };
    sessions.set(token, user);
    res.json({ token, user });
  });

  router.get('/auth/google/url', (req: Request, res: Response) => {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      res.status(400).json({
        configured: false,
        error:
          'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment (.env) to connect real Google accounts.',
        redirectUri: GOOGLE_REDIRECT_URI,
      });
      return;
    }
    const loginHint = typeof req.query.email === 'string' ? req.query.email : undefined;
    res.json({
      configured: true,
      url: buildGoogleAuthUrl(loginHint),
      redirectUri: GOOGLE_REDIRECT_URI,
    });
  });

  router.get('/auth/google/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!code) {
      res.status(400).send('Missing Google OAuth authorization code.');
      return;
    }
    try {
      const { token, user } = await exchangeGoogleCodeForSession(code);
      const redirectUrl = new URL('http://localhost:3000/');
      redirectUrl.searchParams.set('google_auth', '1');
      redirectUrl.searchParams.set('token', token);
      redirectUrl.searchParams.set('user', Buffer.from(JSON.stringify(user)).toString('base64url'));
      res.redirect(redirectUrl.toString());
    } catch (err) {
      res.status(500).send(err instanceof Error ? err.message : 'Google authentication failed');
    }
  });

  router.post('/auth/google/token', async (req: Request, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!code) {
      res.status(400).json({ error: 'Authorization code is required.' });
      return;
    }
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      res.status(400).json({ error: 'Google OAuth credentials are not configured on the server.' });
      return;
    }
    try {
      const result = await exchangeGoogleCodeForSession(code);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Google token exchange failed' });
    }
  });

  router.get('/google/messages', async (req: Request, res: Response) => {
    const session = sessions.get(extractToken(req));
    if (!session?.googleAccessToken) {
      res.status(400).json({
        connected: false,
        error: 'Sign in with a real Google account first to fetch Gmail messages.',
      });
      return;
    }

    try {
      const listRes = await fetch(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10',
        { headers: { Authorization: `Bearer ${session.googleAccessToken}` } },
      );
      if (!listRes.ok) {
        const errText = await listRes.text();
        res.status(listRes.status).json({ error: `Gmail API error: ${errText}` });
        return;
      }
      const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
      const ids = (listData.messages || []).slice(0, 8);

      const detailed = await Promise.all(
        ids.map(async (m) => {
          const msgRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
            { headers: { Authorization: `Bearer ${session.googleAccessToken}` } },
          );
          if (!msgRes.ok) return { id: m.id, subject: '(Unavailable)', from: '', date: '' };
          const msgJson = (await msgRes.json()) as {
            snippet?: string;
            payload?: { headers?: Array<{ name: string; value: string }> };
          };
          const headers = msgJson.payload?.headers || [];
          const getHdr = (n: string) => headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '';
          return {
            id: m.id,
            subject: getHdr('Subject') || '(No Subject)',
            from: getHdr('From'),
            date: getHdr('Date'),
            snippet: msgJson.snippet || '',
          };
        }),
      );

      res.json({ connected: true, email: session.email, messages: detailed });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Gmail messages' });
    }
  });

  router.get('/auth/me', (req: Request, res: Response) => {
    const raw = sessions.get(extractToken(req)) ?? null;
    const safeUser = raw
      ? {
          email: raw.email,
          name: raw.name,
          picture: raw.picture,
          role: raw.role,
          provider: raw.provider,
          loggedInAt: raw.loggedInAt,
        }
      : null;
    res.json({
      authenticated: Boolean(safeUser),
      user: safeUser,
      adminEmail: ADMIN_EMAIL,
      googleConfigured: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET),
    });
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    sessions.delete(extractToken(req));
    res.json({ authenticated: false, user: null });
  });

  router.get('/admin/email-errors', requireAdmin, (_req: Request, res: Response) => {
    res.json({ items: emailErrors });
  });

  router.post('/admin/email-errors/:id/resolve', requireAdmin, (req: Request, res: Response) => {
    const found = emailErrors.find((item) => item.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Email error record not found' });
      return;
    }
    found.status = 'resolved';
    res.json({ item: found });
  });

  router.get('/admin/project-issues', requireAdmin, (_req: Request, res: Response) => {
    res.json({ items: projectIssues });
  });

  router.patch('/admin/project-issues/:id', requireAdmin, (req: Request, res: Response) => {
    const found = projectIssues.find((item) => item.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Project issue record not found' });
      return;
    }
    const nextStatus = req.body?.status;
    if (nextStatus === 'open' || nextStatus === 'investigating' || nextStatus === 'resolved') {
      found.status = nextStatus;
      found.updatedAt = new Date().toISOString();
    }
    res.json({ item: found });
  });

  router.get('/admin/system-health', requireAdmin, (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      rssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      unresolvedEmailErrors: emailErrors.filter((e) => e.status === 'unresolved').length,
      openProjectIssues: projectIssues.filter((i) => i.status !== 'resolved').length,
      overdueTicketCount: overdueTickets.length,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/admin/overdue-tickets', requireAdmin, (_req: Request, res: Response) => {
    res.json({ items: overdueTickets });
  });

  router.post('/admin/overdue-tickets/:id/flag', requireAdmin, (req: Request, res: Response) => {
    const ticket = overdueTickets.find((t) => t.ticketId === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Overdue ticket not found' });
      return;
    }
    ticket.flagged = !ticket.flagged;
    res.json({ item: ticket });
  });

  return router;
}
