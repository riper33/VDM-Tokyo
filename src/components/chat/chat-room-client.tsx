"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import Link from "next/link";
import {
  Send,
  RefreshCw,
  Hash,
  Users,
  Loader2,
  Truck,
  ExternalLink,
  Package,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { splitCustomerCode } from "@/lib/utils";

interface ChatAttachment {
  customer_id: string;
  customer_code: string;
  full_name: string;
  package_name: string | null;
  area_zone: string | null;
  customer_status: string;
  payment_status: string;
  tracking_number: string | null;
  sheet_status: string | null;
}

interface ChatMessage {
  id: string;
  room: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  text: string;
  created_at: string;
  attachments?: ChatAttachment[];
}

interface InlineTrackState {
  loading: boolean;
  status?: string | null;
  formattedNumber?: string;
  events?: { status: string; date: string }[];
  error?: string | null;
}

const ROOMS = [
  {
    key: "general",
    label: "Umum",
    desc: "Koordinasi seluruh tim VDM-Tokyo",
  },
  {
    key: "admin-remote",
    label: "Admin Remote",
    desc: "Diskusi operasional admin & staf",
  },
  {
    key: "affiliate",
    label: "Affiliate & Partner",
    desc: "Komunikasi partner, order, dan komisi",
  },
] as const;

type RoomKey = (typeof ROOMS)[number]["key"];

export function ChatRoomClient({
  currentUserId,
  initialRoom,
  initialMessages,
}: {
  currentUserId: string;
  initialRoom: RoomKey;
  initialMessages: ChatMessage[];
}) {
  const [room, setRoom] = useState<RoomKey>(initialRoom);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [trackCache, setTrackCache] = useState<Record<string, InlineTrackState>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  async function fetchMessages(targetRoom: RoomKey, silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/chat?room=${targetRoom}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      setMessages(json.messages ?? []);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void fetchMessages(room, room === initialRoom && messages.length > 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchMessages(room, true);
      }
    }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleInlineTrack(trackingNo: string) {
    const clean = trackingNo.replace(/[^\d]/g, "");
    setTrackCache((prev) => ({ ...prev, [clean]: { loading: true } }));
    try {
      const res = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingNumber: clean }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTrackCache((prev) => ({
          ...prev,
          [clean]: { loading: false, error: json.error || "Gagal melacak." },
        }));
        return;
      }
      setTrackCache((prev) => ({
        ...prev,
        [clean]: {
          loading: false,
          status: json.yamatoStatus,
          formattedNumber: json.formattedNumber,
          events: json.yamatoEvents ?? [],
          error: json.fetchWarning ?? null,
        },
      }));
    } catch {
      setTrackCache((prev) => ({
        ...prev,
        [clean]: { loading: false, error: "Koneksi gagal." },
      }));
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room, text: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengirim pesan.");
        return;
      }
      setMessages(json.messages ?? []);
      setText("");
    } catch {
      toast.error("Koneksi terputus. Coba kirim ulang.");
    } finally {
      setSending(false);
    }
  }

  const activeRoom = ROOMS.find((r) => r.key === room) ?? ROOMS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Team Chat Room</h2>
          <p className="text-sm text-slate-500">
            Kirim nomor SMARTPIT atau resi untuk langsung memunculkan kartu pelanggan &amp; tracking otomatis.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void fetchMessages(room)}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <Card className="grid overflow-hidden lg:grid-cols-12" style={{ minHeight: "calc(100vh - 210px)" }}>
        {/* Room Sidebar */}
        <div className="border-b border-slate-200 bg-slate-50 p-3 lg:col-span-3 lg:border-b-0 lg:border-r">
          <p className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Users className="h-3.5 w-3.5" />
            Ruang Diskusi
          </p>
          <div className="flex gap-1.5 overflow-x-auto lg:flex-col">
            {ROOMS.map((r) => {
              const active = room === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRoom(r.key)}
                  className={`flex shrink-0 flex-col items-start rounded-lg px-3 py-2 text-left transition ${
                    active
                      ? "bg-electric-500 text-white shadow-sm"
                      : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <Hash className="h-3.5 w-3.5 opacity-80" />
                    {r.label}
                  </span>
                  <span
                    className={`mt-0.5 hidden text-[11px] lg:block ${
                      active ? "text-electric-50/90" : "text-slate-500"
                    }`}
                  >
                    {r.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex flex-col lg:col-span-9">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                <Hash className="h-4 w-4 text-electric-500" />
                {activeRoom.label}
              </p>
              <p className="text-[11px] text-slate-500">{activeRoom.desc}</p>
            </div>
            <Badge variant="success">Live · 5s</Badge>
          </div>

          <div
            className="flex-1 space-y-4 overflow-y-auto bg-slate-50/50 p-4"
            style={{ maxHeight: "calc(100vh - 340px)" }}
          >
            {loading && messages.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat percakapan...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-4 text-center text-xs text-slate-500">
                Belum ada pesan di #{activeRoom.label}. Coba kirim nomor SMARTPIT atau resi untuk melihat kartu pelanggan otomatis!
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.sender_id === currentUserId;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-navy-900">
                        {isMine ? "Anda" : m.sender_name}
                      </span>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {m.sender_role}
                      </span>
                      <span>
                        {new Date(m.created_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                        isMine
                          ? "rounded-tr-sm bg-electric-500 text-white"
                          : "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      {m.text}
                    </div>

                    {/* Auto-attached SMARTPIT / Tracking Context Cards */}
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="mt-2 w-full max-w-md space-y-2">
                        {m.attachments.map((att) => {
                          const { baseId, tag } = splitCustomerCode(att.customer_code);
                          const cleanResi = (att.tracking_number ?? "").replace(/[^\d]/g, "");
                          const inlineTrack = cleanResi ? trackCache[cleanResi] : undefined;
                          return (
                            <div
                              key={att.customer_id}
                              className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Package className="h-3.5 w-3.5 text-electric-600" />
                                    <span className="font-bold text-navy-900">
                                      {att.full_name}
                                    </span>
                                    {tag && (
                                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                        {tag}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                    ID: {baseId} · {att.package_name ?? "—"} · {att.area_zone ?? "—"}
                                  </p>
                                </div>
                                <Badge
                                  variant={
                                    att.payment_status === "PAID"
                                      ? "success"
                                      : "warning"
                                  }
                                >
                                  {att.payment_status}
                                </Badge>
                              </div>

                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/customers/${att.customer_id}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:bg-slate-50"
                                >
                                  Detail Pelanggan
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                                {cleanResi.length >= 8 && (
                                  <button
                                    type="button"
                                    disabled={inlineTrack?.loading}
                                    onClick={() => void handleInlineTrack(cleanResi)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-electric-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-electric-600 disabled:opacity-60"
                                  >
                                    {inlineTrack?.loading ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Truck className="h-3 w-3" />
                                    )}
                                    Lacak Resi {cleanResi}
                                  </button>
                                )}
                              </div>

                              {/* Inline Yamato Timeline right inside chat! */}
                              {inlineTrack && !inlineTrack.loading && (
                                <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                                  {inlineTrack.status && (
                                    <p className="mb-1.5 font-bold text-navy-900">
                                      {inlineTrack.formattedNumber}: {inlineTrack.status}
                                    </p>
                                  )}
                                  {inlineTrack.events && inlineTrack.events.length > 0 ? (
                                    <div className="space-y-1">
                                      {inlineTrack.events.map((ev, i) => (
                                        <div
                                          key={`${ev.status}-${i}`}
                                          className="flex items-center justify-between gap-2 text-[11px]"
                                        >
                                          <span className="text-slate-700">{ev.status}</span>
                                          <span className="font-mono text-slate-500">{ev.date}</span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : inlineTrack.error ? (
                                    <p className="text-[11px] text-amber-700">{inlineTrack.error}</p>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              type="text"
              placeholder={`Kirim pesan atau tempel SMARTPIT / resi ke #${activeRoom.label}...`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={sending}
              className="h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-800 focus:border-electric-500 focus:bg-white focus:outline-none"
            />
            <Button
              type="submit"
              variant="electric"
              disabled={sending || !text.trim()}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Kirim
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
