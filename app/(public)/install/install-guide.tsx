"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Ellipsis,
  EllipsisVertical,
  Share,
  SquarePlus,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Device =
  | "standalone" // already running as the installed app
  | "in-app" // Instagram, TikTok, etc. — their browsers can't install
  | "iphone-safari"
  | "iphone-other" // Chrome, Firefox… on iPhone
  | "android"
  | "desktop";

function detectDevice(): Device {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone
  ) {
    return "standalone";
  }
  const ua = nav.userAgent;
  if (
    /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Bytedance|LinkedInApp|Snapchat|Twitter|Line\/|GSA\//.test(
      ua
    )
  ) {
    return "in-app";
  }
  // iPadOS reports itself as a Mac; touch support gives it away.
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  if (ios) {
    return /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua)
      ? "iphone-other"
      : "iphone-safari";
  }
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

const noSubscribe = () => () => {};

// Chrome's install prompt (Android and desktop). Not in TypeScript's DOM types.
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallGuide() {
  const router = useRouter();
  // null on the server and the first client render, then the real device.
  const device = useSyncExternalStore(noSubscribe, detectDevice, () => null);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [copied, setCopied] = useState(false);

  // Opened inside the installed app (e.g. iPhone kept this page's address as
  // the app's start page): go to the app's real starting point instead.
  useEffect(() => {
    if (device === "standalone") router.replace("/login");
  }, [device, router]);

  useEffect(() => {
    function onPrompt(e: Event) {
      e.preventDefault(); // we show our own button instead of Chrome's bar
      setPrompt(e as InstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setPrompt(null);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null); // a prompt can only be used once
    if (outcome === "accepted") setInstalled(true);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      // Clipboard blocked: the address is still shown on the page.
    }
  }

  return (
    <Card className="w-full max-w-md p-2">
      <CardHeader className="items-center text-center">
        <Image
          src="/icons/icon-192.png"
          alt=""
          width={64}
          height={64}
          className="mx-auto mt-3 mb-2 rounded-[15px]"
          priority
        />
        <CardTitle className="text-2xl">
          <h1>Get Action on your phone</h1>
        </CardTitle>
        <CardDescription>
          Add Action to your Home Screen. It opens full screen like any other
          app, with no App Store needed.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {device === null || device === "standalone" ? (
          // Brief: the device is known right after the first render.
          <div className="h-40" aria-hidden />
        ) : installed ? (
          <Done />
        ) : device === "iphone-safari" ? (
          <ol className="flex flex-col gap-4">
            <Step n={1}>
              Tap <Key icon={Ellipsis} srLabel="More" /> next to the address
              bar, then <Key icon={Share} label="Share" />. On older iPhones,
              tap <Key icon={Share} srLabel="Share" /> at the bottom of the
              screen.
            </Step>
            <Step n={2}>
              Scroll down and tap{" "}
              <Key icon={SquarePlus} label="Add to Home Screen" />.
            </Step>
            <Step n={3}>
              Leave <strong>Open as Web App</strong> on, then tap{" "}
              <strong>Add</strong>.
            </Step>
            <Step n={4}>
              Open Action from your Home Screen and log in. The app keeps its
              own sign-in, so you&rsquo;ll log in there once.
            </Step>
          </ol>
        ) : device === "iphone-other" ? (
          <div className="flex flex-col gap-4">
            <ol className="flex flex-col gap-4">
              <Step n={1}>
                Tap <Key icon={Share} label="Share" /> (in Chrome it&rsquo;s at
                the top right), then{" "}
                <Key icon={SquarePlus} label="Add to Home Screen" />.
              </Step>
              <Step n={2}>
                Open Action from your Home Screen and log in once.
              </Step>
            </ol>
            <p className="text-sm text-muted-foreground">
              Don&rsquo;t see Add to Home Screen? Open this page in Safari and
              follow the steps there.
            </p>
            <CopyLink copied={copied} onCopy={copyLink} />
          </div>
        ) : device === "in-app" ? (
          <div className="flex flex-col gap-4">
            <p className="text-[15px]">
              You&rsquo;re viewing this inside another app, which can&rsquo;t
              add apps to your Home Screen. Open this page in{" "}
              <strong>Safari</strong> (iPhone) or <strong>Chrome</strong>{" "}
              (Android): tap the app&rsquo;s <Key icon={Ellipsis} srLabel="More" />{" "}
              menu and choose <strong>Open in browser</strong>, or copy the
              link and paste it there.
            </p>
            <CopyLink copied={copied} onCopy={copyLink} />
          </div>
        ) : device === "android" ? (
          prompt ? (
            <div className="flex flex-col gap-3">
              <Button
                type="button"
                size="lg"
                onClick={install}
                className="h-11 w-full text-base"
              >
                Install Action
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Then open Action from your Home Screen.
              </p>
            </div>
          ) : (
            <ol className="flex flex-col gap-4">
              <Step n={1}>
                Tap <Key icon={EllipsisVertical} srLabel="Menu" /> at the top
                right of Chrome, then <strong>Install app</strong> (or{" "}
                <strong>Add to Home screen</strong>).
              </Step>
              <Step n={2}>
                Open Action from your Home Screen and log in.
              </Step>
            </ol>
          )
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-[15px]">
              Open this page on your phone:{" "}
              <strong className="break-all">
                {window.location.host}/install
              </strong>
            </p>
            {prompt && (
              <Button
                type="button"
                variant="outline"
                onClick={install}
                className="h-11 w-full text-base"
              >
                Or install on this computer
              </Button>
            )}
          </div>
        )}

        <Link
          href="/login"
          className="focus-ring self-center rounded-md text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Continue in the browser
        </Link>
      </CardContent>
    </Card>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent">
        {n}
      </span>
      <p className="pt-0.5 text-[15px] leading-relaxed">{children}</p>
    </li>
  );
}

/** A button as it looks on the phone, drawn inline in the instructions. */
function Key({
  icon: Icon,
  label,
  srLabel,
}: {
  icon: LucideIcon;
  label?: string;
  srLabel?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-sunken px-1.5 py-0.5 align-middle text-[13px] font-semibold leading-none">
      <Icon aria-hidden className="size-4" strokeWidth={2} />
      {label}
      {srLabel && <span className="sr-only">{srLabel}</span>}
    </span>
  );
}

function CopyLink({
  copied,
  onCopy,
}: {
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onCopy}
      className="h-11 w-full text-base"
    >
      {copied ? (
        <Check className="size-4" aria-hidden />
      ) : (
        <Copy className="size-4" aria-hidden />
      )}
      {copied ? "Link copied" : "Copy link"}
    </Button>
  );
}

function Done() {
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-success-bg text-success">
        <Check className="size-5" aria-hidden />
      </span>
      <p className="font-semibold">Installed</p>
      <p className="text-sm text-muted-foreground">
        Open Action from your Home Screen and log in.
      </p>
    </div>
  );
}
