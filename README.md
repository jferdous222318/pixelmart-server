# PixelMart Server

Express, TypeScript and MongoDB API for the PixelMart digital marketplace.

- Live API: https://pixelmart-server-coral.vercel.app
- Client repository: https://github.com/jferdous222318/pixelmart-client

## Features

- Better Auth with email/password and Google login
- Admin, seller and buyer roles checked on every private route
- Product search, filters, sorting and pagination in MongoDB
- Private file storage and downloads for paid orders only
- Stripe checkout, payment confirmation and webhook
- AI product recommendations with Google Gemini
- Dashboard numbers from MongoDB aggregation

## Run it locally

1. Copy `.env.example` to `.env` and fill in the values.
2. Run `npm install`, then `npm run seed-categories`.
3. Run `npm run dev`.
4. Register an account on the client, then run `npm run make-admin -- your@email.com`.

`GOOGLE_*`, `STRIPE_WEBHOOK_SECRET` and `GEMINI_API_KEY` can be empty. The features that need them stay off.

## How Express checks the login

1. Better Auth creates a session in MongoDB and sends a signed, HTTP-only cookie.
2. `verifyToken` passes the request headers to `auth.api.getSession()`. Better Auth checks the signature and finds the session.
3. A missing, invalid or expired session returns 401. A blocked user gets 403.
4. `verifyAdmin`, `verifySeller` and `verifyBuyer` read the role from that session, never from the request body.
5. Queries also filter by the session user ID, so users only reach their own data.

## Collections

`user`, `categories`, `products`, `orders`, `payments`, `reviews`. Better Auth adds `session`, `account` and `verification`. Product files use GridFS storage (`productFiles`).

## Packages

express, mongodb, better-auth, stripe, zod, cors, dotenv