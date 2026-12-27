import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";

const SEED_FILE = path.join(process.cwd(), "data", "seed-requests.csv");

const LOCATIONS = ["Minneapolis", "Chicago", "Denver", "Austin"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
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

// Splits CSV text into rows of fields. Handles quoted fields, which may contain
// commas, line breaks, and doubled quotes ("").
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char !== '"') {
        field += char;
      } else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  // The last line may not end with a line break.
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((fields) => fields.some((value) => value !== ""));
}

// Returns every request, newest first. Ids follow the order of the seed file,
// so the first data row is id 1.
export async function getRequests() {
  const text = await readFile(SEED_FILE, "utf8");
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ""));

  const requests = rows.map((fields, index) => ({
    id: index + 1,
    ...Object.fromEntries(header.map((name, i) => [name, fields[i]])),
  }));

  return requests.sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id
  );
}

// Column order of the seed file.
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

async function appendRequest(values) {
  const existing = await getRequests();
  const text = await readFile(SEED_FILE, "utf8");

  const request = {
    // Ids are row positions, so the next row's id is one more than the count.
    id: existing.length + 1,
    // Same format as the seed data, which has no milliseconds.
    created_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    ...values,
    status: "New",
  };

  const separator = text.endsWith("\n") ? "" : "\r\n";
  await appendFile(SEED_FILE, separator + toCsvRow(request), "utf8");

  return request;
}

let lastSave = Promise.resolve();

// Saves a new request as a row at the end of the seed file and returns it.
// Expects the values returned by validateRequest. Saves run one at a time so two
// submissions can't be given the same id.
export function addRequest(values) {
  const save = lastSave.then(() => appendRequest(values));
  lastSave = save.catch(() => {});
  return save;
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
