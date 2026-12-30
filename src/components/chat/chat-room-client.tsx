"use client";

import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ChangeEvent,
  type ClipboardEvent,
} from "react";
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
  ArrowLeft,
  Check,
  CheckCheck,
  Eye,
  Search,
  MessagesSquare,
  Paperclip,
  FileText,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { splitCustomerCode } from "@/lib/utils";
import type {
  ChatFileAttachment,
  ChatMessage,
  ChatReadReceipt,
  ChatRoomMeta,
} from "@/lib/chat/types";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

function formatShortDateOrTime(iso: string): string {
  const now = new Date();
  if (formatDateKey(iso) === formatDateKey(now.toISOString())) {
    return formatTime(iso);
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

function formatFullDateTime(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function emitUnreadUpdate(totalUnread: number) {
  window.dispatchEvent(
    new CustomEvent<number>("vdm-chat-unread-updated", { detail: totalUnread })
  );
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
  initialRoom: string | null;
  initialMessages: ChatMessage[];
  initialReads?: Record<string, ChatReadReceipt>;
}) {
  const [rooms, setRooms] = useState<ChatRoomMeta[]>(initialRooms);
  const [room, setRoom] = useState<string | null>(initialRoom);
  const [roomSearch, setRoomSearch] = useState("");
  const [roomFilter, setRoomFilter] = useState<"all" | "unread">("all");
  const [mobileView, setMobileView] = useState<"chat" | "rooms">(
    initialRoom ? "chat" : "rooms"
  );
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [reads, setReads] = useState<Record<string, ChatReadReceipt>>(initialReads);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pendingFiles, setPendingFiles] = useState<ChatFileAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewImage, setPreviewImage] = useState<ChatFileAttachment | null>(null);
  const [infoMessage, setInfoMessage] = useState<ChatMessage | null>(null);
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevUnreadRef = useRef<Record<string, number>>({});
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

  async function fetchRooms(notifyNew = false) {
    try {
      const res = await fetch("/api/chat/rooms", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.rooms)) {
        const nextRooms: ChatRoomMeta[] = json.rooms;
        if (notifyNew) {
          for (const r of nextRooms) {
            const cur = r.unread_count ?? 0;
            const prev = prevUnreadRef.current[r.key] ?? 0;
            if (r.key !== room && cur > prev) {
              toast.info(`Pesan baru di #${r.label}`, {
                description: r.last_message_sender
                  ? `${r.last_message_sender}: ${r.last_message_text ?? ""}`
                  : r.last_message_text ?? undefined,
                action: {
                  label: "Buka",
                  onClick: () => setRoom(r.key),
                },
              });
            }
          }
        }
        const map: Record<string, number> = {};
        for (const r of nextRooms) map[r.key] = r.unread_count ?? 0;
        prevUnreadRef.current = map;
        setRooms(nextRooms);
      }
      if (typeof json.totalUnread === "number") {
        emitUnreadUpdate(json.totalUnread);
      }
    } catch {
      // Ignore transient hiccup
    }
  }

  useEffect(() => {
    setReplyTo(null);
    // Sync active room state to URL so refresh stays on the exact room or closed list
    if (typeof window !== "undefined") {
      const nextUrl = room ? `/chat?room=${encodeURIComponent(room)}` : "/chat?room=none";
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    }
    if (room) {
      void (async () => {
        await fetchMessages(room, room === initialRoom && messages.length > 0);
        await fetchRooms(false);
      })();
    } else {
      void fetchRooms(false);
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        if (room) void fetchMessages(room, true);
        void fetchRooms(true);
      }
    }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, room]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  function getReadersForMessage(msg: ChatMessage): ChatReadReceipt[] {
    return Object.values(reads).filter(
      (r) => r.user_id !== currentUserId && r.last_read_at >= msg.created_at
    );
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

  async function uploadFiles(fileList: File[]) {
    if (!room || fileList.length === 0) return;
    const remainingSlots = Math.max(0, 5 - pendingFiles.length);
    if (remainingSlots === 0) {
      toast.error("Maksimal 5 lampiran per pesan.");
      return;
    }
    const batch = fileList.slice(0, remainingSlots);
    setUploading(true);
    try {
      const uploaded: ChatFileAttachment[] = [];
      for (const file of batch) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error(`${file.name} melebihi batas 5 MB.`);
          continue;
        }
        const fd = new FormData();
        fd.append("file", file);
        fd.append("room", room);
        const res = await fetch("/api/chat/files", { method: "POST", body: fd });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || `Gagal mengunggah ${file.name}.`);
          continue;
        }
        if (json.file) uploaded.push(json.file as ChatFileAttachment);
      }
      if (uploaded.length > 0) {
        setPendingFiles((prev) => [...prev, ...uploaded]);
        toast.success(`${uploaded.length} lampiran siap dikirim.`);
      }
    } catch {
      toast.error("Gagal mengunggah lampiran ke database.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) void uploadFiles(files);
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(e.clipboardData?.items ?? []);
    const pastedFiles: File[] = [];
    for (const item of items) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void uploadFiles(pastedFiles);
    }
  }

  async function sendMessage() {
    const trimmed = text.trim();
    if ((!trimmed && pendingFiles.length === 0) || sending || uploading || !room) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room,
          text: trimmed,
          files: pendingFiles.length > 0 ? pendingFiles : undefined,
          reply_to: replyTo
            ? {
                id: replyTo.id,
                sender_name: replyTo.sender_name,
                text: (replyTo.text || replyTo.files?.[0]?.name || "Lampiran").slice(0, 140),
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
      setPendingFiles([]);
      setReplyTo(null);
      void fetchRooms(false);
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
    if (!room) return;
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
      void fetchRooms(false);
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
      if (typeof json.totalUnread === "number") emitUnreadUpdate(json.totalUnread);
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
      if (typeof json.totalUnread === "number") emitUnreadUpdate(json.totalUnread);
      if (room === target.key) setRoom("general");
      toast.success(`Room #${target.label} dihapus.`);
    } catch {
      toast.error("Koneksi gagal.");
    }
  }

  const activeRoom = room ? rooms.find((r) => r.key === room) ?? null : null;
  const totalUnreadAll = rooms.reduce((sum, r) => sum + (r.unread_count ?? 0), 0);
  const otherRoomsUnread = rooms
    .filter((r) => r.key !== room)
    .reduce((sum, r) => sum + (r.unread_count ?? 0), 0);
  const filteredRooms = rooms.filter((r) => {
    if (roomFilter === "unread" && (r.unread_count ?? 0) === 0) return false;
    if (roomSearch.trim()) {
      const q = roomSearch.toLowerCase();
      return (
        r.label.toLowerCase().includes(q) ||
        r.topic.toLowerCase().includes(q) ||
        (r.last_message_text ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });
  const infoReaders = infoMessage ? getReadersForMessage(infoMessage) : [];

  return (
    <div className="min-w-0">
      {/* WhatsApp Web Style Container: split on desktop, single-pane on mobile */}
      <Card className="grid h-[calc(100dvh-82px)] min-h-[480px] w-full min-w-0 grid-cols-1 overflow-hidden border-slate-200/90 shadow-sm dark:border-slate-700/80 dark:bg-slate-900 lg:h-[calc(100vh-118px)] lg:grid-cols-[340px_1fr] xl:grid-cols-[370px_1fr]">
        {/* Left Panel: Room List (always visible on desktop, toggled on mobile) */}
        <div
          className={`${
            mobileView === "rooms" ? "flex" : "hidden"
          } min-h-0 min-w-0 flex-col border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900 lg:flex lg:border-r`}
        >
          {/* WhatsApp Web Top Bar */}
          <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
            <h2 className="text-xl font-bold text-navy-900 dark:text-slate-100">
              Team Chat
            </h2>
            <button
              type="button"
              onClick={() => setRoomModalOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-electric-500 text-white shadow-sm transition hover:bg-electric-600"
              title="Buat Room Baru"
              aria-label="Buat Room Baru"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Search Input */}
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder="Cari room atau obrolan..."
                className="h-9 w-full rounded-full border border-slate-200 bg-slate-100 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-electric-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Filter Pills (Semua / Belum dibaca) */}
          <div className="flex items-center gap-1.5 border-b border-slate-100 px-3 pb-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRoomFilter("all")}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                roomFilter === "all"
                  ? "bg-electric-500/15 text-electric-700 dark:bg-electric-500/25 dark:text-blue-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              Semua ({rooms.length})
            </button>
            <button
              type="button"
              onClick={() => setRoomFilter("unread")}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                roomFilter === "unread"
                  ? "bg-electric-500/15 text-electric-700 dark:bg-electric-500/25 dark:text-blue-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              Belum dibaca {totalUnreadAll > 0 ? totalUnreadAll : ""}
            </button>
          </div>

          {/* Scrollable Room Rows */}
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
            {filteredRooms.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-slate-400">
                Tidak ada room yang cocok.
              </p>
            ) : (
              filteredRooms.map((r) => {
                const active = room === r.key;
                const unread = active ? 0 : r.unread_count ?? 0;
                return (
                  <div
                    key={r.key}
                    className={`group flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2.5 transition ${
                      active
                        ? "bg-slate-100 dark:bg-slate-800"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRoom(r.key);
                        setMobileView("chat");
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm ${
                          active ? "bg-electric-500" : getAvatarColor(r.label)
                        }`}
                      >
                        <Hash className="h-4.5 w-4.5" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-sm text-navy-900 dark:text-slate-100 ${
                              unread > 0 ? "font-bold" : "font-semibold"
                            }`}
                          >
                            {r.label}
                          </span>
                          {r.last_message_at && (
                            <span
                              className={`shrink-0 text-[11px] ${
                                unread > 0
                                  ? "font-semibold text-emerald-600 dark:text-emerald-400"
                                  : "text-slate-400"
                              }`}
                            >
                              {formatShortDateOrTime(r.last_message_at)}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs ${
                              unread > 0
                                ? "font-medium text-slate-700 dark:text-slate-200"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {r.last_message_text
                              ? `${r.last_message_sender ? `${r.last_message_sender}: ` : ""}${r.last_message_text}`
                              : r.topic}
                          </span>
                          {unread > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white shadow-sm">
                              {unread > 99 ? "99+" : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {canDeleteRoom && !r.is_default && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRoom(r)}
                        className="hidden rounded-md p-1.5 text-slate-400 hover:bg-red-100 hover:text-red-600 group-hover:inline-flex dark:hover:bg-red-500/20"
                        title="Hapus Room"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel: Active Chat OR WhatsApp Web Welcome Screen */}
        <div
          className={`${
            mobileView === "chat" ? "flex" : "hidden"
          } min-h-0 min-w-0 flex-col bg-[#EEF2F7] dark:bg-[#0B1220] lg:flex`}
        >
          {!activeRoom ? (
            /* Empty / Closed Chat State (like WhatsApp Web right pane) */
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm dark:border-slate-700/80 dark:bg-slate-900">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-electric-50 text-electric-600 dark:bg-electric-500/15 dark:text-blue-400">
                  <MessagesSquare className="h-8 w-8" />
                </div>
                <h3 className="text-lg font-bold text-navy-900 dark:text-slate-100">
                  Team Chat VDM-Tokyo
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Pilih room di sebelah kiri untuk mulai berdiskusi. Kirim nomor SMARTPIT atau resi untuk memunculkan kartu pelanggan &amp; tracking Kuroneko Yamato otomatis.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="electric"
                    size="sm"
                    onClick={() => {
                      setRoom("general");
                      setMobileView("chat");
                    }}
                  >
                    Buka #Umum
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRoomModalOpen(true)}
                  >
                    <Plus className="h-4 w-4" />
                    Buat Room
                  </Button>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                <Link
                  href="/tracking"
                  className="inline-flex items-center gap-1.5 hover:text-electric-600 dark:hover:text-blue-400"
                >
                  <Truck className="h-3.5 w-3.5" />
                  Tracking Paket
                </Link>
                <Link
                  href="/customers"
                  className="inline-flex items-center gap-1.5 hover:text-electric-600 dark:hover:text-blue-400"
                >
                  <Users className="h-3.5 w-3.5" />
                  Data Pelanggan
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Room Header with Back / Close Chat Button (works on both desktop & mobile) */}
              <div className="flex min-w-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700/80 dark:bg-slate-900 sm:px-4">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRoom(null);
                      setMobileView("rooms");
                    }}
                    className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-navy-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label="Kembali / Tutup chat"
                    title="Kembali / Tutup chat"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {otherRoomsUnread > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-white shadow-sm lg:hidden">
                        {otherRoomsUnread > 9 ? "9+" : otherRoomsUnread}
                      </span>
                    )}
                  </button>
                  <div className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-white sm:flex ${getAvatarColor(activeRoom.label)}`}>
                    <Hash className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-navy-900 dark:text-slate-100">
                      {activeRoom.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {activeRoom.topic}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 sm:px-2.5 sm:text-[11px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 sm:h-2 sm:w-2" />
                    Live
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void fetchRooms(false);
                      void fetchMessages(activeRoom.key);
                    }}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    title="Refresh percakapan"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

          {/* Message Stream Canvas */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#EEF2F7] px-3 py-4 dark:bg-[#0B1220] sm:px-5">
            {loading && messages.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat percakapan...
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto mt-12 max-w-sm rounded-2xl border border-dashed border-slate-300 bg-white/90 px-5 py-6 text-center text-xs text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-400">
                <p className="font-semibold text-navy-900 dark:text-slate-100">
                  Belum ada pesan di #{activeRoom?.label}
                </p>
                <p className="mt-1">
                  Kirim pesan atau tempel nomor SMARTPIT / resi untuk tracking otomatis.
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
                const hasAttachments = Boolean(m.attachments && m.attachments.length > 0);

                return (
                  <div key={m.id}>
                    {showDateDivider && (
                      <div className="my-4 flex items-center justify-center">
                        <span className="rounded-full border border-slate-200/90 bg-white/95 px-3 py-0.5 text-[11px] font-semibold text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {formatDateDivider(m.created_at)}
                        </span>
                      </div>
                    )}

                    <div
                      id={`chat-msg-${m.id}`}
                      className={`group flex w-full items-end gap-2 rounded-xl px-1 py-0.5 transition-colors ${
                        isGroupStart ? "mt-3" : "mt-1"
                      } ${isMine ? "justify-end" : "justify-start"} ${
                        isHighlighted
                          ? "bg-amber-200/50 ring-2 ring-amber-300/80 dark:bg-amber-500/20"
                          : ""
                      }`}
                    >
                      {/* Avatar on LEFT for others */}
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

                      {/* Hover Toolbar (left of own bubble) */}
                      {isMine && (
                        <div className="mb-1 hidden shrink-0 items-center gap-0.5 rounded-full border border-slate-200/90 bg-white px-1.5 py-0.5 shadow-sm group-hover:flex dark:border-slate-700 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => setInfoMessage(m)}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-electric-600 dark:text-slate-300 dark:hover:bg-slate-700"
                            title="Info dibaca oleh siapa"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(m);
                              inputRef.current?.focus();
                            }}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-electric-600 dark:text-slate-300 dark:hover:bg-slate-700"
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
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-slate-700"
                            title="Salin teks"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {canDeleteMsg && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(m)}
                              className="rounded-full p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/20"
                              title="Hapus pesan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Unified Bubble Container */}
                      <div
                        className={`flex max-w-[85%] flex-col sm:max-w-[68%] ${
                          hasAttachments ? "w-full sm:w-[340px]" : ""
                        } ${isMine ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`w-full overflow-hidden shadow-sm ${
                            isMine
                              ? `bg-electric-500 text-white ${
                                  isGroupStart
                                    ? "rounded-2xl rounded-tr-sm"
                                    : "rounded-2xl rounded-r-md"
                                }`
                              : `border border-slate-200/80 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
                                  isGroupStart
                                    ? "rounded-2xl rounded-tl-sm"
                                    : "rounded-2xl rounded-l-md"
                                }`
                          }`}
                        >
                          <div className="px-3.5 py-2">
                            {/* Sender Name & Role (others only) */}
                            {!isMine && isGroupStart && (
                              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-navy-900 dark:text-blue-300">
                                  {m.sender_name}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                                  {m.sender_role}
                                </span>
                              </div>
                            )}

                            {/* Reply Quote */}
                            {m.reply_to && (
                              <button
                                type="button"
                                onClick={() => jumpToMessage(m.reply_to!.id)}
                                className={`mb-1.5 flex w-full items-center rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs transition ${
                                  isMine
                                    ? "border-white/90 bg-white/15 hover:bg-white/25"
                                    : "border-electric-500 bg-electric-50/80 hover:bg-electric-100/70 dark:bg-slate-700/70 dark:hover:bg-slate-700"
                                }`}
                              >
                                <div className="min-w-0">
                                  <span
                                    className={`block truncate text-[11px] font-semibold ${
                                      isMine
                                        ? "text-white"
                                        : "text-electric-700 dark:text-blue-300"
                                    }`}
                                  >
                                    {m.reply_to.sender_name}
                                  </span>
                                  <span
                                    className={`block truncate text-[11px] ${
                                      isMine
                                        ? "text-white/80"
                                        : "text-slate-600 dark:text-slate-300"
                                    }`}
                                  >
                                    {m.reply_to.text}
                                  </span>
                                </div>
                              </button>
                            )}

                            {/* Uploaded Files / Photos stored in DB */}
                            {m.files && m.files.length > 0 && (
                              <div className="mb-1.5 space-y-1.5">
                                {m.files.map((f) => {
                                  const isImage = f.mime_type.startsWith("image/");
                                  if (isImage) {
                                    return (
                                      <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setPreviewImage(f)}
                                        className="block overflow-hidden rounded-xl border border-black/10 bg-black/5 transition hover:opacity-95"
                                        title={`Lihat ${f.name}`}
                                      >
                                        <img
                                          src={f.url}
                                          alt={f.name}
                                          loading="lazy"
                                          className="max-h-64 w-full max-w-[280px] object-cover"
                                        />
                                      </button>
                                    );
                                  }
                                  return (
                                    <a
                                      key={f.id}
                                      href={f.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition ${
                                        isMine
                                          ? "border-white/25 bg-white/15 text-white hover:bg-white/25"
                                          : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-700/60 dark:text-slate-100 dark:hover:bg-slate-700"
                                      }`}
                                    >
                                      <FileText className="h-4 w-4 shrink-0" />
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold">{f.name}</p>
                                        <p className={`text-[10px] ${isMine ? "text-white/75" : "text-slate-500 dark:text-slate-300"}`}>
                                          {formatFileSize(f.size)}
                                        </p>
                                      </div>
                                      <Download className="h-3.5 w-3.5 shrink-0 opacity-80" />
                                    </a>
                                  );
                                })}
                              </div>
                            )}

                            {/* Message Body + Clickable Timestamp/Read Receipt */}
                            <div className="flex flex-wrap items-end justify-between gap-x-2.5 gap-y-0.5">
                              {m.text ? (
                                <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
                                  {m.text}
                                </p>
                              ) : (
                                <span className="flex-1" />
                              )}
                              {isMine ? (
                                <button
                                  type="button"
                                  onClick={() => setInfoMessage(m)}
                                  className="inline-flex shrink-0 items-center gap-1 self-end rounded px-1 pb-[1px] text-[10px] text-white/85 transition hover:bg-white/15"
                                  title={
                                    isRead
                                      ? `Dibaca oleh ${readers.map((r) => r.name).join(", ")} (klik untuk detail)`
                                      : "Terkirim — klik untuk detail status baca"
                                  }
                                >
                                  <span>{formatTime(m.created_at)}</span>
                                  {isRead ? (
                                    <CheckCheck className="h-3.5 w-3.5 text-sky-200" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5 text-white/75" />
                                  )}
                                </button>
                              ) : (
                                <span
                                  className="shrink-0 self-end pb-[1px] text-[10px] text-slate-400"
                                  title={formatFullDateTime(m.created_at)}
                                >
                                  {formatTime(m.created_at)}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Embedded SMARTPIT / Tracking Attachment Card inside bubble */}
                          {m.attachments && m.attachments.length > 0 && (
                            <div className="space-y-2 border-t border-slate-200/70 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100">
                              {m.attachments.map((att) => {
                                const { baseId, tag } = splitCustomerCode(att.customer_code);
                                const cleanResi = (att.tracking_number ?? "").replace(/[^\d]/g, "");
                                const inlineTrack = cleanResi ? trackCache[cleanResi] : undefined;
                                return (
                                  <div key={att.customer_id} className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <Package className="h-3.5 w-3.5 shrink-0 text-electric-600 dark:text-blue-400" />
                                          <span className="truncate font-bold text-navy-900 dark:text-slate-100">
                                            {att.full_name}
                                          </span>
                                          {tag && (
                                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                              {tag}
                                            </span>
                                          )}
                                        </div>
                                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                          {baseId} · {att.package_name ?? "—"}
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

                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Link
                                        href={`/customers/${att.customer_id}`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                      >
                                        Detail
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
                                          Lacak Resi
                                        </button>
                                      )}
                                    </div>

                                    {inlineTrack && !inlineTrack.loading && (
                                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800">
                                        {inlineTrack.status && (
                                          <p className="mb-1 font-bold text-navy-900 dark:text-slate-100">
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
                                                <span className="text-slate-700 dark:text-slate-200">
                                                  {ev.status}
                                                  {ev.branch ? (
                                                    <span className="ml-1 text-slate-400">
                                                      · {ev.branch}
                                                    </span>
                                                  ) : null}
                                                </span>
                                                <span className="shrink-0 font-mono text-slate-500 dark:text-slate-400">
                                                  {ev.date}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        ) : inlineTrack.error ? (
                                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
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

                      {/* Hover Toolbar (right of others' bubble) */}
                      {!isMine && (
                        <div className="mb-1 hidden shrink-0 items-center gap-0.5 rounded-full border border-slate-200/90 bg-white px-1.5 py-0.5 shadow-sm group-hover:flex dark:border-slate-700 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(m);
                              inputRef.current?.focus();
                            }}
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-electric-600 dark:text-slate-300 dark:hover:bg-slate-700"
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
                            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-slate-700"
                            title="Salin teks"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {canDeleteMsg && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(m)}
                              className="rounded-full p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/20"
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
            <div className="flex items-center justify-between gap-3 border-t border-electric-100 bg-electric-50/80 px-4 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
              <div className="flex min-w-0 items-center gap-2 border-l-[3px] border-electric-500 pl-2.5">
                <Reply className="h-3.5 w-3.5 shrink-0 text-electric-600 dark:text-blue-400" />
                <div className="min-w-0">
                  <p className="font-semibold text-electric-800 dark:text-blue-300">
                    Membalas {replyTo.sender_name}
                  </p>
                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                    {replyTo.text}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="rounded-full p-1 text-slate-500 hover:bg-electric-100 dark:hover:bg-slate-700"
                title="Batal balas"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Pending Upload Preview Bar */}
          {pendingFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-800/80">
              {pendingFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {f.mime_type.startsWith("image/") ? (
                    <img
                      src={f.url}
                      alt={f.name}
                      className="h-7 w-7 rounded object-cover"
                    />
                  ) : (
                    <FileText className="h-4 w-4 text-electric-600 dark:text-blue-400" />
                  )}
                  <div className="max-w-[140px]">
                    <p className="truncate font-medium text-navy-900 dark:text-slate-100">
                      {f.name}
                    </p>
                    <p className="text-[10px] text-slate-400">{formatFileSize(f.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingFiles((prev) => prev.filter((item) => item.id !== f.id))
                    }
                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-800"
                    title="Hapus lampiran"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Message Composer */}
          <form
            onSubmit={handleSend}
            className="flex min-w-0 items-end gap-2 border-t border-slate-200 bg-white p-2.5 dark:border-slate-700/80 dark:bg-slate-900 sm:p-3"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || sending}
              title="Lampirkan foto atau dokumen (maks 5 MB, tersimpan di DB selama 2 bulan)"
              aria-label="Lampirkan file"
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-electric-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Paperclip className="h-4 w-4" />
              )}
            </button>
            <textarea
              ref={inputRef}
              rows={1}
              placeholder={`Tulis pesan ke #${activeRoom?.label ?? "Umum"}...`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              onPaste={handlePaste}
              disabled={sending}
              className="max-h-[120px] min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 transition focus:border-electric-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800 sm:px-4"
            />
            <Button
              type="submit"
              variant="electric"
              disabled={sending || uploading || (!text.trim() && pendingFiles.length === 0)}
              className="h-[42px] w-[42px] shrink-0 rounded-full p-0 sm:w-auto sm:rounded-2xl sm:px-4"
              aria-label="Kirim pesan"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Kirim</span>
            </Button>
          </form>
            </>
          )}
        </div>
      </Card>

      {/* Info Pesan (Read Receipts Detail Modal) */}
      {infoMessage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setInfoMessage(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:border dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900 dark:text-slate-100">
                <CheckCheck className="h-4 w-4 text-electric-500" />
                Info Pesan
              </h3>
              <button
                type="button"
                onClick={() => setInfoMessage(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-xl bg-electric-500 px-3 py-2 text-xs text-white">
              <p className="line-clamp-3 whitespace-pre-wrap">{infoMessage.text}</p>
              <p className="mt-1 text-right text-[10px] text-white/80">
                Dikirim {formatFullDateTime(infoMessage.created_at)}
              </p>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
                Dibaca oleh ({infoReaders.length})
              </p>
              {infoReaders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  Belum dibaca oleh anggota tim lain.
                </p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {infoReaders.map((r) => (
                    <div
                      key={r.user_id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/70"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${getAvatarColor(r.name)}`}
                        >
                          {getInitials(r.name)}
                        </div>
                        <span className="truncate text-xs font-semibold text-navy-900 dark:text-slate-100">
                          {r.name}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                        {formatFullDateTime(r.last_read_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-slate-900 p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-2 text-xs text-slate-200">
              <span className="truncate font-medium">{previewImage.name}</span>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage.url}
                  download={previewImage.name}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="rounded-lg p-1 hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.name}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Create New Room Modal */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900 dark:text-slate-100">
                <Hash className="h-4 w-4 text-electric-500" />
                Buat Room Diskusi Baru
              </h3>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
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
