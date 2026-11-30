import type { MetadataRoute } from "next";

/**
 * Web app manifest: lets phones install Action to the Home Screen and open it
 * full screen like an app (see /install). Served at /manifest.webmanifest.
 *
 * start_url is /login: signed-in members are sent straight on to their app by
 * the proxy, and signed-out people land on the sign-in screen rather than the
 * marketing page.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Action",
    short_name: "Action",
    description:
      "A private network for pre-union actors, writers, and filmmakers — and the fans who follow them.",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    // Android's launch screen: the navy of the app icon.
    background_color: "#14213d",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
