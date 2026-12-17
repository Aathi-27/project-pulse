/**
 * Custom server: Next.js + Socket.IO on one HTTP server.
 * Socket.IO powers real-time collaboration (module 5). The io instance is
 * exposed on globalThis so API route handlers can broadcast after writes.
 */
import { createServer } from 'http';
import next from 'next';
import { attachRealtime } from './src/lib/socket-server';

const prod = process.argv.includes('--prod') || process.env.NODE_ENV === 'production';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev: !prod });
const handle = app.getRequestHandler();

async function main() {
  await app.prepare();
  const server = createServer((req, res) => handle(req, res));
  attachRealtime(server);

  server.listen(port, () => {
    console.log(`Project Pulse listening on http://localhost:${port} (${prod ? 'production' : 'development'})`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
