import { createRequire } from "node:module";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

const isProd = process.env.NODE_ENV === "production";

const loadBuildModule = createRequire(process.cwd() + "/next.config.ts");

const nextConfig: NextConfig = {
  async headers() {
    // Keep published subsets immutable. Use a new version path for new bytes.
    return [{
      source: "/fonts/pretendard/1.3.9/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    }];
  },
  outputFileTracingIncludes: { "/*": ["./src/lib/koaptix/share/public-boards.gz"], "/share-card": ["./src/lib/koaptix/share/koaptix-bold.gz","./src/lib/koaptix/share/default.jpg"], "/complex/**": ["./src/lib/koaptix/data/weekly-sales/records/*.bin"], "/api/complex-sale": ["./src/lib/koaptix/data/weekly-sales/records/*.bin"] },
  typescript: {
    tsconfigPath: isProd ? "tsconfig.build.json" : "tsconfig.json",
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD || phase === PHASE_DEVELOPMENT_SERVER) {
    loadBuildModule("./src/lib/koaptix/build/facts-search-directory.cjs").refreshFactsSearchDirectory();
  }
  if (phase === PHASE_PRODUCTION_BUILD) {
    loadBuildModule("./src/lib/weekly/guard.cjs")(process.cwd());
    // The HTML, browser bundle and prerendered release route share this build ID.
    const release = loadBuildModule("./src/lib/koaptix/build/build-frontend.cjs").ensureChartGate(process.cwd());
    return {
      ...nextConfig,
      env: { NEXT_PUBLIC_KOAPTIX_RELEASE: release },
      generateBuildId: async () => release,
    };
  }
  return nextConfig;
}
