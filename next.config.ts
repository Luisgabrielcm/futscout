import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack(config) {
    // Optional local rehearsal mode for constrained disks. Compilation, type
    // checks and all runtime caches remain unchanged; no persistent env change.
    if (process.env.FUTSCOUT_ISOLATED_BUILD_NO_WEBPACK_CACHE === '1') config.cache = false
    return config
  },
  experimental: { cpus: 1 },
  async headers() {
    return [{
      // Only files shipped in public/. Publication and rollback select the
      // deployment's own CDN cache. Browsers revalidate these unversioned URLs.
      source: "/:folder(ea-fc27|flags|game-flags|game-career-traits|playstyles|player-portraits)/:file*",
      headers: [
        { key: "Vercel-CDN-Cache-Control", value: "public, s-maxage=86400" },
        { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
      ],
    }];
  },
  outputFileTracingIncludes: {
    "/\\[locale\\]/clubes/\\[slug\\]": ["./private/club-history-honours/reviewed-v1.json"],
    "/\\[locale\\]/creditos": ["./private/club-history-honours/reviewed-v1.json"],
    "/\\[locale\\]/jogadores/\\[slug\\]/vida-real": ["./public/ads/**/*"],
    "/*": ["./private/native-profile/1199.json", "./private/ea-catalog/*.json", "./private/nationality-evidence/*.json", "./private/joint-reader-scope/*.ids", "./private/joint-transition-roots/*.json", "./private/fciq/roles1199.json", "./private/playstyles/state1199.json"],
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
