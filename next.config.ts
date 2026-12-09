import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Cache Components is off on purpose: every screen is per-user, per-tenant and live.
const nextConfig: NextConfig = {
  // The e2e test server uses its own build folder so it can run beside `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Dev only: lets a phone on the shop Wi-Fi open the dev server by the PC's address (192.168.x.x).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // Cheap browser protections; no CSP yet because it needs testing against every page. camera=(self) is for intake photos.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    // backup.ts reads files chosen at runtime (backups/). Harmless for a self-hosted `next start`;
    // shortcut: whole-project tracing would bloat a serverless deploy, so revisit before deploying to Vercel.
    ignoreIssue: [{ path: "**/src/lib/backup.ts", title: /Dynamic filesystem access/ }],
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
