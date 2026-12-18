"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import LandingPage from "./LandingPage";

const MobileCameraNodeView = dynamic(() => import("./MobileCameraNodeView"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-dvh place-items-center bg-[#F1F5F9] p-4 text-xs font-semibold text-slate-600">
      Initializing Mobile CCTV Camera Node…
    </div>
  ),
});

export default function HomeEntryRouter() {
  const [cameraSeat, setCameraSeat] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "camera") {
      setCameraSeat(params.get("seat") || "A4");
    }
  }, []);

  if (cameraSeat) {
    return <MobileCameraNodeView initialSeat={cameraSeat} />;
  }

  return <LandingPage />;
}
