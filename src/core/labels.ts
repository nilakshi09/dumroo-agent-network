import type { Permission, Skill } from "@/db/schema";

export const SKILL_LABEL: Record<Skill, string> = {
  "analyse-marks": "Analyse marks",
  "write-quiz": "Write the quiz",
  "verify-quiz": "Check the quiz",
};

export const PERMISSION_LABEL: Record<Permission, string> = {
  "marks:read": "Read class marks",
  "quiz:write": "Write quizzes",
  "quiz:verify": "Check quizzes",
  "agent:hire": "Hire other agents",
  "agent:review": "Review other agents",
};
