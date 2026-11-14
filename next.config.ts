import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image on the droplet.
  output: "standalone",
  poweredByHeader: false,
  // resume PDFs (up to 5 MB) are uploaded through a server action
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  async headers() {
    // No framing (clickjacking on the mic prompt, sign-in and admin actions); no plugins; no <base> or form hijacking.
    const csp = ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join("; ");
    return [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: csp }] }];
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
