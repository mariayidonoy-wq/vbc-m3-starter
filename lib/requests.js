import {
  DatabaseError,
  fetchEntries,
  insertEntry,
  updateEntryStatus,
} from "./database";

const LOCATIONS = ["Minneapolis", "Chicago", "Denver", "Austin"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const STATUSES = ["New", "In Progress", "Complete"];
const MAX_DESCRIPTION_LENGTH = 500;

// Checks a form submission. Returns { error } with a message for the first
// problem found, or { values } with the trimmed fields, ready to save.
export function validateRequest(input) {
  const clean = (value) => (typeof value === "string" ? value.trim() : "");

  const values = {
    requester_name: clean(input?.requester_name),
    location: clean(input?.location),
    description: clean(input?.description),
    priority: clean(input?.priority),
  };

  if (!values.requester_name) {
    return { error: "Requester name is required." };
  }
  if (!LOCATIONS.includes(values.location)) {
    return { error: "Location must be Minneapolis, Chicago, Denver, or Austin." };
  }
  if (!values.description) {
    return { error: "Description is required." };
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    return { error: "Description must be 500 characters or fewer." };
  }
  if (!PRIORITIES.includes(values.priority)) {
    return { error: "Priority must be Low, Medium, High, or Urgent." };
  }

  return { values };
}

// Checks a status change. Returns { error } or { status }.
export function validateStatus(input) {
  if (!STATUSES.includes(input?.status)) {
    return { error: "Status must be New, In Progress, or Complete." };
  }
  return { status: input.status };
}

// Returns every request, newest first.
export async function getRequests() {
  return fetchEntries();
}

// Saves a new request and returns it. Expects the values returned by
// validateRequest.
export async function addRequest(values) {
  return insertEntry(values);
}

// Changes one request's status and returns the updated request, or undefined if
// there is no request with that id. Expects a status from validateStatus.
export async function updateStatus(id, status) {
  // Ids are whole numbers, so anything else can't match a request.
  if (!/^\d{1,15}$/.test(id)) {
    return undefined;
  }
  return updateEntryStatus(id, status);
}

// Logs a failure and builds the error response. Database problems explain
// themselves; anything else uses the fallback message.
export function errorResponse(action, error, fallback) {
  console.error(`${action} failed:`, error);
  const message = error instanceof DatabaseError ? error.message : fallback;
  return Response.json({ error: message }, { status: 500 });
}

// Column order of the exported file.
const COLUMNS = [
  "created_at",
  "requester_name",
  "location",
  "description",
  "priority",
  "status",
];

// Quotes a value when it contains characters that have a meaning in CSV.
function toCsvField(value) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function toCsvRow(request) {
  return COLUMNS.map((name) => toCsvField(request[name])).join(",") + "\r\n";
}

// Returns the requests as CSV text: a header row, then one row per request.
export function toCsv(requests) {
  return COLUMNS.join(",") + "\r\n" + requests.map(toCsvRow).join("");
}

// Year and month in UTC, e.g. "2026-08", so the result doesn't depend on the
// server's time zone.
function monthOf(request) {
  return new Date(request.created_at).toISOString().slice(0, 7);
}

// Expects requests sorted newest first, as getRequests returns them.
export function summarize(requests) {
  const open = requests.filter((request) => request.status !== "Complete");
  const completed = requests.filter((request) => request.status === "Complete");

  return {
    open_requests: open.length,
    urgent_open: open.filter((request) => request.priority === "Urgent").length,
    // "This month" is the month of the most recent request, not today's month.
    completed_this_month: completed.filter(
      (request) => monthOf(request) === monthOf(requests[0])
    ).length,
  };
}
