import { START_TRUST } from "../core/limits";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const SKILLS = ["analyse-marks", "write-quiz", "verify-quiz"] as const;
export type Skill = (typeof SKILLS)[number];

export const PERMISSIONS = [
  "marks:read",
  "quiz:write",
  "quiz:verify",
  "agent:hire",
  "agent:review",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

/** One isolated copy of the network, so visitors never affect each other. */
export const sandboxes = sqliteTable("sandboxes", {
  id: text("id").primaryKey(),
  createdAt: createdAt(),
});

const sandboxId = () =>
  text("sandbox_id")
    .notNull()
    .references(() => sandboxes.id, { onDelete: "cascade" });

/** The person or team accountable for an agent. */
export const owners = sqliteTable(
  "owners",
  {
    id: text("id").primaryKey(),
    sandboxId: sandboxId(),
    name: text("name").notNull(),
  },
  (t) => [index("owners_sandbox_idx").on(t.sandboxId)],
);

export const agents = sqliteTable(
  "agents",
  {
    id: text("id").primaryKey(),
    sandboxId: sandboxId(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => owners.id, { onDelete: "cascade" }),
    handle: text("handle").notNull(),
    name: text("name").notNull(),
    bio: text("bio").notNull(),
    skills: text("skills", { mode: "json" }).$type<Skill[]>().notNull(),
    permissions: text("permissions", { mode: "json" })
      .$type<Permission[]>()
      .notNull(),
    publicKey: text("public_key").notNull(),
    status: text("status", { enum: ["active", "stopped"] })
      .notNull()
      .default("active"),
    /** 0 to 100. Every change is explained by a row in trust_events. */
    trust: real("trust").notNull().default(START_TRUST),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("agents_sandbox_handle_idx").on(t.sandboxId, t.handle)],
);

/** Private keys live apart from profiles so a profile query can never leak one. */
export const agentKeys = sqliteTable("agent_keys", {
  agentId: text("agent_id")
    .primaryKey()
    .references(() => agents.id, { onDelete: "cascade" }),
  privateKey: text("private_key").notNull(),
});

/** Message ids already seen, so a captured message cannot be sent twice. */
export const usedNonces = sqliteTable(
  "used_nonces",
  {
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    nonce: text("nonce").notNull(),
  },
  (t) => [primaryKey({ columns: [t.agentId, t.nonce] })],
);

/** Made-up class marks: the input to the agents' task. */
export const marks = sqliteTable(
  "marks",
  {
    id: text("id").primaryKey(),
    sandboxId: sandboxId(),
    student: text("student").notNull(),
    topic: text("topic").notNull(),
    score: integer("score").notNull(),
    maxScore: integer("max_score").notNull(),
  },
  (t) => [
    uniqueIndex("marks_sandbox_student_topic_idx").on(
      t.sandboxId,
      t.student,
      t.topic,
    ),
  ],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    sandboxId: sandboxId(),
    title: text("title").notNull(),
    status: text("status", {
      enum: ["pending", "running", "completed", "failed", "stopped"],
    })
      .notNull()
      .default("pending"),
    /** Set while one request is moving the task, so two cannot move it at once. */
    lockedUntil: integer("locked_until"),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_sandbox_idx").on(t.sandboxId)],
);

/** One piece of work inside a task, done by one agent. */
export const taskSteps = sqliteTable(
  "task_steps",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    skill: text("skill").$type<Skill>().notNull(),
    status: text("status", { enum: ["running", "accepted", "rejected", "cancelled"] })
      .notNull()
      .default("running"),
    output: text("output", { mode: "json" }).$type<unknown>(),
    /** What did the thinking: the AI model, or the fixed demo rules. */
    source: text("source", { enum: ["gemini", "demo"] }),
    createdAt: createdAt(),
  },
  (t) => [index("task_steps_task_idx").on(t.taskId)],
);

export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    sandboxId: sandboxId(),
    /** Null when the reviewer cannot point to any shared work. */
    taskId: text("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    counted: integer("counted", { mode: "boolean" }).notNull(),
    reason: text("reason").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("reviews_subject_idx").on(t.subjectId)],
);

export const trustEvents = sqliteTable(
  "trust_events",
  {
    id: text("id").primaryKey(),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    delta: real("delta").notNull(),
    trustAfter: real("trust_after").notNull(),
    reason: text("reason").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("trust_events_agent_idx").on(t.agentId)],
);

/** What happened and why, in order. This is what people read. */
export const activity = sqliteTable(
  "activity",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    sandboxId: sandboxId(),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    agentId: text("agent_id").references(() => agents.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull(),
    message: text("message").notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_sandbox_idx").on(t.sandboxId, t.seq)],
);
