import type { Metadata } from "next";

import { InstallGuide } from "./install-guide";

export const metadata: Metadata = { title: "Get the app" };

/**
 * "Get the app": how to add Action to a phone's Home Screen, where it opens
 * full screen like an installed app (app/manifest.ts). Invite links and QR
 * codes point here. iPhones in the US can't install an app from a website in
 * one tap, so iPhone gets illustrated steps; Android Chrome gets a real
 * Install button when it offers one.
 */
export default function InstallPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-12 sm:py-20">
      <InstallGuide />
    </main>
  );
}
