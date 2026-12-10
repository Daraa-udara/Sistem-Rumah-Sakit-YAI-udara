import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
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
  title: "AegisMed Vision AI — High-Neon Hospital Waiting Room Patient-Safety & Triage",
  description:
    "Real-time Edge Computer Vision (MediaPipe FaceLandmarker & PoseLandmarker), 3D Emissive Waiting Room Digital Twin, and Gemini Flash HITL Nurse Triage Copilot. Zero-Video Privacy: frames never leave the browser.",
};

export const viewport: Viewport = {
  themeColor: "#03060D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="font-sans antialiased selection:bg-[#00F0FF]/30 selection:text-white">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
