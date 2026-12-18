import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  // Auth and PayPal Sandbox can return with sensitive query parameters.
  logging: { incomingRequests: { ignore: [/^\/account(?:\/confirm)?(?:[/?]|$)/] } },
};
export default nextConfig;
