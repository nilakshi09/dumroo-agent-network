"use client";

import Link from "next/link";
import type { Analysis, Quiz } from "@/core/work";
import type { Snapshot } from "@/db/queries";
import type { Skill } from "@/db/schema";
import { SKILL_LABEL } from "@/core/labels";
import { LogList } from "./log-list";
import { useNetwork } from "./network-provider";
import { TaskControls } from "./task-controls";
import { PageTitle, Panel, Status, type Tone } from "./ui";

const TASK_STATUS: Record<string, { tone: Tone; text: string }> = {
  pending: { tone: "neutral", text: "Waiting" },
  running: { tone: "active", text: "Running" },
  completed: { tone: "good", text: "Completed" },
  failed: { tone: "bad", text: "Failed" },
  stopped: { tone: "bad", text: "Stopped by a person" },
};

const STAGES: Skill[] = ["analyse-marks", "write-quiz", "verify-quiz"];
type Step = Snapshot["steps"][number];

export function TaskRoom({ usesAi }: { usesAi: boolean }) {
  const { task, steps, log } = useNetwork();
  const status = task && TASK_STATUS[task.status];
  const quizStep = steps.findLast(
    (s) => s.skill === "write-quiz" && s.status === "accepted",
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <PageTitle title="Task room">
          Make a practice quiz for the class&apos;s weakest topic.{" "}
          {usesAi
            ? "Gemini writes and checks the quiz. The network then recalculates every answer itself."
            : "No AI key is set, so the agents follow fixed rules instead of calling an AI model."}
        </PageTitle>
        <div className="flex items-center gap-4">
          <div aria-live="polite">
            {status && <Status tone={status.tone}>{status.text}</Status>}
          </div>
          <TaskControls startLabel={task ? "Run a new task" : "Run task"} />
        </div>
      </div>

      <ol className="mt-10 grid gap-4 md:grid-cols-3">
        {STAGES.map((skill, i) => (
          <Stage
            key={skill}
            number={i + 1}
            skill={skill}
            attempts={steps.filter((s) => s.skill === skill)}
          />
        ))}
      </ol>

      {task && (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          <Panel>
            {quizStep ? (
              <QuizSheet quiz={quizStep.output as Quiz} />
            ) : (
              <>
                <h2 className="text-xl font-semibold">Quiz</h2>
                <p className="mt-4 text-muted">
                  {task.status === "running"
                    ? "The quiz appears here once its answers have been checked."
                    : "This task ended without an accepted quiz."}
                </p>
              </>
            )}
          </Panel>
          <Panel>
            <h2 className="mb-4 text-xl font-semibold">
              What happened, and why
            </h2>
            <LogList entries={log.filter((e) => e.taskId === task.id)} />
          </Panel>
        </div>
      )}
    </>
  );
}

function Stage({
  number,
  skill,
  attempts,
}: {
  number: number;
  skill: Skill;
  attempts: Step[];
}) {
  const { agents } = useNetwork();
  const active = attempts.at(-1)?.status === "running";
  return (
    <li
      className={`card-hover rounded-2xl border bg-surface p-5 ${active ? "border-accent" : "border-line"}`}
    >
      <h2 className="font-semibold">
        <span className="text-muted tabular-nums">{number}.</span>{" "}
        {SKILL_LABEL[skill]}
      </h2>
      <ul className="mt-3 space-y-2">
        {attempts.length === 0 && (
          <li className="text-sm text-muted">Nobody hired yet</li>
        )}
        {attempts.map((step) => {
          const agent = agents.find((a) => a.id === step.agentId);
          const { tone, text } = describe(step);
          return (
            <li
              key={step.id}
              className="flex flex-wrap items-center justify-between gap-x-3"
            >
              <Link
                href={`/agents/${agent?.handle}`}
                className="underline decoration-line underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
              >
                {agent?.name}
              </Link>
              <Status tone={tone}>{text}</Status>
              {step.source && (
                <span className="w-full text-xs text-muted">
                  {step.source === "gemini" ? "Done by Gemini" : "Done by fixed rules"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

function describe(step: Step): { tone: Tone; text: string } {
  if (step.status === "running")
    return { tone: "active", text: step.output ? "Being checked" : "Working" };
  if (step.status === "accepted")
    return {
      tone: "good",
      text:
        step.skill === "analyse-marks"
          ? `Found ${(step.output as Analysis).topic}`
          : "Accepted",
    };
  if (step.status === "rejected") return { tone: "bad", text: "Rejected" };
  return { tone: "neutral", text: "Cancelled" };
}

function QuizSheet({ quiz }: { quiz: Quiz }) {
  return (
    <>
      <h2 className="text-xl font-semibold">{quiz.topic} quiz</h2>
      <ol className="mt-4 divide-y divide-line">
        {quiz.questions.map((question, i) => (
          <li
            key={question.expression}
            className="row-hover grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 py-3"
          >
            <span className="text-muted tabular-nums">{i + 1}.</span>
            <span>{question.prompt}</span>
            <span className="font-medium text-accent tabular-nums">
              <span className="sr-only">Answer: </span>
              {question.answer}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
