import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { cpus: 1 },
  outputFileTracingIncludes: {
    "/*": ["./private/native-profile/1199.json", "./private/ea-catalog/*.json", "./private/joint-reader-scope/*.ids", "./private/joint-transition-roots/*.json", "./private/fciq/roles1199.json", "./private/playstyles/state1199.json"],
    "/admin/api/official1199": ["./private/official1199-import/*.json"],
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
