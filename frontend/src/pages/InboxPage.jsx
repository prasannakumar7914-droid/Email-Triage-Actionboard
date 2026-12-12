import React, { useEffect, useState } from 'react';
import {
  Send,
  Upload,
  Sparkles,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  CopyCheck,
  ExternalLink,
} from 'lucide-react';
import { api } from '../api/client';
import { CategoryBadge, SentimentBadge, UrgencyBadge } from '../components/Badge';
import { formatDateTime } from '../utils/formatters';

const CATEGORIES = ['BUG REPORT', 'REFUND REQUEST', 'GENERAL INQUIRY', 'SPAM'];

export default function InboxPage({ onRefreshAll, onOpenTicket, globalSearch }) {
  const [activeTab, setActiveTab] = useState('paste');
  const [emails, setEmails] = useState([]);
  const [catFilter, setCatFilter] = useState('ALL');
  const [sentFilter, setSentFilter] = useState('ALL');
  const [loadingList, setLoadingList] = useState(false);

  // Paste Email form state
  const [form, setForm] = useState({
    sender_name: '',
    sender_email: '',
    subject: '',
    body: '',
    received_at: new Date().toISOString().slice(0, 16),
  });
  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState(null);
  const [processError, setProcessError] = useState('');

  // Bulk Upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [uploadError, setUploadError] = useState('');

  // Sample Loader state
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [sampleMessage, setSampleMessage] = useState('');

  const fetchEmails = async () => {
    setLoadingList(true);
    try {
      const data = await api.getEmails({
        search: globalSearch,
        category: catFilter,
        sentiment: sentFilter,
      });
      setEmails(data);
    } catch {
      // handled gracefully
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchEmails();
  }, [globalSearch, catFilter, sentFilter]);

  const handleProcessEmail = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setProcessError('');
    setProcessResult(null);
    try {
      const payload = {
        sender_name: form.sender_name || 'Not Provided',
        sender_email: form.sender_email,
        subject: form.subject,
        body: form.body,
        received_at: form.received_at ? new Date(form.received_at).toISOString() : undefined,
        ingestion_source: 'paste',
      };
      const res = await api.processEmail(payload);
      setProcessResult(res);
      await fetchEmails();
      onRefreshAll?.();
    } catch (err) {
      setProcessError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please select a .csv or .json file first.');
      return;
    }
    setUploading(true);
    setUploadError('');
    setUploadResult(null);
    try {
      const res = await api.uploadBulkEmails(selectedFile);
      setUploadResult(res);
      await fetchEmails();
      onRefreshAll?.();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    setSampleMessage('');
    try {
      const res = await api.loadSampleInbox();
      setSampleMessage(res.message);
      await fetchEmails();
      onRefreshAll?.();
    } catch (err) {
      setSampleMessage(err.message);
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleOverrideCategory = async (emailId, newCat) => {
    try {
      await api.updateEmailCategory(emailId, newCat);
      await fetchEmails();
      onRefreshAll?.();
    } catch {
      // ignore
    }
  };

  const downloadSampleCSV = () => {
    const csv =
      'sender_name,sender_email,subject,body,received_at\n' +
      'Rahul,rahul.demo@example.com,Refund Request,"Hello, I am Rahul. My order ID is ORD12345. My money was deducted but my order was cancelled. Please refund.",\n' +
      'Rahul,rahul.demo@example.com,Following Up,"I am still waiting for my refund.",\n' +
      'Anita,anita@corp.com,Login Crash,"Application crashes whenever I log in on Chrome.",\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_emails_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Ingestion Workbench Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Email Ingestion & NLP Triage</h2>
            <p className="text-xs text-slate-500">Ingest single emails, upload CSV/JSON batches, or load the 54-email sample inbox</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('paste')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'paste'
                  ? 'bg-navy-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Paste Email
            </button>
            <button
              onClick={() => setActiveTab('bulk')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'bulk'
                  ? 'bg-navy-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Bulk Upload (CSV / JSON)
            </button>
            <button
              onClick={handleLoadSamples}
              disabled={loadingSamples}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loadingSamples ? 'Loading...' : 'LOAD SAMPLE INBOX'}
            </button>
          </div>
        </div>

        {sampleMessage && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-cyan-50 border border-cyan-200 text-xs font-medium text-cyan-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-brand-600 shrink-0" />
            <span>{sampleMessage}</span>
          </div>
        )}

        <div className="p-6">
          {activeTab === 'paste' ? (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <form onSubmit={handleProcessEmail} className="lg:col-span-3 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Sender Name</label>
                    <input
                      type="text"
                      value={form.sender_name}
                      onChange={(e) => setForm({ ...form, sender_name: e.target.value })}
                      placeholder="e.g., Rahul Sharma"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Sender Email *</label>
                    <input
                      type="email"
                      required
                      value={form.sender_email}
                      onChange={(e) => setForm({ ...form, sender_email: e.target.value })}
                      placeholder="e.g., rahul@example.com"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Subject *</label>
                    <input
                      type="text"
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="e.g., Refund Request"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Received Date & Time</label>
                    <input
                      type="datetime-local"
                      value={form.received_at}
                      onChange={(e) => setForm({ ...form, received_at: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email Body *</label>
                  <textarea
                    required
                    rows={4}
                    value={form.body}
                    onChange={(e) => setForm({ ...form, body: e.target.value })}
                    placeholder="Paste customer email content here..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          sender_name: 'Rahul',
                          sender_email: 'rahul.judge@example.com',
                          subject: 'Refund Request',
                          body: 'Hello, I am Rahul. My order ID is ORD12345. My payment was deducted but my order was cancelled. Please process a refund.',
                          received_at: new Date().toISOString().slice(0, 16),
                        })
                      }
                      className="text-[11px] px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium"
                    >
                      Demo 1: Refund
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          sender_name: 'Rahul',
                          sender_email: 'rahul.judge@example.com',
                          subject: 'Following Up',
                          body: 'I am still waiting for my refund.',
                          received_at: new Date().toISOString().slice(0, 16),
                        })
                      }
                      className="text-[11px] px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium"
                    >
                      Demo 2: Follow-up
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          sender_name: 'Rahul',
                          sender_email: 'rahul.judge@example.com',
                          subject: 'Urgent Help',
                          body: 'Please resolve my previous complaint.',
                          received_at: new Date().toISOString().slice(0, 16),
                        })
                      }
                      className="text-[11px] px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium"
                    >
                      Demo 3: Generic Follow-up
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={processing}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60 transition shadow-sm"
                  >
                    <Send className="w-4 h-4" />
                    {processing ? 'Processing...' : 'PROCESS EMAIL'}
                  </button>
                </div>

                {processError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {processError}
                  </div>
                )}
              </form>

              {/* Live Triage Analysis Output */}
              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between">
                {!processResult ? (
                  <div className="py-12 text-center space-y-2">
                    <Sparkles className="w-7 h-7 text-brand-600 mx-auto opacity-75" />
                    <div className="text-sm font-semibold text-slate-800">Real-Time Triage Preview</div>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">
                      Submit an email to inspect classification confidence, sentiment, urgency score, extracted IDs, and duplicate/thread matching.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Triage Result
                      </span>
                      {processResult.duplicate_prevented ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-800">
                          <CopyCheck className="w-3.5 h-3.5" /> Duplicate Prevented
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          {processResult.action_taken.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                      {processResult.message}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <CategoryBadge value={processResult.email.final_category} />
                      <SentimentBadge value={processResult.email.sentiment} />
                      <UrgencyBadge value={processResult.email.urgency} />
                    </div>

                    <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5 text-xs">
                      <div>
                        <span className="text-slate-500">Confidence:</span>{' '}
                        <span className="font-semibold text-slate-900">
                          {Math.round(processResult.email.classification_confidence * 100)}%
                        </span>
                        {processResult.email.needs_manual_review && (
                          <span className="ml-2 text-amber-700 font-semibold">(Manual Review Recommended)</span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500">Customer:</span>{' '}
                        <span className="font-medium">{processResult.email.extracted_customer_name}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Order ID:</span>{' '}
                        <span className="font-medium">{processResult.email.extracted_order_id}</span>
                        {' • '}
                        <span className="text-slate-500">Account:</span>{' '}
                        <span className="font-medium">{processResult.email.extracted_account_id}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Requested Action:</span>{' '}
                        <span className="font-medium">{processResult.email.requested_action}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Priority Score:</span>{' '}
                        <span className="font-semibold">{processResult.email.priority_score}/100</span>
                      </div>
                    </div>

                    {processResult.ticket && (
                      <button
                        onClick={() => onOpenTicket(processResult.ticket.id)}
                        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-800 transition"
                      >
                        Open {processResult.ticket.ticket_code} <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleBulkUpload} className="space-y-4">
                <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/60">
                  <Upload className="w-8 h-8 text-brand-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-800">Upload CSV or JSON Email Batch</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Required fields: <code className="bg-slate-200/70 px-1 rounded">sender_email</code>,{' '}
                    <code className="bg-slate-200/70 px-1 rounded">subject</code>,{' '}
                    <code className="bg-slate-200/70 px-1 rounded">body</code>
                  </p>
                  <input
                    type="file"
                    accept=".csv,.json"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="mt-4 block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-navy-900 file:text-white hover:file:bg-navy-800 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={downloadSampleCSV}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
                  >
                    <FileSpreadsheet className="w-4 h-4" /> Download Sample CSV Template
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60 transition"
                  >
                    {uploading ? 'Processing Batch...' : 'Upload & Process'}
                  </button>
                </div>

                {uploadError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {uploadError}
                  </div>
                )}
              </form>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Bulk Ingestion Report
                </h3>
                {!uploadResult ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    Upload a CSV or JSON file to view detected, processed, duplicate, and failed record statistics.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <div className="text-slate-500">Total Emails Detected</div>
                        <div className="text-lg font-bold text-slate-900">{uploadResult.total_detected}</div>
                      </div>
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <div className="text-slate-500">Successfully Processed</div>
                        <div className="text-lg font-bold text-emerald-700">{uploadResult.successfully_processed}</div>
                      </div>
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <div className="text-slate-500">Duplicate Records Merged</div>
                        <div className="text-lg font-bold text-cyan-700">{uploadResult.duplicates_prevented}</div>
                      </div>
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <div className="text-slate-500">Failed Records</div>
                        <div className="text-lg font-bold text-rose-700">{uploadResult.failed_records}</div>
                      </div>
                    </div>
                    {uploadResult.errors?.length > 0 && (
                      <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800 space-y-1 max-h-32 overflow-y-auto">
                        {uploadResult.errors.map((err, i) => (
                          <div key={i}>{err}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ingested Emails Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Ingested Emails ({emails.length})</h3>
            <p className="text-xs text-slate-500">Inspect NLP predictions, reasoning tags, confidence scores, and manually correct categories</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={sentFilter}
              onChange={(e) => setSentFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Sentiments</option>
              <option value="Positive">Positive</option>
              <option value="Negative">Negative</option>
              <option value="Neutral">Neutral</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Sender</th>
                <th className="py-3 px-4">Subject & Summary</th>
                <th className="py-3 px-4">Category (Editable)</th>
                <th className="py-3 px-4">Confidence & Keywords</th>
                <th className="py-3 px-4">Sentiment</th>
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4">Ticket / Thread</th>
                <th className="py-3 px-4">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loadingList ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">Loading emails...</td>
                </tr>
              ) : emails.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No emails found. Use the form above or click LOAD SAMPLE INBOX.
                  </td>
                </tr>
              ) : (
                emails.map((em) => (
                  <tr key={em.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-slate-900">{em.extracted_customer_name}</div>
                      <div className="text-slate-500">{em.sender_email}</div>
                      {em.extracted_order_id !== 'Not Provided' && (
                        <div className="text-[11px] text-brand-700 font-medium mt-0.5">{em.extracted_order_id}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top max-w-xs">
                      <div className="font-medium text-slate-900">{em.subject}</div>
                      <div className="text-slate-500 mt-0.5 line-clamp-2">{em.issue_summary}</div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <select
                        value={em.final_category}
                        onChange={(e) => handleOverrideCategory(em.id, e.target.value)}
                        className="px-2 py-1 text-xs font-medium border border-slate-200 rounded-md bg-white"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      {em.needs_manual_review && (
                        <div className="text-[10px] font-semibold text-amber-700 mt-1">
                          Manual review suggested
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top max-w-[200px]">
                      <div className="font-semibold text-slate-800">
                        {Math.round(em.classification_confidence * 100)}% confidence
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {em.detected_keywords?.length ? em.detected_keywords.join(', ') : 'Semantic TF-IDF match'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <SentimentBadge value={em.sentiment} />
                    </td>
                    <td className="py-3 px-4 align-top">
                      <UrgencyBadge value={em.urgency} />
                    </td>
                    <td className="py-3 px-4 align-top">
                      {em.ticket_id ? (
                        <div className="space-y-1">
                          <button
                            onClick={() => onOpenTicket(em.ticket_id)}
                            className="text-brand-700 font-semibold hover:underline"
                          >
                            {em.ticket_code}
                          </button>
                          {em.is_duplicate && (
                            <div className="text-[10px] font-semibold text-cyan-800 bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 rounded inline-block">
                              Duplicate Merged
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Filtered (Spam)</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-slate-500 whitespace-nowrap">
                      {formatDateTime(em.received_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
