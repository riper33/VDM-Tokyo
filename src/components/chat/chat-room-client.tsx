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
  Reply,
  Copy,
  Trash2,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { splitCustomerCode } from "@/lib/utils";

interface ChatRoomMeta {
  key: string;
  label: string;
  topic: string;
  is_default?: boolean;
  created_by?: string | null;
}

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

interface ChatReplyRef {
  id: string;
  sender_name: string;
  text: string;
  created_at?: string;
}

interface ChatMessage {
  id: string;
  room: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  text: string;
  created_at: string;
  reply_to?: ChatReplyRef | null;
  attachments?: ChatAttachment[];
}

interface InlineTrackState {
  loading: boolean;
  status?: string | null;
  formattedNumber?: string;
  events?: { status: string; date: string; branch?: string }[];
  error?: string | null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getAvatarColor(name: string): string {
  const colors = [
    "bg-blue-600",
    "bg-emerald-600",
    "bg-violet-600",
    "bg-amber-600",
    "bg-rose-600",
    "bg-cyan-600",
    "bg-indigo-600",
  ];
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return colors[sum % colors.length];
}

function formatDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDateDivider(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const todayKey = formatDateKey(now.toISOString());
  const yest = new Date(now.getTime() - 86_400_000);
  const yestKey = formatDateKey(yest.toISOString());
  const key = formatDateKey(iso);
  if (key === todayKey) return "Hari Ini";
  if (key === yestKey) return "Kemarin";
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFullDateTime(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function ChatRoomClient({
  currentUserId,
  currentRoleCode,
  initialRooms,
  initialRoom,
  initialMessages,
}: {
  currentUserId: string;
  currentRoleCode: string | null;
  initialRooms: ChatRoomMeta[];
  initialRoom: string;
  initialMessages: ChatMessage[];
}) {
  const [rooms, setRooms] = useState<ChatRoomMeta[]>(initialRooms);
  const [room, setRoom] = useState<string>(initialRoom);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [trackCache, setTrackCache] = useState<Record<string, InlineTrackState>>({});

  // New Room Modal
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [newRoomLabel, setNewRoomLabel] = useState("");
  const [newRoomTopic, setNewRoomTopic] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canDeleteRoom =
    currentRoleCode === "SUPER_ADMIN" || currentRoleCode === "ADMIN";

  async function fetchMessages(targetRoom: string, silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/chat?room=${encodeURIComponent(targetRoom)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      setMessages(json.messages ?? []);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function fetchRooms() {
    try {
      const res = await fetch("/api/chat/rooms", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.rooms)) setRooms(json.rooms);
    } catch {
      // Ignore transient hiccup
    }
  }

  useEffect(() => {
    setReplyTo(null);
    void fetchMessages(room, room === initialRoom && messages.length > 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchMessages(room, true);
        void fetchRooms();
      }
    }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function jumpToMessage(msgId: string) {
    const el = document.getElementById(`chat-msg-${msgId}`);
    if (!el) {
      toast.info("Pesan asli sudah di luar riwayat terbaru.");
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(msgId);
    setTimeout(() => setHighlightId((cur) => (cur === msgId ? null : cur)), 1800);
  }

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
        body: JSON.stringify({
          room,
          text: trimmed,
          reply_to: replyTo
            ? {
                id: replyTo.id,
                sender_name: replyTo.sender_name,
                text: replyTo.text.slice(0, 140),
                created_at: replyTo.created_at,
              }
            : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengirim pesan.");
        return;
      }
      setMessages(json.messages ?? []);
      setText("");
      setReplyTo(null);
    } catch {
      toast.error("Koneksi terputus. Coba kirim ulang.");
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteMessage(msg: ChatMessage) {
    const ok = window.confirm("Hapus pesan ini?");
    if (!ok) return;
    try {
      const res = await fetch(
        `/api/chat?room=${encodeURIComponent(room)}&id=${encodeURIComponent(msg.id)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menghapus pesan.");
        return;
      }
      setMessages(json.messages ?? []);
      toast.success("Pesan dihapus.");
    } catch {
      toast.error("Koneksi gagal.");
    }
  }

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    setCreatingRoom(true);
    try {
      const res = await fetch("/api/chat/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newRoomLabel.trim(),
          topic: newRoomTopic.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat room.");
        return;
      }
      setRooms(json.rooms ?? rooms);
      setRoom(json.room.key);
      setNewRoomLabel("");
      setNewRoomTopic("");
      setRoomModalOpen(false);
      toast.success(`Room #${json.room.label} berhasil dibuat.`);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setCreatingRoom(false);
    }
  }

  async function handleDeleteRoom(target: ChatRoomMeta) {
    const ok = window.confirm(`Hapus room "#${target.label}"?`);
    if (!ok) return;
    try {
      const res = await fetch(
        `/api/chat/rooms?key=${encodeURIComponent(target.key)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menghapus room.");
        return;
      }
      const nextRooms: ChatRoomMeta[] = json.rooms ?? [];
      setRooms(nextRooms);
      if (room === target.key) setRoom("general");
      toast.success(`Room #${target.label} dihapus.`);
    } catch {
      toast.error("Koneksi gagal.");
    }
  }

  const activeRoom = rooms.find((r) => r.key === room) ?? rooms[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Team Chat Room</h2>
          <p className="text-sm text-slate-500">
            Diskusi tim ala Telegram/Discord dengan reply pesan, topik room, dan tracking resi otomatis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void fetchRooms();
              void fetchMessages(room);
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            type="button"
            variant="electric"
            size="sm"
            onClick={() => setRoomModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            Buat Room Baru
          </Button>
        </div>
      </div>

      <Card
        className="grid overflow-hidden lg:grid-cols-12"
        style={{ height: "calc(100vh - 205px)", minHeight: "540px" }}
      >
        {/* Channels Sidebar (Discord-style) */}
        <div className="flex flex-col border-b border-slate-200 bg-slate-50 lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Users className="h-3.5 w-3.5" />
              Channel ({rooms.length})
            </p>
            <button
              type="button"
              onClick={() => setRoomModalOpen(true)}
              className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-navy-900"
              title="Buat Room Baru"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto p-2 lg:flex-1 lg:flex-col lg:overflow-y-auto">
            {rooms.map((r) => {
              const active = room === r.key;
              return (
                <div
                  key={r.key}
                  className={`group flex shrink-0 items-start justify-between gap-1 rounded-lg px-2.5 py-2 transition ${
                    active
                      ? "bg-electric-500 text-white shadow-sm"
                      : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setRoom(r.key)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <Hash className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{r.label}</span>
                    </span>
                    <span
                      className={`mt-0.5 hidden truncate text-[11px] lg:block ${
                        active ? "text-electric-50/90" : "text-slate-500"
                      }`}
                    >
                      {r.topic}
                    </span>
                  </button>
                  {canDeleteRoom && !r.is_default && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoom(r)}
                      className={`hidden rounded p-1 lg:group-hover:inline-flex ${
                        active
                          ? "text-white/80 hover:bg-white/20"
                          : "text-slate-400 hover:bg-red-100 hover:text-red-600"
                      }`}
                      title="Hapus Room"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex min-h-0 flex-col lg:col-span-9">
          {/* Room Header with Topic */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                <Hash className="h-4 w-4 shrink-0 text-electric-500" />
                <span className="truncate">{activeRoom?.label ?? "Umum"}</span>
              </p>
              <p className="truncate text-[11px] text-slate-500">
                Topik: {activeRoom?.topic ?? "—"}
              </p>
            </div>
            <Badge variant="success">Live · 5s</Badge>
          </div>

          {/* Scrollable Message Stream */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F0F4F8] px-4 py-4">
            {loading && messages.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat percakapan...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 text-center text-xs text-slate-500">
                Belum ada pesan di <strong>#{activeRoom?.label}</strong>. Mulai diskusi atau kirim nomor SMARTPIT / resi.
              </div>
            ) : (
              messages.map((m, idx) => {
                const isMine = m.sender_id === currentUserId;
                const prev = idx > 0 ? messages[idx - 1] : null;
                const showDateDivider =
                  !prev || formatDateKey(prev.created_at) !== formatDateKey(m.created_at);
                const isHighlighted = highlightId === m.id;
                const canDeleteMsg =
                  isMine || currentRoleCode === "SUPER_ADMIN";

                return (
                  <div key={m.id}>
                    {showDateDivider && (
                      <div className="my-3 flex items-center justify-center">
                        <span className="rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-sm">
                          {formatDateDivider(m.created_at)}
                        </span>
                      </div>
                    )}

                    <div
                      id={`chat-msg-${m.id}`}
                      className={`group flex items-start gap-2.5 rounded-xl px-2 py-1.5 transition-colors ${
                        isHighlighted
                          ? "bg-amber-100/80 ring-2 ring-amber-300"
                          : "hover:bg-white/60"
                      }`}
                    >
                      {/* Avatar */}
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ${getAvatarColor(m.sender_name)}`}
                      >
                        {getInitials(m.sender_name)}
                      </div>

                      {/* Message Body */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-navy-900">
                            {m.sender_name}
                            {isMine && (
                              <span className="ml-1 text-[11px] font-normal text-electric-600">
                                (Anda)
                              </span>
                            )}
                          </span>
                          <span className="rounded bg-slate-200/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {m.sender_role}
                          </span>
                          <span
                            className="text-[11px] text-slate-400"
                            title={formatFullDateTime(m.created_at)}
                          >
                            {formatTime(m.created_at)}
                          </span>

                          {/* Hover Action Bar (Telegram/Discord style) */}
                          <div className="ml-auto hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 shadow-sm group-hover:flex">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTo(m);
                                inputRef.current?.focus();
                              }}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-electric-600"
                              title="Balas / Stitch pesan ini"
                            >
                              <Reply className="h-3.5 w-3.5" />
                              Balas
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(m.text);
                                toast.success("Pesan disalin.");
                              }}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                              title="Salin teks"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {canDeleteMsg && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMessage(m)}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Hapus pesan"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Quoted / Stitched Reply */}
                        {m.reply_to && (
                          <button
                            type="button"
                            onClick={() => jumpToMessage(m.reply_to!.id)}
                            className="mt-1.5 flex w-full max-w-lg items-center gap-2 rounded-lg border-l-4 border-electric-500 bg-electric-50/70 px-3 py-1.5 text-left text-xs transition hover:bg-electric-100/70"
                          >
                            <Reply className="h-3 w-3 shrink-0 text-electric-600" />
                            <div className="min-w-0">
                              <span className="font-semibold text-electric-800">
                                {m.reply_to.sender_name}
                              </span>
                              <p className="truncate text-[11px] text-slate-600">
                                {m.reply_to.text}
                              </p>
                            </div>
                          </button>
                        )}

                        {/* Message Text */}
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                          {m.text}
                        </p>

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
                                              className="flex items-start justify-between gap-2 text-[11px]"
                                            >
                                              <span className="text-slate-700">
                                                {ev.status}
                                                {ev.branch ? (
                                                  <span className="ml-1 text-slate-400">
                                                    · {ev.branch}
                                                  </span>
                                                ) : null}
                                              </span>
                                              <span className="shrink-0 font-mono text-slate-500">
                                                {ev.date}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      ) : inlineTrack.error ? (
                                        <p className="text-[11px] text-amber-700">
                                          {inlineTrack.error}
                                        </p>
                                      ) : null}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Reply Preview Bar (Telegram style) */}
          {replyTo && (
            <div className="flex items-center justify-between gap-3 border-t border-electric-100 bg-electric-50/70 px-4 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2 border-l-4 border-electric-500 pl-2.5">
                <Reply className="h-3.5 w-3.5 shrink-0 text-electric-600" />
                <div className="min-w-0">
                  <p className="font-semibold text-electric-800">
                    Membalas {replyTo.sender_name}
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    {replyTo.text}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="rounded p-1 text-slate-500 hover:bg-electric-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Message Composer */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              ref={inputRef}
              type="text"
              placeholder={`Tulis pesan atau tempel SMARTPIT / resi ke #${activeRoom?.label ?? "Umum"}...`}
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

      {/* Create New Room Modal */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Hash className="h-4 w-4 text-electric-500" />
                Buat Room Diskusi Baru
              </h3>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRoom} className="space-y-3">
              <div className="space-y-1">
                <Label>Nama Room *</Label>
                <Input
                  required
                  value={newRoomLabel}
                  onChange={(e) => setNewRoomLabel(e.target.value)}
                  placeholder="Contoh: Kendala Kuroneko, Order Januari 2027"
                />
              </div>
              <div className="space-y-1">
                <Label>Topik / Keterangan Room *</Label>
                <Input
                  required
                  value={newRoomTopic}
                  onChange={(e) => setNewRoomTopic(e.target.value)}
                  placeholder="Contoh: Koordinasi resi bermasalah & retur paket"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRoomModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="electric"
                  disabled={creatingRoom}
                >
                  {creatingRoom && <Loader2 className="h-4 w-4 animate-spin" />}
                  Buat Room
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
