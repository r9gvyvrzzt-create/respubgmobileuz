import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  HelpCircle,
  Loader2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import { supportTicketSchema } from '../validation/schemas';
import { LoadingOverlay } from './LoadingOverlay';
import type { PageRoute } from './Navbar';

interface SupportCenterProps {
  onNavigate: (page: PageRoute) => void;
}

const PROBLEM_GUIDES = [
  {
    id: 'hacked',
    title: 'Hacked or Stolen Account',
    steps: [
      'Do not attempt to pay third parties or share verification codes with anyone claiming they can hack the account back.',
      'Collect your numeric PUBG UID, character nickname, first purchase receipt (Google Play / Apple App Store), and device model history.',
      'Submit our Recovery Form to organize your dossier, then launch PUBG Mobile, open the login screen Help menu, and file an official Account Recovery claim with KRAFTON.',
    ],
  },
  {
    id: 'social',
    title: 'Lost Linked Social Login',
    steps: [
      'First attempt recovery with the social provider itself (Facebook, Google, Apple ID, X, or VK) using their official account restoration tools.',
      'If your social account was permanently deleted or disabled, gather proof of your PUBG Mobile UID and secondary login links (if a second email/phone link was ever enabled).',
      'Contact official PUBG Mobile Customer Service with proof of UC purchases and device login history.',
    ],
  },
  {
    id: 'twofa',
    title: '2FA or Device Lockout',
    steps: [
      'Check whether secondary verification emails landed in your spam/promotions folder or whether an older linked email address is receiving the prompt.',
      'Wait out any temporary 24-hour login rate limits after repeated failed attempts before retrying.',
      'If you no longer have access to the secondary verification inbox, submit a support appeal directly through official PUBG Mobile Customer Service.',
    ],
  },
  {
    id: 'guest',
    title: 'Guest Account Loss',
    steps: [
      'Guest accounts are stored locally on the device unless previously linked to Google Play, Apple Game Center, or a social account.',
      'Avoid uninstalling or clearing app data on the original device if the guest profile is still accessible there.',
      'Record your UID from screenshots or clan member lists and reach out to official PUBG Mobile support with device identifiers.',
    ],
  },
];

const FAQS = [
  {
    q: 'Are you official PUBG Mobile or KRAFTON support?',
    a: 'No. PUBG Mobile Account Recovery is an independent player assistance platform. We help you document ownership evidence, troubleshoot login issues, and track preparation status, while actual account restoration can only be performed by official PUBG Mobile / KRAFTON support.',
  },
  {
    q: 'Why do you never ask for passwords or OTP codes?',
    a: 'No legitimate support service ever needs your PUBG password, social media password, or one-time verification codes. Keeping credentials strictly private protects your account from phishing and further hijacking.',
  },
  {
    q: 'Is account recovery guaranteed after submitting a form?',
    a: 'No. Neither this website nor any independent tool can guarantee recovery. Official KRAFTON support evaluates every restoration request based on their internal security and ownership verification criteria.',
  },
  {
    q: 'How can I find my PUBG Mobile UID without logging in?',
    a: 'Ask a squadmate, friend, or clan leader to open your profile from their Friends or Clan list and copy the numeric ID shown next to your nickname, or check past gameplay screenshots and tournament registrations.',
  },
  {
    q: 'How do I check my recovery request status?',
    a: 'Use the unique PMR-XXXXXX tracking number generated after submitting the Account Recovery Form on the Recovery Status page. Updates appear as Pending, Under Review, Resolved, or Rejected.',
  },
];

const SUPPORT_TOPICS = [
  'Question about my Recovery Request',
  'Clarification on Official KRAFTON Support Steps',
  'Finding my PUBG UID or Creation Date',
  'Reporting Phishing or Suspicious Activity',
  'General Support Inquiry',
];

export function SupportCenter({ onNavigate }: SupportCenterProps) {
  const [activeGuideId, setActiveGuideId] = useState(PROBLEM_GUIDES[0].id);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [opsImgError, setOpsImgError] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [requestNumber, setRequestNumber] = useState('');
  const [uid, setUid] = useState('');
  const [topic, setTopic] = useState(SUPPORT_TOPICS[0]);
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [createdTicketNumber, setCreatedTicketNumber] = useState<string | null>(null);

  const activeGuide = PROBLEM_GUIDES.find((g) => g.id === activeGuideId) ?? PROBLEM_GUIDES[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = supportTicketSchema.safeParse({
      name,
      email,
      requestNumber,
      uid,
      topic,
      message,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      toast.error('Please review the highlighted fields before sending.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const response = await fetch('/api/support-tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = (await response.json()) as {
        ticket?: { ticketNumber: string };
        error?: string;
      };
      if (!response.ok || !data.ticket) {
        throw new Error(data.error ?? 'Failed to submit support message.');
      }
      setCreatedTicketNumber(data.ticket.ticketNumber);
      setName('');
      setEmail('');
      setRequestNumber('');
      setUid('');
      setMessage('');
      toast.success(`Support ticket ${data.ticket.ticketNumber} submitted!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 space-y-16">
      <LoadingOverlay
        visible={submitting}
        title="Submitting Support Ticket"
        subtitle="Sending your inquiry securely to our assistance team..."
      />

      {/* Header Split */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="space-y-3">
            <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-100 sm:text-5xl">
              Support Center & Recovery Instructions
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              Learn how different PUBG Mobile account lockouts happen, review verified recovery preparation steps, and reach our assistance team for guidance.
            </p>
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-5 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-zinc-100">
                  Independent Guidance Notice
                </p>
                <p className="text-xs leading-relaxed text-zinc-400">
                  We never request PUBG passwords, OTPs, or social logins. Official account restoration must always go through KRAFTON / PUBG Mobile Customer Service.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-1 text-xs">
              <a
                href="https://pubgmobile.helpshift.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-amber-400 hover:text-amber-300"
              >
                <span>PUBG Mobile Official Help Center</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://support.pubg.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-zinc-300 hover:text-amber-400"
              >
                <span>KRAFTON Support Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative h-full min-h-[240px] overflow-hidden rounded-lg border border-white/[0.08] bg-[#12141A]">
            {!opsImgError ? (
              <img
                src="/src/assets/images/support_comms_terminal_1795889294078.jpg"
                alt="Tactical support operations workstation with headset and dark terrain monitor"
                referrerPolicy="no-referrer"
                onError={() => setOpsImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#14171F] p-6">
                <HelpCircle className="h-10 w-10 text-amber-400" />
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/85 via-transparent to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="text-sm font-semibold text-zinc-100">
                Guided Preparation & Triage
              </p>
              <p className="mt-1 text-xs text-zinc-300">
                Clear documentation improves your readiness before filing an official in-game recovery appeal.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Account Problem Explanations */}
      <section className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="font-display text-3xl font-bold text-zinc-100">
            Account Problem Playbooks
          </h2>
          <p className="text-sm text-zinc-400">
            Select a scenario to inspect recommended recovery instructions.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-2 lg:col-span-4">
            {PROBLEM_GUIDES.map((guide) => {
              const active = guide.id === activeGuide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  onClick={() => setActiveGuideId(guide.id)}
                  className={`rounded-md border px-4 py-3 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-white/[0.08] bg-[#12141A] text-zinc-300 hover:bg-[#171A22]'
                  }`}
                >
                  {guide.title}
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 sm:p-8 lg:col-span-8 space-y-5">
            <h3 className="font-display text-2xl font-bold text-zinc-100">
              {activeGuide.title}
            </h3>
            <ol className="space-y-4">
              {activeGuide.steps.map((step, index) => (
                <li key={step} className="flex gap-4 text-sm leading-relaxed text-zinc-300">
                  <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums mt-0.5">
                    0{index + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <div className="border-t border-white/[0.08] pt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNavigate('recover')}
                className="inline-flex items-center rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
              >
                Start Recovery Form
              </button>
              <a
                href="https://pubgmobile.helpshift.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                <span>Open Official PUBG Support</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ + Contact Support Split */}
      <section className="grid gap-10 lg:grid-cols-12">
        {/* FAQ */}
        <div className="space-y-5 lg:col-span-6">
          <h2 className="font-display text-3xl font-bold text-zinc-100">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-white/[0.08] rounded-lg border border-white/[0.08] bg-[#12141A]">
            {FAQS.map((item, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-zinc-100 transition-colors hover:text-amber-400"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-amber-400' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm leading-relaxed text-zinc-400">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Contact Support Form */}
        <div className="space-y-5 lg:col-span-6">
          <h2 className="font-display text-3xl font-bold text-zinc-100">
            Contact Support Team
          </h2>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 space-y-4"
          >
            {createdTicketNumber && (
              <div className="flex items-start gap-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-semibold">
                    Support ticket {createdTicketNumber} received
                  </p>
                  <p className="mt-0.5 text-emerald-300/80">
                    Our coordinators can review your message in the support queue.
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="support-name" className="block text-xs font-medium text-zinc-300">
                  Your Name
                </label>
                <input
                  id="support-name"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Player name or alias"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {fieldErrors.name && <p className="text-xs text-rose-400">{fieldErrors.name}</p>}
              </div>

              <div className="space-y-1">
                <label htmlFor="support-email" className="block text-xs font-medium text-zinc-300">
                  Contact Email
                </label>
                <input
                  id="support-email"
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {fieldErrors.email && <p className="text-xs text-rose-400">{fieldErrors.email}</p>}
              </div>

              <div className="space-y-1">
                <label htmlFor="support-req" className="block text-xs font-medium text-zinc-300">
                  Request Number (Optional)
                </label>
                <input
                  id="support-req"
                  type="text"
                  value={requestNumber}
                  onChange={(e) => setRequestNumber(e.target.value.toUpperCase())}
                  placeholder="PMR-XXXXXX"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {fieldErrors.requestNumber && (
                  <p className="text-xs text-rose-400">{fieldErrors.requestNumber}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="support-uid" className="block text-xs font-medium text-zinc-300">
                  PUBG UID (Optional)
                </label>
                <input
                  id="support-uid"
                  type="text"
                  inputMode="numeric"
                  value={uid}
                  onChange={(e) => setUid(e.target.value.replace(/[^\d]/g, '').slice(0, 14))}
                  placeholder="5123456789"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {fieldErrors.uid && <p className="text-xs text-rose-400">{fieldErrors.uid}</p>}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="support-topic" className="block text-xs font-medium text-zinc-300">
                Topic
              </label>
              <select
                id="support-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                {SUPPORT_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              {fieldErrors.topic && <p className="text-xs text-rose-400">{fieldErrors.topic}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="support-message" className="block text-xs font-medium text-zinc-300">
                Message
              </label>
              <textarea
                id="support-message"
                rows={4}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your question. Do not include passwords or OTP codes."
                className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {fieldErrors.message && (
                <p className="text-xs text-rose-400">{fieldErrors.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Submit Support Message</span>
                </>
              )}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
