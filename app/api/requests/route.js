import { addRequest, getRequests, validateRequest } from "../../../lib/requests";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ requests: await getRequests() });
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return Response.json(
      { error: "Could not load requests. Please try again." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    // A body that isn't valid JSON is treated as an empty submission.
    const { error, values } = validateRequest(
      await request.json().catch(() => null)
    );
    if (error) {
      return Response.json({ error }, { status: 400 });
    }

    const saved = await addRequest(values);
    return Response.json({ request: saved }, { status: 201 });
  } catch (error) {
    console.error("POST /api/requests failed:", error);
    return Response.json(
      { error: "Could not save the request. Please try again." },
      { status: 500 }
    );
  }
}
