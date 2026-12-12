import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  GitMerge,
  MailPlus,
  Search,
  Send,
  Upload,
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
  2
);

export function InboxPage({ refreshTick = 0, onDataChanged, onOpenTicket }: InboxPageProps) {
  const [activeTab, setActiveTab] = useState<IngestionTab>('paste');
  const [emails, setEmails] = useState<EmailRecord[]>([]);
  const [loadingEmails, setLoadingEmails] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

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
      <section className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/15 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-medium text-white">Email Ingestion Pipeline</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Ingest customer messages via pasted email, bulk CSV/JSON upload, or the 55-email
              synthetic dataset.
            </p>
          </div>

          {/* Segmented Method Tabs */}
          <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/15 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('paste')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'paste'
                  ? 'bg-white text-black'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <MailPlus className="w-3.5 h-3.5" />
              Paste Email
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bulk')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'bulk'
                  ? 'bg-white text-black'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Bulk CSV / JSON
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sample')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'sample'
                  ? 'bg-white text-black'
                  : 'text-gray-300 hover:text-white'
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
              <div className="bg-white/[0.03] border border-white/15 rounded-lg p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-white">
                    Quick Demo Sequence (Multi-Email Threading &amp; Duplicate Prevention)
                  </span>
                  <span className="text-xs text-gray-400">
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
                      className="px-3 py-1.5 text-xs font-medium text-gray-200 bg-white/5 border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setRawPasteMode((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      rawPasteMode
                        ? 'bg-white text-black border-white'
                        : 'text-white bg-white/10 border-white/25 hover:bg-white hover:text-black'
                    }`}
                  >
                    {rawPasteMode ? 'Close Raw Email Paste' : 'Paste Raw Email Text'}
                  </button>
                </div>
              </div>

              {rawPasteMode && (
                <div className="bg-black border border-white/20 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-white">
                      Paste Full Raw Email Text (From / Subject / Body)
                    </span>
                    <span className="text-[11px] text-gray-400">
                      Automatically extracts headers into the triage form below
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    value={rawEmailText}
                    onChange={(e) => setRawEmailText(e.target.value)}
                    placeholder={`From: Priya Nair <priya.nair@example.com>\nSubject: Double Charge on Order ORD-88412\n\nHello team, I was charged $650 twice for order ORD-88412. Please process a refund immediately.`}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRawEmailText('')}
                      className="px-3 py-1.5 text-xs text-gray-300 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={handleParseRawEmail}
                      className="px-4 py-1.5 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-md cursor-pointer"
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
                      className="block text-xs font-medium text-gray-300 mb-1"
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
                      className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="senderEmail"
                      className="block text-xs font-medium text-gray-300 mb-1"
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
                      className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="receivedAt"
                      className="block text-xs font-medium text-gray-300 mb-1"
                    >
                      Received Date &amp; Time
                    </label>
                    <input
                      id="receivedAt"
                      type="datetime-local"
                      value={receivedAt}
                      onChange={(e) => setReceivedAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-zinc-900 border border-white/20 rounded-lg text-white focus:outline-none focus:border-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="subject"
                    className="block text-xs font-medium text-gray-300 mb-1"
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
                    className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
                  />
                </div>

                <div>
                  <label htmlFor="body" className="block text-xs font-medium text-gray-300 mb-1">
                    Email Body
                  </label>
                  <textarea
                    id="body"
                    rows={4}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Paste the complete customer support email message here..."
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white leading-relaxed"
                  />
                </div>

                {processError && (
                  <div className="p-3 bg-red-950/60 border border-red-500/30 rounded-lg text-xs text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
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
                    className="px-3.5 py-2 text-xs font-medium text-gray-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                  >
                    Clear Form
                  </button>

                  <button
                    type="submit"
                    disabled={processing}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-black bg-white hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {processing ? 'Processing NLP Pipeline...' : 'Process Email'}
                  </button>
                </div>
              </form>

              {lastResult && (
                <div className="border border-white/20 rounded-xl p-4 bg-white/[0.04] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {lastResult.duplicatePrevented ? (
                        <GitMerge className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      )}
                      <span className="text-sm font-medium text-white">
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
                      className="px-3 py-1.5 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-md cursor-pointer"
                    >
                      Inspect Ticket &amp; Draft
                    </button>
                  </div>

                  <p className="text-xs text-gray-300">{lastResult.explanation}</p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10 text-xs">
                    <div>
                      <span className="text-gray-400 block">Category &amp; Confidence</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-white">
                        <CategoryIcon category={lastResult.email.category} />
                        {categoryShortLabel(lastResult.email.category)} ({lastResult.email.confidence}%)
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Urgency &amp; Sentiment</span>
                      <span className={urgencyTextColor(lastResult.ticket.urgency)}>
                        {lastResult.ticket.urgency} ({lastResult.ticket.priorityScore})
                      </span>
                      <span className="text-gray-500"> · </span>
                      <span className={sentimentTextColor(lastResult.email.sentiment)}>
                        {lastResult.email.sentiment}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Extracted Order / Account</span>
                      <span className="font-mono text-white">
                        {lastResult.email.extractedOrderId} / {lastResult.email.extractedAccountId}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Requested Action</span>
                      <span className="font-medium text-white">
                        {lastResult.email.requestedAction}
                      </span>
                    </div>
                  </div>
                  {lastResult.email.reasoningTags.length > 0 && (
                    <div className="pt-2 border-t border-white/10 text-xs text-gray-300">
                      <span className="text-gray-400">Reasoning Tags: </span>
                      <span className="text-gray-200">
                        {lastResult.email.reasoningTags.join(' · ')}
                      </span>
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
                  <span className="text-xs text-gray-300">File Format:</span>
                  <div className="flex items-center gap-1 p-0.5 bg-white/5 border border-white/15 rounded-md">
                    <button
                      type="button"
                      onClick={() => setUploadFormat('csv')}
                      className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                        uploadFormat === 'csv' ? 'bg-white text-black' : 'text-gray-300'
                      }`}
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadFormat('json')}
                      className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                        uploadFormat === 'json' ? 'bg-white text-black' : 'text-gray-300'
                      }`}
                    >
                      JSON
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadFormat('csv');
                      setBulkContent(SAMPLE_CSV_TEMPLATE);
                      setBulkFileName('sample-template.csv');
                      setBulkError(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Load Sample JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplate('csv')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-300 hover:text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplate('json')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-300 hover:text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON
                  </button>
                </div>
              </div>

              <div className="border border-dashed border-white/25 rounded-xl p-5 bg-white/[0.02] text-center">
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
                  <Upload className="w-5 h-5 text-gray-300" />
                  <span className="text-sm font-medium text-white">
                    {bulkFileName ? `Selected: ${bulkFileName}` : 'Choose a CSV or JSON file to upload'}
                  </span>
                  <span className="text-xs text-gray-400">
                    Required fields: sender_name, sender_email, subject, body (optional: received_at)
                  </span>
                </label>
              </div>

              <div>
                <label className="block text-xs text-gray-300 mb-1">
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
                  className="w-full px-3 py-2.5 text-xs font-mono bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
                />
              </div>

              {bulkError && (
                <div className="p-3 bg-red-950/60 border border-red-500/30 rounded-lg text-xs text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{bulkError}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-black bg-white hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  {uploading
                    ? 'Validating & Processing Batch...'
                    : `Upload & Process ${uploadFormat.toUpperCase()}`}
                </button>
              </div>

              {bulkResult && (
                <div className="border border-white/20 rounded-xl p-4 bg-white/[0.04] space-y-3">
                  <div className="text-sm font-medium text-white">Bulk Upload Summary</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <span className="text-gray-400 block">Total Detected</span>
                      <span className="text-lg font-mono font-semibold text-white tabular-nums">
                        {bulkResult.totalDetected}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Successfully Processed</span>
                      <span className="text-lg font-mono font-semibold text-emerald-400 tabular-nums">
                        {bulkResult.successfullyProcessed}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Duplicate Records Merged</span>
                      <span className="text-lg font-mono font-semibold text-white tabular-nums">
                        {bulkResult.duplicateRecords}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Failed Records</span>
                      <span
                        className={`text-lg font-mono font-semibold tabular-nums ${
                          bulkResult.failedRecords > 0 ? 'text-red-400' : 'text-gray-300'
                        }`}
                      >
                        {bulkResult.failedRecords}
                      </span>
                    </div>
                  </div>
                  {bulkResult.errors.length > 0 && (
                    <div className="pt-2 border-t border-white/10 space-y-1">
                      <div className="text-xs font-medium text-red-400">Validation Errors:</div>
                      {bulkResult.errors.slice(0, 8).map((err, idx) => (
                        <div key={idx} className="text-xs text-red-300 font-mono">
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-gray-300 bg-white/[0.03] border border-white/15 rounded-xl p-4">
                <div>
                  <div className="font-medium text-white">55 Synthetic Support Emails</div>
                  <p className="mt-1 text-gray-400">
                    Balanced across Bug Reports, Refund Requests, General Inquiries, and Spam with
                    Positive, Neutral, and Negative sentiments.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-white">Multi-Email Follow-Up Threads</div>
                  <p className="mt-1 text-gray-400">
                    Includes Rahul&apos;s 3-email refund chain, Priya&apos;s login crash follow-ups,
                    cross-customer checkout crash cluster, and same-sender unrelated issues.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-white">Idempotent &amp; Safe Reloads</div>
                  <p className="mt-1 text-gray-400">
                    Realistic timestamps trigger live Green, Yellow (80%+), and Red Overdue SLA
                    escalations. Clicking again never inserts duplicate sample records.
                  </p>
                </div>
              </div>

              {sampleMessage && (
                <div className="p-3.5 bg-emerald-950/50 border border-emerald-500/30 rounded-lg text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{sampleMessage}</span>
                </div>
              )}
              {sampleError && (
                <div className="p-3.5 bg-red-950/60 border border-red-500/30 rounded-lg text-xs text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{sampleError}</span>
                </div>
              )}

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleLoadSampleInbox}
                  disabled={loadingSamples}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-black bg-white hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  {loadingSamples ? 'Loading & Running NLP Triage...' : 'Load Sample Inbox'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Inbound Processed Emails Log */}
      <section className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-white">
              Processed Inbound Emails ({emails.length})
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Every ingested message with NLP classification, confidence, extracted IDs, and thread
              merge disposition.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter inbox..."
                className="pl-8 pr-3 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
              />
            </form>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white"
            >
              <option value="ALL">All Categories</option>
              <option value="BUG REPORT">Bug Report</option>
              <option value="REFUND REQUEST">Refund Request</option>
              <option value="GENERAL INQUIRY">General Inquiry</option>
              <option value="SPAM">Spam</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={duplicatesOnly}
                onChange={(e) => setDuplicatesOnly(e.target.checked)}
                className="rounded border-white/30 bg-zinc-900 accent-white"
              />
              Merged Follow-Ups Only
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02] text-xs font-medium text-gray-400">
                <th className="py-2.5 px-4">Sender</th>
                <th className="py-2.5 px-3">Subject &amp; Extracted Summary</th>
                <th className="py-2.5 px-3">Classification</th>
                <th className="py-2.5 px-3">Sentiment</th>
                <th className="py-2.5 px-3">Order ID</th>
                <th className="py-2.5 px-3">Disposition</th>
                <th className="py-2.5 px-4 text-right">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              {loadingEmails ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    Loading emails...
                  </td>
                </tr>
              ) : emails.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    No emails found. Paste an email above or load the 55-email sample dataset.
                  </td>
                </tr>
              ) : (
                emails.map((em) => (
                  <tr
                    key={em.id}
                    onClick={() => em.ticketId && onOpenTicket(em.ticketId)}
                    className="hover:bg-white/5 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-white">{em.senderName}</div>
                      <div className="font-mono text-[11px] text-gray-400">{em.senderEmail}</div>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <div className="font-medium text-white truncate">{em.subject}</div>
                      <div className="text-gray-400 truncate mt-0.5">{em.issueSummary}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 font-medium text-gray-200">
                        <CategoryIcon category={em.category} />
                        {categoryShortLabel(em.category)}
                      </div>
                      <div className="font-mono text-[11px] text-gray-400 tabular-nums">
                        {em.confidence}% confidence
                      </div>
                      {em.reasoningTags[0] && (
                        <div className="text-[11px] text-gray-500 truncate max-w-[180px]">
                          {em.reasoningTags[0]}
                        </div>
                      )}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap ${sentimentTextColor(em.sentiment)}`}>
                      {em.sentiment}
                    </td>
                    <td className="py-3 px-3 font-mono text-gray-300 whitespace-nowrap">
                      {em.extractedOrderId}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {em.isDuplicate ? (
                        <span className="text-white font-medium">
                          Merged ({em.matchedSimilarity ? `${Math.round(em.matchedSimilarity * 100)}%` : 'Match'})
                        </span>
                      ) : em.needsManualReview ? (
                        <span className="text-amber-400 font-medium">Manual Review</span>
                      ) : (
                        <span className="text-emerald-400 font-medium">Ticket Created</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-gray-400 whitespace-nowrap tabular-nums">
                      {formatShortDateTime(em.receivedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
