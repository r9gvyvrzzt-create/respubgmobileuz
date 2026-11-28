import crypto from 'node:crypto';
import {
  checkStorageHealth,
  findRecoveryRequestById,
  getRecoveryStats,
  listRecoveryRequestsPaginated,
  type RecoveryStatus,
  type StoredRecoveryRequest,
  updateRecoveryRequestRecord,
} from './storage.ts';

interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  username?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: {
    id: number;
    type: string;
  };
  text?: string;
}

interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

function getBotToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
    return null;
  }
  return token;
}

export function getAuthorizedAdminIds(): Set<string> {
  const ids = new Set<string>();
  const singleAdminId = process.env.TELEGRAM_ADMIN_ID?.trim();
  if (singleAdminId && /^-?\d+$/.test(singleAdminId)) {
    ids.add(singleAdminId);
  }
  const rawAdminIds = process.env.TELEGRAM_ADMIN_IDS?.trim();
  if (rawAdminIds) {
    for (const part of rawAdminIds.split(',')) {
      const cleaned = part.trim();
      if (/^-?\d+$/.test(cleaned)) {
        ids.add(cleaned);
      }
    }
  }
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (chatId && /^-?\d+$/.test(chatId)) {
    ids.add(chatId);
  }
  return ids;
}

export function isAuthorizedTelegramAdmin(userId?: number, chatId?: number): boolean {
  const authorized = getAuthorizedAdminIds();
  if (authorized.size === 0) return false;
  if (userId !== undefined && authorized.has(String(userId))) return true;
  if (chatId !== undefined && authorized.has(String(chatId))) return true;
  return false;
}

export function verifyTelegramWebhookSecret(headerValue: string | undefined): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected || !headerValue) return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getPublicWebsiteUrl(): string | null {
  const raw = process.env.APP_URL?.trim();
  if (!raw || raw === 'MY_APP_URL') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

async function callTelegramApi(
  method: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; description?: string }> {
  const token = getBotToken();
  if (!token) {
    return { ok: false, description: 'TELEGRAM_BOT_TOKEN is missing or invalid.' };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await response.json()) as { ok?: boolean; description?: string };
    if (!response.ok || !data.ok) {
      return {
        ok: false,
        description: data.description ?? `HTTP ${response.status}`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, description: 'Telegram API request failed or timed out.' };
  }
}

function buildRequestActionKeyboard(
  record: StoredRecoveryRequest,
  includeBackToList = false,
): InlineButton[][] {
  const rows: InlineButton[][] = [
    [
      { text: 'View Request', callback_data: `req:view:${record.id}` },
      { text: 'Mark as Reviewing', callback_data: `req:status:review:${record.id}` },
    ],
    [
      { text: 'Resolved', callback_data: `req:status:resolve:${record.id}` },
      { text: 'Rejected', callback_data: `req:status:reject:${record.id}` },
    ],
  ];

  const publicUrl = getPublicWebsiteUrl();
  const extraRow: InlineButton[] = [];
  if (includeBackToList) {
    extraRow.push({ text: 'Back to Requests', callback_data: 'reqs:page:1' });
  }
  if (publicUrl) {
    extraRow.push({ text: 'Open Website', url: publicUrl });
  }
  if (extraRow.length > 0) {
    rows.push(extraRow);
  }
  return rows;
}

function formatRecoveryMessage(record: StoredRecoveryRequest, heading: string): string {
  return [
    heading,
    '',
    `Request ID: ${record.requestNumber}`,
    `Status: ${record.status}`,
    `PUBG UID: ${record.uid}`,
    `Player Nickname: ${record.nickname}`,
    `Login Provider: ${record.previousLoginMethod}`,
    `Issue: ${record.currentIssue}`,
    `Created Date: ${record.accountCreatedDate}`,
    `Last Login: ${record.lastLoginDate}`,
    `Contact Email: ${record.contactEmail}`,
    `Submission Date: ${record.createdAt}`,
    '',
    'Problem Description:',
    record.problemDescription.slice(0, 1200),
  ].join('\n');
}

function buildStartKeyboard(): InlineButton[][] {
  const rows: InlineButton[][] = [
    [
      { text: 'Latest Requests', callback_data: 'reqs:page:1' },
      { text: 'Recovery Stats', callback_data: 'menu:stats' },
    ],
    [
      { text: 'System Status', callback_data: 'menu:status' },
      { text: 'Help & Commands', callback_data: 'menu:help' },
    ],
  ];
  const publicUrl = getPublicWebsiteUrl();
  if (publicUrl) {
    rows.push([{ text: 'Open Recovery Website', url: publicUrl }]);
  }
  return rows;
}

function getHelpText(): string {
  return [
    'PUBG Mobile Account Recovery — Admin Bot Commands',
    '',
    '/start — Show welcome menu and quick actions',
    '/help — Display all available bot commands',
    '/stats — View total, pending, reviewing, resolved, and rejected counts',
    '/requests — Browse latest recovery requests with pagination',
    '/status — Check Express server and Firebase Firestore status',
    '',
    'Security Reminder: This bot never collects passwords, OTPs, or authentication tokens.',
  ].join('\n');
}

async function buildStatsPayload(): Promise<{
  text: string;
  reply_markup: { inline_keyboard: InlineButton[][] };
}> {
  const stats = await getRecoveryStats();
  const text = [
    'Recovery Request Statistics',
    '',
    `Total Requests: ${stats.total}`,
    `Pending: ${stats.pending}`,
    `Under Review: ${stats.underReview}`,
    `Resolved: ${stats.resolved}`,
    `Rejected: ${stats.rejected}`,
  ].join('\n');

  return {
    text,
    reply_markup: {
      inline_keyboard: [
        [
          { text: 'Refresh Stats', callback_data: 'menu:stats' },
          { text: 'Latest Requests', callback_data: 'reqs:page:1' },
        ],
      ],
    },
  };
}

async function buildStatusPayload(): Promise<{
  text: string;
  reply_markup: { inline_keyboard: InlineButton[][] };
}> {
  const health = await checkStorageHealth();
  const uptimeSec = Math.floor(process.uptime());
  const text = [
    'System & Database Status',
    '',
    'Backend Server: Online (Express.js)',
    `Process Uptime: ${uptimeSec}s`,
    `Database Mode: ${health.mode === 'firestore' ? 'Firebase Firestore' : 'Local JSON Store (Fallback)'}`,
    `Database Connection: ${health.connected ? 'Connected' : 'Disconnected'} (${health.latencyMs}ms)`,
    ...(health.error ? [`Error: ${health.error}`] : []),
  ].join('\n');

  return {
    text,
    reply_markup: {
      inline_keyboard: [[{ text: 'Re-check Status', callback_data: 'menu:status' }]],
    },
  };
}

async function buildRequestsPagePayload(page: number): Promise<{
  text: string;
  reply_markup: { inline_keyboard: InlineButton[][] };
}> {
  const data = await listRecoveryRequestsPaginated(page, 5);
  if (data.total === 0) {
    return {
      text: 'No recovery requests have been submitted yet.',
      reply_markup: {
        inline_keyboard: [[{ text: 'Refresh', callback_data: 'reqs:page:1' }]],
      },
    };
  }

  const lines = [
    `Latest Recovery Requests (Page ${data.page} of ${data.totalPages} · Total: ${data.total})`,
    '',
  ];

  const itemButtons: InlineButton[][] = [];
  for (const item of data.items) {
    lines.push(
      `• ${item.requestNumber} | UID ${item.uid} | ${item.nickname} — [${item.status}]`,
    );
    itemButtons.push([
      {
        text: `Manage ${item.requestNumber} (${item.status})`,
        callback_data: `req:view:${item.id}`,
      },
    ]);
  }

  const navRow: InlineButton[] = [];
  if (data.page > 1) {
    navRow.push({ text: 'Prev', callback_data: `reqs:page:${data.page - 1}` });
  }
  navRow.push({ text: 'Refresh', callback_data: `reqs:page:${data.page}` });
  if (data.page < data.totalPages) {
    navRow.push({ text: 'Next', callback_data: `reqs:page:${data.page + 1}` });
  }
  itemButtons.push(navRow);

  return {
    text: lines.join('\n'),
    reply_markup: { inline_keyboard: itemButtons },
  };
}

export async function notifyAdminsNewRecoveryRequest(
  record: StoredRecoveryRequest,
): Promise<void> {
  const token = getBotToken();
  const recipients = getAuthorizedAdminIds();
  if (!token || recipients.size === 0) {
    return;
  }

  const text = formatRecoveryMessage(
    record,
    'New PUBG Mobile Account Recovery Request',
  );
  const replyMarkup = {
    inline_keyboard: buildRequestActionKeyboard(record, false),
  };

  await Promise.all(
    Array.from(recipients).map((chatId) =>
      callTelegramApi('sendMessage', {
        chat_id: chatId,
        text,
        reply_markup: replyMarkup,
        disable_web_page_preview: true,
      }),
    ),
  );
}

export async function registerTelegramWebhook(
  webhookUrl: string,
): Promise<{ ok: boolean; description?: string }> {
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secretToken || secretToken.length < 12) {
    return {
      ok: false,
      description: 'TELEGRAM_WEBHOOK_SECRET must be set (at least 12 characters).',
    };
  }
  return callTelegramApi('setWebhook', {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ['message', 'callback_query'],
  });
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  if (update.message) {
    const msg = update.message;
    const chatId = msg.chat.id;
    const userId = msg.from?.id;

    if (!isAuthorizedTelegramAdmin(userId, chatId)) {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: 'Access denied. Only authorized administrator Telegram IDs can use this bot.',
      });
      return;
    }

    const rawText = (msg.text ?? '').trim();
    const command = rawText.split(/\s+/)[0]?.split('@')[0]?.toLowerCase() ?? '';

    if (command === '/start') {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: [
          'Welcome to PUBG Mobile Account Recovery Admin Console',
          '',
          'Manage incoming player recovery requests, monitor Firestore statistics, and update case statuses directly from Telegram.',
          '',
          'Independent Assistance Notice: Never collect or request passwords, OTPs, or authentication tokens.',
        ].join('\n'),
        reply_markup: { inline_keyboard: buildStartKeyboard() },
      });
      return;
    }

    if (command === '/help') {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: getHelpText(),
        reply_markup: { inline_keyboard: buildStartKeyboard() },
      });
      return;
    }

    if (command === '/stats') {
      const payload = await buildStatsPayload();
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        ...payload,
      });
      return;
    }

    if (command === '/status') {
      const payload = await buildStatusPayload();
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        ...payload,
      });
      return;
    }

    if (command === '/requests') {
      const payload = await buildRequestsPagePayload(1);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        ...payload,
      });
      return;
    }

    await callTelegramApi('sendMessage', {
      chat_id: chatId,
      text: 'Unknown command. Send /help to see available admin commands.',
    });
    return;
  }

  if (update.callback_query) {
    const query = update.callback_query;
    const userId = query.from.id;
    const chatId = query.message?.chat.id;
    const messageId = query.message?.message_id;

    if (!isAuthorizedTelegramAdmin(userId, chatId)) {
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
        text: 'Unauthorized: admin access required.',
        show_alert: true,
      });
      return;
    }

    const data = query.data ?? '';

    if (data === 'menu:stats' && chatId && messageId) {
      const payload = await buildStatsPayload();
      await callTelegramApi('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        ...payload,
      });
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
        text: 'Stats refreshed.',
      });
      return;
    }

    if (data === 'menu:status' && chatId && messageId) {
      const payload = await buildStatusPayload();
      await callTelegramApi('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        ...payload,
      });
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
        text: 'System status checked.',
      });
      return;
    }

    if (data === 'menu:help' && chatId && messageId) {
      await callTelegramApi('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: getHelpText(),
        reply_markup: { inline_keyboard: buildStartKeyboard() },
      });
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
      });
      return;
    }

    if (data.startsWith('reqs:page:') && chatId && messageId) {
      const pageNum = Number(data.slice('reqs:page:'.length)) || 1;
      const payload = await buildRequestsPagePayload(pageNum);
      await callTelegramApi('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        ...payload,
      });
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
      });
      return;
    }

    if (data.startsWith('req:view:') && chatId && messageId) {
      const reqId = data.slice('req:view:'.length);
      const record = await findRecoveryRequestById(reqId);
      if (!record) {
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: query.id,
          text: 'Recovery request not found.',
          show_alert: true,
        });
        return;
      }
      await callTelegramApi('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: formatRecoveryMessage(record, 'Recovery Request Details'),
        reply_markup: {
          inline_keyboard: buildRequestActionKeyboard(record, true),
        },
      });
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
        text: `Viewing ${record.requestNumber}`,
      });
      return;
    }

    if (data.startsWith('req:status:') && chatId && messageId) {
      const parts = data.split(':');
      const action = parts[2];
      const reqId = parts[3];

      const statusMap: Record<string, RecoveryStatus> = {
        review: 'Under Review',
        resolve: 'Resolved',
        reject: 'Rejected',
      };
      const nextStatus = action ? statusMap[action] : undefined;
      if (!nextStatus || !reqId) {
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: query.id,
          text: 'Invalid action.',
        });
        return;
      }

      const updated = await updateRecoveryRequestRecord(reqId, {
        status: nextStatus,
      });
      if (!updated) {
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: query.id,
          text: 'Recovery request not found.',
          show_alert: true,
        });
        return;
      }

      await callTelegramApi('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: formatRecoveryMessage(
          updated,
          `Recovery Request Updated (${updated.status})`,
        ),
        reply_markup: {
          inline_keyboard: buildRequestActionKeyboard(updated, true),
        },
      });
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: query.id,
        text: `${updated.requestNumber} marked as ${updated.status}.`,
      });
      return;
    }

    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: query.id,
    });
  }
}
