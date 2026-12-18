import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import AppShell from "@/components/AppShell";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "WatchGuard Hospital AI — Waiting Room Patient-Safety & Triage System",
  description:
    "Real-time Edge Computer Vision (MediaPipe FaceLandmarker & PoseLandmarker), Sunlit 3D Hospital Campus Digital Twin, and Gemini 2.5 Flash Nurse Triage Copilot. Zero-Video Privacy: raw video never leaves the browser.",
};

export const viewport: Viewport = {
  themeColor: "#F1F5F9",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased selection:bg-sky-200 selection:text-slate-900">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
