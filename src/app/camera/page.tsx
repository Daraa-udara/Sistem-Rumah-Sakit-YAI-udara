"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const MobileCameraNodeView = dynamic(() => import("@/components/MobileCameraNodeView"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-dvh place-items-center bg-[#F1F5F9] p-4 text-xs font-semibold text-slate-600">
      Initializing Mobile CCTV Camera Node…
    </div>
  ),
});

export default function CameraNodeRoutePage() {
  const [seat, setSeat] = useState("A4");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const s = params.get("seat");
    if (s) setSeat(s);
  }, []);

  return <MobileCameraNodeView initialSeat={seat} />;
}
