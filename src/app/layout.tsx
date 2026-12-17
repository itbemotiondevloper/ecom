import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import { ThemeScript } from "@/components/theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "BeMotion Commerce | Admin", template: "%s - BeMotion Commerce" },
  description: "BeMotion commerce operations platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full bg-app text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
