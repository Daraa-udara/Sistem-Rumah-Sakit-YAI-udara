import type { Metadata } from "next";
import { isSilentSosServerEnabled } from "@/lib/sos/config";
import { getLocalSosStore } from "@/lib/sos/serverStore";
import PatientHelpPhone from "@/components/sos/PatientHelpPhone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "WatchGuard Patient Help · Local Demo",
  description: "Request waiting room assistance silently without registration. Local demonstration only.",
  robots: { index: false, follow: false },
};

export default async function PatientHelpPage({
  params,
}: {
  params: Promise<{ publicSeatTag: string }>;
}) {
  const { publicSeatTag } = await params;
  const enabled = isSilentSosServerEnabled();

  const resolved = enabled
    ? await getLocalSosStore().resolvePublicLocation(publicSeatTag)
    : null;
  const initialLocation = resolved?.ok && resolved.data ? resolved.data : null;

  return (
    <>
      <noscript>
        <div
          style={{
            margin: "16px auto",
            maxWidth: "420px",
            padding: "16px",
            border: "2px solid #0F172A",
            borderRadius: "12px",
            fontFamily: "system-ui, sans-serif",
            background: "#FFFFFF",
            color: "#0F172A",
          }}
        >
          <p style={{ fontWeight: 700, marginBottom: "8px" }}>
            DEMO · No real staff will be contacted / Tidak ada petugas sungguhan yang akan dihubungi
          </p>
          {initialLocation ? (
            <p style={{ fontSize: "20px", fontWeight: 800, marginBottom: "8px" }}>
              {initialLocation.seatLabel} · {initialLocation.zoneLabelEn}
            </p>
          ) : null}
          <p style={{ fontSize: "16px", fontWeight: 700 }}>
            Please help me contact staff. / Tolong bantu saya menghubungi petugas.
          </p>
          <p style={{ fontSize: "13px", marginTop: "8px" }}>
            JavaScript is disabled. Show this screen to someone nearby or alert a staff member now.
          </p>
        </div>
      </noscript>
      <PatientHelpPhone
        featureEnabled={enabled}
        initialLocation={initialLocation}
        rawTag={publicSeatTag}
      />
    </>
  );
}
