import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { TimeZoneCookie } from "@/components/TimeZoneCookie";

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

// Runs before first paint so the persisted (or OS-preferred) theme applies
// with no flash. A demo guest (the demo_theme=light cookie set by /demo) is
// always light. Otherwise localStorage "light"/"dark" wins, then the OS.
// It also keeps the theme-color meta (the phone's status bar / browser bar)
// matching the top bar, including when the theme is switched later.
const themeInitScript = `(function(){try{var d=document.documentElement;if(("; "+document.cookie).indexOf("; demo_theme=light")<0){var t=localStorage.getItem("theme");if(t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches)){d.classList.add("dark")}}var m=document.querySelector('meta[name="theme-color"]');var s=function(){if(m)m.content=d.classList.contains("dark")?"#141a23":"#ffffff"};s();new MutationObserver(s).observe(d,{attributes:true,attributeFilter:["class"]})}catch(e){}})();`;

// viewport-fit=cover lets the installed app draw edge to edge; the shells pad
// for the notch and home bar with env(safe-area-inset-*).
export const viewport: Viewport = {
  viewportFit: "cover",
};

export const metadata: Metadata = {
  // Each page sets its own short title (UX B-32), shown as "Projects · Action".
  title: {
    default: "Action — Where the next generation of film gets made",
    template: "%s · Action",
  },
  description:
    "A private network for pre-union actors, writers, and filmmakers — and the fans who follow them.",
  // Home Screen app on iPhone: its name under the icon, and a normal status
  // bar (dark text on light, as in Safari) rather than one drawn over the page.
  appleWebApp: {
    capable: true,
    title: "Action",
    statusBarStyle: "default",
  },
};

// The global top nav is NOT rendered here: ProShell / FanShell own the chrome
// on authenticated routes, and the (public) route group layout renders
// <SiteNav> for logged-out / marketing / public routes. Rendering it here
// would stack two top bars on every shell route.
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${barlow.variable} ${barlowCondensed.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        {/* Must come before the script, which updates it. */}
        <meta name="theme-color" content="#ffffff" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <TimeZoneCookie />
        {children}
      </body>
    </html>
  );
}
