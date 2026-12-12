# Smart Email Triage & Action Board System (TriagePulse AI)

An end-to-end customer support operations platform that ingests incoming emails, classifies intent with a hybrid NLP engine, detects sentiment and urgency, extracts structured customer metadata, prevents duplicate tickets using context-aware threading, enforces configurable SLA deadlines with automatic escalation, generates safe editable reply drafts, and visualizes live metrics in a React + FastAPI + SQLite dashboard.

---

## Key Features

1. **Multi-Channel Email Ingestion**
   - **Paste Email Form:** Single-email ingestion with instant NLP triage preview.
   - **Bulk CSV / JSON Upload:** Validated batch processing with counts for detected, processed, duplicates prevented, and failed rows. Ready-to-use files are included in `samples/demo_batch.csv` and `samples/demo_batch.json`.
   - **One-Click Load Sample Inbox:** Idempotently loads 54 realistic synthetic customer-support emails spanning bug reports, refund requests, general inquiries, spam, positive/negative/neutral sentiment, multi-email follow-up sequences, and SLA breach scenarios.

2. **Hybrid Email Classification Engine**
   - Classifies emails into `BUG REPORT`, `REFUND REQUEST`, `GENERAL INQUIRY`, or `SPAM`.
   - Combines a **Scikit-learn TF-IDF + Logistic Regression** classifier with **weighted domain keyword rules**, producing calibrated confidence scores, reasoning tags, and detected keywords.
   - Flags low-confidence or ambiguous emails for manual review and supports operator category overrides.

3. **Sentiment & Independent Urgency Scoring**
   - Lexicon + negation + intensifier sentiment analyzer (`Positive`, `Negative`, `Neutral`).
   - Transparent 0–100 priority scoring across `CRITICAL`, `HIGH`, `MEDIUM`, and `LOW` urgency tiers without conflating negative sentiment with critical outages.

4. **Regex & Rule-Based Information Extraction**
   - Extracts Customer Name, Sender Email, Order ID (`ORD...`), Account ID (`ACC...`), Issue Summary, and Requested Action.
   - Missing fields strictly default to `"Not Provided"` — never fabricated.

5. **Context-Aware Email Threading & Duplicate Ticket Prevention**
   - Matches follow-up emails (even with different subjects like `"Following Up"` or `"Urgent Help"`) using sender email, Order ID conflict guards, TF-IDF cosine similarity, and follow-up cue detection.
   - Merges follow-ups into existing open tickets, increments duplicate-prevention counters, and recalculates urgency while avoiding false merges of unrelated issues from the same sender.
   - Uncertain matches are kept separate and flagged for manual review.

6. **SLA Management & Auto-Escalation Engine**
   - Configurable rules (defaults: Critical Bug = 4h, Standard Bug = 12h, Refund Request = 24h, General Inquiry = 48h).
   - Live countdown timers calculated from persisted UTC timestamps in SQLite (accurate across page refreshes).
   - Visual status indicators: Green (`Within SLA`), Yellow (`Approaching Deadline` at 80%), Red (`Overdue`), plus automatic priority escalation when deadlines pass.

7. **Interactive Action Board & Safe Reply Drafts**
   - Kanban Action Board (`NEW`, `DRAFT READY`, `TICKET CREATED`, `RESOLVED`) and sortable table view.
   - Contextual editable reply drafts with strict guardrails (never invents order status or commits unauthorized refunds).

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Lucide React, Recharts
- **Backend:** Python, FastAPI, Pydantic, Uvicorn
- **Database:** SQLite with SQLAlchemy ORM (`emails`, `tickets`, `email_threads`, `ticket_history`, `sla_configurations`, `reply_drafts`, `application_settings`)
- **AI / NLP:** Scikit-learn (`TfidfVectorizer`, `LogisticRegression`, `cosine_similarity`), regex extraction, rule-based sentiment & urgency scoring, Pandas for CSV ingestion

---

## Project Structure

```text
HACKIGNITE/
├── backend/
│   ├── app/
│   │   ├── api/routes.py               # REST API endpoints
│   │   ├── nlp/
│   │   │   ├── preprocessor.py         # Text cleaning & tokenization
│   │   │   ├── classifier.py           # Hybrid TF-IDF + Rule classifier
│   │   │   ├── sentiment.py            # Negation-aware sentiment engine
│   │   │   ├── urgency.py              # Transparent priority scoring
│   │   │   ├── extractor.py            # Regex structured entity extraction
│   │   │   └── threading_engine.py     # Cosine similarity & duplicate guard
│   │   ├── services/
│   │   │   ├── sla_engine.py           # SLA rules & auto-escalation
│   │   │   ├── reply_generator.py      # Guardrailed contextual reply drafts
│   │   │   └── triage_pipeline.py      # End-to-end orchestration pipeline
│   │   ├── database.py                 # SQLite engine & session
│   │   ├── models.py                   # Normalized SQLAlchemy models
│   │   ├── schemas.py                  # Pydantic request/response schemas
│   │   ├── sample_data.py              # 54-email synthetic dataset
│   │   └── main.py                     # FastAPI entry point
│   ├── tests/test_triage_system.py     # Pytest suite (NLP, SLA, APIs)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/client.js               # Backend API client
│   │   ├── components/                 # Sidebar, Topbar, Badges, TicketDrawer
│   │   ├── pages/                      # Dashboard, Inbox, Priority Queue, etc.
│   │   └── utils/formatters.js         # Date & live SLA countdown helpers
│   ├── package.json
│   └── vite.config.js
└── samples/
    ├── demo_batch.csv
    └── demo_batch.json
```

---

## Running Locally

### 1. Start the Backend (FastAPI + SQLite)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Start the Frontend (React + Vite)

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Run Automated Tests

```powershell
backend\venv\Scripts\python.exe -m pytest backend\tests\test_triage_system.py -v
```

---

## Hackathon Judge Demo Walkthrough

1. Open the app and click **LOAD SAMPLE INBOX** to populate 54 realistic emails, multi-email threads, and live SLA breaches.
2. Navigate to **Inbox**, click **Demo 1: Refund** and **PROCESS EMAIL** — watch it extract `Rahul`, `ORD12345`, detect `Negative` sentiment, classify as `REFUND REQUEST`, create a ticket, and start a 24h SLA timer.
3. Click **Demo 2: Follow-up** (`Following Up: I am still waiting for my refund.`) and **Demo 3: Generic Follow-up** (`Urgent Help: Please resolve my previous complaint.`) — watch the system detect the existing conversation and merge both into the original ticket without creating duplicates.
4. Open **SLA Monitoring** to inspect live Green/Yellow/Red countdowns and auto-escalated overdue tickets.
5. Open any ticket on the **All Tickets** Kanban board, customize its AI reply draft, save changes, and mark it **RESOLVED**.
