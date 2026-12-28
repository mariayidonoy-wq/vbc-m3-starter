import {
  errorResponse,
  updateStatus,
  validateStatus,
} from "../../../../lib/requests";

export async function PATCH(request, { params }) {
  try {
    // A body that isn't valid JSON is treated as a missing status.
    const { error, status } = validateStatus(
      await request.json().catch(() => null)
    );
    if (error) {
      return Response.json({ error }, { status: 400 });
    }

    const { id } = await params;
    const updated = await updateStatus(id, status);
    if (!updated) {
      return Response.json(
        { error: "That request could not be found." },
        { status: 404 }
      );
    }

    return Response.json({ request: updated });
  } catch (error) {
    return errorResponse(
      "PATCH /api/requests/[id]",
      error,
      "Could not update that status. Please try again."
    );
  }
}
