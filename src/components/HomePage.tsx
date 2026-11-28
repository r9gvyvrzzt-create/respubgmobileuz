import { ArrowRight, ExternalLink, Lock, ShieldCheck, ShieldOff } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { PageRoute } from './Navbar';

interface HomePageProps {
  onNavigate: (page: PageRoute) => void;
  onSelectIssue: (issue: string) => void;
}

const RECOVERY_STEPS = [
  {
    step: '01.',
    title: 'Gather Ownership Identifiers',
    detail:
      'Collect your numeric PUBG Player ID (UID), exact in-game nickname, approximate creation timeframe, and last successful login date. Never collect or share passwords.',
  },
  {
    step: '02.',
    title: 'Submit Your Recovery Case',
    detail:
      'Complete our structured diagnostic form to receive a unique tracking number (PMR-XXXXXX) and document how your linked login access was lost.',
  },
  {
    step: '03.',
    title: 'Receive Tailored Case Guidance',
    detail:
      'Track your case status through Pending, Under Review, and Resolved stages with reviewer notes tailored to your login method and compromise scenario.',
  },
  {
    step: '04.',
    title: 'Restore via Official KRAFTON Support',
    detail:
      'Use your organized ownership dossier directly inside the official PUBG Mobile in-game Customer Service or Helpshift portal for final account restoration.',
  },
];

const ISSUE_CARDS = [
  {
    issue: 'Hacked or Stolen Account',
    summary:
      'Someone changed your linked email, phone number, or social platform and locked you out of your profile.',
    span: 'md:col-span-2',
  },
  {
    issue: 'Lost Access to Linked Social Account',
    summary:
      'Your linked Facebook, Google Play, Apple ID, X, or VK account was disabled, deleted, or permanently inaccessible.',
    span: 'md:col-span-1',
  },
  {
    issue: '2FA or Device Verification Lockout',
    summary:
      'Secondary verification prompts or unrecognized trusted-device blocks are preventing sign-in after switching phones.',
    span: 'md:col-span-1',
  },
  {
    issue: 'Lost Guest Account After Device Switch',
    summary:
      'Game data remained on a guest profile before reinstalling PUBG Mobile, formatting, or upgrading to a new device.',
    span: 'md:col-span-2',
  },
];

export function HomePage({ onNavigate, onSelectIssue }: HomePageProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [guideImgError, setGuideImgError] = useState(false);

  return (
    <div className="space-y-24 pb-24">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/[0.08] bg-[#0A0B0E]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6 lg:col-span-6"
          >
            <p className="text-xs font-medium tracking-wide text-amber-400">
              Independent Player Assistance · Zero-Credential Intake
            </p>

            <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-50 sm:text-5xl lg:text-6xl text-balance leading-[1.03]">
              Recover Your PUBG Mobile Account
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
              Lost access to your account? We are here to help. Document your ownership timeline, track your recovery request, and prepare verified details for official restoration.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('recover')}
                className="inline-flex items-center justify-center gap-2.5 rounded-md bg-amber-500 px-7 py-3.5 text-sm font-semibold text-zinc-950 whitespace-nowrap transition-colors duration-150 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0B0E]"
              >
                <span>Start Recovery</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('status')}
                className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/[0.03] px-5 py-3.5 text-sm font-medium text-zinc-200 whitespace-nowrap transition-colors duration-150 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                Check Request Status
              </button>
            </div>

            <p className="max-w-xl text-xs leading-relaxed text-zinc-400">
              We never ask for PUBG passwords, OTP codes, or social media logins. This is an independent support guide and does not guarantee account restoration; final recovery is processed by official KRAFTON support.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="relative aspect-video overflow-hidden rounded-lg border border-white/[0.08] bg-[#14171F]">
              {!heroImgError ? (
                <img
                  src="/src/assets/images/hero_tactical_drop_1795889292640.jpg"
                  alt="Tactical supply crate resting on a rugged twilight battleground plain"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#181B22] via-[#12141A] to-[#0A0B0E] p-6 text-center">
                  <ShieldCheck className="h-10 w-10 text-amber-500/80" />
                  <p className="mt-3 font-display text-lg font-semibold text-zinc-200">
                    Tactical Account Recovery Intake
                  </p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/80 via-transparent to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 px-5 py-4">
                <p className="text-xs text-zinc-200">
                  Structured case tracking with unique <span className="font-mono text-amber-400">PMR-</span> reference numbers
                </p>
                <span className="font-mono text-xs text-zinc-400 tabular-nums shrink-0">
                  4-Stage Review
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Step-by-Step Recovery Guide */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between space-y-6 lg:col-span-5">
            <div className="space-y-3">
              <h2 className="font-display text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl text-balance">
                Step-by-Step Recovery Guide
              </h2>
              <p className="text-sm leading-relaxed text-zinc-400">
                Following a clean, documented timeline avoids rejected appeals and speeds up verification when you reach out to official PUBG Mobile Customer Service.
              </p>
            </div>

            <div className="relative flex-1 min-h-[240px] overflow-hidden rounded-lg border border-white/[0.08] bg-[#14171F]">
              {!guideImgError ? (
                <img
                  src="/src/assets/images/guide_security_shield_1795889293459.jpg"
                  alt="Matte tactical armored helmet and rugged verification tablet"
                  referrerPolicy="no-referrer"
                  onError={() => setGuideImgError(true)}
                  className="h-full w-full object-cover lg:h-full"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-[#14171F] p-6">
                  <Lock className="h-8 w-8 text-amber-500" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/85 via-[#0A0B0E]/20 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-5">
                <p className="text-sm font-semibold text-zinc-100">
                  Zero-Credential Policy
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                  Ownership verification relies on Player UID, account history, and device context — never passwords or SMS codes.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/[0.08] rounded-lg border border-white/[0.08] bg-[#111318] lg:col-span-7">
            {RECOVERY_STEPS.map((item) => (
              <div key={item.step} className="flex gap-5 p-6">
                <span className="font-mono text-base font-semibold text-amber-400 tabular-nums shrink-0">
                  {item.step}
                </span>
                <div className="space-y-1.5">
                  <h3 className="font-display text-xl font-semibold text-zinc-100">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-zinc-400">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Common Issues Bento */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <h2 className="font-display text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
              Select Your Account Issue
            </h2>
            <p className="max-w-2xl text-sm text-zinc-400">
              Choose the scenario that matches your situation to pre-fill the recovery intake form, or browse troubleshooting steps in the Support Center.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
          >
            <span>Open Support Center</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {ISSUE_CARDS.map((card) => (
            <button
              key={card.issue}
              type="button"
              onClick={() => onSelectIssue(card.issue)}
              className={`group flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#12141A] p-6 text-left transition-colors duration-150 hover:border-amber-500/40 hover:bg-[#161922] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${card.span}`}
            >
              <div className="space-y-2.5">
                <h3 className="font-display text-2xl font-semibold text-zinc-100 group-hover:text-amber-400 transition-colors">
                  {card.issue}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {card.summary}
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-amber-400">
                <span>Start case for this issue</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Independent Assistance & Official Restoration Banner */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-6 rounded-lg border border-white/[0.08] bg-[#12141A] p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-2 lg:col-span-8">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <ShieldOff className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Important Notice on Official Restoration & Account Security</span>
            </div>
            <p className="text-sm leading-relaxed text-zinc-400">
              PUBG Mobile Account Recovery is an independent assistance website built to help players organize ownership records and troubleshoot login issues. We are not affiliated with KRAFTON or official PUBG Mobile support, and we cannot guarantee recovery. Actual account restoration must be completed directly with official PUBG Mobile support.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:col-span-4 lg:justify-end">
            <a
              href="https://pubgmobile.helpshift.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-300 whitespace-nowrap transition-colors hover:bg-amber-500/20"
            >
              <span>Official PUBG Mobile Support</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
