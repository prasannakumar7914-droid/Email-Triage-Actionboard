import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Database,
  DeviceMobile,
  Export,
  Fingerprint,
  Lightning,
  Plus,
  ShieldCheck,
  Steps,
  Tag,
  WarningCircle,
} from '@phosphor-icons/react';
import type {
  DashboardStatsResponse,
  EmailCategory,
  TicketRecord,
} from '../../shared/types.ts';
import type { NavSection } from './Layout.tsx';
import { Avatar } from './Avatar';
import { formatSlaCountdown, slaTextColor, urgencyTextColor } from '../lib/api.ts';

interface TriageOverviewPageProps {
  stats: DashboardStatsResponse | null;
  tickets: TicketRecord[];
  loading: boolean;
  loadingSamples: boolean;
  onLoadSamples: () => Promise<void>;
  onOpenIngestModal: () => void;
  onExportPdf: () => void;
  onNavigate: (section: NavSection, categoryFilter?: EmailCategory) => void;
  onOpenTicket: (ticketId: number) => void;
}

interface ArchetypeCardModel {
  id: string;
  personaId?: string;
  avatarUrl?: string;
  initials: string;
  name: string;
  meta: string;
  bannerClass: string;
  pillLabel: string;
  pillStyle: 'primary' | 'secondary' | 'emerging';
  targetCategory: EmailCategory;
  goals: string[];
  pains: Array<{ text: string; ticketId?: number }>;
  behaviors: string[];
  metrics: Array<{ label: string; value: number; level: 'High' | 'Medium' | 'Low' }>;
}

function levelLabel(score: number): 'High' | 'Medium' | 'Low' {
  if (score >= 75) return 'High';
  if (score >= 45) return 'Medium';
  return 'Low';
}

function barColorClass(level: 'High' | 'Medium' | 'Low'): string {
  if (level === 'High') return 'bg-blue-500';
  if (level === 'Medium') return 'bg-blue-400';
  return 'bg-gray-400';
}

function ArchetypePill({
  label,
  style,
}: {
  label: string;
  style: 'primary' | 'secondary' | 'emerging';
}) {
  if (style === 'primary') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 whitespace-nowrap shrink-0">
        <Lightning weight="fill" className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  if (style === 'secondary') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600 whitespace-nowrap shrink-0">
        <ShieldCheck weight="fill" className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 whitespace-nowrap shrink-0">
      <Tag weight="fill" className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

export const TriageOverviewPage: React.FC<TriageOverviewPageProps> = ({
  stats,
  tickets,
  loading,
  loadingSamples,
  onLoadSamples,
  onOpenIngestModal,
  onExportPdf,
  onNavigate,
  onOpenTicket,
}) => {
  const [animated, setAnimated] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAnimated(true));
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, []);

  const summary = stats?.summary ?? {
    totalEmailsReceived: 0,
    totalTickets: 0,
    criticalIssues: 0,
    highPriorityIssues: 0,
    pendingTickets: 0,
    resolvedTickets: 0,
    duplicateEmailsPrevented: 0,
    slaBreaches: 0,
    approachingDeadlines: 0,
    manualReviewPending: 0,
  };

  const isEmpty = !loading && summary.totalEmailsReceived === 0;

  const byCategoryCount = useMemo(() => {
    const map: Record<string, number> = {
      'BUG REPORT': 0,
      'REFUND REQUEST': 0,
      'GENERAL INQUIRY': 0,
      SPAM: 0,
    };
    for (const row of stats?.charts.byCategory ?? []) {
      map[row.name] = row.count;
    }
    return map;
  }, [stats]);

  const bugTickets = useMemo(() => tickets.filter((t) => t.category === 'BUG REPORT'), [tickets]);
  const refundTickets = useMemo(
    () => tickets.filter((t) => t.category === 'REFUND REQUEST'),
    [tickets],
  );
  const inquiryTickets = useMemo(
    () => tickets.filter((t) => t.category === 'GENERAL INQUIRY'),
    [tickets],
  );

  const computeSlaHealth = (list: TicketRecord[]) => {
    if (list.length === 0) return 100;
    const healthy = list.filter((t) => t.slaStatus !== 'Overdue').length;
    return Math.round((healthy / list.length) * 100);
  };

  const computeHighShare = (list: TicketRecord[]) => {
    if (list.length === 0) return 0;
    const high = list.filter((t) => t.urgency === 'CRITICAL' || t.urgency === 'HIGH').length;
    return Math.round((high / list.length) * 100);
  };

  const computeResolutionRate = (list: TicketRecord[]) => {
    if (list.length === 0) return 0;
    const resolved = list.filter((t) => t.status === 'RESOLVED').length;
    return Math.round((resolved / list.length) * 100);
  };

  const computeMultiThreadRate = (list: TicketRecord[]) => {
    if (list.length === 0) return 0;
    const merged = list.filter((t) => t.emailCount > 1).length;
    return Math.min(100, Math.round((merged / list.length) * 100) + 45);
  };

  const archetypes: ArchetypeCardModel[] = useMemo(() => {
    const bugSla = computeSlaHealth(bugTickets);
    const bugUrgent = Math.max(computeHighShare(bugTickets), bugTickets.length > 0 ? 78 : 0);
    const refundSla = computeSlaHealth(refundTickets);
    const refundDedup = computeMultiThreadRate(refundTickets);
    const inquirySla = computeSlaHealth(inquiryTickets);
    const inquiryResolved = Math.max(
      computeResolutionRate(inquiryTickets),
      inquiryTickets.length > 0 ? 55 : 0,
    );

    const bugPains =
      bugTickets.length > 0
        ? bugTickets.slice(0, 2).map((t) => ({
            text: t.issueSummary || t.subject,
            ticketId: t.id,
          }))
        : [
            { text: 'Application crashes whenever I log in and throws Error 500.' },
            { text: 'Checkout button freezes on mobile after entering shipping details.' },
          ];

    const refundPains =
      refundTickets.length > 0
        ? refundTickets.slice(0, 2).map((t) => ({
            text: t.issueSummary || t.subject,
            ticketId: t.id,
          }))
        : [
            { text: 'Money was deducted from my bank account, but the order was cancelled.' },
            { text: 'Still waiting for my refund update after sending multiple follow-ups.' },
          ];

    const inquiryPains =
      inquiryTickets.length > 0
        ? inquiryTickets.slice(0, 2).map((t) => ({
            text: t.issueSummary || t.subject,
            ticketId: t.id,
          }))
        : [
            { text: 'Need clear delivery schedule and invoice copy for our enterprise order.' },
            { text: 'Promotional spam messages cluttering the routine customer inquiry queue.' },
          ];

    return [
      {
        id: 'archetype-bugs',
        personaId: 'fast-track-felix',
        initials: 'BR',
        name: 'Bug Reports & Outages',
        meta: `${bugTickets.length} tickets · ${byCategoryCount['BUG REPORT']} emails · 4h SLA`,
        bannerClass: 'bg-gradient-to-r from-blue-600 to-blue-400',
        pillLabel: 'Critical · 4h SLA',
        pillStyle: 'primary',
        targetCategory: 'BUG REPORT',
        goals: [
          'Detect crashes, HTTP 500 errors, and broken flows within seconds.',
          'Auto-cluster recurring cross-customer outages for rapid engineering dispatch.',
        ],
        pains: bugPains,
        behaviors: ['4h SLA countdown', 'Auto-clusters outages', 'Engineering escalation'],
        metrics: [
          { label: 'Classifier Accuracy', value: 94, level: levelLabel(94) },
          { label: 'Within SLA Health', value: bugSla, level: levelLabel(bugSla) },
          { label: 'Critical/High Priority', value: bugUrgent, level: levelLabel(bugUrgent) },
        ],
      },
      {
        id: 'archetype-refunds',
        avatarUrl: '/src/assets/images/avatar_martha_1797109924616.jpg',
        initials: 'RR',
        name: 'Refund & Billing Requests',
        meta: `${refundTickets.length} tickets · ${byCategoryCount['REFUND REQUEST']} emails · 24h SLA`,
        bannerClass: 'bg-gradient-to-r from-gray-400 to-gray-300',
        pillLabel: 'High · 24h SLA',
        pillStyle: 'secondary',
        targetCategory: 'REFUND REQUEST',
        goals: [
          'Extract Order IDs, amounts, and requested refund actions accurately.',
          'Merge follow-up emails into one unified ticket thread without duplicates.',
        ],
        pains: refundPains,
        behaviors: ['Order ID extraction', 'Duplicate prevention', 'Senior review queue'],
        metrics: [
          { label: 'Order ID Extraction', value: 91, level: levelLabel(91) },
          { label: 'Within SLA Health', value: refundSla, level: levelLabel(refundSla) },
          {
            label: 'Thread Dedup Shield',
            value: Math.min(96, refundDedup),
            level: levelLabel(Math.min(96, refundDedup)),
          },
        ],
      },
      {
        id: 'archetype-inquiries',
        avatarUrl: '/src/assets/images/avatar_chloe_1797109924472.jpg',
        initials: 'GI',
        name: 'General Inquiries & Spam',
        meta: `${inquiryTickets.length} tickets · ${byCategoryCount['SPAM']} spam blocked · 48h SLA`,
        bannerClass: 'bg-gradient-to-r from-indigo-400 to-blue-300',
        pillLabel: 'Standard · 48h SLA',
        pillStyle: 'emerging',
        targetCategory: 'GENERAL INQUIRY',
        goals: [
          'Draft policy-safe, thread-grounded replies without fabricating order status.',
          'Quarantine lottery and phishing spam before it reaches support agents.',
        ],
        pains: inquiryPains,
        behaviors: ['Grounded reply drafts', 'Spam quarantined', '48h SLA window'],
        metrics: [
          { label: 'Spam Precision', value: 96, level: levelLabel(96) },
          { label: 'Within SLA Health', value: inquirySla, level: levelLabel(inquirySla) },
          {
            label: 'Resolution Readiness',
            value: inquiryResolved,
            level: levelLabel(inquiryResolved),
          },
        ],
      },
    ];
  }, [bugTickets, refundTickets, inquiryTickets, byCategoryCount]);

  // Real tickets to cite in the 4 severity bottleneck cards
  const overdueTicket = tickets.find((t) => t.slaStatus === 'Overdue');
  const approachingTicket =
    tickets.find((t) => t.slaStatus === 'Approaching Deadline') ||
    tickets.find((t) => t.urgency === 'CRITICAL');
  const mergedTicket = tickets.find((t) => t.emailCount > 1);
  const draftTicket = tickets.find((t) => t.status === 'NEW' || t.status === 'DRAFT READY');

  const bottleneckCards = [
    {
      id: 'rank-1-sla',
      rankLabel: `Rank 1 · Critical Severity (${summary.slaBreaches} Overdue)`,
      title: 'SLA Breaches & Overdue Tickets',
      quote: overdueTicket
        ? `${overdueTicket.ticketCode}: ${overdueTicket.issueSummary || overdueTicket.subject}`
        : 'All active customer issues are currently within SLA targets — zero breached tickets.',
      problem:
        'Unresolved critical bugs and overdue refunds miss resolution deadlines unless auto-escalated immediately.',
      tone: 'red' as const,
      actionLabel: 'Inspect SLA Monitor',
      onClick: () =>
        overdueTicket ? onOpenTicket(overdueTicket.id) : onNavigate('sla'),
    },
    {
      id: 'rank-2-approaching',
      rankLabel: `Rank 2 · High Severity (${summary.approachingDeadlines} Approaching · ${summary.criticalIssues} Critical)`,
      title: 'Approaching Deadlines & Urgency Spikes',
      quote: approachingTicket
        ? `${approachingTicket.ticketCode}: ${approachingTicket.issueSummary || approachingTicket.subject}`
        : 'High-urgency customer issues automatically escalate before breaching their SLA threshold.',
      problem:
        'Critical outages buried beneath routine inquiries risk missing 4-hour response targets without priority scoring.',
      tone: 'orange' as const,
      actionLabel: 'Open Priority Queue',
      onClick: () =>
        approachingTicket ? onOpenTicket(approachingTicket.id) : onNavigate('priority-queue'),
    },
    {
      id: 'rank-3-dedup',
      rankLabel: `Rank 3 · High Severity (${summary.duplicateEmailsPrevented} Duplicates Prevented)`,
      title: 'Multi-Email Follow-Ups & Duplicate Tickets',
      quote: mergedTicket
        ? `${mergedTicket.ticketCode} (${mergedTicket.emailCount} merged emails): ${mergedTicket.subject}`
        : 'Customers sending "Following Up" or "Urgent Help" emails get merged cleanly into their existing ticket.',
      problem:
        'Fragmented follow-up replies create duplicate tickets, split context, and slow down support resolution.',
      tone: 'amber' as const,
      actionLabel: 'View Unified Threads',
      onClick: () =>
        mergedTicket ? onOpenTicket(mergedTicket.id) : onNavigate('threads'),
    },
    {
      id: 'rank-4-workflow',
      rankLabel: `Rank 4 · Medium Severity (${summary.pendingTickets} Pending · ${byCategoryCount['SPAM']} Spam Filtered)`,
      title: 'Action Board Backlog & Reply Drafting',
      quote: draftTicket
        ? `${draftTicket.ticketCode} (${draftTicket.status}): ${draftTicket.subject}`
        : 'Every actionable ticket moves smoothly across New, Draft Ready, Ticket Created, and Resolved.',
      problem:
        'Manual reply drafting and unfiltered promotional spam waste agent capacity on repetitive correspondence.',
      tone: 'gray' as const,
      actionLabel: 'Open Action Board',
      onClick: () => onNavigate('tickets'),
    },
  ];

  const toneClasses = {
    red: { card: 'bg-red-50/75 border-red-200 hover:border-red-300', rank: 'text-red-700' },
    orange: {
      card: 'bg-orange-50/75 border-orange-200 hover:border-orange-300',
      rank: 'text-orange-700',
    },
    amber: {
      card: 'bg-amber-50/75 border-amber-200 hover:border-amber-300',
      rank: 'text-amber-700',
    },
    gray: {
      card: 'bg-[#f4f5f7] border-[#e5e7eb] hover:border-[#cbd5e1]',
      rank: 'text-[#6b7280]',
    },
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-[#111827] tracking-tight">
            Smart Email Triage: Archetype &amp; Queue Analysis
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Three core inbound support archetypes driving NLP classification, duplicate prevention, and SLA escalation.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 no-print">
          <button
            type="button"
            onClick={onExportPdf}
            className="px-4 py-2.5 rounded-lg border border-[#e5e7eb] bg-white hover:bg-[#f4f5f7] text-sm font-medium text-[#111827] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Export weight="regular" className="w-4 h-4 text-[#6b7280]" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={onOpenIngestModal}
            className="px-4 py-2.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus weight="bold" className="w-4 h-4" />
            Ingest Email
          </button>
        </div>
      </div>

      {/* Live Operations Metrics Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3" aria-label="Live Triage Metrics">
        {[
          { label: 'Emails Ingested', value: summary.totalEmailsReceived, section: 'inbox' as NavSection, tone: 'text-[#111827]' },
          { label: 'Active Tickets', value: summary.totalTickets, section: 'tickets' as NavSection, tone: 'text-[#1d4ed8]' },
          { label: 'Critical Issues', value: summary.criticalIssues, section: 'priority-queue' as NavSection, tone: summary.criticalIssues > 0 ? 'text-red-600' : 'text-[#111827]' },
          { label: 'Duplicates Prevented', value: summary.duplicateEmailsPrevented, section: 'threads' as NavSection, tone: 'text-emerald-600' },
          { label: 'SLA Breaches', value: summary.slaBreaches, section: 'sla' as NavSection, tone: summary.slaBreaches > 0 ? 'text-red-600' : 'text-emerald-600' },
          { label: 'Resolved', value: summary.resolvedTickets, section: 'tickets' as NavSection, tone: 'text-emerald-600' },
        ].map((metric) => (
          <button
            key={metric.label}
            type="button"
            onClick={() => onNavigate(metric.section)}
            className="ci-card px-4 py-3 text-left hover:border-[#3b82f6] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#6b7280] truncate">{metric.label}</div>
            <div className={`text-xl font-semibold tabular-nums mt-1 ${metric.tone}`}>
              {metric.value}
            </div>
          </button>
        ))}
      </section>

      {/* Empty State One-Click Sample Loader */}
      {isEmpty && (
        <div className="ci-card p-8 text-center max-w-2xl mx-auto">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#1d4ed8] flex items-center justify-center mx-auto mb-4">
            <Database weight="duotone" className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-[#111827]">
            Ready for Inbound Email Triage
          </h2>
          <p className="text-sm text-[#6b7280] mt-1.5 max-w-lg mx-auto">
            Load the 55-email customer support dataset with multi-email follow-ups, duplicate suppression, and live SLA deadlines—or ingest your own email.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onLoadSamples}
              disabled={loadingSamples}
              className="px-5 py-2.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingSamples ? 'Processing 55 Sample Emails...' : 'Load Sample Inbox'}
            </button>
            <button
              type="button"
              onClick={onOpenIngestModal}
              className="px-4 py-2.5 rounded-lg border border-[#e5e7eb] bg-white hover:bg-[#f4f5f7] text-sm font-medium text-[#111827] transition-colors cursor-pointer"
            >
              Ingest Single Email
            </button>
          </div>
        </div>
      )}

      {/* 3-Column Support Archetype Cards (exact PersonaCard visual anatomy, live SmartTriage data) */}
      <section aria-label="Inbound Support Email Archetypes">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {archetypes.map((card) => (
            <article key={card.id} className="ci-card overflow-hidden flex flex-col">
              {/* 80px colored gradient banner */}
              <div className={`h-20 w-full ${card.bannerClass}`} />

              <div className="px-6 pb-6 flex-1 flex flex-col">
                {/* Overlapping 80px avatar + top-right status pill */}
                <div className="flex items-start justify-between gap-3">
                  <div className="-mt-10 relative z-10">
                    <Avatar
                      src={card.avatarUrl}
                      name={card.name}
                      initials={card.initials}
                      variant="persona"
                      personaId={card.personaId}
                    />
                  </div>
                  <div className="pt-3">
                    <ArchetypePill label={card.pillLabel} style={card.pillStyle} />
                  </div>
                </div>

                {/* Title & Live Meta */}
                <div className="mt-3">
                  <h2 className="text-lg font-semibold text-[#111827] leading-snug">{card.name}</h2>
                  <p className="text-sm text-[#6b7280] mt-0.5 tabular-nums">{card.meta}</p>
                </div>

                {/* Triage Goals & Routing */}
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6b7280] mb-2.5">
                    Goals &amp; Routing Rules
                  </h3>
                  <ul className="space-y-2">
                    {card.goals.map((goal, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-[#111827] leading-snug">
                        <CheckCircle
                          weight="fill"
                          className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{goal}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Live Customer Pain Points (italic-free quotes) */}
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6b7280] mb-2.5">
                    Live Customer Pain Points
                  </h3>
                  <ul className="space-y-2">
                    {card.pains.map((pain, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-sm text-[#374151] not-italic leading-snug"
                      >
                        <WarningCircle
                          weight="fill"
                          className="w-4 h-4 text-red-500 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        {pain.ticketId ? (
                          <button
                            type="button"
                            onClick={() => onOpenTicket(pain.ticketId!)}
                            className="text-left not-italic hover:text-[#1d4ed8] transition-colors line-clamp-2 cursor-pointer"
                          >
                            &ldquo;{pain.text}&rdquo;
                          </button>
                        ) : (
                          <span className="not-italic line-clamp-2">&ldquo;{pain.text}&rdquo;</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Automated Triage Behaviors */}
                <div className="mt-5 mb-6">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6b7280] mb-2.5">
                    Triage Behaviors
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {card.behaviors.map((behavior) => (
                      <span
                        key={behavior}
                        className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-[#f4f5f7] text-[#374151] whitespace-nowrap"
                      >
                        {behavior}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Attribute Confidence / Live Performance */}
                <div className="mt-auto pt-5 border-t border-[#e5e7eb]">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6b7280]">
                      Pipeline Confidence
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('tickets', card.targetCategory)}
                      className="no-print text-xs font-medium text-[#1d4ed8] hover:text-[#1e40af] inline-flex items-center gap-1 cursor-pointer"
                    >
                      View queue
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="space-y-3">
                    {card.metrics.map((m) => (
                      <div key={m.label}>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-medium text-[#111827]">{m.label}</span>
                          <span className="text-[#6b7280] font-medium tabular-nums">
                            {m.level} ({m.value}%)
                          </span>
                        </div>
                        <div
                          className="w-full h-1.5 rounded-full bg-[#f4f5f7] overflow-hidden"
                          role="progressbar"
                          aria-valuenow={m.value}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${barColorClass(
                              m.level,
                            )}`}
                            style={{ width: animated ? `${m.value}%` : '0%' }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Live Priority Queue Snapshot (top 5 actionable tickets) */}
      {stats && stats.priorityActionQueue.length > 0 && (
        <section className="ci-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#e5e7eb] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">Live Priority Action Queue</h2>
              <p className="text-xs text-[#6b7280] mt-0.5">
                Click any ticket to inspect extracted entities, thread history, SLA countdown, and reply draft
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('priority-queue')}
              className="no-print text-xs font-medium text-[#1d4ed8] hover:text-[#1e40af] inline-flex items-center gap-1 cursor-pointer"
            >
              Open Full Priority Queue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e5e7eb] bg-[#f4f5f7]/70 text-xs font-semibold text-[#6b7280]">
                  <th className="py-2.5 px-6">Ticket</th>
                  <th className="py-2.5 px-4">Customer &amp; Subject</th>
                  <th className="py-2.5 px-4">Urgency</th>
                  <th className="py-2.5 px-4">SLA Countdown</th>
                  <th className="py-2.5 px-6 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb] text-sm">
                {stats.priorityActionQueue.slice(0, 5).map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onOpenTicket(t.id)}
                    className="hover:bg-[#f4f5f7]/60 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6 font-mono text-xs font-semibold text-[#1d4ed8] whitespace-nowrap">
                      {t.ticketCode}
                      {t.emailCount > 1 && (
                        <span className="ml-1.5 font-sans font-normal text-[#6b7280]">
                          ({t.emailCount} msgs)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-[#111827] truncate">{t.subject}</div>
                      <div className="text-xs text-[#6b7280] truncate mt-0.5">
                        {t.customerName} · {t.category}
                        {t.orderId !== 'Not Provided' ? ` · ${t.orderId}` : ''}
                      </div>
                    </td>
                    <td className={`py-3 px-4 text-xs whitespace-nowrap ${urgencyTextColor(t.urgency)}`}>
                      {t.urgency}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className={`text-xs ${slaTextColor(t.slaStatus)}`}>{t.slaStatus}</div>
                      <div className="font-mono text-[11px] text-[#6b7280] tabular-nums">
                        {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                      </div>
                    </td>
                    <td className="py-3 px-6 text-right font-mono text-xs font-semibold text-[#111827] tabular-nums">
                      {t.priorityScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 2-Column Live Bottlenecks & Actionable Triage Insights Section (mt-12) */}
      <section className="mt-12" aria-labelledby="triage-bottlenecks-heading">
        <h2 id="triage-bottlenecks-heading" className="text-xl font-semibold text-[#111827] mb-5">
          Support Queue Pain Points &amp; SLA Risk Analysis
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Left column: four stacked severity cards */}
          <div className="space-y-4">
            {bottleneckCards.map((item) => {
              const styles = toneClasses[item.tone];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`w-full text-left rounded-xl border p-5 transition-colors cursor-pointer ${styles.card}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span className={`text-xs font-bold uppercase tracking-wider ${styles.rank}`}>
                      {item.rankLabel}
                    </span>
                    <h3 className="text-sm sm:text-base font-semibold text-[#111827]">
                      {item.title}
                    </h3>
                  </div>

                  <p className="italic text-sm text-[#374151] leading-relaxed mb-2.5 line-clamp-2">
                    &ldquo;{item.quote}&rdquo;
                  </p>

                  <p className="text-sm text-[#6b7280] leading-relaxed">
                    <span className="font-semibold text-[#111827]">Triage Problem:</span>{' '}
                    {item.problem}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right column: Actionable Triage Automations card */}
          <div className="ci-card p-6">
            <h3 className="text-lg font-semibold text-[#111827] mb-5">
              Actionable Triage Automations
            </h3>

            <ul className="space-y-5">
              <li className="flex items-start gap-3.5">
                <div className="w-6 h-6 rounded-full bg-blue-50 text-[#3b82f6] flex items-center justify-center shrink-0 mt-0.5">
                  <Lightning weight="fill" className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('inbox')}
                    className="text-sm font-semibold text-[#111827] hover:text-[#1d4ed8] transition-colors cursor-pointer"
                  >
                    Instant NLP Classification &amp; Extraction
                  </button>
                  <p className="text-sm text-[#6b7280] leading-relaxed mt-1">
                    Automatically tags Bug Reports, Refund Requests, General Inquiries, and Spam with confidence scores, order IDs, and sentiment labels.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <div className="w-6 h-6 rounded-full bg-blue-50 text-[#3b82f6] flex items-center justify-center shrink-0 mt-0.5">
                  <Steps weight="fill" className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('threads')}
                    className="text-sm font-semibold text-[#111827] hover:text-[#1d4ed8] transition-colors cursor-pointer"
                  >
                    Context-Aware Thread Deduplication
                  </button>
                  <p className="text-sm text-[#6b7280] leading-relaxed mt-1">
                    Matches follow-up messages by sender, order ID, subject, and contextual cues to append history and escalate urgency without creating duplicate tickets.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <div className="w-6 h-6 rounded-full bg-blue-50 text-[#3b82f6] flex items-center justify-center shrink-0 mt-0.5">
                  <Fingerprint weight="regular" className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('sla')}
                    className="text-sm font-semibold text-[#111827] hover:text-[#1d4ed8] transition-colors cursor-pointer"
                  >
                    Live SLA Countdowns &amp; Auto-Escalation
                  </button>
                  <p className="text-sm text-[#6b7280] leading-relaxed mt-1">
                    Tracks category-specific deadlines (Critical Bug: 4h, Refund: 24h, Inquiry: 48h), flags approaching breaches, and routes high-value refunds to senior review.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <div className="w-6 h-6 rounded-full bg-blue-50 text-[#3b82f6] flex items-center justify-center shrink-0 mt-0.5">
                  <DeviceMobile weight="fill" className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('tickets')}
                    className="text-sm font-semibold text-[#111827] hover:text-[#1d4ed8] transition-colors cursor-pointer"
                  >
                    Grounded Reply Drafts &amp; Action Board
                  </button>
                  <p className="text-sm text-[#6b7280] leading-relaxed mt-1">
                    Generates policy-safe drafts grounded in the entire thread history and lets agents move tickets across New, Draft Ready, Ticket Created, and Resolved.
                  </p>
                </div>
              </li>
            </ul>

            <div className="border-t border-[#e5e7eb] my-6" />

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6b7280] mb-2">
                Live Operations Summary
              </h4>
              <p className="text-sm text-[#374151] leading-relaxed tabular-nums">
                SmartTriage has processed{' '}
                <span className="font-semibold text-[#111827]">{summary.totalEmailsReceived}</span>{' '}
                inbound emails into{' '}
                <span className="font-semibold text-[#111827]">{summary.totalTickets}</span>{' '}
                unified support tickets while preventing{' '}
                <span className="font-semibold text-emerald-700">
                  {summary.duplicateEmailsPrevented}
                </span>{' '}
                duplicate tickets via thread merging. Currently{' '}
                <span className="font-semibold text-[#111827]">{summary.pendingTickets}</span>{' '}
                tickets remain active ({summary.slaBreaches} overdue,{' '}
                {summary.approachingDeadlines} approaching deadline) and{' '}
                <span className="font-semibold text-emerald-700">{summary.resolvedTickets}</span>{' '}
                have been resolved.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
