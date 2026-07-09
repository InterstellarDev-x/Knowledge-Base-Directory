# Authentication & Authorization + Back-Pressure
### Sessions · JWT · OAuth 2.0 · RBAC · API Keys · Back-Pressure

> **How to use this guide:** Auth comes up in every system design interview. When you sketch a system, the interviewer will almost always ask "how do you authenticate users?" or "how do you authorize access?" This file gives you a complete, interview-ready answer for every scenario. Back-pressure is included here because it comes up frequently alongside rate limiting and queue design.

---

## Table of Contents

- [Authentication vs. Authorization](#authentication-vs-authorization)
- [Session-Based Authentication](#session-based-authentication)
- [Token-Based Authentication — JWT](#token-based-authentication--jwt)
- [OAuth 2.0 — Delegated Authorization](#oauth-20--delegated-authorization)
- [API Keys](#api-keys)
- [Authorization — RBAC, ABAC, ReBAC](#authorization--rbac-abac-rebac)
- [Password Storage — How to Store Passwords Safely](#password-storage--how-to-store-passwords-safely)
- [Multi-Factor Authentication (MFA)](#multi-factor-authentication-mfa)
- [Single Sign-On (SSO)](#single-sign-on-sso)
- [Back-Pressure & Flow Control](#back-pressure--flow-control)

---

## Authentication vs. Authorization

These two words are frequently confused. The distinction is fundamental.

**Authentication (AuthN):** Proving you are who you claim to be. "Who are you?"
- Providing a username + password
- Presenting a JWT token
- Using a fingerprint

**Authorization (AuthZ):** Determining what you're allowed to do. "What can you do?"
- Checking if the authenticated user has permission to delete this resource
- Verifying that this API key has access to the billing endpoint
- Ensuring a user can only read their own data, not others'

Authentication always happens before authorization. You first prove who you are, then the system decides what you can do.

---

## Session-Based Authentication

### The story

Session-based auth is the oldest and most intuitive approach. When you log into a website:

1. You submit your username and password
2. The server verifies your credentials against the database
3. The server creates a **session** — a record in the server's memory (or database) containing your user ID, roles, and session metadata
4. The server sends you a **session cookie** containing the session ID (a random, opaque string like `sess_xK9aB7...`)
5. On every subsequent request, your browser automatically sends this cookie
6. The server looks up the session ID in the session store, retrieves your identity and permissions, and processes the request

```
Browser                         Server                     Session Store
  │                               │                              │
  │─── POST /login ───────────────►│                              │
  │    {user, password}           │                              │
  │                               │──── CREATE session ──────────►│
  │                               │◄─── session_id: abc123 ───────│
  │◄── Set-Cookie: sess=abc123 ───│                              │
  │                               │                              │
  │─── GET /dashboard ────────────►│                              │
  │    Cookie: sess=abc123        │──── GET session abc123 ──────►│
  │                               │◄─── {user_id: 42, role: "admin"}
  │◄── 200 OK (dashboard) ────────│
```

### Session store options

**In-memory (single server only):** Session data lives in the server's process memory. Fast. But if you have multiple servers (load balanced), a user might get routed to server B which doesn't have their session from server A. Sessions are lost on server restart. Only viable for single-server setups.

**Database (PostgreSQL, MySQL):** Sessions stored in a `sessions` table. Works across multiple servers. But every request hits the database just for authentication overhead — adds ~5ms to every request.

**Redis (the standard choice):** Sessions stored in Redis (in-memory key-value store with TTL support). Shared across all servers. Fast (~1ms), supports automatic expiry via TTL, can handle millions of sessions per second. This is what most production systems use.

### Session security considerations

**Session ID must be random and long:** A short or predictable session ID can be brute-forced. Minimum 128 bits of entropy (32 random hex characters). Use `crypto/rand`, not `Math.random()`.

**Use `HttpOnly` cookies:** Marks the cookie as inaccessible to JavaScript. Prevents XSS attacks from stealing the session cookie.
```
Set-Cookie: sess=abc123; HttpOnly; Secure; SameSite=Strict
```

**Use `Secure` flag:** Cookie only sent over HTTPS. Prevents leaking session over HTTP.

**`SameSite=Strict` or `Lax`:** Prevents CSRF (Cross-Site Request Forgery) attacks, where a malicious site tricks your browser into sending your cookie to another site.

**Session fixation:** Don't reuse a pre-login session ID after successful login. Create a new session ID on login to prevent an attacker who knew your pre-login session from hijacking your authenticated session.

**Session expiry:** Sessions should expire. Distinguish between:
- **Idle timeout:** Session expires if inactive for N minutes (e.g., 30 minutes for banking)
- **Absolute timeout:** Session expires after N hours regardless of activity (e.g., 24 hours for most apps)

### The scaling limitation

Session-based auth is **stateful on the server side**. The server must store and look up session data for every request. With Redis, this is fast, but it adds infrastructure complexity. For microservices architectures with many independent services, requiring every service to talk to the same session store creates tight coupling. This is where JWTs have an advantage.

---

## Token-Based Authentication — JWT

### The story

What if the server didn't need to look anything up? What if the token itself contained all the information needed to authenticate and authorize the request? That's the idea behind **JWT (JSON Web Token)**.

A JWT is a self-contained token. It carries the user's identity and claims inside itself, cryptographically signed so it can't be tampered with. The server doesn't need a session store — it just verifies the signature.

### JWT structure

A JWT has three parts separated by dots: `header.payload.signature`

**Header:** Specifies the token type and signing algorithm.
```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```

**Payload (claims):** The data you want to carry. Standard claims:
```json
{
  "sub": "user_42",          // subject (user ID)
  "iss": "auth.example.com", // issuer
  "aud": "api.example.com",  // audience (who should accept this token)
  "exp": 1735689600,         // expiration timestamp (Unix time)
  "iat": 1735686000,         // issued-at timestamp
  "role": "admin",           // custom claim
  "email": "alice@example.com" // custom claim
}
```

**Signature:** `HMAC-SHA256(base64(header) + "." + base64(payload), secret_key)`

The signature is computed using a secret key known only to the server. Anyone can read the header and payload (they're just base64-encoded, not encrypted). But they can't forge a valid signature without the secret key.

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
.
eyJzdWIiOiJ1c2VyXzQyIiwicm9sZSI6ImFkbWluIiwiZXhwIjoxNzM1Njg5NjAwfQ
.
SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
```

### JWT authentication flow

```
1. Login:
   Client sends {username, password}
   Server verifies credentials
   Server creates JWT with user claims, signs it
   Server returns JWT to client

2. Subsequent requests:
   Client includes JWT in Authorization header:
   Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...

3. Server validation (no lookup needed):
   Decode JWT header + payload
   Verify signature using secret key
   Check expiration (exp claim)
   Read user ID and role from payload
   → done, no database or Redis call
```

### JWT signing algorithms

**HS256 (HMAC-SHA256):** Uses a shared secret key. The same key signs and verifies. Simple, but every service that needs to verify JWTs must have the secret key. If one service is compromised, all services are compromised.

**RS256 (RSA-SHA256):** Uses a private key to sign, a public key to verify. The auth service keeps the private key secret; all other services have the public key (safe to distribute). This is the standard choice for microservices — only the auth service can issue tokens, but any service can verify them without the signing key.

**ES256 (ECDSA-SHA256):** Like RS256 but uses elliptic curve cryptography. Smaller signatures, faster verification. Preferred over RS256 in modern systems.

### The JWT revocation problem

JWTs are stateless. Once issued, a JWT is valid until it expires — even if the user logs out, changes their password, or is banned. The server has no record of issued tokens to check against.

**This is the most important JWT limitation.** If a JWT is stolen, the attacker can use it until expiration. If you discover a breach, you can't invalidate outstanding tokens.

**Solutions and their trade-offs:**

**Short expiry (access tokens):** Expire access JWTs after 15 minutes. Stolen tokens are valid for at most 15 minutes. Pair with refresh tokens (see below).

**Token blacklist (Redis):** Maintain a set of revoked token IDs in Redis. On every request, check if the token ID (`jti` claim) is in the blacklist. Effective, but reintroduces the statefulness that JWTs were supposed to avoid.

**Access + refresh token pattern (recommended):**
- **Access token:** Short-lived JWT (15 minutes). Used for API calls. Stateless verification.
- **Refresh token:** Long-lived (7–30 days). Stored in the server's database (or Redis). Used only to get new access tokens, not for API calls.

```
Auth Server issues:
  access_token:  JWT, expires in 15 minutes
  refresh_token: opaque random string, stored in DB, expires in 30 days

Normal API call:
  Client sends access_token
  API server verifies JWT signature (no DB call)

Access token expired:
  Client sends refresh_token to /token/refresh
  Auth server validates refresh_token against DB
  Auth server issues new access_token (and optionally rotates refresh_token)
  Client uses new access_token

Logout / revocation:
  Delete refresh_token from DB
  Access tokens still valid until expiry (~15 min)
  → acceptable security window for most applications
```

Refresh token rotation (issue a new refresh token on every use, invalidate the old) makes token theft detectable: if the stolen refresh token is used, the server sees a refresh token it already rotated and can flag it.

### When to use JWT vs. sessions

```
Sessions + Redis:                        JWT:
───────────────────────────────────────  ───────────────────────────────────────
Single server or shared session store    Microservices (no shared state needed)
Need instant revocation                  Stateless verification required
Browser-based apps (cookies are fine)   Mobile apps, SPAs, APIs (Authorization header)
Server controls session lifetime fully   Short-lived tokens acceptable
```

In practice, many systems use both: JWTs for API authentication between services, and session cookies for the browser-facing web application.

---

## OAuth 2.0 — Delegated Authorization

### The story

In 2007, before OAuth existed, if you wanted to import your Gmail contacts into a new app, you'd give the app your Gmail password. The app would then log in to Gmail as you and read your contacts. This is terrible — the app has your password for everything, not just contacts, and you have no way to revoke access without changing your password.

**OAuth 2.0** solves this with **delegated authorization**: you grant an app limited access to a specific resource, without giving it your credentials. The app never sees your password; it only gets a scoped access token.

"Sign in with Google" is OAuth. "Allow this app to read your Spotify playlist" is OAuth. "GitHub Actions accessing your repository" is OAuth.

### OAuth 2.0 Roles

- **Resource Owner:** The user who owns the data (you)
- **Client:** The third-party application that wants access (the app requesting access)
- **Authorization Server:** The server that authenticates the user and issues tokens (Google, GitHub, your own auth server)
- **Resource Server:** The API that holds the data (Gmail API, GitHub API)

### The Authorization Code Flow (the main one)

This is the flow used by web apps and the most secure OAuth flow.

```
1. User clicks "Sign in with Google" in your app (the client)

2. Client redirects user to Google's authorization endpoint:
   https://accounts.google.com/o/oauth2/auth
     ?client_id=your_app_id
     &redirect_uri=https://yourapp.com/callback
     &scope=email profile
     &response_type=code
     &state=random_csrf_token

3. User logs in to Google (if not already) and approves:
   "Allow YourApp to see your name and email?"

4. Google redirects to your callback URL with an authorization code:
   https://yourapp.com/callback?code=4/abc123&state=random_csrf_token

5. Your server exchanges the authorization code for tokens
   (server-to-server, not browser-visible):
   POST https://oauth2.googleapis.com/token
     client_id=your_app_id
     client_secret=your_secret
     code=4/abc123
     grant_type=authorization_code

6. Google responds:
   {
     "access_token": "ya29.xxx",
     "refresh_token": "1//xxx",
     "expires_in": 3600,
     "scope": "email profile",
     "token_type": "Bearer"
   }

7. Your app uses access_token to call Google APIs on behalf of the user:
   GET https://www.googleapis.com/oauth2/v2/userinfo
   Authorization: Bearer ya29.xxx
```

**Why the two-step (code → tokens)?** The authorization code is returned via browser redirect (visible in the URL, browser history). If tokens were returned directly, they'd be exposed. The code is short-lived (60 seconds) and can only be exchanged once, by a server that knows the `client_secret` — which is never exposed to the browser.

### PKCE — Proof Key for Code Exchange

For mobile apps and SPAs (Single Page Applications), there's no server to keep a `client_secret`. PKCE (pronounced "pixie") is an extension that makes the Authorization Code flow secure for public clients:

1. Client generates a random **code_verifier** (high-entropy random string)
2. Client computes `code_challenge = SHA256(code_verifier)` and includes it in the authorization request
3. After getting the authorization code, client includes the `code_verifier` when exchanging for tokens
4. Authorization server verifies `SHA256(code_verifier) == code_challenge`

Even if the authorization code is intercepted (e.g., from a browser redirect), the attacker can't exchange it without knowing the `code_verifier`.

### OAuth scopes

Scopes define exactly what the client is requesting permission for:
```
Google scopes:
  email          → read your email address
  profile        → read your basic profile info
  https://www.googleapis.com/auth/gmail.readonly  → read your Gmail
  https://www.googleapis.com/auth/gmail.send      → send email as you
  https://www.googleapis.com/auth/drive           → full Drive access
```

Users approve specific scopes. An app only asking for `email` can't read your Gmail — the access token won't have that permission.

### OpenID Connect (OIDC) — OAuth for authentication

OAuth 2.0 is an **authorization** framework — it grants access to resources. It was not originally designed for authentication. But "Sign in with Google" is authentication. **OpenID Connect (OIDC)** is a thin identity layer on top of OAuth 2.0 that adds authentication.

OIDC adds an **ID token** (a JWT) that contains claims about the user's identity:
```json
{
  "iss": "https://accounts.google.com",
  "sub": "10769150350006150715113082367",
  "aud": "your_client_id",
  "exp": 1735689600,
  "email": "alice@gmail.com",
  "name": "Alice Smith",
  "picture": "https://lh3.googleusercontent.com/..."
}
```

When building "Sign in with Google":
- **OAuth 2.0 access token:** Used to call Google APIs (get contacts, calendar events, etc.)
- **OIDC ID token:** Used to authenticate the user in your app (confirm who they are)

---

## API Keys

API keys are the simplest form of authentication for machine-to-machine communication (no user involved).

```
GET /api/users HTTP/1.1
X-API-Key: sk_live_4f8d2...
```

### How API keys work

1. The developer requests an API key through a developer portal
2. The server generates a random key, stores its hash in the database (along with the associated user/account and permissions)
3. On each request, the server looks up the key's hash, retrieves the associated account, and authorizes the request

**Never store API keys in plaintext.** Store a SHA-256 hash of the key, similar to password hashing. The original key is shown once (at generation) and never recoverable.

### API key best practices

**Prefix for identification:** Use a prefix to make keys recognizable and scannable:
```
sk_live_4f8d2abc... (Stripe live key)
sk_test_7x9j3def... (Stripe test key)
ghp_9kLm4nOp...    (GitHub Personal Access Token)
```

The prefix also allows automated tools (GitHub secret scanning) to detect accidental commits of API keys.

**Key rotation:** Support creating multiple keys, so old ones can be rotated without downtime. A client creates a new key, migrates to using it, then revokes the old one.

**Scoped keys:** Keys should have minimal permissions. A key for reading data shouldn't be able to delete data.

**Rate limiting per key:** Each key gets its own rate limit quota. This way, a misbehaving client doesn't affect others.

---

## Authorization — RBAC, ABAC, ReBAC

Authentication establishes identity. Authorization determines what that identity can do.

### RBAC — Role-Based Access Control

The most common authorization model. Users are assigned **roles**, and roles are granted **permissions**.

```
Roles:
  admin   → can do everything
  editor  → can create/edit/delete content, can't manage users
  viewer  → can only read content

User Alice → role: editor
User Bob   → role: viewer

Permission check: "Can Alice delete post #42?"
→ Alice has role "editor"
→ "editor" has permission "delete:posts"
→ allowed
```

RBAC is simple to implement and understand. It works well when your permission model maps cleanly to a fixed set of roles. It struggles when permissions need to be fine-grained:
- "Alice can edit post #42 only because she created it" — this is data-dependent, not just role-dependent
- "Bob is an admin in organization A but only a viewer in organization B" — multi-tenant role contexts

### ABAC — Attribute-Based Access Control

ABAC makes access decisions based on **attributes** of the subject (user), resource, action, and environment:

```
Policy: "Allow if user.department = resource.department AND action = 'read'"

Can Alice (department: Engineering) read the Engineering blog post?
→ Alice.department == post.department AND action == "read" → allowed

Can Alice read the HR confidential report?
→ Alice.department (Engineering) ≠ report.department (HR) → denied
```

ABAC is more expressive than RBAC. It can model complex policies without a combinatorial explosion of roles. The trade-off: policies are harder to understand and audit. Used in enterprise systems (AWS IAM policies are ABAC-inspired).

### ReBAC — Relationship-Based Access Control

ReBAC makes access decisions based on the relationship between the user and the resource, modeled as a graph.

```
Google Zanzibar (Google's authorization system — used for Drive, YouTube, etc.):

"Can Alice view document X?"
→ Alice is a member of group G
→ Group G is an editor of folder F
→ Folder F contains document X
→ Editor of parent folder implies viewer of children
→ Yes, Alice can view document X
```

ReBAC naturally models hierarchical permissions (folders containing folders containing files), social relationships (friends of friends can see this post), and organizational hierarchies. Google's Zanzibar paper (2019) is the seminal reference; products like SpiceDB (open source Zanzibar clone) and Authzed implement this model.

**Rule of thumb:**
- Simple product with fixed roles → RBAC
- Fine-grained resource-level permissions → ABAC or ReBAC
- Complex hierarchical/social permissions (Google Drive, GitHub repository permissions) → ReBAC

---

## Password Storage — How to Store Passwords Safely

This section is short but important. Storing passwords incorrectly is one of the most common security mistakes.

**Never store plaintext passwords.** Ever.

**Never use plain MD5 or SHA-256 for passwords.** These are fast hashing algorithms — an attacker with a stolen hash database can try billions of guesses per second using a GPU.

### bcrypt / scrypt / Argon2

Use a **slow, purpose-built password hashing algorithm** designed to be computationally expensive:

**bcrypt:** The default choice for most applications. Takes a cost factor that controls slowness (work factor 10 = ~100ms per hash on modern hardware; factor 12 = ~400ms). Automatically includes a random salt.

**scrypt:** Memory-hard. Harder to accelerate with GPUs because it requires a lot of RAM, not just compute. Good choice for high-security applications.

**Argon2** (recommended): Winner of the Password Hashing Competition (2015). Three variants: Argon2i (resistance to side-channel attacks), Argon2d (GPU resistance), Argon2id (recommended hybrid). Tunable for both memory and CPU cost.

```python
# Python example with bcrypt
import bcrypt

# Hashing a password:
password = "correct horse battery staple"
hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12))
# Store `hashed` in database

# Verifying:
if bcrypt.checkpw(password.encode(), stored_hash):
    # login success
```

**Salt:** A random value added to the password before hashing. Ensures two users with the same password have different hashes. Prevents rainbow table attacks. bcrypt, scrypt, and Argon2 all generate salts automatically — no need to manage them manually.

---

## Multi-Factor Authentication (MFA)

**MFA** requires more than one proof of identity. The three factors:
- **Something you know:** Password, PIN
- **Something you have:** Phone (OTP app), hardware token (YubiKey)
- **Something you are:** Fingerprint, face scan

### TOTP — Time-Based One-Time Password

The most common MFA method. Works with apps like Google Authenticator, Authy, 1Password.

**Setup:**
1. Server generates a random secret (32-byte key)
2. Secret is shared with the user's authenticator app (usually via QR code)
3. Server stores the secret in the database

**Login:**
1. User enters password
2. User opens authenticator app → app computes `TOTP = HMAC-SHA1(secret, floor(time/30))`
3. User enters the 6-digit code
4. Server computes the same value — if they match, login succeeds
5. Code is valid for 30 seconds (the time window)

The math works because both the server and the app have the same secret and the same time. No communication needed between them — they independently compute the same value. This is why TOTP works offline.

### WebAuthn / Passkeys

**WebAuthn** (Web Authentication) is the modern standard for passwordless authentication. It uses public-key cryptography with hardware authenticators (TouchID, FaceID, Windows Hello, YubiKey).

**Setup:**
1. Server generates a challenge
2. User's authenticator (TouchID) creates a key pair
3. Public key is sent to and stored by the server
4. Private key never leaves the device

**Login:**
1. Server sends a challenge
2. User touches the fingerprint sensor — authenticator signs the challenge with the private key
3. Server verifies the signature with the stored public key

**Why passkeys are superior:**
- No password to steal, reuse, or forget
- Signature is scoped to the specific origin (domain) — phishing sites can't capture passkeys
- Works with device biometrics (TouchID, FaceID) — good UX
- The private key never leaves the device — server breach doesn't expose credentials

All major platforms (Apple, Google, Microsoft) now support Passkeys. This is the direction the industry is moving.

---

## Single Sign-On (SSO)

SSO lets users log in once and access multiple applications without logging in again.

```
User logs into company identity provider (IdP): Okta, Azure AD, Google Workspace
  ↓
Can now access: Slack, GitHub, AWS Console, Salesforce, Zoom, Jira...
  all without logging in again
```

**SAML (Security Assertion Markup Language):** XML-based. The dominant enterprise SSO standard. Older (2002), verbose, but supported by every enterprise application. Works well with corporate identity providers (Active Directory, Okta).

**OIDC (OpenID Connect):** JSON-based. Modern, built on OAuth 2.0. Used by consumer applications (Sign in with Google, Sign in with Apple) and increasingly for enterprise SSO as well.

**How SAML SSO works (simplified):**
```
1. User tries to access Slack
2. Slack redirects to company IdP (Okta) with SAML request
3. User logs in to Okta (or is already logged in)
4. Okta creates a signed SAML assertion (XML document saying "this user is alice@company.com")
5. Okta redirects user back to Slack with the SAML assertion
6. Slack verifies the assertion's signature using Okta's public certificate
7. User is logged in to Slack as alice@company.com
```

From a system design perspective, SSO at scale requires a highly available identity provider. Okta, Azure AD, and Google Workspace are all multi-region, highly available services specifically for this. Building your own SSO is rarely justified.

---

## Back-Pressure & Flow Control

### The story

Imagine a highway on-ramp. Traffic flows freely. Then an accident blocks two lanes on the highway. Cars back up onto the on-ramp. If the on-ramp has no signal, cars keep coming and the backup extends for miles.

A back-pressure system is like a metering light on the on-ramp: it detects the congestion downstream and slows the rate of cars entering. The problem is contained at the source rather than cascading.

In distributed systems: a fast producer sending data to a slow consumer. If the consumer can't keep up, its queue fills up, it starts dropping messages, memory exhausts, and the service crashes. **Back-pressure** is the mechanism by which the slow consumer signals the fast producer to slow down.

---

### Where back-pressure appears in system design

**Message queue (Kafka, SQS):** If consumers are slow, messages accumulate in the queue. The queue absorbs the burst (it's doing its job). But if consumer lag grows unboundedly, you eventually run out of storage. Monitoring consumer lag and automatically scaling consumers is the operational response.

**HTTP streaming / gRPC streaming:** The TCP flow control window naturally provides back-pressure. If the consumer reads slowly, its receive buffer fills, the TCP window closes, and the sender's TCP stack pauses sending. Back-pressure is built into TCP.

**Thread pools:** An HTTP server with a thread pool of 200 threads. If all 200 threads are busy processing slow requests, new requests queue up. If the queue fills up, new requests are rejected (503 Service Unavailable). The thread pool is acting as back-pressure — it limits concurrency and signals the load balancer that this instance is saturated.

**Database connection pool:** Your app has 10 database connections. If all 10 are in use, the 11th query waits (or times out). The connection pool exerts back-pressure on the application layer.

---

### Back-pressure patterns

**Blocking (synchronous back-pressure):** The producer waits when the consumer's buffer is full. Simple and prevents data loss but reduces throughput.

**Dropping (loss-based back-pressure):** When overwhelmed, the consumer drops new arrivals. Fast, but data is lost. Acceptable for metrics, telemetry, and other "best effort" data.

**Sampling:** Process 1 in N items when overloaded. Preserves a statistical sample of the data rather than all-or-nothing.

**Buffering with bounded queues:** Accept items into a bounded queue. When the queue is full, the producer is blocked (blocking back-pressure) or items are dropped. The queue absorbs short bursts without blocking the producer. This is the most common pattern.

**Load shedding:** When the system is overloaded, explicitly reject lower-priority requests. Return `503 Service Unavailable` for non-critical endpoints while continuing to serve critical ones. This is intentional, controlled degradation rather than uncontrolled collapse.

### Reactive Streams — the formalization

Reactive Streams (Java: Project Reactor, RxJava; JavaScript: RxJS; Scala: Akka Streams) formalize back-pressure as a protocol:

```
Publisher                          Subscriber
  │                                    │
  │◄─── subscribe(subscriber) ─────────│
  │◄─── request(n) ────────────────────│  "I can handle n items"
  │──── onNext(item1) ─────────────────►│
  │──── onNext(item2) ─────────────────►│
  │     ... (only n items total)       │
  │◄─── request(m) ────────────────────│  "ready for m more"
  │──── onNext(item3) ─────────────────►│
```

The subscriber controls how many items it receives at once (`request(n)`). The publisher only sends what was requested. This is the canonical back-pressure protocol. gRPC streaming uses this model. Kafka consumers use this model (they call `poll()` to pull messages at their own pace).

---

## Summary — What to Know Cold

```
Concept               Key fact
────────────────────  ─────────────────────────────────────────────────────────
Session vs JWT        Session: server-side state (Redis). JWT: client-side self-contained token.
JWT structure         header.payload.signature (base64url encoded)
JWT revocation        Hard — use short-lived access tokens + long-lived refresh tokens in DB
JWT signing           HS256 (shared secret), RS256 (private/public key — use this for microservices)
OAuth 2.0             Delegated authorization; auth code flow + PKCE for web/mobile
OIDC                  OAuth 2.0 + ID token = authentication; "Sign in with Google" uses this
API keys              Machine-to-machine; store hashed; prefix for scanability
RBAC                  Roles → permissions. Simple, most common
ABAC                  Attributes of user + resource → policy decision. More flexible
ReBAC (Zanzibar)      Relationships in a graph → permissions. Google Drive/Docs model
Password hashing      Use bcrypt/Argon2 with cost factor; never MD5/SHA256; salt automatic
MFA/TOTP              HMAC-SHA1(secret, time/30); 6-digit code; 30-second window
WebAuthn/Passkeys     Public key on device; private key never leaves; phishing-resistant
SSO                   SAML (enterprise, XML), OIDC (modern, JSON)
Back-pressure         Slow consumer signals fast producer to slow down
Back-pressure methods Blocking, dropping, bounded queues, load shedding
Reactive Streams      request(n) protocol: subscriber controls flow from publisher
```

---

*Last updated: June 2026*
