import { start } from './server.js';

start().catch((error: unknown) => {
  process.stderr.write(`${JSON.stringify({ time: new Date().toISOString(), level: 'error', message: 'startup failed', error: error instanceof Error ? error.message : String(error) })}\n`);
  process.exitCode = 1;
});
