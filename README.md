# PUBG Mobile Account Recovery

An independent player assistance platform built with React, Vite, TypeScript, Tailwind CSS, Express.js, Firebase Firestore, and an interactive Telegram Admin Bot.

> **Important Security & Independence Notice**
> - This application is an **independent assistance website**, not affiliated with KRAFTON, Level Infinite, Tencent, or official PUBG Mobile support.
> - **Never collect or submit passwords, OTP codes, verification codes, or social authentication tokens.**
> - Never commit `.env` files, API tokens, or Firebase service account JSON files to GitHub.

---

## Architecture & Endpoints

- **`POST /api/recovery`** (also aliased at `POST /api/recovery-requests`)
  - Validates PUBG UID, nickname, login provider, current issue, dates, contact email, and problem description.
  - Rejects unexpected credential fields (`password`, `otp`, `verificationCode`, `token`, etc.).
  - Enforces **duplicate request protection** (`409 Conflict` if an active `Pending` or `Under Review` case already exists for that UID).
  - Saves the request to Firebase Firestore (`recovery_requests` collection) and sends an instant Telegram alert to authorized admins with inline management buttons (`View Request`, `Mark as Reviewing`, `Resolve`, `Reject`).
- **`GET /api/recovery-requests/status?requestNumber=PMR-XXXXXX`**
  - Public status lookup with masked email output.
- **`POST /api/support-tickets`**
  - Saves Support Center inquiries to Firestore (`support_tickets` collection).
- **`POST /api/telegram/webhook`**
  - Verified via `X-Telegram-Bot-Api-Secret-Token` (`TELEGRAM_WEBHOOK_SECRET`) and restricted to `TELEGRAM_ADMIN_IDS` / `TELEGRAM_CHAT_ID`.
- **`POST /api/telegram/setup-webhook`** *(Admin Protected)*
  - Registers the HTTPS webhook with Telegram Bot API (`setWebhook`) using `APP_URL` and `TELEGRAM_WEBHOOK_SECRET`.
- **`GET /api/health`**
  - Render health check returning backend and Firestore connection status.

---

## Telegram Admin Bot Commands

Only Telegram user IDs listed in `TELEGRAM_ADMIN_IDS` (or `TELEGRAM_CHAT_ID`) can execute commands or tap inline action buttons:

| Command | Description |
| :--- | :--- |
| `/start` | Welcome message with inline quick-action keyboard |
| `/help` | Display all available bot commands |
| `/stats` | Show total, pending, under review, resolved, and rejected request counts |
| `/requests` | Browse latest recovery requests with pagination (`Prev` / `Next`) and manage buttons |
| `/status` | Check backend Express server and Firebase Firestore live connection status |

When a new request is submitted on the website, the bot notifies the admin(s) with inline buttons to **View Request**, **Mark as Reviewing**, **Resolve**, or **Reject** — updating Firestore immediately and reflecting on the website's Recovery Status page and Admin Dashboard.

---

## 1. Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Configure your local `.env` values:
   - `ADMIN_PASSCODE`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
   - `TELEGRAM_ADMIN_ID` (primary Telegram numeric admin ID; optional `TELEGRAM_ADMIN_IDS` for multiple IDs)
   - `TELEGRAM_WEBHOOK_SECRET` (random 16+ character string)
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
4. Start the full-stack server:
   ```bash
   npm run dev
   ```

---

## 2. Firebase Firestore Setup

1. Open [Firebase Console](https://console.firebase.google.com/) and create/select your project.
2. Enable **Cloud Firestore** in Production mode.
3. Go to **Project Settings → Service Accounts → Generate new private key**.
4. **Never commit the JSON key file to GitHub.** Copy these fields into `.env` or Render Environment Variables:
   - `project_id` → `FIREBASE_PROJECT_ID`
   - `client_email` → `FIREBASE_CLIENT_EMAIL`
   - `private_key` → `FIREBASE_PRIVATE_KEY`

---

## 3. Telegram Bot & Webhook Setup

1. Create/manage your bot via `@BotFather` to get `TELEGRAM_BOT_TOKEN`.
   - *Security tip:* If a bot token was ever pasted into chat, run `/revoke` in `@BotFather` immediately and use the new token.
2. Get your numeric Telegram user/chat ID (via `@userinfobot`) and set `TELEGRAM_CHAT_ID` and `TELEGRAM_ADMIN_IDS`.
3. Generate a strong random `TELEGRAM_WEBHOOK_SECRET` (for example: `openssl rand -hex 24`).
4. After deploying to Render (HTTPS), register the webhook in **one of two ways**:
   - **Option A (Web Admin Console):** Sign in to `/admin` on your deployed site and click **Sync Telegram Bot**.
   - **Option B (cURL):**
     ```bash
     curl -X POST "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook" \
       -H "Content-Type: application/json" \
       -d '{"url":"https://<your-render-domain>.onrender.com/api/telegram/webhook","secret_token":"<YOUR_TELEGRAM_WEBHOOK_SECRET>","allowed_updates":["message","callback_query"]}'
     ```

---

## 4. Connect & Push to GitHub

```bash
git init -b main
git add .
git status   # Verify .env and private credential JSON files are NOT listed
git commit -m "PUBG Mobile Account Recovery with Firestore and Telegram Bot"
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## 5. Deploy on Render

1. Log in to [Render](https://dashboard.render.com/) and create a **Web Service** (or use **Blueprint** with `render.yaml`).
2. Connect your GitHub repository.
3. Verify build & start commands:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
4. Set all Environment Variables in Render's **Environment** tab:
   - `NODE_ENV` = `production`
   - `APP_URL` = `https://<your-render-service>.onrender.com`
   - `ADMIN_PASSCODE`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
   - `TELEGRAM_ADMIN_IDS`
   - `TELEGRAM_WEBHOOK_SECRET`
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`
5. Once deployed, verify `https://<your-render-service>.onrender.com/api/health` returns `{ "ok": true, "storage": "firestore" }`, then click **Sync Telegram Bot** in the web Admin Console (or run `setWebhook`).
