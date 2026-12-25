import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/**
 * Next blocks dev-server requests from other origins unless they are listed.
 * Allow this machine's own LAN addresses, so phones and tablets on the same
 * network can open the app with hot reload. Nothing beyond that is opened.
 */
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a!.address);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: lanAddresses,
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
