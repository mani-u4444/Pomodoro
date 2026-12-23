import type { NewSession, Routine, Session, Settings, Task } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText} ${text}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  routines: {
    list: () => fetch("/api/routines").then(json<Routine[]>),
    create: (body: Partial<Routine>) =>
      fetch("/api/routines", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Routine>),
    update: (id: number, body: Partial<Routine>) =>
      fetch(`/api/routines/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Routine>),
    remove: (id: number) => fetch(`/api/routines/${id}`, { method: "DELETE" }).then(json<{ ok: boolean }>),
  },
  tasks: {
    list: () => fetch("/api/tasks").then(json<Task[]>),
    create: (body: Partial<Task>) =>
      fetch("/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Task>),
    update: (id: number, body: Partial<Task>) =>
      fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Task>),
    remove: (id: number) => fetch(`/api/tasks/${id}`, { method: "DELETE" }).then(json<{ ok: boolean }>),
  },
  sessions: {
    list: (from: string, to: string) =>
      fetch(`/api/sessions?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then(
        json<Session[]>,
      ),
    create: (body: NewSession) =>
      fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Session>),
    update: (id: number, body: Partial<Session>) =>
      fetch(`/api/sessions/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Session>),
    remove: (id: number) => fetch(`/api/sessions/${id}`, { method: "DELETE" }).then(json<{ ok: boolean }>),
  },
  settings: {
    get: () => fetch("/api/settings").then(json<Settings>),
    save: (body: Settings) =>
      fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then(json<Settings>),
  },
};
