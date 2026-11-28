import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  Ban,
  Check,
  CheckCircle2,
  Flag,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  Send,
  ShieldAlert,
  Trash2,
  Unlock,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { adminSecurityPost, resolveAuthToken, schoolApiGet, schoolApiPost } from "@/lib/quick-api";
import {
  hasPermission,
  isAdminOrAbove,
  isStaffRoleName,
  normalizeChatTypingMode,
  type ChatTypingMode,
  type ClassRoleAssignment,
  type RoleAddon,
} from "@/lib/permissions";
import { RoleBadges } from "@/components/site/RoleBadges";

interface ChatMsg {
  id: string;
  text: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  sender_addons?: RoleAddon[];
  sender_class_role?: ClassRoleAssignment | null;
  created_at: string;
  edited?: boolean;
  edited_at?: string;
  edited_by_moderator?: boolean;
  deleted?: boolean;
  deleted_at?: string;
}

interface ReportItem {
  id: string;
  message_id: string;
  message_text: string;
  sender_id?: string;
  sender_name: string;
  reporter_name: string;
  reason: string;
  status?: string;
  created_at: string;
}

export function ClassChatBox({
  classId,
  subjectId,
  titleAr,
  titleEn,
}: {
  classId: string;
  subjectId?: string | undefined;
  titleAr?: string;
  titleEn?: string;
}) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const { session, ready } = useSession();
  const { data: me } = useMe();

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [forbiddenMsg, setForbiddenMsg] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [typingMode, setTypingMode] = useState<ChatTypingMode>("open");
  const [isMuted, setIsMuted] = useState(false);
  const [canModerate, setCanModerate] = useState(false);
  const [canSwitchTypingMode, setCanSwitchTypingMode] = useState(false);
  const [serverCanWrite, setServerCanWrite] = useState(true);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [showReports, setShowReports] = useState(false);

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Edit message state
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [tappedEditTimeId, setTappedEditTimeId] = useState<string | null>(null);

  // Live Realtime state (ephemeral typing + connection status)
  const [connStatus, setConnStatus] = useState<"connected" | "connecting">("connecting");
  const [typingUsers, setTypingUsers] = useState<Record<string, { name: string; ts: number }>>({});
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const wasDisconnectedRef = useRef(false);

  // Smart scroll: only scroll to bottom when user is already at bottom
  const listRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);

  const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
  const myUserId = session?.user?.id || me?.id || "";
  const myEmail = (session?.user?.email || me?.email || "").toLowerCase();
  const myDisplayName =
    [me?.firstName, me?.lastName].filter(Boolean).join(" ").trim() ||
    session?.user?.email?.split("@")[0] ||
    (ar ? "عضو" : "Member");
  const isPrinOrDev = Boolean(isAdminOrAbove(me?.role) || hasPermission(me, "users.ban_students"));
  const canBanStaff = Boolean(isAdminOrAbove(me?.role));

  const scrollToBottomIfNeeded = useCallback(() => {
    const el = listRef.current;
    if (!el || !isAtBottomRef.current) return;
    requestAnimationFrame(() => {
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    });
  }, []);

  const loadChat = useCallback(async () => {
    if (!ready) return;
    if (!session) {
      setForbidden(true);
      setForbiddenMsg(
        ar
          ? "المحادثة متاحة فقط للطلبة والمدرسين المعتمدين المنتمين لهذه الشعبة."
          : "Class chat is restricted to signed-in verified members of this class.",
      );
      setLoading(false);
      return;
    }

    try {
      const token = resolveAuthToken(session);
      const data = await schoolApiGet(
        "chat",
        { classId, ...(subjectId ? { subjectId } : {}) },
        token,
      );
      setForbidden(false);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      const mode = normalizeChatTypingMode(data);
      setTypingMode(mode);
      setIsMuted(Boolean(data.isMuted));
      setCanModerate(Boolean(data.canModerate));
      setCanSwitchTypingMode(Boolean(data.canSwitchTypingMode));
      setServerCanWrite(data.canWrite !== false);
      setReports(Array.isArray(data.reports) ? data.reports : []);
    } catch (err: any) {
      setForbidden(true);
      setForbiddenMsg(
        err?.message ||
          (ar
            ? "المحادثة متاحة فقط للطلبة والمدرسين المعتمدين المنتمين لهذه الشعبة."
            : "Chat is restricted to verified members of this class."),
      );
    } finally {
      setLoading(false);
    }
  }, [classId, subjectId, session, ready, ar]);

  useEffect(() => {
    void loadChat();
  }, [loadChat]);

  useEffect(() => {
    scrollToBottomIfNeeded();
  }, [messages.length, scrollToBottomIfNeeded]);

  // Real-time Supabase Broadcast subscription (instant messages, edits, deletes, typing indicator, auto-reconnect)
  useEffect(() => {
    if (!session || forbidden) return;

    const ch = supabase.channel(`live_chat:${scope}`, {
      config: { broadcast: { self: false } },
    });

    ch.on("broadcast", { event: "chat_update" }, ({ payload }) => {
      if (Array.isArray(payload?.messages)) {
        setMessages(payload.messages);
      } else {
        void loadChat();
      }
      if (payload?.typingMode) {
        const nextMode = normalizeChatTypingMode({ typingMode: payload.typingMode });
        setTypingMode(nextMode);
        void loadChat();
      } else if (typeof payload?.typingEnabled === "boolean") {
        setTypingMode(payload.typingEnabled ? "open" : "students_locked");
        void loadChat();
      }
    });

    ch.on("broadcast", { event: "typing" }, ({ payload }) => {
      if (!payload?.userId || payload.userId === myUserId) return;
      if (payload.typing) {
        setTypingUsers((prev) => ({
          ...prev,
          [payload.userId]: { name: String(payload.name || ""), ts: Date.now() },
        }));
      } else {
        setTypingUsers((prev) => {
          const next = { ...prev };
          delete next[payload.userId];
          return next;
        });
      }
    });

    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setConnStatus("connected");
        if (wasDisconnectedRef.current) {
          wasDisconnectedRef.current = false;
          void loadChat(); // Catch up on any missed messages after reconnect
        }
      } else if (status === "TIMED_OUT" || status === "CHANNEL_ERROR" || status === "CLOSED") {
        wasDisconnectedRef.current = true;
        setConnStatus("connecting");
      }
    });

    channelRef.current = ch;

    // Periodic cleanup of stale typing indicators (> 4s)
    const cleanInterval = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [k, v] of Object.entries(prev)) {
          if (now - v.ts < 4000) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1500);

    // Also catch up when browser reconnects online
    const onOnline = () => {
      void loadChat();
    };
    window.addEventListener("online", onOnline);

    return () => {
      clearInterval(cleanInterval);
      window.removeEventListener("online", onOnline);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      channelRef.current = null;
      void supabase.removeChannel(ch);
    };
  }, [session, forbidden, scope, myUserId, loadChat]);

  const broadcastUpdate = (payload: Record<string, any>) => {
    void channelRef.current?.send({
      type: "broadcast",
      event: "chat_update",
      payload,
    });
  };

  const broadcastTyping = (isTyping: boolean) => {
    if (!myUserId) return;
    void channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { userId: myUserId, name: myDisplayName, typing: isTyping },
    });
  };

  const canWriteNow = serverCanWrite && (!isMuted || canBanStaff);

  const handleTextChange = (val: string) => {
    setText(val);
    // Respect typing ON/OFF switch & mute state — never trigger typing indicator if user cannot type
    if (!canWriteNow) return;
    const now = Date.now();
    if (val.trim().length > 0 && now - lastTypingSentRef.current > 1800) {
      lastTypingSentRef.current = now;
      broadcastTyping(true);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      broadcastTyping(false);
    }, 3000);
  };

  const isOwnMsg = (m: ChatMsg) =>
    (Boolean(myUserId) && m.sender_id === myUserId) ||
    (Boolean(myEmail) && String(m.sender_id || "").toLowerCase() === myEmail);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    if (clean.length > 500) {
      toast.error(ar ? "الحد الأقصى 500 حرف." : "Maximum 500 characters.");
      return;
    }
    setSending(true);
    broadcastTyping(false);
    try {
      const token = resolveAuthToken(session);
      const res = await schoolApiPost(
        { action: "send_chat", classId, subjectId: subjectId || undefined, text: clean },
        token,
      );
      const nextMsgs = Array.isArray(res.messages) ? res.messages : [...messages, res.message];
      setMessages(nextMsgs);
      setText("");
      isAtBottomRef.current = true;
      broadcastUpdate({ messages: nextMsgs });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر إرسال الرسالة" : "Failed to send message"));
      await loadChat();
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (messageId: string) => {
    const clean = editingText.trim();
    if (!clean || clean.length > 500) {
      toast.error(ar ? "يجب أن يتراوح طول الرسالة بين 1 و 500 حرف." : "1 to 500 characters.");
      return;
    }
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      const res = await schoolApiPost(
        {
          action: "edit_chat",
          classId,
          subjectId: subjectId || undefined,
          messageId,
          text: clean,
        },
        token,
      );
      const nextMsgs = Array.isArray(res.messages) ? res.messages : messages;
      setMessages(nextMsgs);
      setEditingMsgId(null);
      setEditingText("");
      broadcastUpdate({ messages: nextMsgs });
      toast.success(ar ? "تم تعديل الرسالة" : "Message updated");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل تعديل الرسالة" : "Failed to edit message"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleSetTypingMode = async (nextMode: ChatTypingMode) => {
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "set_typing_mode",
          classId,
          subjectId: subjectId || undefined,
          typingMode: nextMode,
        },
        token,
      );
      setTypingMode(nextMode);
      broadcastUpdate({ typingMode: nextMode, typingEnabled: nextMode === "open" });
      await loadChat();
      const labels: Record<ChatTypingMode, string> = {
        open: ar ? "الوضع: مفتوح للجميع" : "Typing Mode: Open for everyone",
        students_locked: ar
          ? "الوضع: مقفل على الطلبة (المراقب والممثل والكادر فقط)"
          : "Typing Mode: Students locked (Monitor, Rep & Staff only)",
        full_lock: ar ? "الوضع: قفل كامل (الكادر فقط)" : "Typing Mode: Full lock (Staff only)",
      };
      toast.success(labels[nextMode]);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل تحديث وضع المحادثة" : "Failed to update typing mode"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteMsg = async (messageId: string) => {
    if (!window.confirm(ar ? "هل تريد حذف هذه الرسالة؟" : "Delete this message?")) return;
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      const res = await schoolApiPost(
        { action: "delete_chat", classId, subjectId: subjectId || undefined, messageId },
        token,
      );
      const nextMsgs = Array.isArray(res.messages) ? res.messages : messages;
      setMessages(nextMsgs);
      broadcastUpdate({ messages: nextMsgs });
      toast.success(ar ? "تم حذف الرسالة" : "Message deleted");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحذف" : "Delete failed"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleMuteUser = async (targetUserId: string, senderName: string) => {
    const reason = window.prompt(
      ar ? `سبب كتم (${senderName}) لمدة 24 ساعة:` : `Reason for muting ${senderName} (24h):`,
      ar ? "مخالفة قواعد المحادثة" : "Chat rule violation",
    );
    if (reason === null) return;
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      await adminSecurityPost(
        {
          action: "mute_user_global",
          targetUserId,
          classId,
          durationHours: 24,
          reason: reason.trim(),
        },
        token,
      );
      toast.success(ar ? `تم كتم ${senderName}` : `Muted ${senderName}`);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر كتم المستخدم" : "Mute failed"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleBanUser = async (targetUserId: string, senderName: string) => {
    const reason = window.prompt(
      ar ? `سبب حظر الحساب (${senderName}) نهائياً:` : `Reason for banning ${senderName}:`,
    );
    if (reason === null) return;
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      await adminSecurityPost(
        {
          action: "ban_user",
          targetUserId,
          reason: reason.trim() || (ar ? "مخالفة جسيمة" : "Policy violation"),
          durationDays: 0,
        },
        token,
      );
      toast.success(ar ? `تم حظر ${senderName}` : `Banned ${senderName}`);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر حظر المستخدم" : "Ban failed"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleReportMsg = async (messageId: string) => {
    const reason = window.prompt(
      ar ? "اذكر سبب الإبلاغ عن هذه الرسالة:" : "Reason for reporting this message:",
    );
    if (reason === null) return;
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "report_chat",
          classId,
          subjectId: subjectId || undefined,
          messageId,
          reason: reason.trim() || (ar ? "محتوى غير مناسب" : "Inappropriate message"),
        },
        token,
      );
      toast.success(ar ? "تم إرسال البلاغ للإدارة والمدرس" : "Report submitted to moderators");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل إرسال البلاغ" : "Report failed"));
    }
  };

  const handleResolveReport = async (reportId: string) => {
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      await adminSecurityPost(
        { action: "resolve_report", reportId, source: "chat", classId },
        token,
      );
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status: "resolved" } : r)));
      toast.success(ar ? "تمت معالجة البلاغ" : "Report resolved");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل تحديث البلاغ" : "Failed"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (
      !window.confirm(
        ar
          ? "هل تريد حذف هذا البلاغ من القائمة؟ (لن يتم حذف الرسالة نفسها)"
          : "Delete this report from the list? (The message itself will NOT be deleted)",
      )
    ) {
      return;
    }
    setBusyAction(true);
    try {
      const token = resolveAuthToken(session);
      await adminSecurityPost(
        { action: "delete_report", reportId, source: "chat", classId },
        token,
      );
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      toast.success(ar ? "تم حذف البلاغ" : "Report deleted");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حذف البلاغ" : "Failed"));
    } finally {
      setBusyAction(false);
    }
  };

  const activeTypers = Object.values(typingUsers)
    .map((x) => x.name)
    .filter(Boolean);

  return (
    <section
      data-testid={subjectId ? "subject-chat-section" : "class-chat-section"}
      className="rounded-3xl border bg-card shadow-soft overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 bg-navy px-5 py-4 text-primary-foreground">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="h-5 w-5 text-gold" aria-hidden />
          <h2 className="text-lg font-bold text-white">
            {ar
              ? titleAr || (subjectId ? "محادثة المادة" : "محادثة الشعبة")
              : titleEn || (subjectId ? "Subject Chat" : "Class Chat")}
          </h2>
          {!forbidden && !loading && connStatus === "connecting" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-gold">
              <WifiOff className="h-3 w-3" />
              {ar ? "جارٍ الاتصال…" : "Connecting…"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!forbidden && typingMode !== "open" && (
            <span
              data-testid="chat-typing-mode-pill"
              className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-3 py-1 text-xs font-bold text-gold border border-gold/40"
            >
              <Lock className="h-3.5 w-3.5" />
              {typingMode === "full_lock"
                ? ar
                  ? "قفل كامل (الكادر فقط)"
                  : "Full Lock (Staff Only)"
                : ar
                  ? "مقفل على الطلبة (المراقب والممثل والكادر)"
                  : "Students Locked (Monitor, Rep & Staff)"}
            </span>
          )}
          {canSwitchTypingMode && (
            <div
              data-testid="typing-mode-switcher"
              className="inline-flex items-center rounded-full bg-white/10 p-0.5 text-[11px] font-bold border border-gold/40"
              role="group"
              aria-label={ar ? "وضع الكتابة في المحادثة" : "Chat typing mode"}
            >
              {(
                [
                  { id: "open" as const, arLabel: "مفتوح", enLabel: "Open" },
                  {
                    id: "students_locked" as const,
                    arLabel: "قفل الطلبة",
                    enLabel: "Students Locked",
                  },
                  { id: "full_lock" as const, arLabel: "قفل كامل", enLabel: "Full Lock" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleSetTypingMode(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                    typingMode === opt.id
                      ? "bg-gold text-navy shadow-xs"
                      : "text-white/85 hover:text-gold"
                  }`}
                >
                  {opt.id === "open" ? (
                    <Unlock className="h-3 w-3" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                  {ar ? opt.arLabel : opt.enLabel}
                </button>
              ))}
            </div>
          )}
          {canModerate && reports.length > 0 && (
            <button
              type="button"
              onClick={() => setShowReports((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full bg-destructive px-3 py-1 text-xs font-bold text-white"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {ar ? `بلاغات (${reports.length})` : `Reports (${reports.length})`}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          {ar ? "جارٍ تحميل المحادثة…" : "Loading chat…"}
        </div>
      ) : forbidden ? (
        <div className="p-8 text-center space-y-3 bg-off-white">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy text-gold">
            <Lock className="h-6 w-6" />
          </div>
          <p className="font-bold text-navy">{forbiddenMsg}</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {ar
              ? "لا توجد رسائل خاصة في الموقع. يجب تسجيل الدخول بحساب معتمد ومنتمٍ إلى هذه الشعبة للقراءة أو المشاركة."
              : "No private messages are allowed. You must be signed in, verified, and assigned to this class to read or write here."}
          </p>
          {!session && (
            <Link
              to="/$lang/auth"
              params={{ lang }}
              search={{ mode: "signin" }}
              className="inline-flex rounded-full bg-navy px-5 py-2 text-xs font-bold text-gold hover:bg-deep"
            >
              {ar ? "تسجيل الدخول" : "Sign In"}
            </Link>
          )}
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-4">
          {showReports && canModerate && reports.length > 0 && (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-3 space-y-2 text-xs">
              <p className="font-bold text-destructive">
                {ar ? "البلاغات الواردة:" : "Reported Messages:"}
              </p>
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border bg-background p-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-navy">{rep.sender_name}: </span>
                    <span>“{rep.message_text}”</span>
                    {rep.status === "resolved" && (
                      <span className="ms-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        {ar ? "تمت المعالجة" : "Resolved"}
                      </span>
                    )}
                    <div className="text-muted-foreground mt-0.5">
                      {ar ? "السبب:" : "Reason:"} {rep.reason} ({rep.reporter_name})
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rep.status !== "resolved" && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleResolveReport(rep.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-2.5 py-1 font-bold text-emerald-800"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {ar ? "معالجة" : "Resolve"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDeleteMsg(rep.message_id)}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-1 font-bold text-navy"
                    >
                      <Trash2 className="h-3 w-3" />
                      {ar ? "حذف الرسالة" : "Delete Msg"}
                    </button>
                    {rep.sender_id && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleMuteUser(rep.sender_id!, rep.sender_name)}
                        className="inline-flex items-center gap-1 rounded-full bg-off-white border px-2.5 py-1 font-bold text-navy"
                      >
                        <VolumeX className="h-3 w-3" />
                        {ar ? "كتم" : "Mute"}
                      </button>
                    )}
                    {isPrinOrDev && rep.sender_id && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleBanUser(rep.sender_id!, rep.sender_name)}
                        className="inline-flex items-center gap-1 rounded-full bg-destructive/10 border border-destructive/30 px-2.5 py-1 font-bold text-destructive"
                      >
                        <Ban className="h-3 w-3" />
                        {ar ? "حظر" : "Ban"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDeleteReport(rep.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-2.5 py-1 font-bold text-destructive"
                    >
                      <X className="h-3 w-3" />
                      {ar ? "حذف البلاغ" : "Delete Report"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {typingMode !== "open" && (
            <div
              data-testid="chat-locked-banner"
              className="flex items-center gap-2.5 rounded-2xl border border-gold bg-light-gold/40 px-4 py-3 text-sm font-semibold text-navy"
            >
              <Lock className="h-4 w-4 shrink-0 text-navy" />
              <span>
                {typingMode === "full_lock"
                  ? ar
                    ? "قفل كامل: الكتابة متاحة للكادر فقط (لا يمكن للطلبة أو المراقب أو الممثل الكتابة حالياً)."
                    : "Full lock: only staff can type (monitors, representatives, and students are read-only)."
                  : canWriteNow
                    ? ar
                      ? "مقفلة على الطلبة: يمكن لمراقب وممثل الشعبة والكادر فقط الكتابة حالياً."
                      : "Students locked: only Class Monitor, Class Representative, and staff can type right now."
                    : ar
                      ? "الكتابة مقفلة على الطلبة حالياً — متاحة فقط لمراقب وممثل الشعبة والكادر."
                      : "Typing is locked for students — only the Class Monitor, Representative, and staff can type."}
              </span>
            </div>
          )}

          {isMuted && !canModerate && (
            <div className="flex items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
              <VolumeX className="h-4 w-4 shrink-0" />
              <span>
                {ar
                  ? "تم كتم حسابك مؤقتاً ولا يمكنك إرسال أو تعديل الرسائل حالياً."
                  : "Your account has been muted and cannot send or edit messages right now."}
              </span>
            </div>
          )}

          <div
            ref={listRef}
            onScroll={() => {
              const el = listRef.current;
              if (!el) return;
              isAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}
            className="max-h-80 overflow-y-auto space-y-2.5 rounded-2xl border bg-off-white/60 p-3"
          >
            {messages.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {ar ? "لا توجد رسائل بعد في هذه المحادثة." : "No messages in this chat yet."}
              </p>
            ) : (
              messages.map((m) => {
                const own = isOwnMsg(m);
                const targetIsStaff = isStaffRoleName(m.sender_role);
                const canModThisMsg = canModerate && (canBanStaff || !targetIsStaff);
                const canEditThis = !m.deleted && ((own && !isMuted) || canModThisMsg);
                const canDeleteThis = !m.deleted && (own || canModThisMsg);
                const editTimeFormatted = m.edited_at
                  ? new Date(m.edited_at).toLocaleString(ar ? "ar-IQ" : "en-GB", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "";

                return (
                  <div key={m.id} className="rounded-xl border bg-card p-3 shadow-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-navy">{m.sender_name}</span>
                        <RoleBadges
                          role={m.sender_role}
                          addons={m.sender_addons}
                          classRole={m.sender_class_role}
                          ar={ar}
                          preferClassRoleOverStudent
                        />
                        <time dateTime={m.created_at} className="text-[10px] text-muted-foreground">
                          {new Date(m.created_at).toLocaleString(ar ? "ar-IQ" : "en-GB", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      {!m.deleted && (
                        <div className="flex items-center gap-1">
                          {canEditThis && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => {
                                setEditingMsgId(m.id);
                                setEditingText(m.text);
                              }}
                              title={ar ? "تعديل الرسالة" : "Edit message"}
                              className="rounded-full p-1 text-muted-foreground hover:bg-off-white hover:text-navy"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleReportMsg(m.id)}
                            title={ar ? "إبلاغ عن الرسالة" : "Report message"}
                            className="rounded-full p-1 text-muted-foreground hover:bg-amber-100 hover:text-amber-800"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                          {canModThisMsg && !own && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleMuteUser(m.sender_id, m.sender_name)}
                              title={ar ? "كتم المستخدم" : "Mute user"}
                              className="rounded-full p-1 text-muted-foreground hover:bg-amber-100 hover:text-navy"
                            >
                              <VolumeX className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canDeleteThis && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleDeleteMsg(m.id)}
                              title={ar ? "حذف الرسالة" : "Delete message"}
                              className="rounded-full p-1 text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {m.deleted ? (
                      <p className="text-xs italic text-muted-foreground">
                        {ar ? "تم حذف الرسالة" : "Message deleted"}
                      </p>
                    ) : editingMsgId === m.id ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          maxLength={500}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="flex-1 rounded-lg border bg-background px-2.5 py-1 text-sm text-navy"
                        />
                        <button
                          type="button"
                          disabled={busyAction || !editingText.trim()}
                          onClick={() => void handleSaveEdit(m.id)}
                          className="rounded-lg bg-navy p-1.5 text-gold"
                          title={ar ? "حفظ" : "Save"}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(null);
                            setEditingText("");
                          }}
                          className="rounded-lg border p-1.5 text-navy"
                          title={ar ? "إلغاء" : "Cancel"}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-navy whitespace-pre-wrap break-words">
                          {m.text}
                        </p>
                        {m.edited && (
                          <button
                            type="button"
                            title={editTimeFormatted}
                            onClick={() =>
                              setTappedEditTimeId((prev) => (prev === m.id ? null : m.id))
                            }
                            className="text-[10px] font-medium text-muted-foreground hover:text-navy"
                          >
                            {m.edited_by_moderator
                              ? ar
                                ? "عدّله المشرف"
                                : "Edited by moderator"
                              : ar
                                ? "تم التعديل"
                                : "Edited"}
                            {tappedEditTimeId === m.id && editTimeFormatted
                              ? ` (${editTimeFormatted})`
                              : ""}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Ephemeral Live Typing Indicator */}
          {activeTypers.length > 0 && (
            <p className="px-2 text-xs font-medium text-muted-foreground" aria-live="polite">
              {activeTypers.length === 1
                ? ar
                  ? `${activeTypers[0]} يكتب الآن…`
                  : `${activeTypers[0]} is typing…`
                : ar
                  ? "عدة أشخاص يكتبون الآن…"
                  : "Several people are typing…"}
            </p>
          )}

          <form onSubmit={handleSend} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={500}
              disabled={!canWriteNow || sending}
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder={
                canWriteNow
                  ? ar
                    ? "اكتب رسالة للصف (الحد الأقصى 500 حرف)…"
                    : "Write a message (max 500 chars)…"
                  : ar
                    ? "الكتابة مقفلة حالياً"
                    : "Typing is currently locked"
              }
              className="flex-1 rounded-full border bg-background px-4 py-2.5 text-sm disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!canWriteNow || sending || !text.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-navy px-5 py-2.5 text-sm font-bold text-gold hover:bg-deep disabled:opacity-40"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {ar ? "إرسال" : "Send"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
