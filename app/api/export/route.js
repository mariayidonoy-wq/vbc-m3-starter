import { getRequests, toCsv } from "../../../lib/requests";

export const dynamic = "force-dynamic";

// Marks the file as UTF-8 so Excel shows characters like "—" correctly.
const BYTE_ORDER_MARK = "\uFEFF";

export async function GET() {
  try {
    const csv = toCsv(await getRequests());
    return new Response(BYTE_ORDER_MARK + csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": 'attachment; filename="morrowlane-requests.csv"',
      },
    });
  } catch (error) {
    console.error("GET /api/export failed:", error);
    return Response.json(
      { error: "Could not export requests. Please try again." },
      { status: 500 }
    );
  }
}
