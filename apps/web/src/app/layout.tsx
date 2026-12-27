import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Hubot_Sans } from "next/font/google";
import localFont from "next/font/local";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

// Drawn by the Braille Institute for low-vision readers: every letter is hard to mistake.
const bodyFont = Atkinson_Hyperlegible_Next({ variable: "--font-body", subsets: ["latin"] });

// Headlines and figures. Variable in width too, so it can stand wide on a desktop and stay
// readable on a phone.
const headingFont = Hubot_Sans({
  variable: "--font-heading",
  subsets: ["latin"],
  axes: ["wdth"],
});

// Hubot Sans strikes through its zero, which reads as a Greek letter in a headline number. Its
// sister face Mona Sans (SIL Open Font License 1.1) draws a plain one. The file holds its ten
// proportional digits and nothing else.
const figureFont = localFont({
  variable: "--font-figures",
  src: "./fonts/mona-sans-digits.woff2",
  weight: "200 900",
  declarations: [
    { prop: "unicode-range", value: "U+30-39" },
    { prop: "font-stretch", value: "75% 125%" },
  ],
  adjustFontFallback: false,
});

// Absolute base for the share picture, so link previews (Devpost, chat apps) find it.
export const metadata: Metadata = {
  metadataBase: new URL("https://accessforge-zeta.vercel.app"),
  title: { default: "AccessForge AI", template: "%s | AccessForge AI" },
  description: "Decide which pedestrian repairs to fund first, and verify that they worked.",
  openGraph: { siteName: "AccessForge", type: "website" },
  // The picture is opengraph-image.jpg, beside this file.
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#f7f7f2", colorScheme: "light" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${headingFont.variable} ${figureFont.variable} antialiased`}
    >
      <head>
        {/* Scroll reveals and the drawings that stand in for 3D render hidden until JavaScript brings
            them up; without it, show them. */}
        <noscript>
          <style>
            {
              "[data-reveal],[data-stand-in]{opacity:1!important;transform:none!important}.af-wait *{animation-play-state:running!important}"
            }
          </style>
        </noscript>
      </head>
      <body>
        {/* The prerendered placeholders are only ever replaced by JavaScript. */}
        <noscript>
          <p className="relative z-50 bg-warning-soft p-4 font-semibold text-ink">
            Maps, reports, and planning tools need JavaScript. Without it they stay empty. Turn on
            JavaScript and reload this page.
          </p>
        </noscript>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
