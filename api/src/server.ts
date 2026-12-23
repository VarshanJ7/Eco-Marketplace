import { app } from './app';
import { config } from './config';
import { db } from './db';
import { aiReady } from './lib/ai';
import { emailMode } from './lib/email';
import { closeStreams } from './lib/live';

const server = app.listen(config.port, () => {
  console.log(`PutraMarketplace API on port ${config.port}`);
  console.log(`  email: ${emailMode}, photos: ${config.cloudinaryUrl ? 'cloudinary' : 'local folder'}, AI: ${aiReady ? config.ai.model : 'off'}`);
  if (config.isProduction && emailMode === 'console') console.warn('  WARNING: email is not set up, so nobody can register.');
  if (config.isProduction && !config.cloudinaryUrl) console.warn('  WARNING: photos will be lost when the server restarts. Set CLOUDINARY_URL.');
});

// The website reuses its connections to this server. Closing idle ones after Node's default of
// 5 seconds can cut off a request that was just being sent, so they are kept open much longer.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    closeStreams();
    server.close(() => db.$disconnect().then(() => process.exit(0)));
  });
}
