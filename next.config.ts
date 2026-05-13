import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Ship the BNI consolidated data with the serverless functions that read it.
  outputFileTracingIncludes: {
    "/api/bni/**": ["./data/bni/**/*.json"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "flagcdn.com" },
      { protocol: "https", hostname: "api.bniconnectglobal.com" },
      { protocol: "https", hostname: "bni-india.in" },
      { protocol: "https", hostname: "bniconnectglobal.com" },
      { protocol: "https", hostname: "cdn.bniconnectglobal.com" },
    ],
  },
};

export default nextConfig;
