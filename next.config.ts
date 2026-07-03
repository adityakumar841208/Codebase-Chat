import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "fastembed",
    "@anush008/tokenizers",
    "@anush008/tokenizers-win32-x64-msvc",
  ],
};

export default nextConfig;
