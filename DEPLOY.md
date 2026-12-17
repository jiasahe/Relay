# Deploying Relay

The public demo runs in the browser. These are instructions for you to follow if you choose to host it. Hosting is a publishing step: check the hackathon rules and your own privacy obligations first. Never put real people's data into a demo instance.

## What runs in production

One Node 24 process (`npm start`) does three things:
- serves the built app from `dist/`;
- serves the API under `/api/*`;
- keeps a SQLite file.

There are no other services. If the browser can't reach `/api/health`, it stays in demo mode and hides the "Use the live community" button.

```bash
npm ci
npm run build              # typecheck + vite build → dist/
PORT=8080 RELAY_DB=/var/lib/relay/relay.db COOKIE_SECURE=1 \
  RELAY_ADMIN_EMAILS=you@example.org npm start
```

> The server's default port is 8787. On this machine 8787 is used by another app, so always set `PORT`.

## Environment

| Variable | Required | Meaning |
|---|---|---|
| `PORT` | yes | Port to listen on |
| `RELAY_DB` | yes | Path of the SQLite file. Put it on a **persistent disk**: a container's own filesystem is wiped on redeploy. |
| `COOKIE_SECURE` | yes behind HTTPS | `1` adds `Secure` to the session cookie |
| `RELAY_ADMIN_EMAILS` | recommended | Comma-separated emails that become coordinators when they sign up |
| `RELAY_COMMUNITY_NAME` | no | Name shown in the app |
| `RELAY_ZONES` | no | Path to a JSON file of your own neighbourhoods (`[{id,name,x,y}]`, km grid). Use areas large enough that "a household in X" can't identify anyone. |
| `RELAY_STATIC` | no | Folder of built files (default `dist`) |
| `RELAY_TRUST_PROXY` | only behind your own proxy | `1` makes the server use the last `X-Forwarded-For` address for rate limits. Leave it unset if clients can reach the server directly, or they can fake their address. |
| `ADAPTION_API_KEY`, `ADAPTION_ENDPOINT`, `ADAPTION_MODEL`, `ADAPTION_JSON_MODE` | no | Optional request-understanding proxy; see `docs/ADAPTION.md`. Leave unset unless you have connected and evaluated it. |

## Checklist before anyone else uses it

1. **HTTPS only**, through a reverse proxy or the platform's TLS, with `COOKIE_SECURE=1`.
2. **Back up** the SQLite file daily (`sqlite3 relay.db ".backup relay-YYYYMMDD.db"`) and test a restore.
3. Make sure the instance starts **empty**. The live server does not load the Riverbend demo data. Demo mode in the browser is separate.
4. Write a short privacy notice: what is stored, who sees it, and how to ask for deletion. A person's own data can be exported from `GET /api/me/export`.
5. Pick coordinators you trust: they can see opted-in request text and every handoff (see SECURITY.md, residual risks).
6. Rate limits are per process, held in memory. Run **one instance**, because SQLite and the in-memory SSE fan-out assume a single process.
7. Run `npm test && npm run test:e2e` on the exact commit you deploy.

## Platform notes (generic)

Any host that runs a Node process with a persistent volume works: a small VM, or a container platform with a mounted volume. Typical settings:
- build command `npm ci && npm run build`;
- start command `npm start`;
- health check `GET /api/health`;
- mount a volume at the folder of `RELAY_DB`.

Serverless platforms without persistent disk are **not** suitable without replacing `server/db.ts`.

## Demo-only hosting (no server)

`npm run build` produces a static `dist/`, which works on any static host in demo mode only. Every visitor gets their own synthetic Riverbend in their own browser. Nothing is shared, and the "Use the live community" button is hidden.

## Publish source on GitHub

These are manual publication steps. No remote has been configured by Codex. Preserve existing history. Review the exact files, especially benchmark output, screenshots, test fixtures and any participant additions. Exclude credentials, local databases, test traces and personal data. Keep AI-generated work and participant code in separate, accurately attributed commits.

```bash
git status --short
git diff --check
git diff --cached --stat
git log --oneline -10
```

Stage only reviewed paths with `git add -- <paths>`. Inspect `git diff --cached`, then commit with an accurate description and authorship. Confirm the build and tests on that commit. When ready to publish, create an empty repository under your account, replace both placeholders below and check that the intended branch is main.

```bash
git remote -v
git remote add origin https://github.com/OWNER/REPOSITORY.git
git push -u origin main
```

If a remote already exists, verify its destination before using it. Avoid force pushes. Confirm judges can access the repository and video from a signed-out browser. Link the reviewed commit in the submission.
