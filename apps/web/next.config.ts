import type { NextConfig } from "next";
import { loadEnvConfig } from '@next/env';
import { resolve } from 'node:path';

// Load the single root .env (two levels up from apps/web).
// forceReload is needed because Next.js has already run loadEnvConfig for apps/web
// and would otherwise skip this call.
loadEnvConfig(
  resolve(process.cwd(), '../..'),
  process.env.NODE_ENV !== 'production',
  console,
  true
);

const nextConfig: NextConfig = {
  /* config options here */
  // Workspace packages shipped as TypeScript source (no build step) — Next compiles them
  transpilePackages: ['@repo/diff'],
  images: {
    // GitHub profile pictures shown with next/image.
    // Object form (not new URL(...)) so any query string like ?v=4 is allowed —
    // the URL form would require the query to match exactly.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        pathname: '/**',
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
