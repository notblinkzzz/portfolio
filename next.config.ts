import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    // 75 for screenshots and certificates; 90 for the Home portrait, whose skin tones show compression first.
    qualities: [75, 90],
    // 31 days. A replaced image always gets a new filename (docs/ARCHITECTURE.md), so a cached copy never goes stale.
    minimumCacheTTL: 2678400,
  },
  // Lets a phone on the same Wi-Fi load dev assets/HMR via the PC's LAN IP.
  // 192.168.10.* covers both Ethernet (.199) and Wi-Fi (.169) addresses.
  allowedDevOrigins: ["192.168.10.169", "192.168.10.199", "*.trycloudflare.com"],
};

export default nextConfig;
