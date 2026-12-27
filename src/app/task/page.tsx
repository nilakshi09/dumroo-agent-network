import type { Metadata } from "next";
import { TaskRoom } from "@/components/task-room";

export const metadata: Metadata = { title: "Task room" };

export default function TaskPage() {
  return <TaskRoom />;
}
