# Shop sessions

Run `npx tsx --test apps/api/tests/auth.test.ts` separately from the existing suite.
Use DATA_MODE=demo for local checks. Set AUTH_MODE=enforce for access control.
The default off mode preserves existing API access, including direct calls without login.
The login endpoints verify credentials in both modes. Set a private, randomly generated
AUTH_SECRET on the server. All Vercel instances need the same stable secret. Enforced
production startup fails without it. Local ephemeral secrets expire on restart.

A bearer token contains base64url JSON (sub, role, shopId, optional partyId, iat and exp
in seconds), a dot and an HMAC-SHA256 signature. Shop sessions last 12 hours and
customer sessions last 30 days. Logout discards the client token. Signed copies
remain valid until expiration. Keep invite URLs, PINs and authorization headers out
of logs. Use HTTPS and configure proxy access logs to redact join and khata paths.

Enforcement covers root and /api routes. Health, public khata links and login
endpoints stay reachable. Session introspection validates its own bearer token.
Customer sessions can only read their own /api/me resources. Employee mode remains
a server-side shop setting. Owner checks share the Settings PIN and five-minute
lockout after five failures. Customer attempts are limited by IP and invite to
five failures per ten minutes per process. Use shared edge rate limits on multi-instance
deployments. Initialize the owner PIN privately before exposing a new shop.

Archiving preserves balances, existing public khata links and voice entry behavior.
An archived party can still receive voice entries.

## Deployment

Apply migrations through 008_customer_access.sql before using customer management
or first-time Supabase setup. The new RPCs require the server's service role.
When the configured store is unavailable, authentication fails closed. A temporary
fallback shop cannot be used to set a replacement PIN for an existing database.
Use DATA_MODE=demo for a disposable local store. Owners can still use the existing
Settings page to change their PIN. Set PUBLIC_BASE_URL to the public web origin.

Short codes are random, stored as SHA-256 digests, single use and expire in seven
days. The separately supplied join URL uses the permanent existing khata token.
Do not publish the URL or retain it in request logs. A correct phone suffix is
required before disclosing archive status. Archive blocks customer sign-in and
portal reads until restore. Payment and reminder links only open after a user action.

AUTH_MODE=enforce protects the Hono API. It does not replace the existing database
policies or restrict direct database access. In particular, migration 004 allows
anonymous access to the seeded demo shop. Review that policy before handling
real customer data. Never put the service key or AUTH_SECRET into a VITE variable.
Keep the existing public /k endpoint separate from the authenticated portal.
Owner preview uses /api/me/*?preview=<party-id>. Customer sessions ignore that
parameter. Spending covers the current Indian calendar month and five prior
months, counts active sales for purchase splits and payment_in for repayments.
