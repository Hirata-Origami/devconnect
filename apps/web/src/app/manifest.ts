import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DevConnect",
    short_name: "DevConnect",
    description: "Find the people to build it with.",
    start_url: "/home",
    display: "standalone",
    background_color: "#edf0f6",
    theme_color: "#1d2550",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
