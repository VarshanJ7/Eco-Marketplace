import type { NextConfig } from 'next';

const API_URL = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

const config: NextConfig = {
  turbopack: { root: import.meta.dirname },
  // The browser only ever talks to this site. Requests are passed on to the Express API,
  // so the login cookie belongs to one address and works in every browser.
  rewrites: async () => [
    { source: '/api/:path*', destination: `${API_URL}/api/:path*` },
    { source: '/uploads/:path*', destination: `${API_URL}/uploads/:path*` },
  ],
};
export default config;
