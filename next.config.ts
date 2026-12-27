import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Without this, `next dev` adds upgrade instructions for agents to AGENTS.md.
  experimental: { agentUpgrade: false },
};

export default nextConfig;
