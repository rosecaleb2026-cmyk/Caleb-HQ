import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db =
  url?.startsWith("https://") && key?.startsWith("sb_publishable_")
    ? createClient(url, key)
    : null;
export type Project = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  due: string | null;
};
export type Profile = { id: string; name: string; is_admin: boolean };
export type Item = {
  id: string;
  owner_id: string;
  project_id: string | null;
  kind: string;
  title: string;
  body: string;
  due: string | null;
  status: string;
  priority: string;
  assignee: string | null;
  position: number;
  details: Record<string, string>;
  completed_at: string | null;
  updated_at: string;
};
export type Activity = {
  id: number;
  actor: string;
  project_id: string | null;
  description: string;
  created_at: string;
};
export const localDate = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export function offset(n: number, d = new Date()) {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}
export function dayLabel(s: string | null) {
  return s
    ? new Date(s + "T12:00").toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    : "No deadline";
}
export const blank = (
  kind: string,
  project_id: string | null = null,
): Partial<Item> => ({
  kind,
  project_id,
  title: "",
  body: "",
  due: null,
  assignee: null,
  status: "Open",
  priority: "Normal",
  details: {},
});
export function checked<T>(result: {
  error: { message: string } | null;
  data: T;
}): T {
  if (result.error) throw Error(result.error.message);
  return result.data;
}
