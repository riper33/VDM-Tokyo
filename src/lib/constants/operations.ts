export const PAYMENT_METHOD_OPTIONS = [
  { code: "TRANSFER_YUCHO", label: "Transfer bank (YUCHO)" },
  { code: "GMO", label: "GMO" },
  { code: "RUPIAH", label: "RUPIAH" },
  { code: "QRIS", label: "QRIS" },
] as const;

export const TICKET_CATEGORY_OPTIONS = [
  { code: "ROUTER_PROBLEM", label: "UNIT POCKET /HOME BERMASALAH" },
  { code: "OTHER", label: "SIM POCKET WAJIB TUKAR" },
  { code: "FIBER_OPTIC_PROBLEM", label: "SIM HOME WIFI WAJIB TUKAR" },
  { code: "LOS", label: "PENUKARAN SIMCARD EROR" },
] as const;

export const APPROVAL_PERMISSION_ITEM = {
  code: "approvals.manage",
  module: "approvals",
  description:
    "Setujui / tolak perubahan data pelanggan, pembayaran, dan penukaran dari Affiliate (Watiah).",
} as const;
