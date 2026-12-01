# QuickQuote

QuickQuote helps service businesses move from customer requests to clear quotes and trackable jobs. WhatsApp is an optional sharing channel; customers can use a business page link or QR code.

## Requirements

- Node.js 24.11 or newer
- npm 11 or newer
- PostgreSQL for account and business data

## Workspace

- `client/` — React application served by Vite.
- `server/` — Express API and PostgreSQL access through Prisma.
- `shared/` — Zod schemas and TypeScript types shared by the client and server.

## Get started

1. Install packages from the repository root with `npm install`.
2. Copy `.env.example` to `server/.env` and set a valid PostgreSQL connection string.
3. Run `npm run db:generate` to generate the Prisma client.
4. Run `npm run db:migrate` to apply the database schema.
5. Run `npm run dev` to start the API, web app, and shared-schema watcher.

The API health route is available at `http://127.0.0.1:3000/api/health`. The web app is available at `http://127.0.0.1:5173`.

## Implemented

- Responsive animated landing page with light and dark themes.
- Owner registration and sign-in backed by expiring, revocable server sessions.
- Business profile setup with a unique public page link and generated downloadable QR code.
- Business owners choose whether their phone number appears as a customer call button.
- Separate customer accounts with request history and private session cookies.
- Customer request form on each public business page. Guests can submit without an account; signed-in customers see their activity in one place.
- Estimate access for customer accounts, plus private, expiring guest estimate links with a downloadable QR code.
- Owner request inbox with estimate line items, customer decisions, and job completion actions.
- Private, single-request guest tracking links; guest requests still stay outside account history.
- Optional address/area on requests, optional post-completion ratings and reviews, and customer complaint reporting.
- In-app notifications plus an SMTP email outbox for workflow updates and 30-day reminder notices.
- Three-day-before-expiry reminders, followed by archival at 30 days. Archived requests and estimates remain in history.
- Admin investigation console at `/admin` for cross-business monitoring, complaint review, suspension/reinstatement, and audit records.
- Animated, responsive customer screens with working return-home links and reduced-motion support.

Customers are the only users who can create requests. Business owners respond through the inbox and create estimates.

## Email and administrator setup

- Add SMTP credentials to `server/.env` to deliver queued reminders and workflow messages. In-app notifications work independently.
- After database migrations, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique password of at least 14 characters in `server/.env`, then run `npm run admin:create -w @quickquote/server`. Open `/admin` to sign in.
- Set `PRIVATE_LINK_SECRET` to a random secret of 32 or more characters. Changing it later invalidates existing guest request and estimate links.

## Security notes

- Never commit `.env` files or real secrets.
- API input must be validated on the server.
- Owner routes must enforce business ownership in the API, not only in the UI.
- Customer-facing quote and tracking links must use high-entropy access tokens.
