import { defineConfig, devices } from '@playwright/test';

const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://putra:putra@localhost:5432/putramarket_e2e';
const JWT_SECRET = 'secret-that-is-only-used-in-browser-tests';

// Starts the real API and website on their own ports with their own database.
export default defineConfig({
  timeout: 60_000,
  // One at a time: the tests share the same demo students, who would see each other's notifications.
  workers: 1,
  use: { baseURL: 'http://localhost:3100', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'npx prisma migrate deploy && npm run db:seed -- --demo && npm start',
      cwd: '../api',
      url: 'http://localhost:4100/health',
      env: { DATABASE_URL, JWT_SECRET, PORT: '4100', WEB_URL: 'http://localhost:3100', OPENAI_API_KEY: '', CLOUDINARY_URL: '' },
    },
    {
      command: 'npm run build && npm start -- -p 3100',
      cwd: '../web',
      url: 'http://localhost:3100',
      timeout: 180_000,
      env: { API_URL: 'http://localhost:4100' },
    },
  ],
});
