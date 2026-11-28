import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookHeart, Loader2, Lock, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { adminSecurityGet, adminSecurityPost } from "@/lib/quick-api";
import { SmoothSheet } from "@/components/site/MotionUI";
import { RoleBadges } from "@/components/site/RoleBadges";

interface CounselingNoteItem {
  id: string;
  student_id: string;
  note: string;
  created_by_name: string;
  created_by_role: string;
  created_at: string;
}

export function CounselingNotesModal({
  open,
  onClose,
  student,
  ar,
  token,
}: {
  open: boolean;
  onClose: () => void;
  student: { id: string; full_name: string; grade?: string; section?: string } | null;
  ar: boolean;
  token: string;
}) {
  const [notes, setNotes] = useState<CounselingNoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState("");

  const loadNotes = useCallback(async () => {
    if (!student?.id || !open) return;
    setLoading(true);
    try {
      const data = await adminSecurityGet("counseling_notes", { studentId: student.id }, token);
      setNotes(Array.isArray(data.notes) ? data.notes : []);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر تحميل الملاحظات" : "Failed to load notes"));
    } finally {
      setLoading(false);
    }
  }, [student?.id, open, token, ar]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!student?.id || !text.trim()) return;
    setSaving(true);
    try {
      const res = await adminSecurityPost(
        { action: "add_counseling_note", studentId: student.id, note: text.trim() },
        token,
      );
      setNotes(Array.isArray(res.notes) ? res.notes : notes);
      setText("");
      toast.success(ar ? "تم حفظ الملاحظة الإرشادية الخاصة" : "Private counseling note saved");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحفظ" : "Save failed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    if (!student?.id) return;
    if (!window.confirm(ar ? "حذف هذه الملاحظة الإرشادية؟" : "Delete this counseling note?"))
      return;
    setSaving(true);
    try {
      const res = await adminSecurityPost(
        { action: "delete_counseling_note", studentId: student.id, noteId },
        token,
      );
      setNotes(Array.isArray(res.notes) ? res.notes : notes.filter((n) => n.id !== noteId));
      toast.success(ar ? "تم حذف الملاحظة" : "Note deleted");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحذف" : "Delete failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SmoothSheet open={open && Boolean(student)} onClose={onClose} panelClassName="max-w-2xl">
      <div className="flex max-h-[90vh] w-full flex-col rounded-t-3xl sm:rounded-3xl border-2 border-gold bg-card p-6 shadow-2xl text-navy overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b pb-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
              <BookHeart className="h-5 w-5 text-gold" />
              {ar ? "ملاحظات الإرشاد التربوي الخاصة" : "Private Counseling Notes"}
            </h2>
            {student && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {student.full_name}
                {student.grade ? ` — ${student.grade} ${student.section || ""}` : ""}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-off-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-gold/50 bg-light-gold/30 px-3 py-2 text-xs text-navy">
          <Lock className="h-4 w-4 shrink-0 text-navy" />
          <span>
            {ar
              ? "ملاحظات سرية: مرئية فقط للمرشد التربوي ومدير المدرسة والمعاون والمطور."
              : "Confidential: visible ONLY to the Counselor, Principal, Deputy, and Developer."}
          </span>
        </div>

        <form onSubmit={handleAdd} className="mt-4 space-y-2">
          <textarea
            rows={3}
            required
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              ar
                ? "اكتب ملاحظة إرشادية أو متابعة تربوية خاصة بهذا الطالب…"
                : "Write a private counseling or support note for this student…"
            }
            className="w-full rounded-xl border bg-background p-3 text-sm text-navy"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !text.trim()}
              className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold hover:bg-gold hover:text-navy disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {ar ? "إضافة ملاحظة خاصة" : "Add Private Note"}
            </button>
          </div>
        </form>

        <div className="mt-4 flex-1 overflow-y-auto space-y-2.5 border-t pt-4">
          {loading ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {ar ? "جارٍ التحميل…" : "Loading…"}
            </p>
          ) : notes.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {ar ? "لا توجد ملاحظات إرشادية مسجلة لهذا الطالب بعد." : "No counseling notes yet."}
            </p>
          ) : (
            notes.map((n) => (
              <div key={n.id} className="rounded-2xl border bg-off-white p-3.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-navy">{n.created_by_name}</span>
                    <RoleBadges role={n.created_by_role} ar={ar} />
                    <time dateTime={n.created_at} className="text-[11px] text-muted-foreground">
                      {new Date(n.created_at).toLocaleString(ar ? "ar-IQ" : "en-GB")}
                    </time>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete(n.id)}
                    className="rounded-full p-1 text-destructive hover:bg-destructive/10"
                    title={ar ? "حذف الملاحظة" : "Delete note"}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-sm text-navy whitespace-pre-wrap">{n.note}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </SmoothSheet>
  );
}
