import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Highfive 2.1",
    short_name: "Highfive",
    description: "Plan your day, write privately and follow through on goals with friends.",
    start_url: "/",
    display: "standalone",
    background_color: "#060b14",
    theme_color: "#398beb",
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
