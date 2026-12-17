import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  // Confirmation URLs contain a single-use PKCE code.
  logging: { incomingRequests: { ignore: [/^\/account\/confirm(?:[/?]|$)/] } },
};
export default nextConfig;
