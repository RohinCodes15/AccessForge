import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Barlow_Condensed } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

// Typeface designed for low-vision readability.
const bodyFont = Atkinson_Hyperlegible({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "700"],
});

// Headings only. Drawn from California highway signs and plates, where the pilot city is.
const headingFont = Barlow_Condensed({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: { default: "AccessForge AI", template: "%s · AccessForge AI" },
  description: "Decide which pedestrian repairs to fund first, and verify that they worked.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${headingFont.variable} h-full antialiased`}>
      <head>
        {/* Scroll reveals render hidden until JavaScript fades them in; without it, show them. */}
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body className="h-full">
        {/* The prerendered grey placeholders are only ever replaced by JavaScript. */}
        <noscript>
          <p className="border-b border-warning bg-warning-soft p-4 font-semibold text-warning">
            Maps, reports, and planning tools need JavaScript. Without it they stay grey. Turn on
            JavaScript and reload this page.
          </p>
        </noscript>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
