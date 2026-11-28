import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  checkStorageHealth,
  createRecoveryRequestRecord,
  createSupportTicketRecord,
  findActiveDuplicateByUid,
  findRecoveryRequestByNumber,
  getAdminCredential,
  listRecoveryRequests,
  listSupportTickets,
  type RecoveryStatus,
  saveAdminCredential,
  type StoredRecoveryRequest,
  type StoredSupportTicket,
  type SupportTicketStatus,
  updateRecoveryRequestRecord,
  updateSupportTicketRecord,
} from './server/storage.ts';
import {
  handleTelegramUpdate,
  notifyAdminsNewRecoveryRequest,
  registerTelegramWebhook,
  type TelegramUpdate,
  verifyTelegramWebhookSecret,
} from './server/telegram.ts';

dotenv.config();

const ALLOWED_LOGIN_METHODS = new Set([
  'Google Play Games',
  'Apple ID / Game Center',
  'Facebook',
  'X (Twitter)',
  'VK',
  'Phone / Email Link',
  'Guest Account',
]);

const ALLOWED_LOGIN_ISSUES = new Set([
  'Hacked or Stolen Account',
  'Lost Access to Linked Social Account',
  'Unlinked or Overwritten Login Method',
  '2FA or Device Verification Lockout',
  'Account Suspended or Compromised',
  'Lost Guest Account After Device Switch',
]);

const ALLOWED_RECOVERY_STATUSES = new Set<RecoveryStatus>([
  'Pending',
  'Under Review',
  'Resolved',
  'Rejected',
]);

const ALLOWED_TICKET_STATUSES = new Set<SupportTicketStatus>([
  'Open',
  'In Progress',
  'Closed',
]);

const FORBIDDEN_CREDENTIAL_KEYS = new Set([
  'password',
  'passcode',
  'otp',
  'otpcode',
  'verificationcode',
  'authtoken',
  'token',
  'secret',
  'pin',
]);

const SESSION_SECRET_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const revokedTokenIds = new Set<string>();
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function getEnvAdminPasscode(): string | null {
  const val = process.env.ADMIN_PASSCODE?.trim();
  return val && val.length > 0 ? val : null;
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyScryptPassword(
  password: string,
  cred: { salt: string; hash: string },
): boolean {
  const candidate = crypto.scryptSync(password, cred.salt, 64);
  const stored = Buffer.from(cred.hash, 'hex');
  if (candidate.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, stored);
}

function verifyEnvPasscode(password: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload {
  role: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

function signAdminToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    role: 'admin',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + 60 * 60 * 12,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifyAdminToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(encodedPayload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as TokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.role !== 'admin' || typeof payload.exp !== 'number' || payload.exp < now) {
      return null;
    }
    if (revokedTokenIds.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired administrator session.' });
    return;
  }
  next();
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

function generateCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${suffix}`;
}

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = new Date();
  today.setUTCHours(23, 59, 59, 999);
  return parsed.getTime() <= today.getTime();
}

function isValidEmail(email: string): boolean {
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function toPublicRecoveryView(item: StoredRecoveryRequest) {
  return {
    id: item.id,
    requestNumber: item.requestNumber,
    uid: item.uid,
    nickname: item.nickname,
    previousLoginMethod: item.previousLoginMethod,
    currentIssue: item.currentIssue,
    accountCreatedDate: item.accountCreatedDate,
    lastLoginDate: item.lastLoginDate,
    maskedEmail: maskEmail(item.contactEmail),
    status: item.status,
    adminNotes: item.adminNotes,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function handleCreateRecoveryRequest(req: Request, res: Response) {
  const ip = req.ip ?? 'unknown';
  if (!checkRateLimit(`recover:${ip}`, 15, 10 * 60 * 1000)) {
    res.status(429).json({
      error: 'Too many submissions. Please wait a few minutes and try again.',
    });
    return;
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Invalid request payload.' });
    return;
  }

  const body = req.body as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (FORBIDDEN_CREDENTIAL_KEYS.has(key.toLowerCase())) {
      res.status(400).json({
        error: 'Security policy: never submit passwords, OTP codes, or authentication tokens.',
      });
      return;
    }
  }

  const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
  const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
  const previousLoginMethod =
    typeof body.previousLoginMethod === 'string' ? body.previousLoginMethod.trim() : '';
  const currentIssue =
    typeof body.currentIssue === 'string' ? body.currentIssue.trim() : '';
  const accountCreatedDate =
    typeof body.accountCreatedDate === 'string' ? body.accountCreatedDate.trim() : '';
  const lastLoginDate =
    typeof body.lastLoginDate === 'string' ? body.lastLoginDate.trim() : '';
  const contactEmail =
    typeof body.contactEmail === 'string' ? body.contactEmail.trim() : '';
  const problemDescription =
    typeof body.problemDescription === 'string' ? body.problemDescription.trim() : '';
  const acknowledgedDisclaimer = body.acknowledgedDisclaimer === true;

  if (!/^\d{6,14}$/.test(uid)) {
    res.status(400).json({
      error: 'Please enter a valid numeric PUBG Player ID (UID) between 6 and 14 digits.',
    });
    return;
  }
  if (nickname.length < 2 || nickname.length > 32) {
    res.status(400).json({
      error: 'In-game nickname must be between 2 and 32 characters.',
    });
    return;
  }
  if (!ALLOWED_LOGIN_METHODS.has(previousLoginMethod)) {
    res.status(400).json({ error: 'Please select a valid previous linked login method.' });
    return;
  }
  if (!ALLOWED_LOGIN_ISSUES.has(currentIssue)) {
    res.status(400).json({ error: 'Please select a valid current login issue.' });
    return;
  }
  if (!isValidIsoDate(accountCreatedDate)) {
    res.status(400).json({
      error: 'Please provide a valid approximate account creation date (not in the future).',
    });
    return;
  }
  if (!isValidIsoDate(lastLoginDate)) {
    res.status(400).json({
      error: 'Please provide a valid last successful login date (not in the future).',
    });
    return;
  }
  if (lastLoginDate < accountCreatedDate) {
    res.status(400).json({
      error: 'Last successful login date cannot be earlier than the account creation date.',
    });
    return;
  }
  if (!isValidEmail(contactEmail)) {
    res.status(400).json({ error: 'Please provide a valid contact email address.' });
    return;
  }
  if (problemDescription.length < 30 || problemDescription.length > 2000) {
    res.status(400).json({
      error: 'Detailed explanation must be between 30 and 2,000 characters.',
    });
    return;
  }
  if (!acknowledgedDisclaimer) {
    res.status(400).json({
      error: 'Please acknowledge the independent assistance disclaimer before submitting.',
    });
    return;
  }

  try {
    // Duplicate request protection: prevent multiple open cases for the same UID
    const duplicate = await findActiveDuplicateByUid(uid);
    if (duplicate) {
      res.status(409).json({
        error: `An active recovery request (${duplicate.requestNumber}) for PUBG UID ${uid} is already ${duplicate.status}. Please check its status instead of submitting a duplicate.`,
        existingRequestNumber: duplicate.requestNumber,
      });
      return;
    }

    let requestNumber = generateCode('PMR');
    for (let attempt = 0; attempt < 5; attempt++) {
      const conflict = await findRecoveryRequestByNumber(requestNumber);
      if (!conflict) break;
      requestNumber = generateCode('PMR');
    }

    const now = new Date().toISOString();
    const record: StoredRecoveryRequest = {
      id: crypto.randomUUID(),
      requestNumber,
      uid,
      nickname,
      previousLoginMethod,
      currentIssue,
      accountCreatedDate,
      lastLoginDate,
      contactEmail,
      problemDescription,
      status: 'Pending',
      adminNotes: '',
      createdAt: now,
      updatedAt: now,
    };

    await createRecoveryRequestRecord(record);
    await notifyAdminsNewRecoveryRequest(record);

    res.status(201).json({
      request: toPublicRecoveryView(record),
    });
  } catch (err) {
    console.error(
      'Failed to store recovery request:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    res.status(500).json({
      error: 'Unable to save recovery request right now. Please try again shortly.',
    });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const health = await checkStorageHealth();
    res.status(health.connected ? 200 : 503).json({
      ok: health.connected,
      storage: health.mode,
      latencyMs: health.latencyMs,
    });
  });

  // Telegram Bot Webhook (verified via X-Telegram-Bot-Api-Secret-Token)
  app.post('/api/telegram/webhook', async (req: Request, res: Response) => {
    if (!process.env.TELEGRAM_WEBHOOK_SECRET?.trim()) {
      res.status(503).json({ error: 'Telegram webhook secret is not configured.' });
      return;
    }

    const headerSecret = req.get('x-telegram-bot-api-secret-token');
    if (!verifyTelegramWebhookSecret(headerSecret)) {
      res.status(401).json({ error: 'Invalid Telegram webhook secret.' });
      return;
    }

    const update = req.body as TelegramUpdate;
    try {
      await handleTelegramUpdate(update);
      res.json({ ok: true });
    } catch (err) {
      console.error(
        'Telegram webhook error:',
        err instanceof Error ? err.message : 'Unknown error',
      );
      res.status(500).json({ ok: false });
    }
  });

  // Protected Admin: Register Telegram webhook URL on demand
  app.post('/api/telegram/setup-webhook', requireAdmin, async (req: Request, res: Response) => {
    const envUrl = process.env.APP_URL?.trim();
    const candidateBase =
      envUrl && envUrl !== 'MY_APP_URL'
        ? envUrl.replace(/\/$/, '')
        : `${req.protocol}://${req.get('host')}`;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(`${candidateBase}/api/telegram/webhook`);
      if (parsedUrl.protocol !== 'https:') {
        res.status(400).json({
          error: 'Telegram requires an HTTPS URL for webhooks. Deploy to Render or set an HTTPS APP_URL.',
        });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Invalid APP_URL configured for webhook registration.' });
      return;
    }

    const result = await registerTelegramWebhook(parsedUrl.toString());
    if (!result.ok) {
      res.status(400).json({
        error: result.description ?? 'Failed to register Telegram webhook.',
      });
      return;
    }

    res.json({
      ok: true,
      webhookUrl: parsedUrl.toString(),
    });
  });

  // Public: Submit a recovery request (/api/recovery and alias /api/recovery-requests)
  app.post('/api/recovery', (req: Request, res: Response) => {
    void handleCreateRecoveryRequest(req, res);
  });
  app.post('/api/recovery-requests', (req: Request, res: Response) => {
    void handleCreateRecoveryRequest(req, res);
  });

  // Public: Check recovery status by Request Number (and optional UID verification)
  app.get('/api/recovery-requests/status', async (req: Request, res: Response) => {
    const requestNumberRaw =
      typeof req.query.requestNumber === 'string'
        ? req.query.requestNumber.trim().toUpperCase()
        : '';
    const uidRaw = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';

    if (!/^PMR-[A-Z0-9]{6,10}$/.test(requestNumberRaw)) {
      res.status(400).json({
        error: 'Enter a valid recovery request number (for example, PMR-A1B2C3).',
      });
      return;
    }

    try {
      const match = await findRecoveryRequestByNumber(requestNumberRaw);
      if (!match) {
        res.status(404).json({ error: 'No recovery request was found with that request number.' });
        return;
      }

      if (uidRaw && match.uid !== uidRaw) {
        res.status(404).json({
          error: 'The provided Player UID does not match that recovery request number.',
        });
        return;
      }

      res.json({
        request: toPublicRecoveryView(match),
      });
    } catch {
      res.status(500).json({ error: 'Unable to query recovery status right now.' });
    }
  });

  // Public: Submit a support ticket
  app.post('/api/support-tickets', async (req: Request, res: Response) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`support:${ip}`, 15, 10 * 60 * 1000)) {
      res.status(429).json({
        error: 'Too many support requests. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const requestNumber =
      typeof body.requestNumber === 'string' ? body.requestNumber.trim().toUpperCase() : '';
    const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2 to 80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (requestNumber && !/^PMR-[A-Z0-9]{6,10}$/.test(requestNumber)) {
      res.status(400).json({
        error: 'Optional request number must follow the PMR-XXXXXX format.',
      });
      return;
    }
    if (uid && !/^\d{6,14}$/.test(uid)) {
      res.status(400).json({ error: 'Optional PUBG UID must be 6 to 14 digits.' });
      return;
    }
    if (topic.length < 3 || topic.length > 100) {
      res.status(400).json({ error: 'Please choose or enter a support topic.' });
      return;
    }
    if (message.length < 15 || message.length > 2000) {
      res.status(400).json({
        error: 'Support message must be between 15 and 2,000 characters.',
      });
      return;
    }

    try {
      const ticketNumber = generateCode('SUP');
      const now = new Date().toISOString();

      const ticket: StoredSupportTicket = {
        id: crypto.randomUUID(),
        ticketNumber,
        name,
        email,
        ...(requestNumber ? { requestNumber } : {}),
        ...(uid ? { uid } : {}),
        topic,
        message,
        status: 'Open',
        adminReply: '',
        createdAt: now,
        updatedAt: now,
      };

      await createSupportTicketRecord(ticket);

      res.status(201).json({
        ticket: {
          ticketNumber: ticket.ticketNumber,
          status: ticket.status,
          createdAt: ticket.createdAt,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to submit support message right now.' });
    }
  });

  // Admin Auth: Check setup & session status
  app.get('/api/admin/auth/status', async (req: Request, res: Response) => {
    try {
      const envPasscode = getEnvAdminPasscode();
      const storedCred = envPasscode ? null : await getAdminCredential();
      const needsSetup = !envPasscode && !storedCred;
      const token = extractBearerToken(req);
      const authenticated = token ? verifyAdminToken(token) !== null : false;

      res.json({
        needsSetup,
        configuredViaEnv: Boolean(envPasscode),
        authenticated,
      });
    } catch {
      res.status(500).json({ error: 'Unable to check administrator status.' });
    }
  });

  // Admin Auth: One-time first-run password setup
  app.post('/api/admin/auth/setup', async (req: Request, res: Response) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`admin-setup:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many setup attempts. Please wait a few minutes.' });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    if (envPasscode) {
      res.status(409).json({
        error: 'Administrator passcode is already configured via server environment.',
      });
      return;
    }

    try {
      const existingCred = await getAdminCredential();
      if (existingCred) {
        res.status(409).json({ error: 'Administrator password has already been claimed.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const password = typeof body.password === 'string' ? body.password : '';
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({
          error: 'Administrator password must be between 8 and 128 characters.',
        });
        return;
      }

      const { salt, hash } = hashPassword(password);
      await saveAdminCredential({
        salt,
        hash,
        createdAt: new Date().toISOString(),
      });

      const token = signAdminToken();
      res.status(201).json({ token });
    } catch {
      res.status(500).json({ error: 'Unable to complete administrator setup.' });
    }
  });

  // Admin Auth: Login
  app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
    const ip = req.ip ?? 'unknown';
    if (!checkRateLimit(`admin-login:${ip}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({
        error: 'Too many login attempts. Please wait 15 minutes before trying again.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password || password.length > 128) {
      res.status(400).json({ error: 'Please enter the administrator password.' });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    if (envPasscode) {
      if (!verifyEnvPasscode(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid administrator password.' });
        return;
      }
      res.json({ token: signAdminToken() });
      return;
    }

    try {
      const cred = await getAdminCredential();
      if (!cred) {
        res.status(409).json({ error: 'Administrator password has not been configured yet.' });
        return;
      }

      if (!verifyScryptPassword(password, cred)) {
        res.status(401).json({ error: 'Invalid administrator password.' });
        return;
      }

      res.json({ token: signAdminToken() });
    } catch {
      res.status(500).json({ error: 'Unable to verify administrator credentials.' });
    }
  });

  // Admin Auth: Logout
  app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyAdminToken(token);
      if (payload) {
        revokedTokenIds.add(payload.jti);
      }
    }
    res.json({ ok: true });
  });

  // Protected Admin: List and search recovery requests
  app.get('/api/admin/recovery-requests', requireAdmin, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.trim() : '';

    try {
      const filtered = await listRecoveryRequests(q, statusFilter);
      res.json({
        requests: filtered.map((item) => ({
          ...item,
          maskedEmail: maskEmail(item.contactEmail),
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load recovery requests.' });
    }
  });

  // Protected Admin: Update recovery request status & notes
  app.patch(
    '/api/admin/recovery-requests/:id',
    requireAdmin,
    async (req: Request, res: Response) => {
      const id = String(req.params.id ?? '');
      const body = req.body as Record<string, unknown>;
      const status =
        typeof body.status === 'string' ? (body.status.trim() as RecoveryStatus) : undefined;
      const adminNotes =
        typeof body.adminNotes === 'string' ? body.adminNotes.trim() : undefined;

      if (status !== undefined && !ALLOWED_RECOVERY_STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }
      if (adminNotes !== undefined && adminNotes.length > 2000) {
        res.status(400).json({ error: 'Admin notes cannot exceed 2,000 characters.' });
        return;
      }

      try {
        const updated = await updateRecoveryRequestRecord(id, { status, adminNotes });
        if (!updated) {
          res.status(404).json({ error: 'Recovery request not found.' });
          return;
        }

        res.json({
          request: {
            ...updated,
            maskedEmail: maskEmail(updated.contactEmail),
          },
        });
      } catch {
        res.status(500).json({ error: 'Unable to update recovery request.' });
      }
    },
  );

  // Protected Admin: List support tickets
  app.get('/api/admin/support-tickets', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const tickets = await listSupportTickets();
      res.json({ tickets });
    } catch {
      res.status(500).json({ error: 'Unable to load support tickets.' });
    }
  });

  // Protected Admin: Update support ticket status & reply
  app.patch(
    '/api/admin/support-tickets/:id',
    requireAdmin,
    async (req: Request, res: Response) => {
      const id = String(req.params.id ?? '');
      const body = req.body as Record<string, unknown>;
      const status =
        typeof body.status === 'string'
          ? (body.status.trim() as SupportTicketStatus)
          : undefined;
      const adminReply =
        typeof body.adminReply === 'string' ? body.adminReply.trim() : undefined;

      if (status !== undefined && !ALLOWED_TICKET_STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid ticket status value.' });
        return;
      }
      if (adminReply !== undefined && adminReply.length > 2000) {
        res.status(400).json({ error: 'Reply notes cannot exceed 2,000 characters.' });
        return;
      }

      try {
        const updated = await updateSupportTicketRecord(id, { status, adminReply });
        if (!updated) {
          res.status(404).json({ error: 'Support ticket not found.' });
          return;
        }

        res.json({ ticket: updated });
      } catch {
        res.status(500).json({ error: 'Unable to update support ticket.' });
      }
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port =
    process.env.NODE_ENV === 'production'
      ? Number(process.env.PORT) || 3000
      : 3000;
  app.listen(port, '0.0.0.0', async () => {
    const health = await checkStorageHealth();
    console.log(
      `Server listening on http://0.0.0.0:${port} [${
        health.mode === 'firestore'
          ? 'Firebase Firestore'
          : 'Local JSON Store (set FIREBASE_* env vars to enable Firestore)'
      }]`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
