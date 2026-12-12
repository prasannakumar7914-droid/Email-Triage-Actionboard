import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  GitMerge,
  MailPlus,
  Search,
  Send,
  Upload,
  X,
} from 'lucide-react';
import type {
  BulkUploadResult,
  EmailRecord,
  ProcessEmailResult,
} from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatShortDateTime,
  sentimentTextColor,
  urgencyTextColor,
} from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import { PriorityBadge, SentimentBadge } from '../components/Badges.tsx';

interface InboxPageProps {
  refreshTick?: number;
  onDataChanged: () => void;
  onOpenTicket: (ticketId: number) => void;
}

type IngestionTab = 'paste' | 'bulk' | 'sample';

function toLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const DEMO_SCENARIO_PRESETS = [
  {
    label: '1. Refund Complaint (New)',
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma.demo@example.com',
    subject: 'Refund Request',
    body: 'Hello, I am Rahul Verma. My order ID is ORD98765. My money was deducted from my bank account, but my order was cancelled automatically. Please arrange a full refund as soon as possible.',
  },
  {
    label: '2. Follow-Up ("Following Up")',
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma.demo@example.com',
    subject: 'Following Up',
    body: 'Hi support team, I am still waiting for my refund. Please update me on the deducted amount.',
  },
  {
    label: '3. Follow-Up ("Urgent Help")',
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma.demo@example.com',
    subject: 'Urgent Help',
    body: 'Please resolve my previous complaint right away. I am extremely disappointed with how long this is taking.',
  },
  {
    label: '4. Unrelated Bug (Same Sender)',
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma.demo@example.com',
    subject: 'Mobile App Crashes Whenever I Log In',
    body: 'On a completely separate note, your Android application crashes whenever I log in on version 4.2 and throws Error 500. Account ID ACC-7712. Please fix this bug.',
  },
];

const SAMPLE_CSV_TEMPLATE = `sender_name,sender_email,subject,body,received_at
"Aarav Kulkarni","aarav.k@example.com","Checkout Crashes on Mobile","Application crashes whenever I try to log in and complete checkout. Account ID ACC-5011. Error 500 appears.","${new Date(Date.now() - 3600000 * 3).toISOString()}"
"Diya Nair","diya.nair@example.com","Refund Request for Order ORD-55812","My money was deducted twice for Order ORD-55812 and the order was cancelled. Please issue a refund.","${new Date(Date.now() - 3600000 * 2).toISOString()}"
"Diya Nair","diya.nair@example.com","Following Up","Hi team, I am still waiting for my refund on ORD-55812. Any update?","${new Date(Date.now() - 3600000).toISOString()}"
"Rohan Joshi","rohan.j@example.com","Office Timings Inquiry","Hello, what are your working hours and office address?","${new Date().toISOString()}"`;

const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      sender_name: 'Nandini Rao',
      sender_email: 'nandini.rao@example.com',
      subject: 'Damaged Laptop Delivered — ORD-33910',
      body: 'Hello, I am Nandini. My order ID is ORD-33910. I purchased a laptop, but it arrived damaged with a cracked display. Please arrange a replacement.',
      received_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      sender_name: 'Nandini Rao',
      sender_email: 'nandini.rao@example.com',
      subject: 'Urgent Help',
      body: 'Please resolve my previous complaint about the damaged laptop. Still waiting for replacement details.',
      received_at: new Date(Date.now() - 1800000).toISOString(),
    },
    {
      sender_name: 'Promo Bot',
      sender_email: 'winner@prize-claim-fast.biz',
      subject: 'Congratulations! You won a free prize!!!',
      body: 'Congratulations! You won a free prize and $5000 lottery reward. Click here immediately to claim your cash bonus!',
      received_at: new Date().toISOString(),
    },
  ],
  null,
  2,
);

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-colors';

export function InboxPage({ refreshTick = 0, onDataChanged, onOpenTicket }: InboxPageProps) {
  const [activeTab, setActiveTab] = useState<IngestionTab>('paste');
  const [emails, setEmails] = useState<EmailRecord[]>([]);
  const [loadingEmails, setLoadingEmails] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<EmailRecord | null>(null);

  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [receivedAt, setReceivedAt] = useState(toLocalDateTimeInput());
  const [rawPasteMode, setRawPasteMode] = useState(false);
  const [rawEmailText, setRawEmailText] = useState('');
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ProcessEmailResult | null>(null);

  const handleParseRawEmail = () => {
    const raw = rawEmailText.trim();
    if (!raw) return;
    setProcessError(null);

    const lines = raw.split(/\r?\n/);
    let parsedName = '';
    let parsedEmail = '';
    let parsedSubject = '';
    let parsedDate = '';
    const bodyLines: string[] = [];
    let inBody = false;

    for (const line of lines) {
      if (!inBody) {
        const trimmed = line.trim();
        if (trimmed === '') {
          if (parsedEmail || parsedSubject || parsedName) {
            inBody = true;
          }
          continue;
        }
        const fromMatch = trimmed.match(/^from:\s*(.+)$/i);
        const subjectMatch = trimmed.match(/^subject:\s*(.+)$/i);
        const dateMatch = trimmed.match(/^(date|received):\s*(.+)$/i);

        if (fromMatch) {
          const val = fromMatch[1].trim();
          const angle = val.match(/^"?([^"<]+?)"?\s*<([^\s<>]+@[^\s<>]+)>$/);
          if (angle) {
            parsedName = angle[1].trim();
            parsedEmail = angle[2].trim();
          } else {
            const emailOnly = val.match(/([^\s<>]+@[^\s<>]+)/);
            if (emailOnly) {
              parsedEmail = emailOnly[1].trim();
              parsedName = val.replace(emailOnly[0], '').replace(/[<>"]/g, '').trim();
            } else {
              parsedName = val;
            }
          }
          continue;
        }
        if (subjectMatch) {
          parsedSubject = subjectMatch[1].trim();
          continue;
        }
        if (dateMatch) {
          const dt = new Date(dateMatch[2].trim());
          if (!Number.isNaN(dt.getTime())) {
            parsedDate = toLocalDateTimeInput(dt);
          }
          continue;
        }
        inBody = true;
      }
      bodyLines.push(line);
    }

    const finalBody = bodyLines.join('\n').trim() || raw;
    if (!parsedEmail) {
      const inlineEmail = raw.match(/[^\s<>()]+@[^\s<>()]+\.[^\s<>()]+/);
      if (inlineEmail) parsedEmail = inlineEmail[0];
    }
    if (!parsedName && parsedEmail) {
      parsedName = parsedEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }
    if (!parsedSubject) {
      parsedSubject = finalBody.split(/[.!?\n]/)[0].trim().slice(0, 90) || 'Customer Support Email';
    }

    if (parsedName) setSenderName(parsedName);
    if (parsedEmail) setSenderEmail(parsedEmail);
    if (parsedSubject) setSubject(parsedSubject);
    setBody(finalBody);
    if (parsedDate) setReceivedAt(parsedDate);
    setRawPasteMode(false);
  };

  const [uploadFormat, setUploadFormat] = useState<'csv' | 'json'>('csv');
  const [bulkContent, setBulkContent] = useState('');
  const [bulkFileName, setBulkFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkUploadResult | null>(null);

  const [loadingSamples, setLoadingSamples] = useState(false);
  const [sampleMessage, setSampleMessage] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const fetchEmails = async () => {
    setLoadingEmails(true);
    try {
      const res = await api.getEmails({
        category: categoryFilter,
        search,
        duplicatesOnly,
      });
      setEmails(res.emails);
    } catch {
      // ignore transient error
    } finally {
      setLoadingEmails(false);
    }
  };

  useEffect(() => {
    fetchEmails();
  }, [categoryFilter, duplicatesOnly, refreshTick]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchEmails();
  };

  const handleProcessEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    setProcessError(null);
    setLastResult(null);
    try {
      const isoDate = receivedAt ? new Date(receivedAt).toISOString() : new Date().toISOString();
      const res = await api.processEmail({
        senderName,
        senderEmail,
        subject,
        body,
        receivedAt: isoDate,
      });
      setLastResult(res);
      onDataChanged();
      fetchEmails();
      setReceivedAt(toLocalDateTimeInput());
    } catch (err) {
      setProcessError(err instanceof Error ? err.message : 'Failed to process email');
    } finally {
      setProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkError(null);
    setBulkResult(null);
    const ext = file.name.toLowerCase();
    if (ext.endsWith('.json')) {
      setUploadFormat('json');
    } else if (ext.endsWith('.csv')) {
      setUploadFormat('csv');
    } else {
      setBulkError('Unsupported file format. Please select a .csv or .json file.');
      return;
    }
    setBulkFileName(file.name);
    const text = await file.text();
    setBulkContent(text);
  };

  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkContent.trim()) {
      setBulkError('Please choose a CSV/JSON file or paste content before uploading.');
      return;
    }
    setUploading(true);
    setBulkError(null);
    setBulkResult(null);
    try {
      const res = await api.uploadBulkEmails(uploadFormat, bulkContent);
      setBulkResult(res);
      onDataChanged();
      fetchEmails();
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSampleInbox = async () => {
    setLoadingSamples(true);
    setSampleMessage(null);
    setSampleError(null);
    try {
      const res = await api.loadSampleInbox();
      setSampleMessage(res.message);
      onDataChanged();
      fetchEmails();
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Failed to load sample inbox');
    } finally {
      setLoadingSamples(false);
    }
  };

  const downloadTemplate = (type: 'csv' | 'json') => {
    const content = type === 'csv' ? SAMPLE_CSV_TEMPLATE : SAMPLE_JSON_TEMPLATE;
    const blob = new Blob([content], {
      type: type === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sample-support-emails.${type}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Ingestion Module Container */}
      <section className="tp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Email Ingestion Pipeline
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ingest customer messages via pasted email, bulk CSV/JSON upload, or the 55-email
              sample dataset.
            </p>
          </div>

          {/* Segmented Method Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('paste')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'paste'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MailPlus className="w-3.5 h-3.5" />
              Paste Email
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bulk')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'bulk'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Bulk CSV / JSON
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sample')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'sample'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Load Sample Inbox
            </button>
          </div>
        </div>

        <div className="p-5">
          {/* METHOD A: PASTE EMAIL */}
          {activeTab === 'paste' && (
            <div className="space-y-5">
              <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Quick Demo Sequence (Multi-Email Threading &amp; Duplicate Prevention)
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Click a step to prefill the form, then click Process Email
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DEMO_SCENARIO_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setSenderName(preset.senderName);
                        setSenderEmail(preset.senderEmail);
                        setSubject(preset.subject);
                        setBody(preset.body);
                        setReceivedAt(toLocalDateTimeInput());
                        setProcessError(null);
                        setRawPasteMode(false);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-300 dark:hover:border-blue-500/50 hover:text-blue-700 dark:hover:text-blue-300 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setRawPasteMode((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      rawPasteMode
                        ? 'bg-orange-500 text-white border-orange-500'
                        : 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/30 hover:bg-orange-100 dark:hover:bg-orange-500/20'
                    }`}
                  >
                    {rawPasteMode ? 'Close Raw Email Paste' : 'Paste Raw Email Text'}
                  </button>
                </div>
              </div>

              {rawPasteMode && (
                <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Paste Full Raw Email Text (From / Subject / Body)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Automatically extracts headers into the triage form below
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    value={rawEmailText}
                    onChange={(e) => setRawEmailText(e.target.value)}
                    placeholder={`From: Priya Nair <priya.nair@example.com>\nSubject: Double Charge on Order ORD-88412\n\nHello team, I was charged $650 twice for order ORD-88412. Please process a refund immediately.`}
                    className={`${INPUT_CLASS} font-mono text-xs`}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRawEmailText('')}
                      className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={handleParseRawEmail}
                      className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      Parse into Form
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleProcessEmail} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="senderName"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Sender Name
                    </label>
                    <input
                      id="senderName"
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g., Rahul Sharma"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="senderEmail"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Sender Email
                    </label>
                    <input
                      id="senderEmail"
                      type="email"
                      required
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="e.g., rahul@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="receivedAt"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      Received Date &amp; Time
                    </label>
                    <input
                      id="receivedAt"
                      type="datetime-local"
                      value={receivedAt}
                      onChange={(e) => setReceivedAt(e.target.value)}
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="subject"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Subject
                  </label>
                  <input
                    id="subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Refund Request for Cancelled Order ORD12345"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="body"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Email Body
                  </label>
                  <textarea
                    id="body"
                    rows={4}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Paste the complete customer support email message here..."
                    className={`${INPUT_CLASS} leading-relaxed`}
                  />
                </div>

                {processError && (
                  <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                    <span>{processError}</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSenderName('');
                      setSenderEmail('');
                      setSubject('');
                      setBody('');
                      setLastResult(null);
                      setProcessError(null);
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                  >
                    Clear Form
                  </button>

                  <button
                    type="submit"
                    disabled={processing}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                    {processing ? 'Processing NLP Pipeline...' : 'Process Email'}
                  </button>
                </div>
              </form>

              {lastResult && (
                <div className="border border-blue-200 dark:border-blue-500/30 rounded-xl p-4 bg-blue-50/50 dark:bg-blue-500/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {lastResult.duplicatePrevented ? (
                        <GitMerge className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {lastResult.duplicatePrevented
                          ? `Duplicate Prevented — Merged into ${lastResult.ticket.ticketCode}`
                          : lastResult.action === 'FLAGGED_MANUAL_REVIEW'
                            ? `Created ${lastResult.ticket.ticketCode} (Flagged for Manual Review)`
                            : `Created New Ticket ${lastResult.ticket.ticketCode}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTicket(lastResult.ticket.id)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      Inspect Ticket &amp; Draft
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {lastResult.explanation}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-blue-200/70 dark:border-blue-500/20 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Category &amp; Confidence
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-white mt-0.5">
                        <CategoryIcon category={lastResult.email.category} />
                        {categoryShortLabel(lastResult.email.category)} ({lastResult.email.confidence}
                        %)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Urgency &amp; Sentiment
                      </span>
                      <div className="mt-0.5">
                        <span className={urgencyTextColor(lastResult.ticket.urgency)}>
                          {lastResult.ticket.urgency} ({lastResult.ticket.priorityScore})
                        </span>
                        <span className="text-slate-400"> · </span>
                        <span className={sentimentTextColor(lastResult.email.sentiment)}>
                          {lastResult.email.sentiment}
                        </span>
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Extracted Order / Account
                      </span>
                      <span className="font-mono text-slate-900 dark:text-white mt-0.5 block">
                        {lastResult.email.extractedOrderId} / {lastResult.email.extractedAccountId}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Requested Action
                      </span>
                      <span className="font-medium text-slate-900 dark:text-white mt-0.5 block">
                        {lastResult.email.requestedAction}
                      </span>
                    </div>
                  </div>
                  {lastResult.email.reasoningTags.length > 0 && (
                    <div className="pt-2 border-t border-blue-200/70 dark:border-blue-500/20 text-xs text-slate-600 dark:text-slate-300">
                      <span className="text-slate-500 dark:text-slate-400">Reasoning Tags: </span>
                      <span>{lastResult.email.reasoningTags.join(' · ')}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* METHOD B: BULK CSV / JSON UPLOAD */}
          {activeTab === 'bulk' && (
            <form onSubmit={handleBulkUpload} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400">File Format:</span>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setUploadFormat('csv')}
                      className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        uploadFormat === 'csv'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadFormat('json')}
                      className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        uploadFormat === 'json'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      JSON
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadFormat('csv');
                      setBulkContent(SAMPLE_CSV_TEMPLATE);
                      setBulkFileName('sample-template.csv');
                      setBulkError(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Load Sample CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadFormat('json');
                      setBulkContent(SAMPLE_JSON_TEMPLATE);
                      setBulkFileName('sample-template.json');
                      setBulkError(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Load Sample JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplate('csv')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplate('json')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON
                  </button>
                </div>
              </div>

              <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-900/50 text-center">
                <input
                  id="bulk-file-input"
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="bulk-file-input"
                  className="cursor-pointer inline-flex flex-col items-center gap-1.5"
                >
                  <Upload className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <span className="text-sm font-medium text-slate-900 dark:text-white">
                    {bulkFileName
                      ? `Selected: ${bulkFileName}`
                      : 'Choose a CSV or JSON file to upload'}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Required fields: sender_name, sender_email, subject, body (optional: received_at)
                  </span>
                </label>
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Raw {uploadFormat.toUpperCase()} Payload Preview / Paste
                </label>
                <textarea
                  rows={6}
                  value={bulkContent}
                  onChange={(e) => setBulkContent(e.target.value)}
                  placeholder={
                    uploadFormat === 'csv'
                      ? 'sender_name,sender_email,subject,body,received_at\n...'
                      : '[{"sender_name": "...", "sender_email": "...", "subject": "...", "body": "..."}]'
                  }
                  className={`${INPUT_CLASS} font-mono text-xs`}
                />
              </div>

              {bulkError && (
                <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{bulkError}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  {uploading
                    ? 'Validating & Processing Batch...'
                    : `Upload & Process ${uploadFormat.toUpperCase()}`}
                </button>
              </div>

              {bulkResult && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-900/70 space-y-3">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Bulk Upload Summary
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Total Detected
                      </span>
                      <span className="text-lg font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {bulkResult.totalDetected}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Successfully Processed
                      </span>
                      <span className="text-lg font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {bulkResult.successfullyProcessed}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Duplicate Records Merged
                      </span>
                      <span className="text-lg font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                        {bulkResult.duplicateRecords}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Failed Records
                      </span>
                      <span
                        className={`text-lg font-mono font-semibold tabular-nums ${
                          bulkResult.failedRecords > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {bulkResult.failedRecords}
                      </span>
                    </div>
                  </div>
                  {bulkResult.errors.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="text-xs font-medium text-red-600 dark:text-red-400">
                        Validation Errors:
                      </div>
                      {bulkResult.errors.slice(0, 8).map((err, idx) => (
                        <div key={idx} className="text-xs text-red-700 dark:text-red-300 font-mono">
                          Row {err.row}: {err.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {/* METHOD C: LOAD SAMPLE INBOX */}
          {activeTab === 'sample' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    55 Synthetic Support Emails
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
                    Balanced across Bug Reports, Refund Requests, General Inquiries, and Spam with
                    Positive, Neutral, and Negative sentiments.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Multi-Email Follow-Up Threads
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
                    Includes Rahul&apos;s 3-email refund chain, Priya&apos;s login crash follow-ups,
                    cross-customer checkout crash cluster, and same-sender unrelated issues.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Idempotent &amp; Safe Reloads
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
                    Realistic timestamps trigger live Green, Yellow (80%+), and Red Overdue SLA
                    escalations. Clicking again never inserts duplicate sample records.
                  </p>
                </div>
              </div>

              {sampleMessage && (
                <div className="p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{sampleMessage}</span>
                </div>
              )}
              {sampleError && (
                <div className="p-3.5 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>{sampleError}</span>
                </div>
              )}

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleLoadSampleInbox}
                  disabled={loadingSamples}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  {loadingSamples ? 'Loading & Running NLP Triage...' : 'Load Sample Inbox'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Inbound Processed Emails Table */}
      <section className="tp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Processed Inbound Emails ({emails.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any email to inspect full details, classification reasoning, and linked ticket.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter inbox..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </form>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Categories</option>
              <option value="BUG REPORT">Bug Report</option>
              <option value="REFUND REQUEST">Refund Request</option>
              <option value="GENERAL INQUIRY">General Inquiry</option>
              <option value="SPAM">Spam</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={duplicatesOnly}
                onChange={(e) => setDuplicatesOnly(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 accent-blue-600"
              />
              Merged Follow-Ups Only
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">Sender</th>
                <th className="py-2.5 px-3">Email Subject</th>
                <th className="py-2.5 px-3">Classification &amp; Confidence</th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3">Sentiment</th>
                <th className="py-2.5 px-3">Processing Status</th>
                <th className="py-2.5 px-4 text-right">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {loadingEmails ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading emails...
                  </td>
                </tr>
              ) : emails.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    No emails found. Paste an email above or load the 55-email sample dataset.
                  </td>
                </tr>
              ) : (
                emails.map((em) => (
                  <tr
                    key={em.id}
                    onClick={() => setSelectedEmail(em)}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${
                      selectedEmail?.id === em.id
                        ? 'bg-blue-50/60 dark:bg-blue-500/10'
                        : ''
                    }`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {em.senderName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {em.senderEmail}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {em.subject}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {em.issueSummary}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                        <CategoryIcon category={em.category} />
                        {categoryShortLabel(em.category)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {em.confidence}% confidence
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <PriorityBadge urgency={em.urgency} />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <SentimentBadge sentiment={em.sentiment} />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {em.isDuplicate ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 font-medium">
                          <GitMerge className="w-3 h-3" />
                          Duplicate Merged
                        </span>
                      ) : em.category === 'SPAM' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-medium">
                          Spam Filtered
                        </span>
                      ) : em.needsManualReview ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30 font-medium">
                          Manual Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-medium">
                          Ticket Created
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {formatShortDateTime(em.receivedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dual-Theme Email Detail Slide-Over Panel */}
      {selectedEmail && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedEmail(null);
          }}
        >
          <aside className="w-full max-w-xl bg-white dark:bg-[#111827] h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <PriorityBadge urgency={selectedEmail.urgency} />
                  <SentimentBadge sentiment={selectedEmail.sentiment} />
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedEmail.confidence}% confidence
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                  {selectedEmail.subject}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  From{' '}
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedEmail.senderName}
                  </span>{' '}
                  &lt;{selectedEmail.senderEmail}&gt; · {formatShortDateTime(selectedEmail.receivedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                aria-label="Close email details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm">
              {/* Extracted Fields Grid */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Category</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                    <CategoryIcon category={selectedEmail.category} />
                    {categoryShortLabel(selectedEmail.category)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Processing Status</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {selectedEmail.isDuplicate
                      ? 'Duplicate Merged into Thread'
                      : selectedEmail.category === 'SPAM'
                        ? 'Spam Filtered'
                        : selectedEmail.needsManualReview
                          ? 'Manual Review Recommended'
                          : 'Ticket Created'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Extracted Order ID</div>
                  <div className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedEmail.extractedOrderId}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Extracted Account ID</div>
                  <div className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedEmail.extractedAccountId}
                  </div>
                </div>
              </div>

              {/* Issue Summary & Requested Action */}
              <div className="space-y-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Extracted Issue Summary
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 leading-relaxed">
                    {selectedEmail.issueSummary}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Requested Action
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 leading-relaxed">
                    {selectedEmail.requestedAction}
                  </p>
                </div>
              </div>

              {/* Reasoning Tags */}
              {selectedEmail.reasoningTags.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300 text-xs mb-2">
                    NLP Classification Reasoning
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedEmail.reasoningTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-500/30 text-xs font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Duplicate / Merge Info */}
              {selectedEmail.isDuplicate && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                  <GitMerge className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Duplicate Ticket Prevented</div>
                    <p className="mt-0.5">
                      {selectedEmail.mergeReason || 'Merged automatically into an active thread.'}
                      {selectedEmail.matchedSimilarity !== null
                        ? ` (Similarity: ${Math.round(selectedEmail.matchedSimilarity * 100)}%)`
                        : ''}
                    </p>
                  </div>
                </div>
              )}

              {/* Full Raw Email Body */}
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 text-xs mb-1.5">
                  Full Email Message
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {selectedEmail.body}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Close
              </button>
              {selectedEmail.ticketId && (
                <button
                  type="button"
                  onClick={() => {
                    const tid = selectedEmail.ticketId!;
                    setSelectedEmail(null);
                    onOpenTicket(tid);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
                >
                  Open Linked Ticket
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
