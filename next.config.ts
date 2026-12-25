import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: "13mb" } },
  async redirects() {
    return ["/account", "/signup", "/login", "/checkout"].map(source => ({
      source, destination: "/", permanent: false,
    }));
  },
};
export default nextConfig;
