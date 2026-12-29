import data from "../../../client-inbox.json";
import { reviewInbox } from "../../../lib/triage.mjs";

export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json({ messages: reviewInbox(data), mode: "sample" });
}
