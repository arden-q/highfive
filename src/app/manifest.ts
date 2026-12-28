import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Highfive",
    short_name: "Highfive",
    description: "Progress is better together. A social goal-setting app.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f8ff",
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
