const eventsPage = document.querySelector("#events-feed");
const eventsStatus = document.querySelector("#events-status");
const eventGroups = {
  upcoming: document.querySelector("#events-upcoming"),
  past: document.querySelector("#events-past"),
};

if (eventsPage.dataset.csvUrl) loadEvents(eventsPage.dataset.csvUrl);

async function loadEvents(url) {
  eventsStatus.textContent = "イベント情報を読み込んでいます。";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("CSV request failed");
    const events = readEvents(await response.text());
    const today = dateInJapan(new Date());
    const upcoming = events.filter((event) => event.end >= today);
    const past = events.filter((event) => event.end < today);
    upcoming.sort((a, b) => a.start.localeCompare(b.start));
    past.sort((a, b) => b.start.localeCompare(a.start));
    showEvents(eventGroups.upcoming, upcoming);
    showEvents(eventGroups.past, past);
    eventsStatus.textContent = events.length ? "" : "現在掲載中のイベントはありません。";
    eventsStatus.hidden = events.length > 0;
  } catch {
    eventsStatus.textContent = "現在イベント情報を読み込めません。時間をおいて再度お試しください。";
  } finally {
    clearTimeout(timeout);
  }
}

function readEvents(csv) {
  const [header = [], ...rows] = parseCsv(csv);
  const columns = header.map((label) => label.trim());
  const statusColumn = columns.findIndex((label) => /掲載|状態|ステータス/.test(label));
  const startColumn = columns.findIndex((label) => /開始/.test(label));
  const endColumn = columns.findIndex((label) => /終了/.test(label));
  const titleColumn = columns.findIndex((label) => /イベント名|展示名|タイトル/.test(label) && !/英語/.test(label));
  const venueColumn = columns.findIndex((label) => /会場/.test(label));
  const urlColumn = columns.findIndex((label) => /リンク|URL/i.test(label));
  if (startColumn < 0 || titleColumn < 0) throw new Error("Missing event headers");

  const events = [];
  for (const row of rows) {
    if (["保留", "非公開", "下書き"].includes(row[statusColumn]?.trim())) continue;
    const title = row[titleColumn]?.trim();
    const start = normalizeDate(row[startColumn]);
    const end = row[endColumn]?.trim() ? normalizeDate(row[endColumn]) : start;
    if (!title || !start || !end || end < start) continue;
    events.push({ title, start, end, venue: row[venueColumn]?.trim(), url: publicLink(row[urlColumn]) });
  }
  return events;
}

function parseCsv(csv) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    if (inQuotes) {
      if (char === '"' && csv[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && csv[i + 1] === "\n") i += 1;
      rows.push([...row, field]);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (inQuotes) throw new Error("Unclosed CSV field");
  if (row.length || field) rows.push([...row, field]);
  return rows;
}

function normalizeDate(value) {
  const match = /^(\d{4})[./年-](\d{1,2})[./月-](\d{1,2})日?$/.exec(value?.trim() || "");
  if (!match) return null;
  const [, year, month, day] = match;
  const iso = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
  const date = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

function dateInJapan(date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type).value;
  return [value("year"), value("month"), value("day")].join("-");
}

function publicLink(value) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function showEvents(section, events) {
  const list = section.querySelector("ul");
  list.replaceChildren(...events.map(eventRow));
  section.hidden = events.length === 0;
}

function eventRow(event) {
  const row = document.createElement("li");
  const start = eventTime(event.start);
  const dates = document.createElement("div");
  dates.className = "event-dates";
  dates.append(start);
  if (event.end !== event.start) dates.append(" – ", eventTime(event.end));

  const details = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = event.title;
  details.append(title);
  if (event.venue) {
    const venue = document.createElement("p");
    venue.textContent = event.venue;
    details.append(venue);
  }
  if (event.url) {
    const link = document.createElement("a");
    link.href = event.url;
    link.textContent = "イベント詳細";
    link.setAttribute("aria-label", event.title + "の詳細");
    details.append(link);
  }
  row.append(dates, details);
  return row;
}

function eventTime(value) {
  const date = document.createElement("time");
  date.dateTime = value;
  date.textContent = value.replaceAll("-", ".");
  return date;
}
