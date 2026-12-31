import { scheduledSweep } from "../../src/lib/automations";
export const config = { schedule: "15 11-21 * * 1-5" }; // Every hour 08:15–18:15 BRT, Mon–Fri.
export default async function handler() {
  if (process.env.RETOMIO_AUTOMATION_SCHEDULE_ENABLED !== "true")
    return Response.json({ enabled: false });
  const result = await scheduledSweep();
  return Response.json(result, { status: result.failed ? 500 : 200 });
}
