import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
  weight: "variable",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: "iFlyerAI",
  description: "Pick a design. Add your details. Export a flyer you can post today.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: "/apple-icon.svg",
  },
  openGraph: {
    type: "website",
    siteName: "iFlyerAI",
    title: "iFlyerAI",
    description: "Pick a design. Add your details. Export a flyer you can post today.",
    images: [{ url: "/og-image.svg", width: 1200, height: 630, alt: "iFlyerAI flyer creation" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "iFlyerAI",
    description: "Pick a design. Add your details. Export a flyer you can post today.",
    images: ["/og-image.svg"],
  },
};

const themeScript = `(() => {
  try {
    const stored = localStorage.getItem("sharpflyer-theme");
    const choice = stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
    const resolved = choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : choice === "system" ? "light" : choice;
    document.documentElement.classList.toggle("dark", resolved === "dark");
    document.documentElement.dataset.theme = choice;
  } catch {}
})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-NG" data-theme="system" className={inter.variable} suppressHydrationWarning>
      <head>
        <Script id="sharpflyer-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
      </head>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">{children}</body>
    </html>
  );
}
