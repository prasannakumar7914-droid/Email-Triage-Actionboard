import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ApplicationSettings, SlaConfiguration } from '../shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'triage.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = customPath || process.env.TRIAGE_DB_PATH || DEFAULT_DB_PATH;
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    try {
      db.exec('PRAGMA journal_mode = WAL;');
    } catch {
      // Safely proceed if another process momentarily holds a lock during server restart
    }
  }

  initializeSchema(db);
  seedDefaults(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function resetDbInstance(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
    dbInstance = null;
  }
}

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('BUG REPORT', 'REFUND REQUEST', 'GENERAL INQUIRY', 'SPAM')),
      confidence REAL NOT NULL DEFAULT 0.0,
      manual_category_override INTEGER NOT NULL DEFAULT 0,
      reasoning_tags TEXT NOT NULL DEFAULT '[]',
      detected_keywords TEXT NOT NULL DEFAULT '[]',
      sentiment TEXT NOT NULL CHECK (sentiment IN ('Positive', 'Negative', 'Neutral')),
      urgency TEXT NOT NULL CHECK (urgency IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      priority_score INTEGER NOT NULL DEFAULT 50,
      urgency_reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED')),
      order_id TEXT NOT NULL DEFAULT 'Not Provided',
      account_id TEXT NOT NULL DEFAULT 'Not Provided',
      issue_summary TEXT NOT NULL DEFAULT '',
      requested_action TEXT NOT NULL DEFAULT 'Not Provided',
      sla_hours REAL NOT NULL DEFAULT 24,
      sla_deadline TEXT NOT NULL,
      sla_status TEXT NOT NULL DEFAULT 'Within SLA',
      is_escalated INTEGER NOT NULL DEFAULT 0,
      escalated_at TEXT,
      routing_queue TEXT NOT NULL DEFAULT 'Standard Support Queue',
      email_count INTEGER NOT NULL DEFAULT 1,
      duplicate_count INTEGER NOT NULL DEFAULT 0,
      needs_manual_review INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS email_threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_code TEXT NOT NULL UNIQUE,
      ticket_id INTEGER NOT NULL UNIQUE,
      primary_sender_email TEXT NOT NULL,
      primary_subject TEXT NOT NULL,
      topic_keywords TEXT NOT NULL DEFAULT '[]',
      message_count INTEGER NOT NULL DEFAULT 1,
      merged_duplicates_count INTEGER NOT NULL DEFAULT 0,
      last_activity_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_ref TEXT UNIQUE,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      received_at TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('BUG REPORT', 'REFUND REQUEST', 'GENERAL INQUIRY', 'SPAM')),
      confidence REAL NOT NULL DEFAULT 0.0,
      reasoning_tags TEXT NOT NULL DEFAULT '[]',
      detected_keywords TEXT NOT NULL DEFAULT '[]',
      sentiment TEXT NOT NULL CHECK (sentiment IN ('Positive', 'Negative', 'Neutral')),
      sentiment_score REAL NOT NULL DEFAULT 0.0,
      urgency TEXT NOT NULL CHECK (urgency IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      priority_score INTEGER NOT NULL DEFAULT 50,
      urgency_reason TEXT NOT NULL DEFAULT '',
      extracted_customer_name TEXT NOT NULL DEFAULT 'Not Provided',
      extracted_order_id TEXT NOT NULL DEFAULT 'Not Provided',
      extracted_account_id TEXT NOT NULL DEFAULT 'Not Provided',
      issue_summary TEXT NOT NULL DEFAULT '',
      requested_action TEXT NOT NULL DEFAULT 'Not Provided',
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      matched_similarity REAL,
      merge_reason TEXT,
      needs_manual_review INTEGER NOT NULL DEFAULT 0,
      suggested_ticket_id INTEGER,
      ticket_id INTEGER,
      thread_id INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE SET NULL,
      FOREIGN KEY (thread_id) REFERENCES email_threads(id) ON DELETE SET NULL,
      FOREIGN KEY (suggested_ticket_id) REFERENCES tickets(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      description TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT 'Triage Engine',
      metadata TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sla_configurations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('BUG REPORT', 'REFUND REQUEST', 'GENERAL INQUIRY', 'SPAM')),
      urgency_filter TEXT NOT NULL DEFAULT 'ANY',
      duration_hours REAL NOT NULL,
      warning_threshold_pct INTEGER NOT NULL DEFAULT 80,
      auto_escalate INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reply_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL UNIQUE,
      subject_line TEXT NOT NULL,
      body TEXT NOT NULL,
      grounded_notes TEXT NOT NULL DEFAULT '[]',
      version INTEGER NOT NULL DEFAULT 1,
      is_edited INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS application_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_emails_sender ON emails(sender_email);
    CREATE INDEX IF NOT EXISTS idx_emails_ticket ON emails(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_urgency ON tickets(urgency);
    CREATE INDEX IF NOT EXISTS idx_tickets_customer_email ON tickets(customer_email);
    CREATE INDEX IF NOT EXISTS idx_ticket_history_ticket ON ticket_history(ticket_id);
  `);
}

function seedDefaults(db: DatabaseSync): void {
  const now = new Date().toISOString();

  const defaultSlaRules = [
    {
      rule_key: 'CRITICAL_BUG',
      label: 'Critical Bug Report',
      category: 'BUG REPORT',
      urgency_filter: 'CRITICAL',
      duration_hours: 4,
      warning_threshold_pct: 80,
      auto_escalate: 1,
    },
    {
      rule_key: 'STANDARD_BUG',
      label: 'Standard Bug Report',
      category: 'BUG REPORT',
      urgency_filter: 'ANY',
      duration_hours: 12,
      warning_threshold_pct: 80,
      auto_escalate: 1,
    },
    {
      rule_key: 'REFUND_REQUEST',
      label: 'Refund Request',
      category: 'REFUND REQUEST',
      urgency_filter: 'ANY',
      duration_hours: 24,
      warning_threshold_pct: 80,
      auto_escalate: 1,
    },
    {
      rule_key: 'GENERAL_INQUIRY',
      label: 'General Inquiry',
      category: 'GENERAL INQUIRY',
      urgency_filter: 'ANY',
      duration_hours: 48,
      warning_threshold_pct: 80,
      auto_escalate: 1,
    },
    {
      rule_key: 'SPAM',
      label: 'Spam / Low Priority Quarantine',
      category: 'SPAM',
      urgency_filter: 'ANY',
      duration_hours: 72,
      warning_threshold_pct: 85,
      auto_escalate: 0,
    },
  ];

  const insertSla = db.prepare(`
    INSERT OR IGNORE INTO sla_configurations
    (rule_key, label, category, urgency_filter, duration_hours, warning_threshold_pct, auto_escalate, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const rule of defaultSlaRules) {
    insertSla.run(
      rule.rule_key,
      rule.label,
      rule.category,
      rule.urgency_filter,
      rule.duration_hours,
      rule.warning_threshold_pct,
      rule.auto_escalate,
      now
    );
  }

  const defaultSettings: Record<string, unknown> = {
    autoMergeThreshold: 0.32,
    manualReviewThreshold: 0.18,
    lowConfidenceThreshold: 58,
    highValueRefundRouting: true,
    highValueRefundThreshold: 500,
    highValueRefundQueue: 'Senior Billing Review Queue',
    criticalBugQueue: 'Engineering Incident Response',
    autoEscalationEnabled: true,
    autoEscalateApproaching: true,
  };

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO application_settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);

  for (const [key, val] of Object.entries(defaultSettings)) {
    insertSetting.run(key, JSON.stringify(val), now);
  }
}

export function getApplicationSettings(db: DatabaseSync): ApplicationSettings {
  const rows = db.prepare('SELECT key, value FROM application_settings').all() as Array<{
    key: string;
    value: string;
  }>;

  const map: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      map[row.key] = JSON.parse(row.value);
    } catch {
      map[row.key] = row.value;
    }
  }

  return {
    autoMergeThreshold: typeof map.autoMergeThreshold === 'number' ? map.autoMergeThreshold : 0.32,
    manualReviewThreshold:
      typeof map.manualReviewThreshold === 'number' ? map.manualReviewThreshold : 0.18,
    lowConfidenceThreshold:
      typeof map.lowConfidenceThreshold === 'number' ? map.lowConfidenceThreshold : 58,
    highValueRefundRouting:
      typeof map.highValueRefundRouting === 'boolean' ? map.highValueRefundRouting : true,
    highValueRefundThreshold:
      typeof map.highValueRefundThreshold === 'number' ? map.highValueRefundThreshold : 500,
    highValueRefundQueue:
      typeof map.highValueRefundQueue === 'string' && map.highValueRefundQueue.trim()
        ? map.highValueRefundQueue.trim()
        : 'Senior Billing Review Queue',
    criticalBugQueue:
      typeof map.criticalBugQueue === 'string' && map.criticalBugQueue.trim()
        ? map.criticalBugQueue.trim()
        : 'Engineering Incident Response',
    autoEscalationEnabled:
      typeof map.autoEscalationEnabled === 'boolean' ? map.autoEscalationEnabled : true,
    autoEscalateApproaching:
      typeof map.autoEscalateApproaching === 'boolean' ? map.autoEscalateApproaching : true,
  };
}

export function updateApplicationSettings(
  db: DatabaseSync,
  updates: Partial<ApplicationSettings>
): ApplicationSettings {
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO application_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined) {
      upsert.run(key, JSON.stringify(value), now);
    }
  }

  return getApplicationSettings(db);
}

export function getSlaConfigurations(db: DatabaseSync): SlaConfiguration[] {
  const rows = db
    .prepare(
      `SELECT id, rule_key, label, category, urgency_filter, duration_hours, warning_threshold_pct, auto_escalate, updated_at
       FROM sla_configurations ORDER BY duration_hours ASC`
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    ruleKey: String(r.rule_key),
    label: String(r.label),
    category: String(r.category) as SlaConfiguration['category'],
    urgencyFilter: String(r.urgency_filter) as SlaConfiguration['urgencyFilter'],
    durationHours: Number(r.duration_hours),
    warningThresholdPct: Number(r.warning_threshold_pct),
    autoEscalate: Boolean(r.auto_escalate),
    updatedAt: String(r.updated_at),
  }));
}

export function clearTransactionalData(db: DatabaseSync): void {
  db.exec(`
    DELETE FROM reply_drafts;
    DELETE FROM ticket_history;
    DELETE FROM emails;
    DELETE FROM email_threads;
    DELETE FROM tickets;
    DELETE FROM sqlite_sequence WHERE name IN ('reply_drafts', 'ticket_history', 'emails', 'email_threads', 'tickets');
  `);
}
