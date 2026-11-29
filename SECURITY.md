# Security policy

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private report: **Security → Report a vulnerability** in this repository
([how it works](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)).

Include the version (commit), what an attacker needs, the steps to reproduce and the impact. You can write in English or
Portuguese.

Only the latest version of `main` gets fixes.

## What is in scope

The router itself: authentication and roles of the panel, API keys and their scope, the credential vault, the proxy
(`/v1`, `/v1beta`), SSRF protection, the install, deploy and backup scripts.

Flaws in a provider belong to the provider. Flaws in the copied engine (`vendor/9router/`) are in scope when they are reachable
through the router; please tell [9router](https://github.com/decolua/9router) too.

## How data is protected

| What | How |
|---|---|
| Account credentials | encrypted with per-account data keys, wrapped by `MR_MASTER_KEY`, which lives only in the environment |
| API keys | stored as a keyed hash; the value shows once |
| Panel accounts | password with a strength rule, two-factor, passkeys, lockout, roles, audit log |
| Conversations | content is never stored: the record keeps only metadata (who, route, usage, time) |
| Internal network | addresses configured for a provider are refused when they point inside (SSRF), except those in `MR_DESTINOS_INTERNOS` |

If you lose `MR_MASTER_KEY`, the stored credentials cannot be recovered. Keep a copy off the server.
