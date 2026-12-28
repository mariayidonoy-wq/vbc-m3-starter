// Reads and writes the Supabase "entries" table through its web API.

const COLUMNS =
  "id,created_at,requester_name,location,description,priority,status";

// Supabase returns at most 1,000 rows at a time by default.
const PAGE_SIZE = 1000;
const TIMEOUT_MS = 8000;

// An error whose message is safe to show to the user. Technical details go in
// "detail", which is only written to the server log.
export class DatabaseError extends Error {
  constructor(message, detail) {
    super(message);
    this.name = "DatabaseError";
    this.detail = detail;
  }
}

function getSettings() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_ANON_KEY?.trim();

  const missing = [];
  if (!url) missing.push("SUPABASE_URL");
  if (!key) missing.push("SUPABASE_ANON_KEY");
  if (missing.length > 0) {
    throw new DatabaseError(
      `The database is not set up. Missing setting: ${missing.join(" and ")}.`
    );
  }
  if (!/^https?:\/\//.test(url) || !URL.canParse(url)) {
    throw new DatabaseError(
      "The database is not set up correctly. SUPABASE_URL must be a full web address."
    );
  }

  return { url, key };
}

async function callDatabase(params, options = {}) {
  const { url, key } = getSettings();
  const address = new URL("/rest/v1/entries", url);
  address.search = new URLSearchParams({ select: COLUMNS, ...params });

  let response;
  let body;
  try {
    response = await fetch(address, {
      ...options,
      headers: { ...options.headers, apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await response.json().catch((error) => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
  } catch (error) {
    // Only log the kind of failure: the full error could include the key.
    throw new DatabaseError(
      "Could not connect to the database. Please try again.",
      error.cause?.code ?? error.name
    );
  }

  if (!response.ok || !Array.isArray(body)) {
    const detail = [response.status, body?.code, body?.message]
      .filter(Boolean)
      .join(" ");
    if (response.status === 401 || response.status === 403) {
      throw new DatabaseError(
        "The database refused access. Check the Supabase key and permissions.",
        detail
      );
    }
    throw new DatabaseError(
      "The database could not complete the request. Please try again.",
      detail
    );
  }

  return body.map(formatDates);
}

// Uses the same date format as the seed data, e.g. "2026-08-27T15:40:00Z".
function formatDates(row) {
  const created_at = new Date(row.created_at)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
  return { ...row, created_at };
}

// Returns every row, newest first.
export async function fetchEntries() {
  const entries = [];
  let page;

  do {
    page = await callDatabase({
      order: "created_at.desc,id.desc",
      limit: PAGE_SIZE,
      offset: entries.length,
    });
    entries.push(...page);
  } while (page.length === PAGE_SIZE);

  return entries;
}

// Saves one row and returns it. The database fills in id, created_at and status.
export async function insertEntry(values) {
  const [saved] = await callDatabase(
    {},
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(values),
    }
  );
  return saved;
}

// Changes one row's status and returns the row, or undefined if no row matched.
export async function updateEntryStatus(id, status) {
  const [updated] = await callDatabase(
    { id: `eq.${id}` },
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ status }),
    }
  );
  return updated;
}
