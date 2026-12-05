import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Layers3, LockKeyhole } from "lucide-react";
import { type Session } from "@supabase/supabase-js";
import { db } from "./db";
import Workspace from "./workspace";
import "./style.css";
const passwordLink =
  /type=(invite|recovery)/.test(location.hash) ||
  new URLSearchParams(location.search).has("reset");
function App() {
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(!!db),
    [mode, setMode] = useState(passwordLink ? "password" : "login"),
    [busy, setBusy] = useState(false),
    [message, msg] = useState(""),
    [setup, showSetup] = useState(false);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setLoading(false);
      if (event === "PASSWORD_RECOVERY") setMode("password");
      if (event === "SIGNED_OUT") setMode("login");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return;
    setBusy(true);
    msg("");
    const f = new FormData(e.currentTarget),
      email = String(f.get("email")),
      password = String(f.get("password"));
    try {
      const r =
        mode === "reset"
          ? await db.auth.resetPasswordForEmail(email, {
              redirectTo: location.origin + location.pathname + "?reset=1",
            })
          : mode === "password" && session
            ? await db.auth.updateUser({ password })
            : await db.auth.signInWithPassword({ email, password });
      if (r.error) throw r.error;
      if (mode === "reset") msg("Check your inbox for a password reset link.");
      else if (mode === "password") {
        history.replaceState(null, "", location.pathname + "#/dashboard");
        setMode("login");
      }
    } catch (e) {
      msg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <main className="center">Opening your workspace…</main>;
  if (session && mode !== "password")
    return <Workspace key={session.user.id} uid={session.user.id} />;
  const change = (m: string) => {
    setMode(m);
    msg("");
  };
  return (
    <main className="auth">
      <section className="cover">
        <div className="brand">
          <i>〃</i>Caleb HQ
        </div>
        <div className="coverbody">
          <span className="eyebrow">PERSONAL WORKSPACE</span>
          <h1>
            Your day,
            <br />
            <em>in focus.</em>
          </h1>
          <p>
            Projects, shared checklists, and daily plans in one private
            workspace.
          </p>
        </div>
        <div className="coverart" aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <b key={i} style={{ width: 200 + i * 34, height: 200 + i * 34 }} />
          ))}
        </div>
        <small>
          <Layers3 size={16} /> Caleb HQ Workspace
        </small>
      </section>
      <section className="entry">
        <div>
          <LockKeyhole className="authicon" />
          <h2>
            {mode === "reset"
              ? "Reset your password"
              : mode === "password" && session
                ? "Set your password"
                : "Welcome back"}
          </h2>
          <p>
            {mode === "password" && session
              ? "Choose a password for your account."
              : "Sign in to your private workspace."}
          </p>
          {db ? (
            <form onSubmit={submit}>
              {!(mode === "password" && session) && (
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                  />
                </label>
              )}
              {mode !== "reset" && (
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    autoComplete={
                      mode === "password" ? "new-password" : "current-password"
                    }
                    minLength={mode === "password" ? 8 : 1}
                    required
                  />
                </label>
              )}
              <button className="primary" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "reset"
                    ? "Send reset email"
                    : mode === "password" && session
                      ? "Save password"
                      : "Sign in"}{" "}
                <ArrowUpRight size={17} />
              </button>
              <button
                type="button"
                onClick={() => change(mode === "reset" ? "login" : "reset")}
              >
                {mode === "reset" ? "Back to sign in" : "Forgot password?"}
              </button>
            </form>
          ) : (
            <>
              <p className="notice">
                Connect the dedicated Supabase project to enable sign-in.
              </p>
              <button onClick={() => showSetup(!setup)}>
                Connection instructions
              </button>
              {setup && (
                <p>
                  Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in
                  your repository variables, then run the Pages workflow. The
                  project README includes account setup.
                </p>
              )}
            </>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
