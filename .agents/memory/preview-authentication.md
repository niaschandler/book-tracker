---
name: Development preview authentication
description: Distinguish preview gateway access cookies from Reading Room bearer-session security.
---

In development, same-origin auth requests must be able to carry the preview gateway's cookies. Keep production and cross-origin auth requests cookie-free.

**Why:** A browser reproduction showed that `credentials: 'omit'` caused an opaque redirect followed by `TypeError: Failed to fetch` on preview requests, including health requests. The API never saw the failed login exchange, although GitHub callbacks had created valid handoffs. Same-origin credential mode delivered the exchange successfully. This is distinct from app session authentication.

**How to apply:** Preserve the development-only, same-origin restriction. Do not weaken OAuth state, PKCE, Secure/HttpOnly cookies, handoff expiry or single-use enforcement. Do not change production bearer-session behavior to solve a development gateway issue.
