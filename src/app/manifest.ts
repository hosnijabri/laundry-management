import type { MetadataRoute } from "next";

// The staff app. start_url "/login" sends each signed-in person to their own page (the driver lands on
// Deliveries). Customer pages use /client.webmanifest instead. Installing needs https; on plain http the browser
// only makes a shortcut.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Laundry Manager",
    short_name: "Laundry",
    description: "Reception, workshop and deliveries for the laundry.",
    start_url: "/login",
    display: "standalone",
    background_color: "#f4f7fc",
    theme_color: "#1d5fe0",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
