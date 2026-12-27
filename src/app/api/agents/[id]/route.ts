import { z } from "zod";
import { setAgentStatus } from "@/core/tasks";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { LOCAL_SANDBOX } from "@/db/sandbox";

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
  await setAgentStatus(db, LOCAL_SANDBOX, id, body.data.status);
  return Response.json(await getSnapshot(db, LOCAL_SANDBOX));
}
