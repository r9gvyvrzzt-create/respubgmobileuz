import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  LOGIN_ISSUES,
  LOGIN_METHODS,
  type RecoveryRequestPublic,
} from '../types';
import { recoveryRequestSchema } from '../validation/schemas';
import { LoadingOverlay } from './LoadingOverlay';
import type { PageRoute } from './Navbar';

interface RecoveryFormProps {
  initialIssue?: string;
  onSuccess: (request: RecoveryRequestPublic) => void;
  onNavigate: (page: PageRoute) => void;
}

type FormErrors = Partial<Record<string, string>>;

export function RecoveryForm({
  initialIssue,
  onSuccess,
  onNavigate,
}: RecoveryFormProps) {
  const [uid, setUid] = useState('');
  const [nickname, setNickname] = useState('');
  const [previousLoginMethod, setPreviousLoginMethod] = useState<string>(LOGIN_METHODS[0]);
  const [currentIssue, setCurrentIssue] = useState<string>(
    initialIssue && LOGIN_ISSUES.includes(initialIssue as (typeof LOGIN_ISSUES)[number])
      ? initialIssue
      : LOGIN_ISSUES[0],
  );
  const [accountCreatedDate, setAccountCreatedDate] = useState('');
  const [lastLoginDate, setLastLoginDate] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [acknowledgedDisclaimer, setAcknowledgedDisclaimer] = useState(false);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<RecoveryRequestPublic | null>(null);
  const [duplicateRequestNumber, setDuplicateRequestNumber] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (
      initialIssue &&
      LOGIN_ISSUES.includes(initialIssue as (typeof LOGIN_ISSUES)[number])
    ) {
      setCurrentIssue(initialIssue);
    }
  }, [initialIssue]);

  const validateSingleField = (field: string, overrides?: Record<string, unknown>) => {
    const payload = {
      uid,
      nickname,
      previousLoginMethod,
      currentIssue,
      accountCreatedDate,
      lastLoginDate,
      contactEmail,
      problemDescription,
      acknowledgedDisclaimer,
      ...overrides,
    };
    const parsed = recoveryRequestSchema.safeParse(payload);
    if (parsed.success) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return;
    }
    const fieldIssue = parsed.error.issues.find((i) => i.path[0] === field);
    setErrors((prev) => {
      const next = { ...prev };
      if (fieldIssue) {
        next[field] = fieldIssue.message;
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setDuplicateRequestNumber(null);
    const parsed = recoveryRequestSchema.safeParse({
      uid,
      nickname,
      previousLoginMethod,
      currentIssue,
      accountCreatedDate,
      lastLoginDate,
      contactEmail,
      problemDescription,
      acknowledgedDisclaimer,
    });

    if (!parsed.success) {
      const nextErrors: FormErrors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      toast.error('Please fix the highlighted validation errors before submitting.');
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const response = await fetch('/api/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const data = (await response.json()) as {
        request?: RecoveryRequestPublic;
        existingRequestNumber?: string;
        error?: string;
      };

      if (response.status === 409 && data.existingRequestNumber) {
        setDuplicateRequestNumber(data.existingRequestNumber);
        toast.warning(
          data.error ?? `Active request ${data.existingRequestNumber} already exists.`,
        );
        return;
      }

      if (!response.ok || !data.request) {
        throw new Error(data.error ?? 'Failed to submit recovery request.');
      }

      setSubmittedRequest(data.request);
      onSuccess(data.request);
      toast.success(`Recovery request ${data.request.requestNumber} submitted successfully!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!submittedRequest) return;
    try {
      await navigator.clipboard.writeText(submittedRequest.requestNumber);
      setCopied(true);
      toast.info(`Copied ${submittedRequest.requestNumber} to clipboard.`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info(`Your tracking code is ${submittedRequest.requestNumber}.`);
    }
  };

  if (submittedRequest) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 sm:p-10 space-y-8">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="mt-1 h-7 w-7 shrink-0 text-emerald-400" />
            <div className="space-y-2">
              <h1 className="font-display text-3xl font-bold text-zinc-100">
                Recovery Request Logged
              </h1>
              <p className="text-sm leading-relaxed text-zinc-400">
                Your case details have been recorded securely. Keep your unique recovery request number to inspect reviewer updates and prepare your official KRAFTON support appeal.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-lg border border-amber-500/30 bg-[#0D0F14] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-400">Unique Recovery Request Number</p>
              <p className="mt-1 font-mono text-2xl font-semibold tracking-wider text-amber-400 tabular-nums">
                {submittedRequest.requestNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/[0.08]"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Copied' : 'Copy Number'}</span>
            </button>
          </div>

          <dl className="grid gap-4 border-t border-white/[0.08] pt-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-zinc-500">Player UID</dt>
              <dd className="mt-1 font-mono text-zinc-200 tabular-nums">{submittedRequest.uid}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">In-game Nickname</dt>
              <dd className="mt-1 text-zinc-200">{submittedRequest.nickname}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Current Status</dt>
              <dd className="mt-1 font-medium text-amber-400">{submittedRequest.status}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Contact Email</dt>
              <dd className="mt-1 font-mono text-zinc-300">{submittedRequest.maskedEmail}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('status')}
                className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
              >
                <span>Check Recovery Status</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedRequest(null);
                  setUid('');
                  setNickname('');
                  setProblemDescription('');
                  setAcknowledgedDisclaimer(false);
                }}
                className="inline-flex items-center rounded-md border border-white/15 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
              >
                Submit Another Case
              </button>
            </div>

            <a
              href="https://pubgmobile.helpshift.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
            >
              <span>Official PUBG Mobile Support</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 space-y-8">
      <LoadingOverlay
        visible={submitting}
        title="Submitting Recovery Request"
        subtitle="Validating your ownership timeline and generating a unique tracking number..."
      />

      <div className="space-y-3">
        <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-100 sm:text-5xl">
          Account Recovery Request Form
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          Provide accurate ownership history so we can document your case and guide your recovery path. Only share non-sensitive account identifiers.
        </p>
      </div>

      {/* Security Warning Box */}
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-5">
        <div className="flex items-start gap-3.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="space-y-1.5 text-sm">
            <p className="font-semibold text-amber-200">
              Never Enter Passwords, OTPs, or Verification Codes
            </p>
            <p className="text-xs leading-relaxed text-zinc-300">
              This is an independent assistance website, not official PUBG Mobile or KRAFTON support. We will never ask for your game password, Facebook/Google/Apple passwords, or SMS/email OTP codes, and we do not promise guaranteed recovery.
            </p>
          </div>
        </div>
      </div>

      {duplicateRequestNumber && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-[#151821] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-300">
              Active Request Already Exists ({duplicateRequestNumber})
            </p>
            <p className="text-xs text-zinc-400">
              A recovery request for this PUBG UID is already active. Check its progress instead of creating a duplicate submission.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('status')}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 whitespace-nowrap shrink-0 hover:bg-amber-400"
          >
            <span>Check Status</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 sm:p-8 space-y-6"
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="uid" className="block text-sm font-medium text-zinc-200">
              PUBG Player ID (UID)
            </label>
            <input
              id="uid"
              type="text"
              inputMode="numeric"
              value={uid}
              onChange={(e) => {
                const next = e.target.value.replace(/[^\d]/g, '').slice(0, 14);
                setUid(next);
                if (errors.uid) validateSingleField('uid', { uid: next });
              }}
              onBlur={() => validateSingleField('uid')}
              placeholder="e.g. 5123456789"
              className={`w-full rounded-md border bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 ${
                errors.uid
                  ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-white/10 focus:border-amber-500 focus:ring-amber-500'
              }`}
            />
            {errors.uid ? (
              <p className="text-xs text-rose-400">{errors.uid}</p>
            ) : (
              <p className="text-xs text-zinc-500">Numeric 6–14 digit ID shown on your profile.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="nickname" className="block text-sm font-medium text-zinc-200">
              In-game Nickname
            </label>
            <input
              id="nickname"
              type="text"
              maxLength={32}
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                if (errors.nickname) validateSingleField('nickname', { nickname: e.target.value });
              }}
              onBlur={() => validateSingleField('nickname')}
              placeholder="Exact character name"
              className={`w-full rounded-md border bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 ${
                errors.nickname
                  ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-white/10 focus:border-amber-500 focus:ring-amber-500'
              }`}
            />
            {errors.nickname && <p className="text-xs text-rose-400">{errors.nickname}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="previousLoginMethod" className="block text-sm font-medium text-zinc-200">
              Previous Linked Login Method
            </label>
            <select
              id="previousLoginMethod"
              value={previousLoginMethod}
              onChange={(e) => setPreviousLoginMethod(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              {LOGIN_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
            {errors.previousLoginMethod && (
              <p className="text-xs text-rose-400">{errors.previousLoginMethod}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="currentIssue" className="block text-sm font-medium text-zinc-200">
              Current Login Issue
            </label>
            <select
              id="currentIssue"
              value={currentIssue}
              onChange={(e) => setCurrentIssue(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              {LOGIN_ISSUES.map((issue) => (
                <option key={issue} value={issue}>
                  {issue}
                </option>
              ))}
            </select>
            {errors.currentIssue && (
              <p className="text-xs text-rose-400">{errors.currentIssue}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="accountCreatedDate" className="block text-sm font-medium text-zinc-200">
              Approximate Account Creation Date
            </label>
            <input
              id="accountCreatedDate"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={accountCreatedDate}
              onChange={(e) => {
                setAccountCreatedDate(e.target.value);
                if (errors.accountCreatedDate) {
                  validateSingleField('accountCreatedDate', { accountCreatedDate: e.target.value });
                }
              }}
              onBlur={() => validateSingleField('accountCreatedDate')}
              className={`w-full rounded-md border bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:outline-none focus:ring-1 ${
                errors.accountCreatedDate
                  ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-white/10 focus:border-amber-500 focus:ring-amber-500'
              }`}
            />
            {errors.accountCreatedDate && (
              <p className="text-xs text-rose-400">{errors.accountCreatedDate}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lastLoginDate" className="block text-sm font-medium text-zinc-200">
              Last Successful Login Date
            </label>
            <input
              id="lastLoginDate"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={lastLoginDate}
              onChange={(e) => {
                setLastLoginDate(e.target.value);
                if (errors.lastLoginDate) {
                  validateSingleField('lastLoginDate', { lastLoginDate: e.target.value });
                }
              }}
              onBlur={() => validateSingleField('lastLoginDate')}
              className={`w-full rounded-md border bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:outline-none focus:ring-1 ${
                errors.lastLoginDate
                  ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500'
                  : 'border-white/10 focus:border-amber-500 focus:ring-amber-500'
              }`}
            />
            {errors.lastLoginDate && (
              <p className="text-xs text-rose-400">{errors.lastLoginDate}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contactEmail" className="block text-sm font-medium text-zinc-200">
            Contact Email
          </label>
          <input
            id="contactEmail"
            type="email"
            maxLength={120}
            value={contactEmail}
            onChange={(e) => {
              setContactEmail(e.target.value);
              if (errors.contactEmail) {
                validateSingleField('contactEmail', { contactEmail: e.target.value });
              }
            }}
            onBlur={() => validateSingleField('contactEmail')}
            placeholder="you@example.com"
            className={`w-full rounded-md border bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 ${
              errors.contactEmail
                ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500'
                : 'border-white/10 focus:border-amber-500 focus:ring-amber-500'
            }`}
          />
          {errors.contactEmail ? (
            <p className="text-xs text-rose-400">{errors.contactEmail}</p>
          ) : (
            <p className="text-xs text-zinc-500">
              Used for case reference only. Masked when viewing public status lookup.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="problemDescription" className="block text-sm font-medium text-zinc-200">
              Detailed Explanation of the Problem
            </label>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {problemDescription.trim().length} / 2000
            </span>
          </div>
          <textarea
            id="problemDescription"
            rows={5}
            maxLength={2000}
            value={problemDescription}
            onChange={(e) => {
              setProblemDescription(e.target.value);
              if (errors.problemDescription) {
                validateSingleField('problemDescription', { problemDescription: e.target.value });
              }
            }}
            onBlur={() => validateSingleField('problemDescription')}
            placeholder="Describe when you lost access, device model you normally play on, server region, and what error appears on login. Do NOT include any passwords or verification codes."
            className={`w-full rounded-md border bg-[#0A0B0E] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 ${
              errors.problemDescription
                ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500'
                : 'border-white/10 focus:border-amber-500 focus:ring-amber-500'
            }`}
          />
          {errors.problemDescription && (
            <p className="text-xs text-rose-400">{errors.problemDescription}</p>
          )}
        </div>

        <div className="space-y-2 border-t border-white/[0.08] pt-5">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={acknowledgedDisclaimer}
              onChange={(e) => {
                setAcknowledgedDisclaimer(e.target.checked);
                if (errors.acknowledgedDisclaimer) {
                  validateSingleField('acknowledgedDisclaimer', {
                    acknowledgedDisclaimer: e.target.checked,
                  });
                }
              }}
              className="mt-1 h-4 w-4 rounded border-white/20 bg-[#0A0B0E] text-amber-500 focus:ring-amber-500"
            />
            <span className="text-xs leading-relaxed text-zinc-300">
              I confirm that I have not entered any passwords, OTPs, or verification codes, and I understand that PUBG Mobile Account Recovery is an independent assistance platform that does not guarantee account restoration.
            </span>
          </label>
          {errors.acknowledgedDisclaimer && (
            <p className="flex items-center gap-1.5 text-xs text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.acknowledgedDisclaimer}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-amber-500 px-6 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Submitting Request...</span>
              </>
            ) : (
              <>
                <span>Submit</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <a
            href="https://pubgmobile.helpshift.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-amber-400"
          >
            <span>Need official KRAFTON support?</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </form>
    </section>
  );
}
