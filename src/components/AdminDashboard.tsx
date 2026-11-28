import {
  CheckCircle2,
  Clock,
  FileSearch,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import type {
  AdminAuthStatus,
  RecoveryRequestAdmin,
  RecoveryStatus,
  SupportTicket,
  SupportTicketStatus,
} from '../types';
import { LoadingOverlay } from './LoadingOverlay';

interface AdminDashboardProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
}

const RECOVERY_STATUS_OPTIONS: RecoveryStatus[] = [
  'Pending',
  'Under Review',
  'Resolved',
  'Rejected',
];

const TICKET_STATUS_OPTIONS: SupportTicketStatus[] = ['Open', 'In Progress', 'Closed'];

function StatusIndicator({ status }: { status: RecoveryStatus }) {
  const map: Record<RecoveryStatus, { icon: typeof Clock; cls: string }> = {
    Pending: { icon: Clock, cls: 'text-amber-400' },
    'Under Review': { icon: FileSearch, cls: 'text-sky-400' },
    Resolved: { icon: CheckCircle2, cls: 'text-emerald-400' },
    Rejected: { icon: XCircle, cls: 'text-rose-400' },
  };
  const { icon: Icon, cls } = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${cls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function AdminDashboard({ adminToken, onSetAdminToken }: AdminDashboardProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<'requests' | 'tickets'>('requests');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [requests, setRequests] = useState<RecoveryRequestAdmin[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedRequest, setSelectedRequest] = useState<RecoveryRequestAdmin | null>(null);
  const [editStatus, setEditStatus] = useState<RecoveryStatus>('Pending');
  const [editNotes, setEditNotes] = useState('');
  const [savingRequest, setSavingRequest] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [editTicketStatus, setEditTicketStatus] = useState<SupportTicketStatus>('Open');
  const [editTicketReply, setEditTicketReply] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);
  const [syncingWebhook, setSyncingWebhook] = useState(false);

  const handleSyncTelegramWebhook = async () => {
    if (!adminToken) return;
    setSyncingWebhook(true);
    try {
      const response = await fetch('/api/telegram/setup-webhook', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await response.json()) as { webhookUrl?: string; error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? 'Failed to register Telegram webhook.');
      }
      toast.success(`Telegram webhook registered: ${data.webhookUrl ?? ''}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to register Telegram webhook.');
    } finally {
      setSyncingWebhook(false);
    }
  };

  const fetchAuthStatus = useCallback(async () => {
    setCheckingAuth(true);
    try {
      const response = await fetch('/api/admin/auth/status', {
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
      });
      const data = (await response.json()) as AdminAuthStatus;
      setAuthStatus(data);
      if (adminToken && !data.authenticated) {
        onSetAdminToken(null);
      }
    } catch {
      toast.error('Unable to verify administrator session status.');
    } finally {
      setCheckingAuth(false);
    }
  }, [adminToken, onSetAdminToken]);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  const fetchDashboardData = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (statusFilter !== 'All') params.set('status', statusFilter);

      const [reqRes, ticketRes] = await Promise.all([
        fetch(`/api/admin/recovery-requests?${params.toString()}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch('/api/admin/support-tickets', {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
      ]);

      if (reqRes.status === 401 || ticketRes.status === 401) {
        onSetAdminToken(null);
        toast.error('Administrator session expired. Please sign in again.');
        return;
      }

      const reqData = (await reqRes.json()) as { requests?: RecoveryRequestAdmin[]; error?: string };
      const ticketData = (await ticketRes.json()) as { tickets?: SupportTicket[]; error?: string };

      if (!reqRes.ok) throw new Error(reqData.error ?? 'Failed to load recovery requests.');
      if (!ticketRes.ok) throw new Error(ticketData.error ?? 'Failed to load support tickets.');

      setRequests(reqData.requests ?? []);
      setTickets(ticketData.tickets ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, onSetAdminToken, searchQuery, statusFilter]);

  useEffect(() => {
    if (adminToken && authStatus?.authenticated) {
      void fetchDashboardData();
    }
  }, [adminToken, authStatus?.authenticated, fetchDashboardData]);

  const handleFirstRunSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (passwordInput.length < 8) {
      toast.error('Administrator password must be at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      toast.error('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const response = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await response.json()) as { token?: string; error?: string };
      if (!response.ok || !data.token) {
        throw new Error(data.error ?? 'Failed to configure administrator password.');
      }
      onSetAdminToken(data.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
      toast.success('Administrator password configured and signed in.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordInput) {
      toast.error('Enter your administrator password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const response = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await response.json()) as { token?: string; error?: string };
      if (!response.ok || !data.token) {
        throw new Error(data.error ?? 'Invalid administrator password.');
      }
      onSetAdminToken(data.token);
      setPasswordInput('');
      toast.success('Signed in to Admin Dashboard.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    onSetAdminToken(null);
    setSelectedRequest(null);
    setSelectedTicket(null);
    toast.info('Signed out of Admin Dashboard.');
  };

  const handleSelectRequest = (reqItem: RecoveryRequestAdmin) => {
    setSelectedRequest(reqItem);
    setEditStatus(reqItem.status);
    setEditNotes(reqItem.adminNotes);
  };

  const handleSaveRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !adminToken) return;
    setSavingRequest(true);
    try {
      const response = await fetch(`/api/admin/recovery-requests/${selectedRequest.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: editStatus,
          adminNotes: editNotes.trim(),
        }),
      });
      const data = (await response.json()) as { request?: RecoveryRequestAdmin; error?: string };
      if (!response.ok || !data.request) {
        throw new Error(data.error ?? 'Failed to update recovery request.');
      }
      setRequests((prev) =>
        prev.map((r) => (r.id === data.request!.id ? data.request! : r)),
      );
      setSelectedRequest(data.request);
      toast.success(`Updated ${data.request.requestNumber} to ${data.request.status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingRequest(false);
    }
  };

  const handleSelectTicket = (ticket: SupportTicket) => {
    setSelectedTicket(ticket);
    setEditTicketStatus(ticket.status);
    setEditTicketReply(ticket.adminReply);
  };

  const handleSaveTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !adminToken) return;
    setSavingTicket(true);
    try {
      const response = await fetch(`/api/admin/support-tickets/${selectedTicket.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: editTicketStatus,
          adminReply: editTicketReply.trim(),
        }),
      });
      const data = (await response.json()) as { ticket?: SupportTicket; error?: string };
      if (!response.ok || !data.ticket) {
        throw new Error(data.error ?? 'Failed to update support ticket.');
      }
      setTickets((prev) => prev.map((t) => (t.id === data.ticket!.id ? data.ticket! : t)));
      setSelectedTicket(data.ticket);
      toast.success(`Updated ticket ${data.ticket.ticketNumber}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setSavingTicket(false);
    }
  };

  if (checkingAuth) {
    return (
      <section className="mx-auto max-w-md px-4 py-20 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" />
        <p className="mt-3 text-sm text-zinc-400">Checking administrator access...</p>
      </section>
    );
  }

  if (!adminToken || !authStatus?.authenticated) {
    const needsSetup = authStatus?.needsSetup ?? false;

    return (
      <section className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <LoadingOverlay
          visible={authSubmitting}
          title={needsSetup ? 'Claiming Admin Access' : 'Signing In'}
          subtitle="Verifying credentials securely on the server..."
        />

        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/10">
              {needsSetup ? (
                <KeyRound className="h-5 w-5 text-amber-400" />
              ) : (
                <Lock className="h-5 w-5 text-amber-400" />
              )}
            </div>
            <h1 className="font-display text-3xl font-bold text-zinc-100">
              {needsSetup ? 'Claim Administrator Password' : 'Administrator Login'}
            </h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              {needsSetup
                ? 'First-time setup: create a secure administrator password (minimum 8 characters) to protect recovery requests and support tickets. You can also configure ADMIN_PASSCODE in server secrets.'
                : 'Sign in with your administrator password to review recovery cases, update statuses, and manage support inquiries.'}
            </p>
          </div>

          {needsSetup ? (
            <form onSubmit={handleFirstRunSetup} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="setup-pass" className="block text-xs font-medium text-zinc-300">
                  Create Administrator Password
                </label>
                <input
                  id="setup-pass"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="setup-confirm" className="block text-xs font-medium text-zinc-300">
                  Confirm Password
                </label>
                <input
                  id="setup-confirm"
                  type="password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Set Password & Enter Dashboard</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-pass" className="block text-xs font-medium text-zinc-300">
                  Administrator Password
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                <span>Sign In to Dashboard</span>
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

  const pendingCount = requests.filter((r) => r.status === 'Pending').length;
  const reviewCount = requests.filter((r) => r.status === 'Under Review').length;
  const resolvedCount = requests.filter((r) => r.status === 'Resolved').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'Closed').length;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <LoadingOverlay
        visible={savingRequest || savingTicket}
        title="Saving Changes"
        subtitle="Updating record status and notes..."
      />

      {/* Top Bar */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
            Admin Recovery Console
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Search submitted cases by UID or request number, update case statuses, and manage support inquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handleSyncTelegramWebhook()}
            disabled={syncingWebhook}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20 disabled:opacity-60"
          >
            <Send className={`h-3.5 w-3.5 ${syncingWebhook ? 'animate-pulse' : ''}`} />
            <span>{syncingWebhook ? 'Syncing Bot...' : 'Sync Telegram Bot'}</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchDashboardData()}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-rose-500/40 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-4">
          <p className="text-xs text-zinc-400">Pending Review</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-400 tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-4">
          <p className="text-xs text-zinc-400">Under Review</p>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-400 tabular-nums">
            {reviewCount}
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-4">
          <p className="text-xs text-zinc-400">Resolved Cases</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {resolvedCount}
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-4">
          <p className="text-xs text-zinc-400">Open Support Tickets</p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {openTicketsCount}
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#12141A] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'requests'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Recovery Requests ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'tickets'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Support Tickets ({tickets.length})
          </button>
        </div>

        {activeTab === 'requests' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search UID or PMR-..."
                aria-label="Search requests by UID or request number"
                className="w-56 rounded-md border border-white/10 bg-[#12141A] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#12141A] p-0.5">
              {(['All', ...RECOVERY_STATUS_OPTIONS] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    statusFilter === status
                      ? 'bg-white/10 text-amber-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recovery Requests View */}
      {activeTab === 'requests' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#12141A] lg:col-span-7">
            {requests.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-200">
                  No recovery requests match this filter
                </p>
                <p className="text-xs text-zinc-500">
                  Submitted player cases will appear here for review and status updates.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.08] bg-[#0E1015] text-zinc-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Request No.</th>
                      <th className="px-4 py-3 font-medium">UID</th>
                      <th className="px-4 py-3 font-medium">Nickname</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {requests.map((item) => {
                      const selected = selectedRequest?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => handleSelectRequest(item)}
                          className={`cursor-pointer transition-colors ${
                            selected ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="px-4 py-3 font-mono font-semibold text-amber-400 tabular-nums whitespace-nowrap">
                            {item.requestNumber}
                          </td>
                          <td className="px-4 py-3 font-mono text-zinc-300 tabular-nums whitespace-nowrap">
                            {item.uid}
                          </td>
                          <td className="px-4 py-3 text-zinc-200 truncate max-w-[140px]">
                            {item.nickname}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <StatusIndicator status={item.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 lg:col-span-5">
            {selectedRequest ? (
              <form onSubmit={handleSaveRequest} className="space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div>
                    <p className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                      {selectedRequest.requestNumber}
                    </p>
                    <p className="text-xs text-zinc-400">
                      Submitted {new Date(selectedRequest.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <StatusIndicator status={selectedRequest.status} />
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-zinc-500">Player UID</dt>
                    <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">
                      {selectedRequest.uid}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Nickname</dt>
                    <dd className="mt-0.5 text-zinc-200">{selectedRequest.nickname}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Login Method</dt>
                    <dd className="mt-0.5 text-zinc-200">
                      {selectedRequest.previousLoginMethod}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Contact Email</dt>
                    <dd className="mt-0.5 text-zinc-200 break-all">
                      {selectedRequest.contactEmail}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Account Created</dt>
                    <dd className="mt-0.5 font-mono text-zinc-300 tabular-nums">
                      {selectedRequest.accountCreatedDate}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Last Login</dt>
                    <dd className="mt-0.5 font-mono text-zinc-300 tabular-nums">
                      {selectedRequest.lastLoginDate}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-1 text-xs">
                  <p className="text-zinc-500">Issue: {selectedRequest.currentIssue}</p>
                  <p className="whitespace-pre-wrap rounded-md border border-white/[0.06] bg-[#0A0B0E] p-3 leading-relaxed text-zinc-300">
                    {selectedRequest.problemDescription}
                  </p>
                </div>

                <div className="space-y-1.5 border-t border-white/[0.08] pt-4">
                  <label htmlFor="admin-status" className="block text-xs font-medium text-zinc-300">
                    Update Status
                  </label>
                  <select
                    id="admin-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as RecoveryStatus)}
                    className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                  >
                    {RECOVERY_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-notes" className="block text-xs font-medium text-zinc-300">
                    Coordinator Notes (visible on status check)
                  </label>
                  <textarea
                    id="admin-notes"
                    rows={4}
                    maxLength={2000}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Add case notes or official PUBG Mobile support steps for the player..."
                    className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-xs leading-relaxed text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingRequest}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                >
                  Save Status & Notes
                </button>
              </form>
            ) : (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                <FileSearch className="h-8 w-8 text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-zinc-300">
                  Select a request from the table
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-500">
                  Click any row to inspect player details, change status, or post coordinator notes.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Support Tickets View */}
      {activeTab === 'tickets' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#12141A] lg:col-span-7">
            {tickets.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-200">
                  No support tickets submitted yet
                </p>
                <p className="text-xs text-zinc-500">
                  Messages submitted from the Support Center will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.08] bg-[#0E1015] text-zinc-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Ticket</th>
                      <th className="px-4 py-3 font-medium">Sender</th>
                      <th className="px-4 py-3 font-medium">Topic</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {tickets.map((t) => {
                      const selected = selectedTicket?.id === t.id;
                      return (
                        <tr
                          key={t.id}
                          onClick={() => handleSelectTicket(t)}
                          className={`cursor-pointer transition-colors ${
                            selected ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="px-4 py-3 font-mono font-semibold text-amber-400 tabular-nums whitespace-nowrap">
                            {t.ticketNumber}
                          </td>
                          <td className="px-4 py-3 text-zinc-200 truncate max-w-[130px]">
                            {t.name}
                          </td>
                          <td className="px-4 py-3 text-zinc-400 truncate max-w-[180px]">
                            {t.topic}
                          </td>
                          <td className="px-4 py-3 font-medium text-zinc-200 whitespace-nowrap">
                            {t.status}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#12141A] p-6 lg:col-span-5">
            {selectedTicket ? (
              <form onSubmit={handleSaveTicket} className="space-y-4">
                <div className="border-b border-white/[0.08] pb-3">
                  <p className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                    {selectedTicket.ticketNumber}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {selectedTicket.name} · {selectedTicket.email}
                  </p>
                </div>

                {(selectedTicket.requestNumber || selectedTicket.uid) && (
                  <p className="font-mono text-xs text-zinc-400 tabular-nums">
                    {selectedTicket.requestNumber ? `Case: ${selectedTicket.requestNumber} ` : ''}
                    {selectedTicket.uid ? `UID: ${selectedTicket.uid}` : ''}
                  </p>
                )}

                <div className="space-y-1 text-xs">
                  <p className="font-medium text-zinc-300">{selectedTicket.topic}</p>
                  <p className="whitespace-pre-wrap rounded-md border border-white/[0.06] bg-[#0A0B0E] p-3 leading-relaxed text-zinc-300">
                    {selectedTicket.message}
                  </p>
                </div>

                <div className="space-y-1.5 border-t border-white/[0.08] pt-4">
                  <label htmlFor="ticket-status" className="block text-xs font-medium text-zinc-300">
                    Ticket Status
                  </label>
                  <select
                    id="ticket-status"
                    value={editTicketStatus}
                    onChange={(e) => setEditTicketStatus(e.target.value as SupportTicketStatus)}
                    className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                  >
                    {TICKET_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ticket-reply" className="block text-xs font-medium text-zinc-300">
                    Internal / Follow-up Notes
                  </label>
                  <textarea
                    id="ticket-reply"
                    rows={3}
                    maxLength={2000}
                    value={editTicketReply}
                    onChange={(e) => setEditTicketReply(e.target.value)}
                    placeholder="Record support resolution notes..."
                    className="w-full rounded-md border border-white/10 bg-[#0A0B0E] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingTicket}
                  className="inline-flex w-full items-center justify-center rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                >
                  Save Support Ticket
                </button>
              </form>
            ) : (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                <MessageSquare className="h-8 w-8 text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-zinc-300">
                  Select a support ticket
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-500">
                  Review player support messages and update ticket status.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
