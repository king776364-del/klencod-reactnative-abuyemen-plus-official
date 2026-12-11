# Architecture for واتساب أبو يمن بلس

## Client
Expo Router app. `app/(tabs)/index.tsx` is an auth gate: loading -> connection error -> login -> profile setup (username) -> main app (chats / new chat / settings). UI pieces live in `components/app/` (`ui`, `auth-screens`, `chat`). Data comes from tRPC (`lib/trpc.ts`) with react-query polling.

## Auth
`constants/oauth.ts` opens the Manus portal in the system browser; the portal returns through the deep link to `app/oauth/callback.tsx`, which exchanges the code at `/api/oauth/mobile` and stores the session token in SecureStore. tRPC sends it as a Bearer token. Production values (apiBaseUrl, appId, oauthPortalUrl) are read from `runtime.config.json` by `app.config.ts`.

## Server
`server/_core/*` (Express, OAuth, cookies, CORS) + `server/routers.ts`: `profile`, `people.find` (exact username), `conversations.list/open`, `messages.list/send/markRead`. Rate limits are in-memory (`server/_core/rateLimit.ts`).

## Database (drizzle / MySQL)
`users` (+ `username`, `phone`), `conversations` (ordered pair low/high id, unique), `direct_messages`. Legacy `chat_threads` / `chat_messages` tables are kept in the schema but unused. Run `pnpm db:push` after pulling these changes to create the new tables.
