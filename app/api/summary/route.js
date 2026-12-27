import { getRequests, summarize } from "../../../lib/requests";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(summarize(await getRequests()));
  } catch (error) {
    console.error("GET /api/summary failed:", error);
    return Response.json(
      { error: "Could not load the summary. Please try again." },
      { status: 500 }
    );
  }
}
