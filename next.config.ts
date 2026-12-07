import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./private/joint-reader-scope/*.ids", "./private/fciq/roles1199.json", "./private/playstyles/state1199.json"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "media.api-sports.io",
        port: "",
        pathname: "/football/teams/**",
        search: "",
      },
      {
        protocol: "https",
        hostname: "media.api-sports.io",
        port: "",
        pathname: "/football/leagues/**",
        search: "",
      },
    ],
  },
};

export default nextConfig;
