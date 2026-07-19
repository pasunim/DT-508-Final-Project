import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./tokens.css";
import "./globals.css";
import ThemeInitScript from "@/components/ThemeInitScript";
import { ThemeProvider } from "@/components/ThemeProvider";

const plexSansThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--dg-font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DriveGuard — Control Center",
  description: "DriveGuard control center dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" suppressHydrationWarning className={plexSansThai.variable}>
      <head>
        <ThemeInitScript />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
