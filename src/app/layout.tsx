import type { Metadata, Viewport } from "next";
import "@fontsource-variable/geist";

import "./globals.css";
import BottomNav from "@/components/BottomNav";
import InstallPrompt from "@/components/InstallPrompt";

export const metadata: Metadata = {
  title: "Highfive 2.3",
  description: "Plan your day, write privately and follow through on goals with friends.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (localStorage.getItem('hf_theme') !== 'dark') {
                  document.documentElement.classList.add('light');
                }
              } catch (_) { document.documentElement.classList.add('light') }
            `,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col bg-hf-bg pb-24 text-hf-text">
        {children}
        <InstallPrompt />
        <BottomNav />
      </body>
    </html>
  );
}