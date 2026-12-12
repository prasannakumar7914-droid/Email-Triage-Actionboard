import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChartLineUp,
  Eye,
  EyeSlash,
  Lightning,
  LockSimple,
  Pause,
  Play,
  ShieldCheck,
  Tag,
} from '@phosphor-icons/react';
import { Avatar } from './Avatar';

type SlideTier = 'Critical · 4h SLA' | 'High · 24h SLA' | 'Standard · 48h SLA';

interface TriageSlide {
  id: string;
  kicker: string;
  title: string;
  description: string;
  highlightLabel: string;
  highlightValue: string;
  imageUrl: string;
  archetypePreview?: {
    name: string;
    meta: string;
    tier: SlideTier;
    avatarUrl?: string;
    initials: string;
    personaId?: string;
  };
}

const TRIAGE_SLIDES: TriageSlide[] = [
  {
    id: 'slide-overview',
    kicker: 'Smart Email Triage & Action Board · PS01',
    title: 'Intelligent Inbound Support Triage',
    description:
      'Ingest customer emails in bulk or raw text, classify intent with explainable NLP tags, prevent duplicate tickets via context-aware threading, and track live SLA countdowns.',
    highlightLabel: 'Core Workflow Engine',
    highlightValue: 'Email Ingestion → NLP Classification → Thread Dedup → SLA Action Board',
    imageUrl: '/src/assets/images/slide_ux_research_1797109926648.jpg',
  },
  {
    id: 'slide-bugs',
    kicker: 'Category 01 · Critical Incident Routing',
    title: 'Bug Reports & Service Outages',
    description:
      'Detects app crashes, HTTP 500 errors, and payment failures immediately—assigning a 4-hour SLA deadline, extracting account IDs, and clustering cross-customer outages.',
    highlightLabel: 'Automated Escalation',
    highlightValue: 'Auto-escalates approaching 4h SLA breaches to Engineering Incident Queue',
    imageUrl: '/src/assets/images/slide_ux_research_1797109926648.jpg',
    archetypePreview: {
      name: 'Bug Reports & Outages',
      meta: 'Critical / High Urgency · 4h SLA Target · Auto-Clustered',
      tier: 'Critical · 4h SLA',
      initials: 'BR',
      personaId: 'fast-track-felix',
    },
  },
  {
    id: 'slide-refunds',
    kicker: 'Category 02 · Duplicate Ticket Prevention',
    title: 'Refund & Billing Complaints',
    description:
      'Extracts order IDs and deducted-amount context, merges multi-email follow-ups into one unified thread history, suppresses duplicates, and routes high-value refunds to senior review.',
    highlightLabel: 'Context-Aware Threading',
    highlightValue: 'Matches sender, order ID, subject & discourse cues to prevent duplicate tickets',
    imageUrl: '/src/assets/images/slide_mobile_checkout_1797109927995.jpg',
    archetypePreview: {
      name: 'Refund & Billing Requests',
      meta: 'High Urgency · 24h SLA Target · Order ID Extracted',
      tier: 'High · 24h SLA',
      avatarUrl: '/src/assets/images/avatar_martha_1797109924616.jpg',
      initials: 'RR',
    },
  },
  {
    id: 'slide-inquiries',
    kicker: 'Category 03 · Grounded Reply Drafts & Spam Filter',
    title: 'General Inquiries & Action Board',
    description:
      'Quarantines promotional spam automatically, generates policy-safe reply drafts grounded in the full conversation thread, and moves tickets cleanly from New to Resolved.',
    highlightLabel: '4-Stage Action Board',
    highlightValue: 'New → Draft Ready → Ticket Created → Resolved with live KPI metrics',
    imageUrl: '/src/assets/images/slide_mobile_checkout_1797109927995.jpg',
    archetypePreview: {
      name: 'General Inquiries & Spam Filter',
      meta: 'Medium / Low Urgency · 48h SLA Target · Grounded Drafts',
      tier: 'Standard · 48h SLA',
      avatarUrl: '/src/assets/images/avatar_chloe_1797109924472.jpg',
      initials: 'GI',
    },
  },
];

interface LoginSlideshowGateProps {
  onLogin: (email: string) => void;
  mode?: 'gate' | 'modal';
  onCloseModal?: () => void;
}

function SlideTierPill({ tier }: { tier: SlideTier }) {
  if (tier === 'Critical · 4h SLA') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-100 border border-blue-300/30 whitespace-nowrap">
        <Lightning weight="fill" className="w-3.5 h-3.5" />
        {tier}
      </span>
    );
  }
  if (tier === 'High · 24h SLA') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/15 text-gray-100 border border-white/25 whitespace-nowrap">
        <ShieldCheck weight="fill" className="w-3.5 h-3.5" />
        {tier}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/25 text-indigo-100 border border-indigo-300/30 whitespace-nowrap">
      <Tag weight="fill" className="w-3.5 h-3.5" />
      {tier}
    </span>
  );
}

export const LoginSlideshowGate: React.FC<LoginSlideshowGateProps> = ({
  onLogin,
  mode = 'gate',
  onCloseModal,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [email, setEmail] = useState('ops.lead@smarttriage.io');
  const [password, setPassword] = useState('triage2026');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slideImgFailed, setSlideImgFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % TRIAGE_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % TRIAGE_SLIDES.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + TRIAGE_SLIDES.length) % TRIAGE_SLIDES.length);
      } else if (e.key === 'Escape' && mode === 'modal' && onCloseModal) {
        onCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onCloseModal]);

  const currentSlide = TRIAGE_SLIDES[activeIndex];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid work email address.');
      return;
    }
    if (password.trim().length < 4) {
      setError('Please enter your password (at least 4 characters).');
      return;
    }
    setError(null);
    onLogin(trimmedEmail);
  };

  const slideshowPanel = (
    <div className="relative w-full h-full min-h-[340px] sm:min-h-[420px] lg:min-h-full overflow-hidden bg-slate-900 flex flex-col justify-between p-6 sm:p-10 text-white">
      {/* Background image with smooth crossfade */}
      {TRIAGE_SLIDES.map((slide, idx) => {
        const isCurrent = idx === activeIndex;
        const failed = slideImgFailed[slide.id];
        return (
          <div
            key={slide.id}
            aria-hidden={!isCurrent}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {slide.imageUrl && !failed ? (
              <img
                src={slide.imageUrl}
                alt={slide.title}
                referrerPolicy="no-referrer"
                onError={() => setSlideImgFailed((prev) => ({ ...prev, [slide.id]: true }))}
                className="w-full h-full object-cover scale-[1.01]"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#1d4ed8] via-slate-900 to-slate-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-900/65 to-slate-950/35" />
          </div>
        );
      })}

      {/* Top slideshow bar */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1d4ed8] flex items-center justify-center shadow-sm shrink-0">
            <ChartLineUp weight="bold" className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white whitespace-nowrap">
            SmartTriage
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-white/75 tabular-nums whitespace-nowrap">
            {String(activeIndex + 1).padStart(2, '0')} / {String(TRIAGE_SLIDES.length).padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <Pause weight="fill" className="w-3.5 h-3.5" />
            ) : (
              <Play weight="fill" className="w-3.5 h-3.5" />
            )}
          </button>
          {mode === 'modal' && onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Back to Workspace
            </button>
          )}
        </div>
      </div>

      {/* Main slide content */}
      <div className="relative z-10 my-auto py-8 max-w-xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-300 mb-3">
          {currentSlide.kicker}
        </p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
          {currentSlide.title}
        </h2>
        <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed max-w-lg">
          {currentSlide.description}
        </p>

        {currentSlide.archetypePreview && (
          <div className="mt-6 inline-flex items-center gap-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3">
            <Avatar
              src={currentSlide.archetypePreview.avatarUrl}
              name={currentSlide.archetypePreview.name}
              initials={currentSlide.archetypePreview.initials}
              variant="preview"
              personaId={currentSlide.archetypePreview.personaId}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-white">
                  {currentSlide.archetypePreview.name}
                </span>
                <SlideTierPill tier={currentSlide.archetypePreview.tier} />
              </div>
              <p className="text-xs text-slate-300 mt-0.5">{currentSlide.archetypePreview.meta}</p>
            </div>
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-white/15">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
            {currentSlide.highlightLabel}
          </div>
          <div className="text-sm font-medium text-white mt-1">{currentSlide.highlightValue}</div>
        </div>
      </div>

      {/* Bottom slideshow controls */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div
          className="flex items-center gap-2 flex-1 max-w-xs"
          role="tablist"
          aria-label="Slideshow navigation"
        >
          {TRIAGE_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`Go to slide ${idx + 1}: ${slide.title}`}
              onClick={() => setActiveIndex(idx)}
              className="group py-2 flex-1 cursor-pointer"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-300 ${
                  idx === activeIndex ? 'bg-[#3b82f6]' : 'bg-white/25 group-hover:bg-white/45'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setActiveIndex((prev) => (prev - 1 + TRIAGE_SLIDES.length) % TRIAGE_SLIDES.length)
            }
            aria-label="Previous slide"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ArrowLeft weight="bold" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % TRIAGE_SLIDES.length)}
            aria-label="Next slide"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <ArrowRight weight="bold" className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 no-print"
        onClick={(e) => {
          if (e.target === e.currentTarget && onCloseModal) onCloseModal();
        }}
      >
        <div className="w-full max-w-4xl rounded-2xl overflow-hidden shadow-2xl border border-white/10 min-h-[480px] sm:min-h-[540px] flex">
          {slideshowPanel}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white grid grid-cols-1 lg:grid-cols-12">
      {/* Opening Slideshow Showcase */}
      <section className="lg:col-span-7 flex" aria-label="SmartTriage Overview Slideshow">
        {slideshowPanel}
      </section>

      {/* Simple Login Form */}
      <main className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-white">
        <div className="w-full max-w-sm mx-auto">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-8 h-8 rounded-lg bg-[#1d4ed8] flex items-center justify-center shrink-0">
              <ChartLineUp weight="bold" className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#111827] leading-tight">SmartTriage</div>
              <div className="text-xs text-[#6b7280]">Smart Email Triage &amp; Action Board</div>
            </div>
          </div>

          <h1 className="text-2xl font-semibold text-[#111827] tracking-tight">
            Sign in to Support Desk
          </h1>
          <p className="mt-1.5 text-sm text-[#6b7280]">
            Enter your credentials to open the live email triage dashboard, thread deduplicator, and SLA action board.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-[#111827] mb-1.5"
              >
                Work email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="ops.lead@smarttriage.io"
                className="w-full h-11 px-3.5 rounded-lg border border-[#e5e7eb] bg-white text-sm text-[#111827] placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/30 focus:border-[#1d4ed8] transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-[#111827] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your password"
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-[#e5e7eb] bg-white text-sm text-[#111827] placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/30 focus:border-[#1d4ed8] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-[#6b7280] hover:text-[#111827] hover:bg-[#f4f5f7] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#6b7280] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#e5e7eb] text-[#1d4ed8] focus:ring-[#3b82f6]"
                />
                Remember this device
              </label>
              <button
                type="button"
                onClick={() => onLogin('judge.demo@smarttriage.io')}
                className="text-xs font-medium text-[#1d4ed8] hover:text-[#1e40af] transition-colors whitespace-nowrap cursor-pointer"
              >
                Use guest access
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full h-11 mt-2 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
            >
              <LockSimple weight="bold" className="w-4 h-4" />
              Sign In to Action Board
            </button>
          </form>

          <p className="mt-6 text-xs text-center text-[#6b7280]">
            Pre-filled workspace credentials are ready — click{' '}
            <span className="font-medium text-[#111827]">Sign In</span> to enter the live triage system.
          </p>
        </div>
      </main>
    </div>
  );
};
