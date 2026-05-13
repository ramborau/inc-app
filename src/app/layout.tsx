import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "BotPe INC",
  description: "BotPe INC — smart networking for INC delegates with AI assistant.",
  applicationName: "BotPe INC",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "BotPe INC", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = {
  themeColor: "#00c307",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${interTight.variable} h-full antialiased`}>
      <head>
        <link rel="icon" href="/icon-192.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icon-512.png" />
      </head>
      <body className="min-h-full flex flex-col gradient-bg">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
