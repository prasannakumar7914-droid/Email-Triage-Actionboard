import React, { useState } from 'react';
import {
  BadgeDollarSign,
  BarChart3,
  Bug,
  CheckCircle2,
  Clock,
  Database,
  GitMerge,
  Inbox,
  Kanban,
  MailCheck,
  MailPlus,
  Send,
  X,
} from 'lucide-react';
import type { ProcessEmailResult } from '../../shared/types.ts';
import { api, categoryShortLabel, sentimentTextColor, urgencyTextColor } from '../lib/api.ts';
import { AnimatedHeading } from './AnimatedHeading.tsx';
import { CategoryIcon } from './CategoryIcon.tsx';
import { FadeIn } from './FadeIn.tsx';
import type { NavSection } from './Layout.tsx';

const HERO_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260403_050628_c4e32401-fab4-4a27-b7a8-6e9291cd5959.mp4';

interface HeroLandingProps {
  onExploreWorkspace: (section?: NavSection) => void;
  onDataChanged: () => void;
}

const QUICK_TRIAGE_PRESETS = [
  {
    label: 'Refund Dispute',
    icon: BadgeDollarSign,
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma@example.com',
    subject: 'Refund Request for Cancelled Order ORD-98765',
    body: 'Hello, I am Rahul Verma. My order ID is ORD-98765. My payment of $650 was deducted twice from my bank account, but the order was cancelled. Please arrange a refund.',
  },
  {
    label: 'Critical Bug',
    icon: Bug,
    senderName: 'Priya Nair',
    senderEmail: 'priya.nair@workmail.com',
    subject: 'Checkout Crashes with Error 500',
    body: 'Our entire checkout portal is down for all users with HTTP 500 errors after the latest release. Account ID ACC-4410. Please investigate immediately.',
  },
  {
    label: 'Follow-Up Email',
    icon: GitMerge,
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma@example.com',
    subject: 'Following Up',
    body: 'Hi support team, I am still waiting for my refund update. Please resolve my previous complaint as soon as possible.',
  },
];

export function HeroLanding({ onExploreWorkspace, onDataChanged }: HeroLandingProps) {
  const [triageOpen, setTriageOpen] = useState(false);
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessEmailResult | null>(null);

  const handleSubmitTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.processEmail({
        senderName,
        senderEmail,
        subject,
        body,
      });
      setResult(res);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process email');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLoadSamples = async () => {
    setLoadingSamples(true);
    try {
      await api.loadSampleInbox();
      onDataChanged();
      onExploreWorkspace('dashboard');
    } catch {
      onExploreWorkspace('inbox');
    } finally {
      setLoadingSamples(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-black text-white font-sans overflow-hidden flex flex-col">
      {/* Raw Full-Screen Background Video — NO dark overlay, NO gradient, NO dimming */}
      <video
        className="absolute inset-0 w-full h-full object-cover z-0"
        src={HERO_VIDEO_URL}
        autoPlay
        loop
        muted
        playsInline
      />

      {/* Foreground Content Layer */}
      <div className="relative z-10 flex-1 flex flex-col min-h-screen">
        {/* Navbar */}
        <header className="px-6 md:px-12 lg:px-16 pt-6">
          <nav
            aria-label="Primary Navigation"
            className="liquid-glass rounded-xl px-4 py-2 flex items-center justify-between gap-4"
          >
            {/* Left: Topic Logo + Icon */}
            <button
              type="button"
              onClick={() => onExploreWorkspace('dashboard')}
              className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center shrink-0">
                <MailCheck className="w-4 h-4" />
              </span>
              <span>SmartTriage</span>
            </button>

            {/* Center: Working Topic Navigation Links with Icons (hidden on mobile, visible md+) */}
            <div className="hidden md:flex items-center gap-6 lg:gap-8 text-sm">
              <button
                type="button"
                onClick={() => onExploreWorkspace('inbox')}
                className="inline-flex items-center gap-1.5 text-white hover:text-gray-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Inbox className="w-4 h-4 text-gray-300" />
                Email Inbox
              </button>
              <button
                type="button"
                onClick={() => onExploreWorkspace('tickets')}
                className="inline-flex items-center gap-1.5 text-white hover:text-gray-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Kanban className="w-4 h-4 text-gray-300" />
                Action Board
              </button>
              <button
                type="button"
                onClick={() => onExploreWorkspace('threads')}
                className="inline-flex items-center gap-1.5 text-white hover:text-gray-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <GitMerge className="w-4 h-4 text-gray-300" />
                Threads
              </button>
              <button
                type="button"
                onClick={() => onExploreWorkspace('sla')}
                className="inline-flex items-center gap-1.5 text-white hover:text-gray-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clock className="w-4 h-4 text-gray-300" />
                SLA Monitor
              </button>
              <button
                type="button"
                onClick={() => onExploreWorkspace('analytics')}
                className="hidden xl:inline-flex items-center gap-1.5 text-white hover:text-gray-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-gray-300" />
                Analytics
              </button>
            </div>

            {/* Right: Working Quick-Triage CTA Button */}
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setError(null);
                setTriageOpen(true);
              }}
              className="inline-flex items-center gap-2 bg-white text-black px-3.5 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-medium hover:bg-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MailPlus className="w-4 h-4" />
              Triage Email
            </button>
          </nav>
        </header>

        {/* Hero Content (Bottom of viewport) */}
        <main className="px-6 md:px-12 lg:px-16 flex-1 flex flex-col justify-end pb-12 lg:pb-16">
          <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-end">
            {/* Left Column — Main Content */}
            <div>
              <AnimatedHeading
                text={'Smart Email Triage\n& Action Board.'}
                initialDelay={200}
                charDelay={30}
                charDuration={500}
                className="text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-normal mb-4 text-white leading-[1.08]"
              />

              <FadeIn delay={800} duration={1000}>
                <p className="text-base md:text-lg text-gray-300 mb-5 max-w-xl">
                  Classify customer emails, extract order IDs, prevent duplicate tickets, enforce
                  SLA deadlines, and resolve every issue from one action board.
                </p>
              </FadeIn>

              <FadeIn delay={1200} duration={1000}>
                <div className="flex flex-wrap gap-3.5">
                  <button
                    type="button"
                    onClick={() => onExploreWorkspace('tickets')}
                    className="inline-flex items-center gap-2 bg-white text-black px-7 py-3 rounded-lg font-medium hover:bg-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Kanban className="w-4 h-4" />
                    Open Action Board
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setError(null);
                      setTriageOpen(true);
                    }}
                    className="inline-flex items-center gap-2 liquid-glass border border-white/20 text-white px-7 py-3 rounded-lg font-medium hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MailPlus className="w-4 h-4" />
                    Ingest Email
                  </button>
                  <button
                    type="button"
                    disabled={loadingSamples}
                    onClick={handleQuickLoadSamples}
                    className="inline-flex items-center gap-2 liquid-glass border border-white/20 text-white px-6 py-3 rounded-lg font-medium hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                  >
                    <Database className="w-4 h-4" />
                    {loadingSamples ? 'Loading 55 Emails...' : 'Load Sample Inbox'}
                  </button>
                </div>
              </FadeIn>
            </div>

            {/* Right Column — Topic Capabilities Glass Card */}
            <FadeIn
              delay={1400}
              duration={1000}
              className="flex items-end justify-start lg:justify-end"
            >
              <div className="liquid-glass border border-white/20 px-6 py-3.5 rounded-xl flex flex-wrap items-center gap-4 text-sm sm:text-base font-light text-white">
                <button
                  type="button"
                  onClick={() => onExploreWorkspace('inbox')}
                  className="inline-flex items-center gap-1.5 hover:text-gray-300 transition-colors cursor-pointer"
                >
                  <Bug className="w-4 h-4 text-red-400" />
                  <span>Classify</span>
                </button>
                <span className="text-white/30">·</span>
                <button
                  type="button"
                  onClick={() => onExploreWorkspace('threads')}
                  className="inline-flex items-center gap-1.5 hover:text-gray-300 transition-colors cursor-pointer"
                >
                  <GitMerge className="w-4 h-4 text-emerald-400" />
                  <span>Deduplicate</span>
                </button>
                <span className="text-white/30">·</span>
                <button
                  type="button"
                  onClick={() => onExploreWorkspace('sla')}
                  className="inline-flex items-center gap-1.5 hover:text-gray-300 transition-colors cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-amber-400" />
                  <span>Track SLA</span>
                </button>
              </div>
            </FadeIn>
          </div>
        </main>
      </div>

      {/* Interactive Quick Email Triage Glass Dialog wired to /api/emails/process */}
      {triageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="liquid-glass border border-white/20 rounded-2xl w-full max-w-xl p-6 text-white bg-black/85">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-white text-black flex items-center justify-center shrink-0">
                  <MailPlus className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-lg font-medium tracking-tight text-white">
                    Quick Email Triage
                  </h2>
                  <p className="text-xs text-gray-300 mt-0.5">
                    Ingest a customer email to run NLP classification, threading, and SLA scoring.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTriageOpen(false)}
                className="p-2 rounded-lg text-gray-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close quick email triage dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {result ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-white/20 bg-white/5 space-y-2.5 text-sm">
                  <div className="flex items-center gap-2 font-medium text-white">
                    {result.duplicatePrevented ? (
                      <GitMerge className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>
                      {result.duplicatePrevented
                        ? `Duplicate Prevented — Merged into ${result.ticket.ticketCode}`
                        : `Ticket Created — ${result.ticket.ticketCode}`}
                    </span>
                  </div>
                  <p className="text-gray-300 text-xs">{result.explanation}</p>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                    <div className="flex items-center gap-1.5 text-gray-200">
                      <CategoryIcon category={result.email.category} />
                      <span>
                        {categoryShortLabel(result.email.category)} ({result.email.confidence}%)
                      </span>
                    </div>
                    <div>
                      <span className={urgencyTextColor(result.ticket.urgency)}>
                        {result.ticket.urgency}
                      </span>
                      <span className="text-gray-500"> · </span>
                      <span className={sentimentTextColor(result.email.sentiment)}>
                        {result.email.sentiment}
                      </span>
                    </div>
                    <div className="text-gray-300 font-mono">
                      Order: {result.email.extractedOrderId}
                    </div>
                    <div className="text-gray-300">Action: {result.email.requestedAction}</div>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="liquid-glass border border-white/20 text-white px-4 py-2 rounded-lg text-xs font-medium hover:bg-white hover:text-black transition-colors cursor-pointer"
                  >
                    Triage Another
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTriageOpen(false);
                      onExploreWorkspace('threads');
                    }}
                    className="inline-flex items-center gap-1.5 liquid-glass border border-white/20 text-white px-4 py-2 rounded-lg text-xs font-medium hover:bg-white hover:text-black transition-colors cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    View Thread
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTriageOpen(false);
                      onExploreWorkspace('tickets');
                    }}
                    className="inline-flex items-center gap-1.5 bg-white text-black px-5 py-2 rounded-lg text-xs font-medium hover:bg-gray-100 transition-colors cursor-pointer"
                  >
                    <Kanban className="w-3.5 h-3.5" />
                    Open Action Board
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitTriage} className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <span className="text-[11px] text-gray-400">Sample Fill:</span>
                  {QUICK_TRIAGE_PRESETS.map((preset) => {
                    const PresetIcon = preset.icon;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setSenderName(preset.senderName);
                          setSenderEmail(preset.senderEmail);
                          setSubject(preset.subject);
                          setBody(preset.body);
                          setError(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-gray-200 bg-white/5 border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors cursor-pointer"
                      >
                        <PresetIcon className="w-3 h-3" />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">Customer Name</label>
                    <input
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Rahul Verma"
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-gray-400 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">Customer Email</label>
                    <input
                      type="email"
                      required
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="rahul@example.com"
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-gray-400 focus:outline-none focus:border-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-300 mb-1">Email Subject</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Refund Request for Order ORD-98765"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-gray-400 focus:outline-none focus:border-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-300 mb-1">Customer Email Body</label>
                  <textarea
                    rows={4}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Paste the customer support email text..."
                    className="w-full px-3 py-2 text-sm rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-gray-400 focus:outline-none focus:border-white"
                  />
                </div>
                {error && <p className="text-xs text-red-400">{error}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTriageOpen(false);
                      onExploreWorkspace('inbox');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-gray-300 hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    <Inbox className="w-3.5 h-3.5" />
                    Open Full Inbox &amp; Bulk Upload
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 bg-white text-black px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-100 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? 'Running NLP Triage...' : 'Run NLP Triage'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
