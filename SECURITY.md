# Security and privacy review

Written Dec 16 2026 for the competition build. It covers the people most at risk on a platform like this: families in hardship, newcomers, survivors of abuse, and anyone who would be harmed if a neighbour, an abuser or an authority learned their address or circumstances.

**Principle: collect less, show less.** Rule-based redaction is the last line of defence, not the main one. The main protections are structural: what Relay never asks for, never stores, and never shows.

## Structural protections (not regex)

| Risk | What Relay does | Where |
|---|---|---|
| Someone finds where a family lives | Relay stores a **neighbourhood (zone)**, never a street address. There is no address field anywhere. Map markers sit at the zone centre with a fixed ≤0.9 km offset taken from the record id, so stacked markers spread out without revealing anything. | `src/engine/mapdata.ts`, data model |
| A request's story is read by strangers | The free-text description is **not stored by default** (`keepText` is off). Only the structured needs (item type, quantity, urgency) are saved. If the person opts in, the text is redacted first, and the server only shows it to the requester, the coordinators and people already in an agreed handoff. | `server/actions.ts` (sanitizeGoal), `server/app.ts` (view) |
| Household identity leaks | In live mode the **server** replaces the name of every household, and of every individual who asks for help, with a stable pseudonym ("Household 3F2A") in the data sent to anyone who is not that person, a coordinator, or a party to an agreed handoff with them. The pages also show "A household in <zone>" on maps, passports, business records and CSV exports. Tested in `tests/server/server.test.ts`. Request titles default to a neutral title built from the needs, never from the person's words. | Map, Passport, `engine/business.ts` |
| Immigration status, income, documents | **Never asked.** No field for status, ID numbers, income, benefits or documents. The request form asks only what is needed to match: item, size or grade, timing, and whether the person can pick up. | Request page |
| Photos reveal a home, faces or plates | Photos are re-encoded in the browser (EXIF and location removed, ≤110 KB) with on-screen guidance ("avoid faces, house numbers, mail, documents, licence plates"). Relay does **not** run image recognition, and nothing claims it does. Faces are not detected automatically. This is a residual risk. | `src/ui/capture.tsx` |
| A stranger collects someone else's item | A one-time 6-digit handoff code is shown only to the requester and checked by the server on delivery. It locks after 5 wrong tries and never appears in messages. | `server/app.ts`, Plans page |
| A shared link exposes a family | Share links are random server tokens (only their SHA-256 is stored). The public page shows item types, quantities, progress and the neighbourhood only. No names, no text. Tested signed-out in `e2e/live.spec.ts`, including a forged token. | `GET /api/share` |
| One organisation sees another's data | Per-viewer views are built on the server. Members, verification requests, saved searches, notifications and **business cost inputs** go only to their owners. Business cost inputs are hidden even from coordinators. | `server/app.ts` (view) |
| Someone acts as someone else | Every action is checked on the server against the caller's identities and role (viewer < editor < admin). Who may move a handoff to each state is enforced by `stepAllowed` on the server. The UI uses the same function only to hide buttons. | `server/actions.ts`, `src/shared/state.ts` |
| Double allocation and inventory races | Reservations are checked against remaining units inside the same transaction. Tests show two concurrent reservations of a single item yield exactly one success and one 409. | `tests/server/server.test.ts` |

## Account and transport security

- Passwords: scrypt with a per-user salt. Sessions: random tokens, only their SHA-256 stored, in an `HttpOnly; SameSite=Lax` cookie (`Secure` behind HTTPS).
- CSRF: state-changing requests need `X-Relay-Client: 1` and a JSON body. A cross-site form cannot set either.
- Rate limits: login 10 per 15 min per address and account, plus 30 per 15 min per account from any address; signup 20 per hour; actions 240 per minute. `X-Forwarded-For` is ignored unless `RELAY_TRUST_PROXY=1`, so a client can't fake a new address for each guess. This bug was found in this review and fixed, with a test.
- Headers: `Content-Security-Policy` (self only), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- The service worker never caches `/api/*`. A bug that cached private responses was found and fixed during testing.
- The audit log records each action's actor, identity, type and outcome, but not its content.
- Right of access: `GET /api/me/export` downloads a person's own data.

## Where regex redaction is used, and its limits

`redact()` in `src/engine/extract.ts` removes phone numbers, emails, street addresses, ID-like numbers and some sensitive phrases (en and es). It is used in three places:

1. On request text before it is ever stored (opt-in only).
2. On request titles.
3. As a **warning** in messages: if a draft looks like it contains a phone number or address, the person is told before sending.

It **will miss things**: names, unusual address formats, descriptions ("the blue house behind the church"), and other languages. That is why it is not the main protection. When the text isn't stored, there is nothing for redaction to miss.

## Residual risks (honest list)

- **Display names** are chosen by people. Outsiders get a pseudonym, but the people in an agreed handoff see the real display name. Recommendation: suggest a first name only at sign-up.
- **Messages** between the people in a handoff are not redacted, because they need to arrange things. The warning nudges, but cannot stop, someone sharing an address.
- **Coordinators** can see request text that was opted in, and all handoffs. Choosing coordinators is a trust decision for each community.
- **Zone size matters.** In a small zone with few households, "a household in X needing a crib" may identify someone. Communities should use zones big enough to give anonymity.
- **Voice input** uses the browser's speech service, and some browsers send audio to their vendor. The page says so.
- **SQLite on one server** is fine for a pilot. It is not built for high availability, and there is no encryption at rest beyond the host's disk encryption.
- **No automated abuse detection.** Reports go to human moderators (coordinators).
- This build has **not had an external security review**.

## Not done (deliberately)

- No legal guidance, benefit eligibility advice or immigration advice is given anywhere.
- No real SMS, email or payments. Notifications are in-app only.
- No tracking, analytics or third-party scripts.
