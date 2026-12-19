# Customer access and login

The first page is /login. A shopkeeper sets a 4–6 digit PIN once and signs in
with the same PIN used by Settings. Set it privately before opening public access.
The people icon opens Users, account details and sign out. Lock hides the shop and
requires PIN re-entry. The same lock activates after ten idle minutes.

The API defaults to AUTH_MODE=off. That mode allows direct access to existing
shop APIs without credentials. For local development only, VITE_SKIP_LOGIN=1
skips the login page when the dev server confirms off mode. Customer pages require
a session or a shopkeeper preview. Set AUTH_MODE=enforce and configure a stable
server-side AUTH_SECRET for production and every Vercel instance. See
[API setup and security](../api/auth.md) for deployment prerequisites.

Sessions carry signed base64url JSON with an HMAC-SHA256 signature. The shopkeeper
lifetime is 12 hours and the customer lifetime is 30 days. The browser uses memory
and sessionStorage. Remember me opts into localStorage, which is appropriate only
on a trusted device. A storage exception leaves the current in-memory session usable.
Locking hides the UI. Signing out or receiving a 401 clears local login state.
Authenticated shop reads bypass the PWA runtime cache.

Customers can sign in using a khata link's token or a one-use code and the last
four phone digits. A code lasts seven days. A link reuses the existing khata token
and remains usable after the code expires. Five failed credentials limit the IP
and invite for ten minutes. Five incorrect owner PINs lock the shop for five minutes.
The customer portal omits shop totals, raw dictation, other customers and voice
controls. The bannered preview is read-only and uses the shopkeeper session.

Archive preserves the ledger and hides a customer from active lists. Existing
public khata links remain usable. The parser still knows archived names, so a
shopkeeper can still record voice entries for archived customers.
