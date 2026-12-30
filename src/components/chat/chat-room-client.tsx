"use client";

import { useState, useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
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
  Check,
  CheckCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { splitCustomerCode } from "@/lib/utils";
import type { ChatMessage, ChatReadReceipt, ChatRoomMeta } from "@/lib/chat/types";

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
  initialReads = {},
}: {
  currentUserId: string;
  currentRoleCode: string | null;
  initialRooms: ChatRoomMeta[];
  initialRoom: string;
  initialMessages: ChatMessage[];
  initialReads?: Record<string, ChatReadReceipt>;
}) {
  const [rooms, setRooms] = useState<ChatRoomMeta[]>(initialRooms);
  const [room, setRoom] = useState<string>(initialRoom);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [reads, setReads] = useState<Record<string, ChatReadReceipt>>(initialReads);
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
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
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
      if (json.reads && typeof json.reads === "object") {
        setReads(json.reads);
      }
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
  }, [messages.length, room]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  function getReadersForMessage(msg: ChatMessage): string[] {
    return Object.values(reads)
      .filter((r) => r.user_id !== currentUserId && r.last_read_at >= msg.created_at)
      .map((r) => r.name);
  }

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

  async function sendMessage() {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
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
      if (json.reads && typeof json.reads === "object") {
        setReads(json.reads);
      }
      setText("");
      setReplyTo(null);
    } catch {
      toast.error("Koneksi terputus. Coba kirim ulang.");
    } finally {
      setSending(false);
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    await sendMessage();
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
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
            Komunikasi internal tim, reply pesan, dan pelacakan resi otomatis.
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
        className="grid overflow-hidden border-slate-200/90 shadow-sm lg:grid-cols-12"
        style={{ height: "calc(100vh - 195px)", minHeight: "540px" }}
      >
        {/* Channels Sidebar */}
        <div className="flex flex-col border-b border-slate-200 bg-white lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-3">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Users className="h-3.5 w-3.5" />
              Channel ({rooms.length})
            </p>
            <button
              type="button"
              onClick={() => setRoomModalOpen(true)}
              className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900"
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
                  className={`group flex shrink-0 items-center justify-between gap-1 rounded-xl px-3 py-2.5 transition ${
                    active
                      ? "bg-electric-500 text-white shadow-sm"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setRoom(r.key)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-500 group-hover:bg-white"
                        }`}
                      >
                        <Hash className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">{r.label}</span>
                    </span>
                    <span
                      className={`mt-1 hidden truncate pl-8 text-[11px] lg:block ${
                        active ? "text-white/85" : "text-slate-500"
                      }`}
                    >
                      {r.topic}
                    </span>
                  </button>
                  {canDeleteRoom && !r.is_default && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoom(r)}
                      className={`hidden rounded-md p-1 lg:group-hover:inline-flex ${
                        active
                          ? "text-white/80 hover:bg-white/20"
                          : "text-slate-400 hover:bg-red-100 hover:text-red-600"
                      }`}
                      title="Hapus Room"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-electric-50 text-electric-600">
                <Hash className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-navy-900">
                  {activeRoom?.label ?? "Umum"}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {activeRoom?.topic ?? "—"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 sm:inline-flex">
                <CheckCheck className="h-3.5 w-3.5 text-electric-500" />
                Dibaca · ✓✓
              </span>
              <Badge variant="success">Live · 5s</Badge>
            </div>
          </div>

          {/* Scrollable Message Stream (WhatsApp/Telegram canvas) */}
          <div
            className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5"
            style={{
              backgroundColor: "#EEF2F7",
              backgroundImage:
                "radial-gradient(rgba(15, 23, 42, 0.055) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          >
            {loading && messages.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat percakapan...
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto mt-10 max-w-md rounded-2xl border border-dashed border-slate-300 bg-white/90 px-5 py-6 text-center text-xs text-slate-500 shadow-sm">
                <p className="font-semibold text-navy-900">
                  Belum ada pesan di #{activeRoom?.label}
                </p>
                <p className="mt-1">
                  Mulai diskusi dengan tim atau kirim nomor SMARTPIT / resi untuk memunculkan kartu tracking otomatis.
                </p>
              </div>
            ) : (
              messages.map((m, idx) => {
                const isMine = m.sender_id === currentUserId;
                const prev = idx > 0 ? messages[idx - 1] : null;
                const showDateDivider =
                  !prev || formatDateKey(prev.created_at) !== formatDateKey(m.created_at);
                const isGroupStart =
                  showDateDivider || !prev || prev.sender_id !== m.sender_id;
                const isHighlighted = highlightId === m.id;
                const canDeleteMsg = isMine || currentRoleCode === "SUPER_ADMIN";
                const readers = isMine ? getReadersForMessage(m) : [];
                const isRead = readers.length > 0;

                return (
                  <div key={m.id}>
                    {showDateDivider && (
                      <div className="my-4 flex items-center justify-center">
                        <span className="rounded-full border border-slate-200/80 bg-white/95 px-3.5 py-1 text-[11px] font-semibold text-slate-600 shadow-sm backdrop-blur-sm">
                          {formatDateDivider(m.created_at)}
                        </span>
                      </div>
                    )}

                    <div
                      id={`chat-msg-${m.id}`}
                      className={`group flex w-full items-end gap-2 rounded-xl px-1 py-0.5 transition-colors ${
                        isGroupStart ? "mt-3" : "mt-1"
                      } ${isMine ? "justify-end" : "justify-start"} ${
                        isHighlighted ? "bg-amber-200/50 ring-2 ring-amber-300/80" : ""
                      }`}
                    >
                      {/* Avatar for other users on the LEFT */}
                      {!isMine && (
                        <div className="w-8 shrink-0">
                          {isGroupStart && (
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm ${getAvatarColor(m.sender_name)}`}
                              title={`${m.sender_name} (${m.sender_role})`}
                            >
                              {getInitials(m.sender_name)}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Hover Action Bar on the LEFT of own bubble */}
                      {isMine && (
                        <div className="mb-1 hidden shrink-0 items-center gap-0.5 rounded-full border border-slate-200/90 bg-white/95 px-1.5 py-0.5 shadow-sm group-hover:flex">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(m);
                              inputRef.current?.focus();
                            }}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-electric-600"
                            title="Balas pesan"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(m.text);
                              toast.success("Pesan disalin.");
                            }}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900"
                            title="Salin teks"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {canDeleteMsg && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(m)}
                              className="rounded-full p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                              title="Hapus pesan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Bubble + Attachments wrapper */}
                      <div
                        className={`flex max-w-[82%] flex-col sm:max-w-[70%] ${
                          isMine ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`relative w-fit max-w-full px-3.5 py-2 shadow-sm ${
                            isMine
                              ? `bg-electric-500 text-white ${
                                  isGroupStart
                                    ? "rounded-2xl rounded-tr-sm"
                                    : "rounded-2xl rounded-r-md"
                                }`
                              : `border border-slate-200/80 bg-white text-slate-800 ${
                                  isGroupStart
                                    ? "rounded-2xl rounded-tl-sm"
                                    : "rounded-2xl rounded-l-md"
                                }`
                          }`}
                        >
                          {/* Sender Name & Role (others only, first in group) */}
                          {!isMine && isGroupStart && (
                            <div className="mb-1 flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-navy-900">
                                {m.sender_name}
                              </span>
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                {m.sender_role}
                              </span>
                            </div>
                          )}

                          {/* Quoted / Stitched Reply inside bubble */}
                          {m.reply_to && (
                            <button
                              type="button"
                              onClick={() => jumpToMessage(m.reply_to!.id)}
                              className={`mb-1.5 flex w-full min-w-[160px] max-w-full items-center gap-2 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs transition ${
                                isMine
                                  ? "border-white/90 bg-white/15 hover:bg-white/25"
                                  : "border-electric-500 bg-electric-50/80 hover:bg-electric-100/70"
                              }`}
                            >
                              <div className="min-w-0">
                                <span
                                  className={`block truncate text-[11px] font-semibold ${
                                    isMine ? "text-white" : "text-electric-700"
                                  }`}
                                >
                                  {m.reply_to.sender_name}
                                </span>
                                <span
                                  className={`block truncate text-[11px] ${
                                    isMine ? "text-white/80" : "text-slate-600"
                                  }`}
                                >
                                  {m.reply_to.text}
                                </span>
                              </div>
                            </button>
                          )}

                          {/* Message Text + Inline Timestamp & Read Receipt */}
                          <div className="flex flex-wrap items-end justify-end gap-x-2.5 gap-y-0.5">
                            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
                              {m.text}
                            </p>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 self-end pb-[1px] text-[10px] ${
                                isMine ? "text-white/80" : "text-slate-400"
                              }`}
                              title={
                                isMine
                                  ? isRead
                                    ? `Dibaca oleh ${readers.join(", ")} · ${formatFullDateTime(m.created_at)}`
                                    : `Terkirim · ${formatFullDateTime(m.created_at)}`
                                  : formatFullDateTime(m.created_at)
                              }
                            >
                              <span>{formatTime(m.created_at)}</span>
                              {isMine &&
                                (isRead ? (
                                  <CheckCheck className="h-3.5 w-3.5 text-sky-200" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 text-white/75" />
                                ))}
                            </span>
                          </div>
                        </div>

                        {/* Auto-attached SMARTPIT / Tracking Context Cards */}
                        {m.attachments && m.attachments.length > 0 && (
                          <div
                            className={`mt-1.5 w-full min-w-[260px] max-w-sm space-y-2 ${
                              isMine ? "self-end" : "self-start"
                            }`}
                          >
                            {m.attachments.map((att) => {
                              const { baseId, tag } = splitCustomerCode(att.customer_code);
                              const cleanResi = (att.tracking_number ?? "").replace(/[^\d]/g, "");
                              const inlineTrack = cleanResi ? trackCache[cleanResi] : undefined;
                              return (
                                <div
                                  key={att.customer_id}
                                  className="rounded-xl border border-slate-200/90 bg-white p-3 text-xs shadow-sm"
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
                                        ID: {baseId} · {att.package_name ?? "—"} ·{" "}
                                        {att.area_zone ?? "—"}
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

                      {/* Hover Action Bar on the RIGHT of other users' bubble */}
                      {!isMine && (
                        <div className="mb-1 hidden shrink-0 items-center gap-0.5 rounded-full border border-slate-200/90 bg-white/95 px-1.5 py-0.5 shadow-sm group-hover:flex">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(m);
                              inputRef.current?.focus();
                            }}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-electric-600"
                            title="Balas pesan"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(m.text);
                              toast.success("Pesan disalin.");
                            }}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900"
                            title="Salin teks"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {canDeleteMsg && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(m)}
                              className="rounded-full p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                              title="Hapus pesan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Reply Preview Bar */}
          {replyTo && (
            <div className="flex items-center justify-between gap-3 border-t border-electric-100 bg-electric-50/80 px-4 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2 border-l-[3px] border-electric-500 pl-2.5">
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
                className="rounded-full p-1 text-slate-500 hover:bg-electric-100"
                title="Batal balas"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Message Composer (multiline, Enter to send, Shift+Enter newline) */}
          <form
            onSubmit={handleSend}
            className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
          >
            <textarea
              ref={inputRef}
              rows={1}
              placeholder={`Tulis pesan atau tempel SMARTPIT / resi ke #${activeRoom?.label ?? "Umum"}...`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              disabled={sending}
              className="max-h-[120px] min-h-[42px] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm leading-relaxed text-slate-800 transition focus:border-electric-500 focus:bg-white focus:outline-none"
            />
            <Button
              type="submit"
              variant="electric"
              disabled={sending || !text.trim()}
              className="h-[42px] rounded-2xl px-4"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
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
