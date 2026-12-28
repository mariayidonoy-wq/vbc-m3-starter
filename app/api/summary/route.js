import {
  errorResponse,
  getRequests,
  summarize,
} from "../../../lib/requests";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(summarize(await getRequests()));
  } catch (error) {
    return errorResponse(
      "GET /api/summary",
      error,
      "Could not load the summary. Please try again."
    );
  }
}
