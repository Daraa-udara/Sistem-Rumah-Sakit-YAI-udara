import type { SosCategoryCode, SosCloseReason } from "./config";
import type { SosLocale } from "./types";

export interface SosPatientCopy {
  langAttr: "en" | "id";
  demoBanner: string;
  seatCheckHint: string;
  wrongSeatBtn: string;
  wrongSeatTitle: string;
  wrongSeatBody: string;
  wrongSeatClose: string;
  howCanWeHelp: string;
  tapExplainer: string;
  categories: Record<SosCategoryCode, string>;
  categoryShort: Record<SosCategoryCode, string>;
  showScreenBtn: string;
  showScreenTitle: string;
  showScreenHeadline: string;
  showScreenSub: string;
  showScreenBack: string;
  directHelpFooter: string;
  statusSending: string;
  statusReceivedWaiting: string;
  statusAcknowledged: string;
  statusUrgentUpdateWaiting: string;
  statusResponding: string;
  statusClosed: string;
  statusNotSentOffline: string;
  statusUncertainDelivery: string;
  statusRejected: string;
  staleBanner: string;
  lastCheckedLabel: string;
  retrySameBtn: string;
  escalateUrgentBtn: string;
  sentByMistakeBtn: string;
  sentByMistakeConfirmTitle: string;
  sentByMistakeConfirmBody: string;
  sentByMistakeConfirmYes: string;
  sentByMistakeConfirmCancel: string;
  correctionRecorded: string;
  askAgainBtn: string;
  clearScreenBtn: string;
  clearScreenHint: string;
  invalidLocationTitle: string;
  invalidLocationBody: string;
  disabledLocationTitle: string;
  disabledLocationBody: string;
  serviceDisabledTitle: string;
  serviceDisabledBody: string;
  requestRefLabel: string;
  sentAtLabel: string;
  updatedAtLabel: string;
  currentNeedLabel: string;
  earlierNeedLabel: string;
}

export const SOS_PATIENT_COPY: Record<SosLocale, SosPatientCopy> = {
  en: {
    langAttr: "en",
    demoBanner: "DEMO · No real staff will be contacted",
    seatCheckHint: "Check that this matches your chair.",
    wrongSeatBtn: "Wrong seat?",
    wrongSeatTitle: "Not sitting at this chair?",
    wrongSeatBody:
      "Please scan the QR code printed on the chair where you are sitting, or tap 'Show this screen to someone nearby' to ask for help directly.",
    wrongSeatClose: "Back",
    howCanWeHelp: "How can we help?",
    tapExplainer: "Tapping a button sends that request for this seat.",
    categories: {
      URGENT_HELP: "I need help now",
      FEELING_WORSE: "I feel worse",
      MOBILITY: "I need help moving",
      NURSE: "I would like a nurse",
      COMMUNICATION: "I need help communicating",
    },
    categoryShort: {
      URGENT_HELP: "I need help now",
      FEELING_WORSE: "Feeling worse",
      MOBILITY: "Mobility assistance",
      NURSE: "Nurse requested",
      COMMUNICATION: "Help communicating",
    },
    showScreenBtn: "Show this screen to someone nearby",
    showScreenTitle: "SHOW TO SOMEONE NEARBY",
    showScreenHeadline: "Please help me contact staff",
    showScreenSub: "I am waiting at this chair and need assistance.",
    showScreenBack: "Return to my request",
    directHelpFooter: "If you need immediate help, alert someone nearby now.",
    statusSending: "Sending…",
    statusReceivedWaiting:
      "Request received by the system. Waiting for staff to acknowledge.",
    statusAcknowledged: "A staff member has seen your request.",
    statusUrgentUpdateWaiting:
      "Urgent update received by the system. Waiting for staff to acknowledge this update.",
    statusResponding: "A staff member marked this request as in progress.",
    statusClosed: "Staff closed this request. You can ask again.",
    statusNotSentOffline: "Request not sent. Please alert someone nearby.",
    statusUncertainDelivery:
      "We couldn't confirm delivery. Please alert someone nearby.",
    statusRejected:
      "This request could not be accepted. Please alert someone nearby.",
    staleBanner: "Connection interrupted — showing last confirmed status.",
    lastCheckedLabel: "Last checked",
    retrySameBtn: "Check or retry this request",
    escalateUrgentBtn: "I need help now",
    sentByMistakeBtn: "Sent by mistake",
    sentByMistakeConfirmTitle: "Mark as sent by mistake?",
    sentByMistakeConfirmBody:
      "This notifies staff that the request may have been sent by mistake. Staff will review before closing it.",
    sentByMistakeConfirmYes: "Yes, send correction",
    sentByMistakeConfirmCancel: "Keep request as is",
    correctionRecorded: "Correction noted for staff review.",
    askAgainBtn: "Ask for help again",
    clearScreenBtn: "Clear this screen",
    clearScreenHint: "Clears this screen only; staff still see any open request.",
    invalidLocationTitle: "Chair code not recognized",
    invalidLocationBody:
      "This QR link does not match an active waiting room chair. Please scan the code on your chair or alert someone nearby.",
    disabledLocationTitle: "This chair code is no longer active",
    disabledLocationBody:
      "This printed QR code was retired or disabled. Please scan the updated label on your chair or alert someone nearby.",
    serviceDisabledTitle: "Patient help page is unavailable",
    serviceDisabledBody:
      "This local demonstration service is currently turned off. Please alert someone nearby now.",
    requestRefLabel: "Reference",
    sentAtLabel: "Received",
    updatedAtLabel: "Urgent update",
    currentNeedLabel: "Current request",
    earlierNeedLabel: "Earlier request",
  },
  id: {
    langAttr: "id",
    demoBanner: "DEMO · Tidak ada petugas sungguhan yang akan dihubungi",
    seatCheckHint: "Pastikan ini sesuai dengan kursi Anda.",
    wrongSeatBtn: "Salah kursi?",
    wrongSeatTitle: "Bukan kursi tempat Anda duduk?",
    wrongSeatBody:
      "Silakan pindai kode QR pada kursi tempat Anda duduk, atau ketuk 'Tunjukkan layar ini kepada orang di sekitar' untuk meminta bantuan langsung.",
    wrongSeatClose: "Kembali",
    howCanWeHelp: "Bagaimana kami bisa membantu?",
    tapExplainer: "Mengetuk tombol akan mengirim permintaan untuk kursi ini.",
    categories: {
      URGENT_HELP: "Saya perlu bantuan sekarang",
      FEELING_WORSE: "Kondisi saya memburuk",
      MOBILITY: "Saya perlu bantuan untuk bergerak",
      NURSE: "Saya ingin memanggil perawat",
      COMMUNICATION: "Saya perlu bantuan untuk berkomunikasi",
    },
    categoryShort: {
      URGENT_HELP: "Perlu bantuan sekarang",
      FEELING_WORSE: "Kondisi memburuk",
      MOBILITY: "Bantuan bergerak",
      NURSE: "Memanggil perawat",
      COMMUNICATION: "Bantuan berkomunikasi",
    },
    showScreenBtn: "Tunjukkan layar ini kepada orang di sekitar",
    showScreenTitle: "TUNJUKKAN KEPADA ORANG DI SEKITAR",
    showScreenHeadline: "Tolong bantu saya menghubungi petugas",
    showScreenSub: "Saya menunggu di kursi ini dan membutuhkan bantuan.",
    showScreenBack: "Kembali ke permintaan saya",
    directHelpFooter:
      "Jika Anda memerlukan bantuan segera, beri tahu orang di sekitar Anda sekarang.",
    statusSending: "Mengirim…",
    statusReceivedWaiting:
      "Permintaan diterima sistem. Menunggu konfirmasi petugas.",
    statusAcknowledged: "Petugas telah melihat permintaan Anda.",
    statusUrgentUpdateWaiting:
      "Pembaruan mendesak diterima sistem. Menunggu konfirmasi petugas untuk pembaruan ini.",
    statusResponding: "Petugas menandai permintaan ini sedang ditangani.",
    statusClosed:
      "Petugas menutup permintaan ini. Anda dapat meminta bantuan lagi.",
    statusNotSentOffline:
      "Permintaan tidak terkirim. Segera minta bantuan orang di sekitar Anda.",
    statusUncertainDelivery:
      "Pengiriman belum dapat dipastikan. Segera minta bantuan orang di sekitar Anda.",
    statusRejected:
      "Permintaan ini tidak dapat diterima. Segera minta bantuan orang di sekitar Anda.",
    staleBanner: "Koneksi terputus — menampilkan status terkonfirmasi terakhir.",
    lastCheckedLabel: "Terakhir diperiksa",
    retrySameBtn: "Periksa atau kirim ulang permintaan ini",
    escalateUrgentBtn: "Saya perlu bantuan sekarang",
    sentByMistakeBtn: "Terkirim tanpa sengaja",
    sentByMistakeConfirmTitle: "Tandai sebagai terkirim tanpa sengaja?",
    sentByMistakeConfirmBody:
      "Ini memberi tahu petugas bahwa permintaan mungkin terkirim tanpa sengaja. Petugas akan meninjau sebelum menutupnya.",
    sentByMistakeConfirmYes: "Ya, kirim koreksi",
    sentByMistakeConfirmCancel: "Biarkan permintaan tetap aktif",
    correctionRecorded: "Koreksi dicatat untuk ditinjau petugas.",
    askAgainBtn: "Minta bantuan lagi",
    clearScreenBtn: "Bersihkan layar ini",
    clearScreenHint:
      "Hanya membersihkan layar ini; petugas tetap melihat permintaan yang terbuka.",
    invalidLocationTitle: "Kode kursi tidak dikenali",
    invalidLocationBody:
      "Tautan QR ini tidak cocok dengan kursi ruang tunggu aktif. Pindai kode di kursi Anda atau beri tahu orang di sekitar.",
    disabledLocationTitle: "Kode kursi ini tidak lagi aktif",
    disabledLocationBody:
      "Kode QR cetak ini telah dinonaktifkan atau diganti. Pindai label terbaru di kursi Anda atau beri tahu orang di sekitar.",
    serviceDisabledTitle: "Halaman bantuan pasien tidak tersedia",
    serviceDisabledBody:
      "Layanan demo lokal ini sedang dimatikan. Segera beri tahu orang di sekitar Anda.",
    requestRefLabel: "Referensi",
    sentAtLabel: "Diterima",
    updatedAtLabel: "Pembaruan mendesak",
    currentNeedLabel: "Permintaan saat ini",
    earlierNeedLabel: "Permintaan sebelumnya",
  },
};

export const SOS_CLOSE_REASON_LABELS: Record<SosCloseReason, string> = {
  ASSISTANCE_PROVIDED: "Assistance provided",
  CORRECTION_REVIEWED: "Patient correction reviewed",
  DUPLICATE_REVIEWED: "Duplicate reviewed",
  PATIENT_LEFT: "Seat checked · person no longer waiting",
};

export function detectPreferredLocale(): SosLocale {
  if (typeof navigator === "undefined") return "en";
  const langs = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  for (const lang of langs) {
    if (lang.toLowerCase().startsWith("id") || lang.toLowerCase().startsWith("in")) {
      return "id";
    }
    if (lang.toLowerCase().startsWith("en")) {
      return "en";
    }
  }
  return "en";
}
