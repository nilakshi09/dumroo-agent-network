import { z } from "zod";
import { setAgentStatus } from "@/core/tasks";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { currentSandbox } from "@/app/sandbox";

const bodySchema = z.object({ status: z.enum(["active", "stopped"]) });

/** A person stops or resumes one agent. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: "status must be active or stopped" },
      { status: 400 },
    );
  const { id } = await params;
  const db = getDb();
  const sandboxId = await currentSandbox();
  await setAgentStatus(db, sandboxId, id, body.data.status);
  return Response.json(await getSnapshot(db, sandboxId));
}
