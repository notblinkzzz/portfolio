import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Lets a phone on the same Wi-Fi load dev assets/HMR via the PC's LAN IP.
  // 192.168.10.* covers both Ethernet (.199) and Wi-Fi (.169) addresses.
  allowedDevOrigins: ["192.168.10.169", "192.168.10.199", "*.trycloudflare.com"],
};

export default nextConfig;
