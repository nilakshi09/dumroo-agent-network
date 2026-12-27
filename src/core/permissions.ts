import type { Permission, Skill } from "@/db/schema";

export const MESSAGE_TYPES = [
  "marks.read",
  "analysis.submit",
  "agent.hire",
  "quiz.submit",
  "verdict.submit",
  "review.submit",
] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

/** The permission an agent needs before the network acts on its message. */
export const REQUIRED_PERMISSION: Record<MessageType, Permission> = {
  "marks.read": "marks:read",
  "analysis.submit": "marks:read",
  "agent.hire": "agent:hire",
  "quiz.submit": "quiz:write",
  "verdict.submit": "quiz:verify",
  "review.submit": "agent:review",
};

/** Claiming a skill is not enough: the owner must also allow its use. */
export const SKILL_PERMISSION: Record<Skill, Permission> = {
  "analyse-marks": "marks:read",
  "write-quiz": "quiz:write",
  "verify-quiz": "quiz:verify",
};
