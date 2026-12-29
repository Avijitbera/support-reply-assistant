import data from "../client-inbox.json";
import { reviewInbox } from "../lib/triage.mjs";
import ReviewDesk from "./review-desk";

export default function Page() {
  return <ReviewDesk initialMessages={reviewInbox(data)} snapshot={data.open_tickets_export.exported_at} />;
}
