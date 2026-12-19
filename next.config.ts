import type { NextConfig } from "next";

const PYTHON_DEV_ORIGIN = process.env.PYTHON_API_ORIGIN ?? "http://127.0.0.1:5328";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // In production Vercel serves /api/*.py as Python serverless functions.
  // During local development the same handlers run via scripts/dev_api.py.
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [{ source: "/api/:path*", destination: `${PYTHON_DEV_ORIGIN}/api/:path*` }];
  },
};

export default nextConfig;
