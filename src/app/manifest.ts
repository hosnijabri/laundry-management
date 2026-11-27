import type { MetadataRoute } from "next";

// Lets a phone install the app to its home screen. start_url "/" sends each person to their own page
// (the driver lands on Deliveries). Installing needs https; on plain http the browser only makes a shortcut.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Blanchisserie",
    short_name: "Laundry",
    description: "Reception, workshop and deliveries for the laundry.",
    start_url: "/",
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
