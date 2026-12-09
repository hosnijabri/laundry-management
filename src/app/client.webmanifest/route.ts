import { getDeviceTenant } from "@/lib/tenant";

// The customer side, added to a customer's home screen: opens on their own page (or the shop's home page).
export async function GET() {
  const tenant = await getDeviceTenant();
  const name = tenant?.name ?? "Laundry";
  return Response.json(
    {
      name,
      short_name: name.length > 12 ? "Laundry" : name,
      start_url: "/client",
      scope: "/",
      display: "standalone",
      background_color: "#f4f7fc",
      theme_color: "#1d5fe0",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
