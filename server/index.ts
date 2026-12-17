/** Start the Relay live server.  Env: PORT, RELAY_DB, RELAY_ADMIN_EMAILS, RELAY_ZONES (path to JSON), COOKIE_SECURE, RELAY_STATIC, RELAY_TRUST_PROXY */
import { readFileSync } from 'node:fs';
import { Relay } from './app';

const port = Number(process.env.PORT ?? 8787);
const relay = new Relay({
  dbPath: process.env.RELAY_DB ?? 'data/relay.db',
  staticDir: process.env.RELAY_STATIC ?? 'dist',
  adminEmails: process.env.RELAY_ADMIN_EMAILS?.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
  zones: process.env.RELAY_ZONES ? JSON.parse(readFileSync(process.env.RELAY_ZONES, 'utf8')) : undefined,
  secureCookies: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === '1' : undefined,
  communityName: process.env.RELAY_COMMUNITY_NAME,
  trustProxy: process.env.RELAY_TRUST_PROXY === '1',
});
await relay.listen(port);
console.log(`Relay live server on http://localhost:${port}  (db: ${relay.cfg.dbPath})`);
process.on('SIGTERM', () => { relay.close(); process.exit(0); });
