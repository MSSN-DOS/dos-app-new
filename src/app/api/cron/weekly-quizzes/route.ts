import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { readWeeklyReadiness } from "@/lib/db/weekly-quizzes";

export const maxDuration = 300;
/** Narrow scheduler exception: this route has no user session and accepts only CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32)
    return NextResponse.json(
      { error: { code: "UNAVAILABLE", message: "Weekly scheduler is not configured" } },
      { status: 503 },
    );
  const expected = Buffer.from(`Bearer ${secret}`),
    received = Buffer.from(request.headers.get("authorization") ?? "");
  if (received.length !== expected.length || !timingSafeEqual(expected, received))
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Unauthorized" } },
      { status: 401 },
    );
  try {
    return NextResponse.json({ onDemand: true, ...(await readWeeklyReadiness()) });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "GENERATION_FAILED",
          message:
            "Weekly generation could not complete. Review the admin readiness screen and retry.",
        },
      },
      { status: 500 },
    );
  }
}
