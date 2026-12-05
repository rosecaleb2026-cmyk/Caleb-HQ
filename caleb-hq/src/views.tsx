import { useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  TrendingUp,
} from "lucide-react";
import { dayLabel, localDate, offset, type Item } from "./db";
export function Calendar({
  items,
  open,
  add,
}: {
  items: Item[];
  open: (i: Item) => void;
  add: (date: string) => void;
}) {
  const [date, set] = useState(localDate()),
    [view, v] = useState("Month");
  const d = new Date(date + "T12:00"),
    first = new Date(d.getFullYear(), d.getMonth(), 1, 12),
    start =
      view === "Month"
        ? offset(-first.getDay(), first)
        : view === "Week"
          ? offset(-d.getDay(), d)
          : d;
  const days = Array.from(
    {
      length:
        view === "Month"
          ? Math.ceil(
              (first.getDay() +
                new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) /
                7,
            ) * 7
          : view === "Week"
            ? 7
            : 1,
    },
    (_, i) => offset(i, start),
  );
  function move(dir: number) {
    set(
      localDate(
        view === "Month"
          ? new Date(d.getFullYear(), d.getMonth() + dir, 1, 12)
          : offset(dir * (view === "Week" ? 7 : 1), d),
      ),
    );
  }
  function occurs(i: Item, s: string) {
    if (
      !i.due ||
      s < i.due ||
      !["event", "task", "milestone"].includes(i.kind) ||
      i.status === "Archived"
    )
      return false;
    if (i.due === s) return true;
    if (i.kind !== "event") return false;
    const base = new Date(i.due + "T12:00"),
      current = new Date(s + "T12:00");
    return (
      i.details.repeat === "Daily" ||
      (i.details.repeat === "Weekly" && base.getDay() === current.getDay()) ||
      (i.details.repeat === "Monthly" && base.getDate() === current.getDate())
    );
  }
  return (
    <section className="panel">
      <header>
        <h2>
          {d.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h2>
        <div className="tools">
          <button aria-label="Previous period" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button onClick={() => set(localDate())}>Today</button>
          <button aria-label="Next period" onClick={() => move(1)}>
            <ChevronRight />
          </button>
          <select value={view} onChange={(e) => v(e.target.value)}>
            {["Month", "Week", "Day"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </header>
      <div className={"calendar " + (view === "Day" ? "single" : "")}>
        {days.map((day) => {
          const s = localDate(day);
          return (
            <section key={s} className={s === localDate() ? "today" : ""}>
              <button aria-label={"Add event on " + s} onClick={() => add(s)}>
                {day.toLocaleDateString(undefined, {
                  weekday: "short",
                  day: "numeric",
                })}
              </button>
              {items
                .filter((i) => occurs(i, s))
                .map((i) => (
                  <button className="event" key={i.id} onClick={() => open(i)}>
                    {i.title}
                  </button>
                ))}
            </section>
          );
        })}
      </div>
    </section>
  );
}
export function Finance({
  items,
  open,
}: {
  items: Item[];
  open: (i: Item) => void;
}) {
  const [month, m] = useState(localDate().slice(0, 7)),
    [account, a] = useState("Personal");
  const rows = items.filter(
      (i) =>
        (i.details.account || "Personal") === account &&
        i.due?.startsWith(month),
    ),
    val = (i: Item) => Math.round(Number(i.details.amount || 0) * 100),
    sum = (type: string) =>
      rows
        .filter((i) => (i.details.type || "Expense") === type)
        .reduce((n, i) => n + val(i), 0),
    money = (n: number) =>
      (n / 100).toLocaleString(undefined, {
        style: "currency",
        currency: "USD",
      });
  const groups: Record<string, number> = {};
  for (const i of rows.filter(
    (i) => (i.details.type || "Expense") === "Expense",
  )) {
    const cat = i.details.category || "Uncategorized";
    groups[cat] = (groups[cat] || 0) + val(i);
  }
  function csv() {
    const quote = (s: string) =>
      '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    const data = [
      ["Date", "Title", "Type", "Category", "Amount", "Account"],
      ...rows.map((i) => [
        i.due || "",
        i.title,
        i.details.type || "Expense",
        i.details.category || "",
        i.details.amount,
        account,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([data.map((r) => r.map(quote).join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "caleb-hq-" + month + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="panel">
      <header>
        <h2>Monthly ledger</h2>
        <button onClick={csv}>Export CSV</button>
      </header>
      <div className="tools">
        <input
          type="month"
          aria-label="Month"
          value={month}
          onChange={(e) => m(e.target.value)}
        />
        <select
          aria-label="Account"
          value={account}
          onChange={(e) => a(e.target.value)}
        >
          <option>Personal</option>
          <option>Business</option>
        </select>
      </div>
      <div className="stats">
        {[
          "Income",
          "Expense",
          "Reimbursement",
          "Contribution",
          "Net change",
        ].map((t) => (
          <div key={t}>
            <small>{t}</small>
            <strong>
              {money(
                t === "Net change"
                  ? sum("Income") +
                      sum("Reimbursement") +
                      sum("Contribution") -
                      sum("Expense")
                  : sum(t),
              )}
            </strong>
          </div>
        ))}
      </div>
      {Object.entries(groups).map(([k, n]) => (
        <p key={k}>
          {k} · {money(n)} <progress value={n} max={sum("Expense") || 1} />
        </p>
      ))}
      {rows.map((i) => (
        <button className="line" key={i.id} onClick={() => open(i)}>
          {i.title}
          <b>{money(val(i))}</b>
        </button>
      ))}
      {!rows.length && <p>No entries for this month.</p>}
    </section>
  );
}
export function Productivity({ tasks }: { tasks: Item[] }) {
  const bars = Array.from({ length: 7 }, (_, i) => {
    const day = offset(i - 6);
    return {
      day,
      count: tasks.filter(
        (t) =>
          t.completed_at &&
          localDate(new Date(t.completed_at)) === localDate(day),
      ).length,
    };
  });
  return (
    <>
      <header>
        <h2>Weekly productivity</h2>
        <TrendingUp size={19} />
      </header>
      <p>
        {bars.reduce((n, b) => n + b.count, 0)} tasks completed in the last 7
        days
      </p>
      <div className="bars">
        {bars.map((b) => (
          <div key={b.day.toISOString()}>
            <small>{b.count}</small>
            <i
              style={{
                height: Math.max(
                  2,
                  (65 * b.count) / Math.max(1, ...bars.map((x) => x.count)),
                ),
              }}
            />
            <small>
              {b.day.toLocaleDateString(undefined, { weekday: "narrow" })}
            </small>
          </div>
        ))}
      </div>
    </>
  );
}
export function ProjectForm({
  save,
  project,
}: {
  save: (f: FormData) => Promise<void>;
  project?: { title: string; description: string; due: string | null };
}) {
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      <h2>{project ? "Edit project" : "Create project"}</h2>
      <label>
        Project name
        <input
          required
          name="title"
          maxLength={180}
          defaultValue={project?.title}
        />
      </label>
      <label>
        Overview
        <textarea name="description" defaultValue={project?.description} />
      </label>
      <label>
        Deadline
        <input type="date" name="due" defaultValue={project?.due || ""} />
      </label>
      <button className="primary">
        <Plus size={16} />
        Save project
      </button>
    </form>
  );
}
export function Deadline({ i }: { i: Item }) {
  return (
    <small>
      <CalendarDays size={14} /> {dayLabel(i.due)}
    </small>
  );
}
