# Smart Email Triage & Action Board System

An end-to-end full-stack customer support triage platform built for **HackIgnite 1.0 — Problem Statement PS01**. It ingests raw customer support emails (pasted text, bulk CSV/JSON upload, or a one-click 55-email synthetic inbox), runs a 100% local, explainable NLP pipeline, prevents duplicate tickets through context-aware threading, enforces real-timestamp SLA deadlines with auto-escalation, generates grounded editable reply drafts, and manages ticket resolution on an interactive action board.

No paid external APIs or API keys are required.

---

## Key Features

1. **Multi-Channel Email Ingestion (`Inbox`)**
   - **Paste Email**: Structured form with one-click demo presets for live judge walkthroughs.
   - **Bulk CSV / JSON Upload**: RFC-4180 CSV & JSON parser with row-level validation, downloadable templates, and detected/processed/duplicate/failed summaries.
   - **One-Click Load Sample Inbox**: Idempotent loader for 55 realistic synthetic customer emails (bugs, refunds, inquiries, spam, multi-message follow-up sequences, unrelated same-sender complaints, and historical timestamps).
2. **Hybrid Email Classification Engine**
   - Classifies emails into `BUG REPORT`, `REFUND REQUEST`, `GENERAL INQUIRY`, and `SPAM`.
   - Combines **TF-IDF Cosine Centroid similarity**, **Laplace-smoothed Multinomial Naive Bayes**, and **contextual rule signals**.
   - Surfaces calibrated confidence scores, transparent reasoning tags, detected keywords, low-confidence manual review flags, and manual operator overrides.
3. **Sentiment Analysis & Transparent Urgency Scoring**
   - Negation- and intensifier-aware sentiment detection (`Positive`, `Negative`, `Neutral`) decoupled from urgency severity.
   - Four-level urgency scoring (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) with numeric priority scores (1–100) and plain-English urgency rationale.
4. **Structured Information Extraction**
   - Regex and extractive sentence ranking for Customer Name, Sender Email, Order ID, Account ID, Issue Summary, Requested Action, and Timestamp. Returns `"Not Provided"` when absent—never fabricates data.
5. **Context-Aware Email Threading & Duplicate Ticket Prevention**
   - Matches follow-up emails across differently worded subjects (`"Refund Request"` → `"Following Up"` → `"Urgent Help"`) using Order/Account ID matching, TF-IDF Cosine Similarity over full thread history, and follow-up discourse cues.
   - Protects against false merges when the same customer submits two unrelated issues.
   - Routes borderline similarity scores to a dedicated **Manual Review Queue**.
6. **SLA Management & Auto-Escalation Engine**
   - Configurable SLA policies (default: Critical Bug `4h`, Standard Bug `12h`, Refund Request `24h`, General Inquiry `48h`, Spam `72h`).
   - Real server-anchored UTC timestamp calculations persisted in SQLite (survives browser refreshes).
   - Visual status indicators (`Within SLA` green, `Approaching Deadline` yellow at 80%+, `Overdue` red) with automatic priority escalation and audit logging.
7. **Interactive Action Board & Grounded Reply Drafts**
   - Manage tickets across `NEW`, `DRAFT READY`, `TICKET CREATED`, and `RESOLVED` via Kanban Board or Table View.
   - Context-aware editable reply drafts grounded in the full conversation thread without fabricating order statuses or unauthorized refund commitments.
8. **Live Analytics & Cross-Customer Issue Clustering**
   - Real-time Recharts dashboards computed directly from SQLite, plus TF-IDF cross-customer clustering to highlight recurring bugs and emerging outages.

---

## Architecture & Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide React, Recharts
- **Backend**: Node.js (v22+), Express REST API, Zod validation
- **Database**: Normalized 7-table SQLite database (`data/triage.db` via Node's native `node:sqlite`)
  - Tables: `tickets`, `email_threads`, `emails`, `ticket_history`, `sla_configurations`, `reply_drafts`, `application_settings`
- **Local NLP Modules** (`server/nlp/`):
  - `textUtils.ts` — Cleaning, stop-word filtering, stemming, n-grams, TF-IDF, Cosine Similarity
  - `classifier.ts` — Hybrid TF-IDF + Naive Bayes + Rule classifier
  - `sentiment.ts` — Lexicon + negation + intensifier sentiment analyzer
  - `urgency.ts` — Transparent priority scorer & escalation rules
  - `extractor.ts` — Regex & sentence-ranking entity extraction
  - `threading.ts` — Context-aware follow-up thread linker & duplicate suppressor
  - `slaEngine.ts` — Server-side UTC SLA calculator, routing queue selector, auto-escalator
  - `replyGenerator.ts` — Grounded, safety-checked customer reply drafter

---

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/emails/process` | Ingest and triage a single email |
| `POST` | `/api/emails/upload` | Bulk upload CSV or JSON emails |
| `POST` | `/api/emails/load-samples` | Idempotently load 55 synthetic sample emails |
| `GET` | `/api/emails` | List processed emails with filters |
| `GET` | `/api/tickets` | List tickets with live SLA status, filters, and priority sort |
| `GET` | `/api/tickets/:ticketId` | Full ticket detail, email thread, audit history, and reply draft |
| `PUT` | `/api/tickets/:ticketId` | Manually edit metadata or override category/urgency |
| `PATCH` | `/api/tickets/:ticketId/status` | Transition ticket across Action Board states |
| `POST` | `/api/tickets/:ticketId/generate-reply` | Regenerate or save edited customer reply draft |
| `POST` | `/api/tickets/:ticketId/merge-email` | Approve merging a manual-review email into a ticket |
| `POST` | `/api/tickets/:ticketId/simulate-sla-breach` | Demonstrate instant SLA breach & auto-escalation |
| `GET` | `/api/threads` | Unified email threads and Manual Review queue |
| `GET` | `/api/dashboard/stats` | Live dashboard metrics, charts, activity feed, and priority queue |
| `GET` | `/api/analytics` | Resolution stats, SLA breach %, duplicate rate, and issue clusters |
| `GET` | `/api/sla` | Live SLA monitoring summary, ticket clocks, and escalation log |
| `PUT` | `/api/sla/configuration` | Update SLA hours/thresholds and recalculate open tickets |
| `GET`/`PUT` | `/api/settings` | Configure similarity thresholds and routing rules |
| `POST` | `/api/system/reset` | Clear transactional tables for a clean demonstration |

---

## Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Run automated 15-scenario test suite
npx tsx tests/triage.test.ts

# 3. Start full-stack development server (Express + Vite on port 3000)
npm run dev

# 4. Build and run production server
npm run build
NODE_ENV=production npm start
```

---

## Hackathon Judge Demonstration Walkthrough

1. Open **Dashboard** and click **Load Sample Inbox** (or start clean via **Settings → Reset Database**).
2. Navigate to **Inbox → Paste Email** and use the **Quick Demo Sequence** buttons:
   - Click **1. Refund Complaint (New)** → **Process Email**: creates a new `REFUND REQUEST` ticket, extracts `ORD98765`, detects Negative sentiment, assigns High urgency and 24h SLA, and generates a grounded reply draft.
   - Click **2. Follow-Up ("Following Up")** → **Process Email**: detects the existing open refund issue despite the generic subject, merges into the same ticket, increments the duplicate prevention counter, and escalates priority.
   - Click **3. Follow-Up ("Urgent Help")** → **Process Email**: merges the third differently worded message into the same thread without creating a duplicate ticket.
   - Click **4. Unrelated Bug (Same Sender)** → **Process Email**: verifies that an unrelated technical bug from the exact same sender creates a separate `BUG REPORT` ticket rather than falsely merging.
3. Click **Inspect Ticket & Draft** to view the unified 3-email conversation thread, edit/save the grounded reply draft, click **Simulate SLA Breach** to watch live overdue auto-escalation, and transition the ticket to **RESOLVED**.
