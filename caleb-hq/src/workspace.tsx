import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  LayoutDashboard,
  ListChecks,
  FolderKanban,
  CalendarDays,
  NotebookPen,
  Wallet,
  Target,
  Users,
  SunMoon,
  LogOut,
  Plus,
  SlidersHorizontal,
  Menu,
  X,
  Check,
  Copy,
  Archive,
  Trash2,
  BookmarkPlus,
  Layers3,
  Flag,
  Clock3,
} from "lucide-react";
import {
  db,
  checked,
  blank,
  localDate,
  dayLabel,
  offset,
  type Activity,
  type Item,
  type Project,
  type Profile,
} from "./db";
import Editor from "./editor";
import {
  Calendar,
  Finance,
  Productivity,
  ProjectForm,
  Deadline,
} from "./views";
const api = db!;
const pages = [
  ["dashboard", "Overview", LayoutDashboard],
  ["tasks", "Checklists", ListChecks],
  ["projects", "Projects", FolderKanban],
  ["calendar", "Calendar", CalendarDays],
  ["notes", "Notes", NotebookPen],
  ["finances", "Finances", Wallet],
  ["goals", "Goals", Target],
  ["team", "Team", Users],
] as const;
const widgets = [
  "Today’s checklist",
  "Active projects",
  "Weekly productivity",
  "Upcoming deadlines",
  "Monthly goals",
  "Recent activity",
  "Quick notes",
  "Reminders",
];
const route = () => location.hash.replace(/^#\/?/, "").split("/");
export default function Workspace({ uid }: { uid: string }) {
  const [[page = "dashboard", pid], nav] = useState(route),
    [items, I] = useState<Item[]>([]),
    [projects, P] = useState<Project[]>([]),
    [people, U] = useState<Profile[]>([]),
    [activity, A] = useState<Activity[]>([]),
    [readers, setReaders] = useState<{ item_id: string; user_id: string }[]>(
      [],
    ),
    [members, M] = useState<{ project_id: string; user_id: string }[]>([]);
  const [loading, L] = useState(true),
    [error, E] = useState(""),
    [sync, S] = useState("Connecting"),
    [edit, editItem] = useState<Partial<Item> | null>(null),
    [form, F] = useState(false),
    [menu, mn] = useState(false),
    [dark, D] = useState(localStorage.getItem("hq-theme") === "dark"),
    [q, Q] = useState(""),
    [filter, T] = useState("Active"),
    [sort, O] = useState("Manual"),
    [scope, G] = useState("All"),
    [checklistName, chooseList] = useState(""),
    [layout, V] = useState("List"),
    [custom, C] = useState(false),
    [now, N] = useState(new Date());
  const [order, W] = useState<string[]>(() => {
      try {
        return (
          JSON.parse(localStorage.getItem("hq-widgets-" + uid) || "null") ||
          widgets
        );
      } catch {
        return widgets;
      }
    }),
    [hidden, H] = useState<string[]>(() => {
      try {
        return JSON.parse(localStorage.getItem("hq-hidden-" + uid) || "[]");
      } catch {
        return [];
      }
    });
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++generation.current;
    try {
      const [ir, pr, ur, ar, mr, fr] = await Promise.all([
        readAll<Item>("items"),
        readAll<Project>("projects"),
        readAll<Profile>("profiles"),
        api
          .from("activity")
          .select("*")
          .order("id", { ascending: false })
          .limit(150),
        api.from("project_members").select("*"),
        api.from("finance_readers").select("*"),
      ]);
      if (version !== generation.current) return;
      I(ir);
      P(pr);
      U(ur);
      A(checked(ar) || []);
      M(checked(mr) || []);
      setReaders(checked(fr) || []);
      L(false);
    } catch (e) {
      if (version === generation.current) {
        E((e as Error).message);
        L(false);
      }
    }
  }, []);
  useEffect(() => {
    void refresh();
    let active = true;
    const channel = api
      .channel("hq-" + uid)
      .on(
        "postgres_changes",
        { event: "*", schema: "public" },
        () => void refresh(),
      )
      .subscribe((status) => {
        if (active) {
          S(
            status === "SUBSCRIBED"
              ? "Live"
              : status === "CLOSED"
                ? "Disconnected"
                : "Connecting",
          );
          if (status === "SUBSCRIBED") void refresh();
        }
      });
    const poll = setInterval(() => void refresh(), 30000),
      tick = setInterval(() => N(new Date()), 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      ++generation.current;
      void api.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("focus", refresh);
    };
  }, [uid, refresh]);
  useEffect(() => {
    function changed() {
      nav(route());
      F(false);
      mn(false);
      Q("");
      T("Active");
      G("All");
      chooseList("");
      V("List");
    }
    window.addEventListener("hashchange", changed);
    if (!pages.some((p) => p[0] === route()[0])) location.hash = "/dashboard";
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("hq-theme", dark ? "dark" : "light");
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [dark]);
  useEffect(() => {
    localStorage.setItem("hq-widgets-" + uid, JSON.stringify(order));
    localStorage.setItem("hq-hidden-" + uid, JSON.stringify(hidden));
  }, [order, hidden, uid]);
  const profile = people.find((p) => p.id === uid),
    name = (id: string | null) =>
      people.find((p) => p.id === id)?.name || "Unassigned",
    project = projects.find((p) => p.id === pid),
    today = localDate(now),
    tasks = items.filter((i) => i.kind === "task"),
    openTasks = tasks.filter((i) => !["Done", "Archived"].includes(i.status)),
    myOpen = openTasks.filter((i) => !i.assignee || i.assignee === uid),
    due = myOpen.filter((i) => i.due && i.due <= today),
    byDate = (a: Item, b: Item) =>
      (a.due || "9999").localeCompare(b.due || "9999");
  async function run(action: () => Promise<unknown>) {
    try {
      E("");
      await action();
      await refresh();
    } catch (e) {
      E((e as Error).message);
    }
  }
  async function save(d: Partial<Item>) {
    const { title, body, due, status, priority, assignee, details } = d;
    const fields = {
      title: title?.trim(),
      body,
      due,
      status,
      priority,
      assignee,
      details,
    };
    if (!fields.title) throw Error("Enter a title.");
    const r = d.id
      ? await api
          .from("items")
          .update(fields)
          .eq("id", d.id)
          .eq("updated_at", d.updated_at!)
          .select()
          .single()
      : await api
          .from("items")
          .insert({ ...fields, kind: d.kind, project_id: d.project_id })
          .select()
          .single();
    if (r.error)
      throw Error(
        d.id && r.error.code === "PGRST116"
          ? "This record changed. Close and reopen it to edit the latest version."
          : r.error.message,
      );
    void refresh();
    return r.data as Item;
  }
  const patch = (i: Item, fields: Partial<Item>) =>
    run(async () =>
      checked(
        await api
          .from("items")
          .update(fields)
          .eq("id", i.id)
          .eq("updated_at", i.updated_at)
          .select()
          .single(),
      ),
    );
  const add = (kind: string, scope: string | null = null) =>
    editItem(blank(kind, scope));
  function taskRow(i: Item, full = false) {
    return (
      <div
        className="task"
        key={i.id}
        draggable={full && sort === "Manual"}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const moved = tasks.find(
            (t) => t.id === e.dataTransfer.getData("text/plain"),
          );
          if (moved && moved.id !== i.id) {
            const list = tasks.filter((t) => t.id !== moved.id).sort(manual),
              idx = list.findIndex((t) => t.id === i.id),
              before = list[idx - 1];
            void patch(moved, {
              position: before
                ? (before.position + i.position) / 2
                : i.position - 1,
            });
          }
        }}
      >
        <button
          className={"tick " + (i.status === "Done" ? "done" : "")}
          aria-label={"Toggle " + i.title}
          onClick={() =>
            patch(i, { status: i.status === "Done" ? "Open" : "Done" })
          }
        >
          {i.status === "Done" && <Check size={13} />}
        </button>
        <button className="rowname" onClick={() => editItem(i)}>
          <b>{i.title}</b>
          <small>
            {projects.find((p) => p.id === i.project_id)?.title || "Private"} ·{" "}
            {name(i.assignee)}
          </small>
        </button>
        <span className={"badge " + i.priority}>{i.priority}</span>
        {i.due && <Deadline i={i} />}
        {full && (
          <details>
            <summary aria-label="Task actions">•••</summary>
            <div className="actions">
              {[
                [
                  Copy,
                  "Duplicate",
                  () =>
                    editItem({
                      ...i,
                      id: undefined,
                      title: i.title + " (copy)",
                      status: "Open",
                    }),
                ],
                [
                  BookmarkPlus,
                  "Save template",
                  () =>
                    editItem({
                      ...i,
                      id: undefined,
                      kind: "template",
                      status: "Open",
                    }),
                ],
                [Archive, "Archive", () => patch(i, { status: "Archived" })],
                [
                  Trash2,
                  "Delete",
                  () => {
                    if (confirm("Delete this task?"))
                      void run(async () =>
                        checked(
                          await api
                            .from("items")
                            .delete()
                            .eq("id", i.id)
                            .select()
                            .single(),
                        ),
                      );
                  },
                ],
              ].map(([Icon, label, fn]) => {
                const Z = Icon as typeof Copy;
                return (
                  <button key={String(label)} onClick={fn as () => void}>
                    <Z size={15} />
                    {String(label)}
                  </button>
                );
              })}
            </div>
          </details>
        )}
        {full && i.details.subtasks && (
          <div className="subs">
            {i.details.subtasks
              .split("\n")
              .filter(Boolean)
              .map((t, k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={t.startsWith("[x] ")}
                    onChange={() => {
                      const lines = i.details.subtasks.split("\n");
                      lines[k] = t.startsWith("[x] ") ? t.slice(4) : "[x] " + t;
                      void patch(i, {
                        details: { ...i.details, subtasks: lines.join("\n") },
                      });
                    }}
                  />
                  {t.replace(/^\[x\] /, "")}
                </label>
              ))}
          </div>
        )}
      </div>
    );
  }
  function manual(a: Item, b: Item) {
    return a.position - b.position || a.id.localeCompare(b.id);
  }
  function projectCard(p: Project) {
    const all = tasks.filter(
        (i) => i.project_id === p.id && i.status !== "Archived",
      ),
      done = all.filter((i) => i.status === "Done").length;
    return (
      <a className="projectcard" key={p.id} href={"#/projects/" + p.id}>
        <span className="folder">
          <FolderKanban size={19} />
        </span>
        <div>
          <b>{p.title}</b>
          <small>
            {done} of {all.length} tasks complete
          </small>
          <progress max={all.length || 1} value={done} />
        </div>
      </a>
    );
  }
  const empty = (s: string) => <p className="empty">{s}</p>;
  function records(kind: string, records = items) {
    const list = records.filter(
      (i) =>
        i.kind === kind &&
        (i.title + " " + i.body + " " + (i.details.folder || ""))
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
    return list.length
      ? list.map((i) => (
          <button className="record" key={i.id} onClick={() => editItem(i)}>
            <b>{i.title}</b>
            <small>
              {i.details.folder ||
                projects.find((p) => p.id === i.project_id)?.title ||
                "Private"}{" "}
              · {dayLabel(i.due)}
            </small>
            {i.body && <p>{i.body}</p>}
            {kind === "goal" && (
              <>
                <progress
                  max={Number(i.details.target) || 1}
                  value={Number(i.details.current) || 0}
                />
                <small>
                  {i.details.current} / {i.details.target}
                </small>
              </>
            )}
          </button>
        ))
      : empty("No " + kind + " entries yet.");
  }
  function feed(list: Activity[]) {
    return list.length
      ? list.slice(0, 12).map((a) => (
          <div className="feed" key={a.id}>
            <span className="avatar">{name(a.actor)[0]}</span>
            <div>
              <b>{a.description}</b>
              <small>
                {name(a.actor)} · {new Date(a.created_at).toLocaleString()}
              </small>
            </div>
          </div>
        ))
      : empty("Changes to saved items appear here.");
  }
  function panel(title: string, body: ReactNode, action?: ReactNode) {
    return (
      <section className="panel" key={title}>
        <header>
          <h2>{title}</h2>
          {action}
        </header>
        {body}
      </section>
    );
  }
  function checklist(list: Item[]) {
    const filtered = list
      .filter(
        (i) =>
          (!checklistName || i.details.checklist === checklistName) &&
          (i.title + " " + i.body).toLowerCase().includes(q.toLowerCase()) &&
          (scope === "All" || (i.project_id || "Private") === scope) &&
          (filter === "All" ||
            (filter === "Today"
              ? i.due === today
              : filter === "Week"
                ? i.due && i.due >= today && i.due <= localDate(offset(6))
                : filter === "Active"
                  ? !["Done", "Archived"].includes(i.status)
                  : filter === "Assigned to me"
                    ? i.assignee === uid
                    : i.status === filter)),
      )
      .sort(
        sort === "Due date"
          ? byDate
          : sort === "Priority"
            ? (a, b) =>
                ["High", "Normal", "Low"].indexOf(a.priority) -
                ["High", "Normal", "Low"].indexOf(b.priority)
            : manual,
      );
    return (
      <>
        <div className="tools">
          <input
            aria-label="Search tasks"
            placeholder="Search tasks…"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
          {[
            [
              filter,
              T,
              [
                "Active",
                "Today",
                "Week",
                "Assigned to me",
                "Done",
                "Archived",
                "All",
              ],
              "View",
            ],
            [sort, O, ["Manual", "Due date", "Priority"], "Sort"],
          ].map(([value, set, opts, label]) => (
            <select
              key={String(label)}
              aria-label={String(label)}
              value={String(value)}
              onChange={(e) => (set as typeof T)(e.target.value)}
            >
              {(opts as string[]).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          ))}
          <select
            value={checklistName}
            aria-label="Checklist name"
            onChange={(e) => chooseList(e.target.value)}
          >
            <option value="">All checklists</option>
            {Array.from(
              new Set(list.map((i) => i.details.checklist).filter(Boolean)),
            )
              .sort()
              .map((n) => (
                <option key={n}>{n}</option>
              ))}
          </select>
          {!pid && (
            <select
              aria-label="Checklist"
              value={scope}
              onChange={(e) => G(e.target.value)}
            >
              <option>All</option>
              <option>Private</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
        </div>
        {checklistName && filtered.length > 0 && (
          <button
            onClick={() =>
              editItem({
                ...blank("template"),
                title: checklistName,
                details: {
                  entries: JSON.stringify(
                    filtered.map((i) => ({
                      title: i.title,
                      body: i.body,
                      priority: i.priority,
                      details: {
                        checklist: checklistName,
                        subtasks: i.details.subtasks || "",
                      },
                    })),
                  ),
                },
              })
            }
          >
            Save visible checklist as template
          </button>
        )}
        {filtered.length
          ? filtered.map((i) => taskRow(i, true))
          : empty("No tasks match this view.")}
      </>
    );
  }
  const plus = (kind: string, proj: string | null = null) => (
    <button aria-label={"Add " + kind} onClick={() => add(kind, proj)}>
      <Plus size={16} />
    </button>
  );
  const widgetsBody: Record<string, () => ReactNode> = {
    "Today’s checklist": () =>
      panel(
        "Today’s checklist",
        due.length
          ? due.sort(byDate).map((i) => taskRow(i))
          : empty("You have no tasks due today or overdue."),
        <a href="#/tasks">All tasks</a>,
      ),
    "Active projects": () =>
      panel(
        "Active projects",
        projects.length
          ? projects.slice(0, 4).map(projectCard)
          : empty("Create a project to group tasks and invite members."),
        <a href="#/projects">View all</a>,
      ),
    "Weekly productivity": () => (
      <section className="panel" key="weekly">
        <Productivity tasks={tasks} />
      </section>
    ),
    "Upcoming deadlines": () =>
      panel(
        "Upcoming deadlines",
        openTasks.filter((i) => i.due && i.due > today).length
          ? openTasks
              .filter((i) => i.due && i.due > today)
              .sort(byDate)
              .slice(0, 5)
              .map((i) => taskRow(i))
          : empty("No upcoming task deadlines."),
      ),
    "Monthly goals": () =>
      panel(
        "Monthly goals",
        records(
          "goal",
          items.filter((i) => i.due?.slice(0, 7) === today.slice(0, 7)),
        ),
        plus("goal"),
      ),
    "Recent activity": () =>
      panel("Recent activity", feed(activity.slice(0, 4))),
    "Quick notes": () =>
      panel(
        "Quick notes",
        records("note", items.filter((i) => i.kind === "note").slice(0, 3)),
        plus("note"),
      ),
    Reminders: () => panel("Reminders", records("reminder"), plus("reminder")),
  };
  const visible = pages.find((p) => p[0] === page),
    title = project?.title || visible?.[1] || "Overview";
  return (
    <div className="shell">
      <aside className={menu ? "open" : ""}>
        <div className="brand">
          <i>〃</i>Caleb HQ
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {pages.map(([key, label, Icon]) => (
            <a
              href={"#/" + key}
              className={page === key ? "selected" : ""}
              key={key}
            >
              <Icon size={18} />
              {label}
            </a>
          ))}
        </nav>
        <div className="account">
          <span className="avatar">{profile?.name[0] || "·"}</span>
          <div>
            <b>{profile?.name || "Account"}</b>
            <small>{profile?.is_admin ? "Administrator" : "Member"}</small>
          </div>
          <button
            aria-label="Sign out"
            onClick={() =>
              run(async () => {
                const r = await api.auth.signOut();
                if (r.error) throw r.error;
              })
            }
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="top">
          <button
            className="mobile"
            onClick={() => mn(!menu)}
            aria-label="Toggle navigation"
          >
            {menu ? <X /> : <Menu />}
          </button>
          <span>
            Workspace <em>/</em> <b>{title}</b>
          </span>
          <div>
            <small>{sync}</small>
            <button aria-label="Switch color theme" onClick={() => D(!dark)}>
              <SunMoon size={18} />
            </button>
          </div>
        </div>
        <article>
          <div className="heading">
            <div>
              <span className="eyebrow">
                {page === "dashboard"
                  ? now.toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })
                  : "WORKSPACE"}
              </span>
              <h1>
                {page === "dashboard"
                  ? "Good " +
                    (now.getHours() < 12
                      ? "morning"
                      : now.getHours() < 18
                        ? "afternoon"
                        : "evening") +
                    (profile ? ", " + profile.name : "")
                  : title}
              </h1>
            </div>
            <button
              className="primary"
              onClick={() =>
                page === "projects" && !pid
                  ? F(!form)
                  : add(
                      (
                        {
                          notes: "note",
                          finances: "finance",
                          calendar: "event",
                          goals: "goal",
                          team: "announcement",
                        } as Record<string, string>
                      )[page] || "task",
                      project?.id,
                    )
              }
            >
              <Plus size={17} />
              {(
                {
                  notes: "New note",
                  finances: "New entry",
                  calendar: "New event",
                  goals: "New goal",
                  team: "Announcement",
                  projects: pid ? "New task" : "New project",
                } as Record<string, string>
              )[page] || "New task"}
            </button>
          </div>
          {error && (
            <div role="alert" className="notice">
              {error}{" "}
              <button
                onClick={() => {
                  E("");
                  void refresh();
                }}
              >
                Retry
              </button>
            </div>
          )}
          {loading ? (
            <p>Loading workspace…</p>
          ) : !profile ? (
            <p className="notice">
              Your account needs a workspace profile. Ask the administrator to
              complete the account setup in the README.
            </p>
          ) : (
            <>
              {page === "dashboard" && (
                <>
                  <div className="focus">
                    <div>
                      <span className="eyebrow">DAILY BRIEF</span>
                      <h2>
                        {due.length
                          ? due.length +
                            " task" +
                            (due.length === 1 ? "" : "s") +
                            " need your attention"
                          : "Your schedule is clear"}
                      </h2>
                      <p>
                        {myOpen.filter((t) => t.due === today).length} due today
                        · {myOpen.filter((t) => t.due && t.due < today).length}{" "}
                        overdue
                      </p>
                    </div>
                    <Clock3 size={44} />
                  </div>
                  <div className="sectiontitle">
                    <h2>Workspace overview</h2>
                    <button onClick={() => C(!custom)}>
                      <SlidersHorizontal size={15} />
                      Customize
                    </button>
                  </div>
                  {custom && (
                    <div className="panel">
                      {order.map((w, k) => (
                        <div className="line" key={w}>
                          <label>
                            <input
                              type="checkbox"
                              checked={!hidden.includes(w)}
                              onChange={() =>
                                H(
                                  hidden.includes(w)
                                    ? hidden.filter((x) => x !== w)
                                    : [...hidden, w],
                                )
                              }
                            />
                            {w}
                          </label>
                          <button
                            disabled={!k}
                            onClick={() => {
                              const copy = [...order];
                              [copy[k - 1], copy[k]] = [copy[k], copy[k - 1]];
                              W(copy);
                            }}
                          >
                            Move up
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid2">
                    {order
                      .filter((w) => !hidden.includes(w))
                      .map((w) => widgetsBody[w]?.())}
                  </div>
                  <small>
                    Local time ·{" "}
                    {now.toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </>
              )}
              {page === "tasks" && (
                <>
                  {panel("Shared & private checklists", checklist(tasks))}
                  {panel(
                    "Checklist templates",
                    items.filter((i) => i.kind === "template").length
                      ? items
                          .filter((i) => i.kind === "template")
                          .map((i) => (
                            <button
                              className="line"
                              key={i.id}
                              onClick={() => {
                                if (!i.details.entries) {
                                  editItem({
                                    ...i,
                                    id: undefined,
                                    kind: "task",
                                    status: "Open",
                                  });
                                  return;
                                }
                                void run(async () => {
                                  const rows = JSON.parse(
                                    i.details.entries,
                                  ) as Partial<Item>[];
                                  checked(
                                    await api
                                      .from("items")
                                      .insert(
                                        rows.map((r) => ({
                                          kind: "task",
                                          title: r.title,
                                          body: r.body,
                                          priority: r.priority,
                                          details: r.details,
                                          project_id:
                                            scope === "All" ||
                                            scope === "Private"
                                              ? null
                                              : scope,
                                        })),
                                      ),
                                  );
                                });
                              }}
                            >
                              {i.title}
                              <Plus size={15} />
                            </button>
                          ))
                      : empty(
                          "Save a named checklist or a single task as a template.",
                        ),
                  )}
                </>
              )}
              {page === "projects" && (
                <>
                  {form && (
                    <ProjectForm
                      project={project}
                      save={(f) =>
                        run(async () => {
                          const fields = {
                            title: String(f.get("title")).trim(),
                            description: f.get("description"),
                            due: f.get("due") || null,
                          };
                          const row = checked(
                            await (
                              project
                                ? api
                                    .from("projects")
                                    .update(fields)
                                    .eq("id", project.id)
                                : api.from("projects").insert(fields)
                            )
                              .select()
                              .single(),
                          );
                          F(false);
                          location.hash = "/projects/" + row.id;
                        })
                      }
                    />
                  )}
                  {!pid ? (
                    <div className="panel">
                      {projects.length
                        ? projects.map(projectCard)
                        : empty("Your projects will appear here.")}
                    </div>
                  ) : !project ? (
                    empty("Project unavailable.")
                  ) : (
                    <>
                      <section className="panel">
                        <header>
                          <h2>Project overview</h2>
                          {project.owner_id === uid && (
                            <button onClick={() => F(!form)}>
                              Edit project
                            </button>
                          )}
                        </header>
                        <p>{project.description}</p>
                        <small>
                          <Flag size={14} /> {dayLabel(project.due)}
                        </small>
                        {projectCard(project)}
                      </section>
                      {panel(
                        "Members",
                        <>
                          <p>{name(project.owner_id)} · Owner</p>
                          {members
                            .filter((m) => m.project_id === pid)
                            .map((m) => (
                              <div className="line" key={m.user_id}>
                                {name(m.user_id)}
                                {project.owner_id === uid && (
                                  <button
                                    onClick={() =>
                                      run(async () =>
                                        checked(
                                          await api
                                            .from("project_members")
                                            .delete()
                                            .eq("project_id", pid)
                                            .eq("user_id", m.user_id)
                                            .select()
                                            .single(),
                                        ),
                                      )
                                    }
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            ))}
                          {profile.is_admin && project.owner_id === uid && (
                            <select
                              aria-label="Share project with member"
                              value=""
                              onChange={(e) => {
                                const user_id = e.target.value;
                                if (user_id)
                                  void run(async () =>
                                    checked(
                                      await api
                                        .from("project_members")
                                        .insert({ project_id: pid, user_id }),
                                    ),
                                  );
                              }}
                            >
                              <option value="">Add member…</option>
                              {people
                                .filter(
                                  (u) =>
                                    u.id !== uid &&
                                    !members.some(
                                      (m) =>
                                        m.project_id === pid &&
                                        m.user_id === u.id,
                                    ),
                                )
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                            </select>
                          )}
                        </>,
                      )}
                      <div className="tools">
                        {["List", "Kanban", "Calendar"].map((x) => (
                          <button
                            className={layout === x ? "active" : ""}
                            key={x}
                            onClick={() => V(x)}
                          >
                            {x}
                          </button>
                        ))}
                      </div>
                      {layout === "List" ? (
                        panel(
                          "Project checklist",
                          checklist(tasks.filter((i) => i.project_id === pid)),
                        )
                      ) : layout === "Calendar" ? (
                        <Calendar
                          items={items.filter((i) => i.project_id === pid)}
                          open={editItem}
                          add={(date) =>
                            editItem({ ...blank("event", pid), due: date })
                          }
                        />
                      ) : (
                        <div className="board">
                          {["Open", "In progress", "Done"].map((status) =>
                            panel(
                              status,
                              tasks
                                .filter(
                                  (i) =>
                                    i.project_id === pid && i.status === status,
                                )
                                .map((i) => taskRow(i)),
                            ),
                          )}
                        </div>
                      )}
                      <div className="grid2">
                        {["milestone", "note", "comment", "goal"].map((k) =>
                          panel(
                            k[0].toUpperCase() + k.slice(1) + "s",
                            records(
                              k,
                              items.filter((i) => i.project_id === pid),
                            ),
                            plus(k, pid),
                          ),
                        )}
                        {panel(
                          "Project activity",
                          feed(activity.filter((a) => a.project_id === pid)),
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
              {page === "calendar" && (
                <Calendar
                  items={items}
                  open={editItem}
                  add={(date) => editItem({ ...blank("event"), due: date })}
                />
              )}
              {page === "notes" &&
                panel(
                  "Notebook",
                  <>
                    <input
                      placeholder="Search titles, folders, or text…"
                      aria-label="Search notes"
                      value={q}
                      onChange={(e) => Q(e.target.value)}
                    />
                    {records("note")}
                  </>,
                )}
              {page === "finances" && (
                <>
                  <Finance
                    items={items.filter(
                      (i) => i.kind === "finance" && i.owner_id === uid,
                    )}
                    open={editItem}
                  />
                  {panel(
                    "Shared with me",
                    items
                      .filter((i) => i.kind === "finance" && i.owner_id !== uid)
                      .map((i) => (
                        <div className="line" key={i.id}>
                          <b>{i.title}</b>
                          <span>
                            {name(i.owner_id)} · USD {i.details.amount}
                          </span>
                        </div>
                      )),
                  )}
                  {panel(
                    "Entry sharing",
                    items
                      .filter((i) => i.kind === "finance" && i.owner_id === uid)
                      .map((i) => (
                        <div className="record" key={i.id}>
                          <b>{i.title}</b>
                          {people
                            .filter((p) => p.id !== uid)
                            .map((p) => {
                              const shared = readers.some(
                                (r) => r.item_id === i.id && r.user_id === p.id,
                              );
                              return (
                                <label className="line" key={p.id}>
                                  <span>Share read-only with {p.name}</span>
                                  <input
                                    type="checkbox"
                                    checked={shared}
                                    onChange={() =>
                                      run(async () =>
                                        checked(
                                          await (shared
                                            ? api
                                                .from("finance_readers")
                                                .delete()
                                                .eq("item_id", i.id)
                                                .eq("user_id", p.id)
                                            : api
                                                .from("finance_readers")
                                                .insert({
                                                  item_id: i.id,
                                                  user_id: p.id,
                                                })),
                                        ),
                                      )
                                    }
                                  />
                                </label>
                              );
                            })}
                        </div>
                      )),
                  )}
                </>
              )}
              {page === "goals" && (
                <>
                  {panel("Goal tracker", records("goal"))}
                  {panel(
                    "Progress history",
                    feed(
                      activity.filter((a) =>
                        items.some(
                          (i) =>
                            i.kind === "goal" &&
                            a.description.includes(i.title + " · "),
                        ),
                      ),
                    ),
                  )}
                </>
              )}
              {page === "team" && (
                <div className="grid2">
                  {panel(
                    "Workspace members",
                    people.map((p) => (
                      <div className="feed" key={p.id}>
                        <span className="avatar">{p.name[0]}</span>
                        <div>
                          <b>{p.name}</b>
                          <small>
                            {p.is_admin ? "Administrator" : "Collaborator"}
                          </small>
                        </div>
                      </div>
                    )),
                  )}
                  {panel("Announcements", records("announcement"))}
                  {panel("Activity", feed(activity))}
                </div>
              )}
            </>
          )}
        </article>
      </main>
      <div className="bottom">
        {pages.slice(0, 4).map(([key, label, Icon]) => (
          <a key={key} href={"#/" + key}>
            <Icon size={19} />
            {label}
          </a>
        ))}
        <button onClick={() => mn(!menu)}>
          <Layers3 size={19} />
          More
        </button>
      </div>
      {edit && (
        <Editor
          initial={edit}
          projects={projects}
          people={people}
          members={members}
          uid={uid}
          goals={items.filter((i) => i.kind === "goal")}
          save={save}
          close={() => editItem(null)}
        />
      )}
    </div>
  );
}
async function readAll<T>(table: string) {
  const result: T[] = [];
  for (let from = 0; ; from += 500) {
    const batch =
      checked(
        await api
          .from(table)
          .select("*")
          .order("id")
          .range(from, from + 499),
      ) || [];
    result.push(...(batch as T[]));
    if (batch.length < 500) return result;
  }
}
