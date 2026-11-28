import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSearch,
  Loader2,
  Search,
  XCircle,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import type { RecoveryRequestPublic, RecoveryStatus } from '../types';
import { statusLookupSchema } from '../validation/schemas';
import type { PageRoute } from './Navbar';

interface RecoveryStatusPageProps {
  recentRequests: RecoveryRequestPublic[];
  onNavigate: (page: PageRoute) => void;
}

const STATUS_META: Record<
  RecoveryStatus,
  {
    icon: typeof Clock;
    colorClass: string;
    description: string;
  }
> = {
  Pending: {
    icon: Clock,
    colorClass: 'text-amber-400',
    description: 'Your request is queued for initial case review by an assistance coordinator.',
  },
  'Under Review': {
    icon: FileSearch,
    colorClass: 'text-sky-400',
    description: 'Your submitted UID, login method, and timeline are currently being evaluated.',
  },
  Resolved: {
    icon: CheckCircle2,
    colorClass: 'text-emerald-400',
    description:
      'Case review completed with guidance notes below. Follow the recommended steps in official PUBG Mobile Support to finalize restoration.',
  },
  Rejected: {
    icon: XCircle,
    colorClass: 'text-rose-400',
    description:
      'Case could not proceed with the submitted information. Review the coordinator notes below before resubmitting or contacting official support.',
  },
};

export function RecoveryStatusPage({
  recentRequests,
  onNavigate,
}: RecoveryStatusPageProps) {
  const [requestNumber, setRequestNumber] = useState(
    recentRequests[0]?.requestNumber ?? '',
  );
  const [uid, setUid] = useState(recentRequests[0]?.uid ?? '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RecoveryRequestPublic | null>(
    recentRequests[0] ?? null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const performLookup = async (reqNum: string, playerUid: string) => {
    const parsed = statusLookupSchema.safeParse({
      requestNumber: reqNum,
      uid: playerUid,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid lookup format.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ requestNumber: parsed.data.requestNumber });
      if (parsed.data.uid) params.set('uid', parsed.data.uid);

      const response = await fetch(`/api/recovery-requests/status?${params.toString()}`);
      const data = (await response.json()) as {
        request?: RecoveryRequestPublic;
        error?: string;
      };

      if (!response.ok || !data.request) {
        throw new Error(data.error ?? 'Could not find a matching request.');
      }

      setResult(data.request);
      toast.success(`Loaded status for ${data.request.requestNumber}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to check status.';
      setResult(null);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(requestNumber, uid);
  };

  const statusMeta = result ? STATUS_META[result.status] : null;
  const StatusIcon = statusMeta?.icon ?? Clock;

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 space-y-8">
      <div className="space-y-3">
        <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-100 sm:text-5xl">
          Check Recovery Status
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          Enter your unique recovery request number to view your case stage (<span className="text-zinc-200">Pending</span>, <span className="text-zinc-200">Under Review</span>, <span className="text-zinc-200">Resolved</span>, or <span className="text-zinc-200">Rejected</span>) and coordinator notes.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-12 sm:items-end">
          <div className="space-y-1.5 sm:col-span-5">
            <label htmlFor="lookup-number" className="block text-sm font-medium text-zinc-200">
              Recovery Request Number
            </label>
            <input
              id="lookup-number"
              type="text"
              value={requestNumber}
              onChange={(e) => setRequestNumber(e.target.value.toUpperCase())}
              placeholder="PMR-XXXXXX"
              className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-4">
            <label htmlFor="lookup-uid" className="block text-sm font-medium text-zinc-200">
              PUBG UID (Optional Check)
            </label>
            <input
              id="lookup-uid"
              type="text"
              inputMode="numeric"
              value={uid}
              onChange={(e) => setUid(e.target.value.replace(/[^\d]/g, '').slice(0, 14))}
              placeholder="e.g. 5123456789"
              className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Checking</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Check Status</span>
                </>
              )}
            </button>
          </div>
        </div>

        {recentRequests.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-4 text-xs text-zinc-400">
            <span>Recent in this session:</span>
            {recentRequests.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRequestNumber(item.requestNumber);
                  setUid(item.uid);
                  void performLookup(item.requestNumber, item.uid);
                }}
                className="font-mono text-amber-400 underline-offset-4 hover:underline"
              >
                {item.requestNumber}
              </button>
            ))}
          </div>
        )}
      </form>

      {errorMsg && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/[0.06] p-5 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {result && statusMeta && (
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-zinc-500">Request Number</p>
              <p className="mt-1 font-mono text-2xl font-bold text-zinc-100 tabular-nums">
                {result.requestNumber}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <StatusIcon className={`h-5 w-5 shrink-0 ${statusMeta.colorClass}`} />
              <span className={`text-base font-semibold ${statusMeta.colorClass}`}>
                {result.status}
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-zinc-300">
            {statusMeta.description}
          </p>

          <dl className="grid gap-5 border-t border-white/[0.08] pt-6 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-zinc-500">PUBG Player UID</dt>
              <dd className="mt-1 font-mono text-zinc-200 tabular-nums">{result.uid}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Nickname</dt>
              <dd className="mt-1 text-zinc-200">{result.nickname}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Linked Login Method</dt>
              <dd className="mt-1 text-zinc-200">{result.previousLoginMethod}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Reported Issue</dt>
              <dd className="mt-1 text-zinc-200">{result.currentIssue}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Submitted On</dt>
              <dd className="mt-1 font-mono text-xs text-zinc-300 tabular-nums">
                {new Date(result.createdAt).toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Last Updated</dt>
              <dd className="mt-1 font-mono text-xs text-zinc-300 tabular-nums">
                {new Date(result.updatedAt).toLocaleString()}
              </dd>
            </div>
          </dl>

          <div className="border-t border-white/[0.08] pt-6 space-y-2">
            <h2 className="text-sm font-semibold text-zinc-200">Reviewer Notes</h2>
            {result.adminNotes ? (
              <p className="whitespace-pre-wrap rounded-md border border-white/[0.06] bg-[#0A0B0E] p-4 text-sm leading-relaxed text-zinc-300">
                {result.adminNotes}
              </p>
            ) : (
              <p className="text-sm text-zinc-500">
                No reviewer notes have been posted yet. Check back after an administrator reviews your submission.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
            <a
              href="https://pubgmobile.helpshift.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
            >
              <span>Proceed to Official PUBG Mobile Support</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="text-xs font-medium text-zinc-400 hover:text-amber-400"
            >
              Have questions? Contact Support Center
            </button>
          </div>
        </div>
      )}

      {!result && !errorMsg && (
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-8 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-200">
            No recovery request selected yet
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-zinc-400">
            Enter your <span className="font-mono text-zinc-300">PMR-XXXXXX</span> code above, or submit a new account recovery request to generate a tracking number.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('recover')}
            className="mt-2 inline-flex items-center rounded-md border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.08]"
          >
            Open Recovery Form
          </button>
        </div>
      )}
    </section>
  );
}
