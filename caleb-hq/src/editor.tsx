import { lazy, Suspense } from "react";
const Markdown = lazy(() => import("react-markdown"));
import remarkGfm from "remark-gfm";
import { useEffect, useRef, useState } from "react";
import { X, Check } from "lucide-react";
import { type Item, type Project, type Profile } from "./db";
type Props = {
  initial: Partial<Item>;
  projects: Project[];
  people: Profile[];
  members: { project_id: string; user_id: string }[];
  uid: string;
  goals: Item[];
  save: (draft: Partial<Item>) => Promise<Item>;
  close: () => void;
};
export default function Editor({
  initial,
  projects,
  people,
  members,
  uid,
  goals,
  save,
  close,
}: Props) {
  const [d, set] = useState(initial),
    [busy, b] = useState(false),
    [error, err] = useState(""),
    [saved, s] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    latest = useRef(d),
    base = useRef(initial),
    lock = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    dialog.current?.showModal();
    return () => {
      mounted.current = false;
    };
  }, []);
  function change(p: Partial<Item>) {
    const next = { ...latest.current, ...p };
    latest.current = next;
    set(next);
    s("");
  }
  const detail = (key: string, value: string) =>
    change({ details: { ...latest.current.details, [key]: value } });
  async function persist(done: boolean) {
    if (lock.current) return;
    lock.current = true;
    b(true);
    err("");
    const draft = latest.current;
    try {
      if (draft !== base.current || !draft.id) {
        const row = await save({
          ...draft,
          id: base.current.id,
          updated_at: base.current.updated_at,
        });
        base.current = row;
        const next =
          latest.current === draft
            ? row
            : { ...latest.current, id: row.id, updated_at: row.updated_at };
        latest.current = next;
        if (mounted.current) set(next);
      }
      if (done) close();
      else s("Saved");
    } catch (e) {
      err((e as Error).message);
    } finally {
      lock.current = false;
      if (mounted.current) b(false);
    }
  }
  useEffect(() => {
    if (
      d.kind !== "note" ||
      !d.title?.trim() ||
      d === base.current ||
      busy ||
      error
    )
      return;
    const timer = setTimeout(() => void persist(false), 750);
    return () => clearTimeout(timer);
  }, [d, busy, error]);
  function dismiss() {
    if (
      d.kind === "note" &&
      d.title?.trim() &&
      latest.current !== base.current
    ) {
      void persist(true);
    } else close();
  }
  const options = (values: string[]) =>
    values.map((x) => <option key={x}>{x}</option>);
  const prop = (k: keyof Item, label: string, values: string[]) => (
    <label>
      {label}
      <select
        value={String(d[k] || "")}
        onChange={(e) => change({ [k]: e.target.value })}
      >
        {options(values)}
      </select>
    </label>
  );
  const extra = (key: string, label: string, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        min={type === "number" ? "0" : undefined}
        step="any"
        required={type === "number"}
        value={d.details?.[key] || ""}
        onChange={(e) => detail(key, e.target.value)}
      />
    </label>
  );
  const pick = (key: string, label: string, values: string[]) => (
    <label>
      {label}
      <select
        value={d.details?.[key] || values[0]}
        onChange={(e) => detail(key, e.target.value)}
      >
        {options(values)}
      </select>
    </label>
  );
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) dismiss();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void persist(true);
        }}
      >
        <header>
          <h2>
            {initial.id ? "Edit" : "New"} {d.kind}
          </h2>
          <button
            type="button"
            aria-label="Close editor"
            disabled={busy}
            onClick={dismiss}
          >
            <X size={18} />
          </button>
        </header>
        <label>
          Title
          <input
            autoFocus
            required
            maxLength={180}
            value={d.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        {d.kind !== "finance" && (
          <label>
            Visibility
            <select
              disabled={!!base.current.id}
              value={d.project_id || ""}
              onChange={(e) =>
                change({ project_id: e.target.value || null, assignee: null })
              }
            >
              <option value="">Private · only me</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} · project members
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {d.kind === "note" ? "Note (Markdown)" : "Description"}
          <textarea
            rows={d.kind === "note" ? 8 : 3}
            value={d.body}
            onChange={(e) => change({ body: e.target.value })}
          />
        </label>
        {d.kind === "note" && (
          <>
            {extra("folder", "Folder")}
            <details>
              <summary>Formatted preview</summary>
              <div className="markdown">
                <Suspense fallback="Loading preview…">
                  <Markdown
                    remarkPlugins={[remarkGfm]}
                    disallowedElements={["img"]}
                  >
                    {d.body}
                  </Markdown>
                </Suspense>
              </div>
            </details>
          </>
        )}
        {!["note", "comment", "announcement", "template"].includes(d.kind!) && (
          <label>
            {d.kind === "finance" ? "Entry date" : "Date"}
            <input
              required={["finance", "event", "milestone"].includes(d.kind!)}
              type="date"
              value={d.due || ""}
              onChange={(e) => change({ due: e.target.value || null })}
            />
          </label>
        )}
        {d.kind === "task" && (
          <>
            <div className="pair">
              {prop("priority", "Priority", ["Low", "Normal", "High"])}
              {prop("status", "Status", [
                "Open",
                "In progress",
                "Done",
                "Archived",
              ])}
            </div>
            <label>
              Assigned to
              <select
                value={d.assignee || ""}
                onChange={(e) => change({ assignee: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                {people
                  .filter(
                    (p) =>
                      p.id ===
                        (d.project_id
                          ? projects.find((pr) => pr.id === d.project_id)
                              ?.owner_id
                          : uid) ||
                      members.some(
                        (m) =>
                          m.project_id === d.project_id && m.user_id === p.id,
                      ),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Subtasks · one per line
              <textarea
                value={d.details?.subtasks || ""}
                onChange={(e) => detail("subtasks", e.target.value)}
              />
            </label>
            {extra("notes", "Task notes")}
            {extra("checklist", "Checklist name")}
          </>
        )}
        {["task", "event"].includes(d.kind!) &&
          pick("repeat", "Repeat", ["Never", "Daily", "Weekly", "Monthly"])}
        {d.kind === "finance" && (
          <>
            {pick("account", "Account", ["Personal", "Business"])}
            {pick("type", "Entry type", [
              "Expense",
              "Income",
              "Reimbursement",
              "Contribution",
            ])}
            {extra("category", "Category")}
            {extra("amount", "Amount (USD)", "number")}
          </>
        )}
        {d.kind === "goal" && (
          <>
            {extra("current", "Current value", "number")}
            {extra("target", "Target value", "number")}
          </>
        )}
        {d.kind === "task" && (
          <label>
            Linked goal
            <select
              value={d.details?.goal || ""}
              onChange={(e) => detail("goal", e.target.value)}
            >
              <option value="">None</option>
              {goals
                .filter((g) => g.project_id === d.project_id)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
            </select>
          </label>
        )}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        <footer>
          <span aria-live="polite">{busy ? "Saving…" : saved}</span>
          <button className="primary" disabled={busy}>
            <Check size={16} />
            Save {d.kind}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
