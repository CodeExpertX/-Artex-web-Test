import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The preview runs behind an Arena e2b.app origin. Keep this narrow rather
  // than disabling Next's development origin checks globally.
  allowedDevOrigins: ["*.e2b.app"],
};

export default nextConfig;
