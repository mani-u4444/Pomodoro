import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { Quality, RoutineStep, StepKind } from "@/lib/types";

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull().default("deep_work"),
  color: text("color").notNull().default("#e6a244"),
  estimateMinutes: integer("estimate_minutes").notNull().default(0),
  status: text("status").notNull().default("active"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const routines = pgTable("routines", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  steps: jsonb("steps").$type<RoutineStep[]>().notNull(),
  isSystem: boolean("is_system").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<StepKind>().notNull(),
  label: text("label").notNull(),
  taskId: integer("task_id"),
  routineId: integer("routine_id"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  plannedSeconds: integer("planned_seconds").notNull().default(0),
  actualSeconds: integer("actual_seconds").notNull().default(0),
  completed: boolean("completed").notNull().default(true),
  quality: text("quality").$type<Quality>(),
  tag: text("tag"),
  distractions: integer("distractions").notNull().default(0),
  note: text("note"),
  source: text("source").notNull().default("timer"),
  remoteId: text("remote_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: jsonb("value"),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  name: text("name"),
  passHash: text("pass_hash").notNull(),
  salt: text("salt").notNull(),
  role: text("role").notNull().default("member"), // admin | member
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeen: timestamp("last_seen", { withTimezone: true }),
});
