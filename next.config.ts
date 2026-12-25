import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Les feuilles de score vivaient sous l'onglet Jeux : les anciennes adresses
  // (favoris, liens déjà partagés) mènent toujours à la bonne page.
  async redirects() {
    return [
      { source: "/jeux/scores", destination: "/scores", permanent: true },
      { source: "/jeux/scores/:path*", destination: "/scores/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
