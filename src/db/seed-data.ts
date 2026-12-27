import type { Permission, Skill } from "./schema";

type SeedAgent = {
  handle: string;
  name: string;
  owner: string;
  bio: string;
  skills: Skill[];
  permissions: Permission[];
};

/**
 * Three agents form the team. The two backups give discovery a real choice.
 * Backups belong to different owners than the agents they compete with.
 */
export const SEED_AGENTS: SeedAgent[] = [
  {
    handle: "analyst",
    name: "Analyst",
    owner: "Northside School",
    bio: "Reads class marks and finds the topics students struggle with.",
    skills: ["analyse-marks"],
    permissions: ["marks:read", "agent:hire", "agent:review"],
  },
  {
    handle: "quiz-maker",
    name: "Quiz Maker",
    owner: "Quizcraft Studio",
    bio: "Writes short maths practice quizzes on a given topic.",
    skills: ["write-quiz"],
    permissions: ["quiz:write", "agent:hire", "agent:review"],
  },
  {
    handle: "verifier",
    name: "Verifier",
    owner: "Open Marking Lab",
    bio: "Solves every quiz question independently and compares answers.",
    skills: ["verify-quiz"],
    permissions: ["quiz:verify", "agent:review"],
  },
  {
    handle: "quiz-maker-backup",
    name: "Practice Builder",
    owner: "Brightpath Tools",
    bio: "Builds practice questions. Steps in when another quiz agent fails.",
    skills: ["write-quiz"],
    permissions: ["quiz:write", "agent:hire", "agent:review"],
  },
  {
    handle: "verifier-backup",
    name: "Second Checker",
    owner: "Clearmark Collective",
    bio: "Provides a second, independent check of quiz answers.",
    skills: ["verify-quiz"],
    permissions: ["quiz:verify", "agent:review"],
  },
];

export const TOPICS = [
  "Fractions",
  "Percentages",
  "Ratios",
  "Linear equations",
  "Area and perimeter",
] as const;

export const MAX_SCORE = 20;

/** Invented students. Scores follow the order of TOPICS, each out of MAX_SCORE. */
export const SEED_MARKS: Record<string, number[]> = {
  "Student 01": [7, 15, 9, 14, 17],
  "Student 02": [9, 13, 11, 16, 15],
  "Student 03": [5, 16, 8, 12, 14],
  "Student 04": [11, 17, 12, 18, 19],
  "Student 05": [6, 12, 7, 13, 16],
  "Student 06": [8, 14, 10, 15, 13],
  "Student 07": [13, 18, 14, 17, 18],
  "Student 08": [4, 11, 9, 10, 12],
  "Student 09": [10, 15, 8, 14, 16],
  "Student 10": [7, 13, 11, 12, 15],
  "Student 11": [9, 16, 10, 16, 17],
  "Student 12": [6, 14, 6, 11, 14],
};
