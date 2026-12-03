const eventsPage = document.querySelector("#events-feed");
const eventsStatus = document.querySelector("#events-status");
const eventGroups = {
  current: document.querySelector("#events-current"),
  upcoming: document.querySelector("#events-upcoming"),
  past: document.querySelector("#events-past"),
};
const CACHE_KEY = "zekkeisha-events-csv-v1";

if (eventsPage?.dataset.csvUrl) loadEvents(eventsPage.dataset.csvUrl);
else showMessage("イベント情報は準備中です。公開用CSVのURL設定後に表示されます。");

async function loadEvents(url) {
  showMessage("イベント情報を読み込んでいます。");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("CSV request failed");
    const csv = await response.text();
    const events = readEvents(csv);
    try { localStorage.setItem(CACHE_KEY, csv); } catch {}
    renderEvents(events);
  } catch {
    const cached = readCachedEvents();
    if (cached) {
      renderEvents(cached);
      showMessage("最新情報を取得できないため、以前に読み込んだ情報を表示しています。");
    } else {
      showMessage("イベント情報を読み込めません。公開CSVのURLと公開設定をご確認ください。");
    }
  } finally {
    clearTimeout(timeout);
  }
}

function readCachedEvents() {
  try {
    const csv = localStorage.getItem(CACHE_KEY);
    return csv ? readEvents(csv) : null;
  } catch { return null; }
}

function renderEvents(events) {
  const today = dateInJapan(new Date());
  const current = events.filter((event) => event.start <= today && event.end >= today);
  const upcoming = events.filter((event) => event.start > today);
  const past = events.filter((event) => event.end < today);
  current.sort((a, b) => a.start.localeCompare(b.start));
  upcoming.sort((a, b) => a.start.localeCompare(b.start));
  past.sort((a, b) => b.start.localeCompare(a.start));
  showEvents(eventGroups.current, current);
  showEvents(eventGroups.upcoming, upcoming);
  showEvents(eventGroups.past, past);
  if (!events.length) showMessage("現在掲載中のイベントはありません。");
  else eventsStatus.hidden = true;
}

function showMessage(message) {
  eventsStatus.textContent = message;
  eventsStatus.hidden = false;
}

function readEvents(csv) {
  const parsed = parseCsv(csv);
  const [header = []] = parsed;
  const columns = header.map((label) => label.trim().replace(/^\uFEFF/, ""));
  const find = (pattern) => columns.findIndex((label) => pattern.test(label));
  let statusColumn = find(/掲載状況|掲載|状態|ステータス/);
  let startColumn = find(/開始日|開始/);
  let endColumn = find(/終了日|終了/);
  let titleColumn = find(/イベント名|展示名|タイトル/);
  let venueColumn = find(/会場/);
  let hoursColumn = find(/開催時間|時間/);
  let urlColumn = find(/リンク|URL/i);
  let rows = parsed.slice(1);

  // Accept the already published legacy sheet: start, end, title, hours, venue, link.
  if (startColumn < 0 || titleColumn < 0) {
    const first = parsed[0] || [];
    if (!normalizeDate(first[0]) || !first[2]?.trim()) throw new Error("Missing event headers");
    statusColumn = -1;
    startColumn = 0;
    endColumn = 1;
    titleColumn = 2;
    hoursColumn = 3;
    venueColumn = 4;
    urlColumn = 5;
    rows = parsed;
  }

  return rows.map((row) => {
    const title = row[titleColumn]?.trim();
    const start = normalizeDate(row[startColumn]);
    const end = row[endColumn]?.trim() ? normalizeDate(row[endColumn]) : start;
    if (!title || !start || !end || end < start) return null;
    const status = statusColumn < 0 ? "" : row[statusColumn]?.trim();
    if (["保留", "非公開", "下書き", "掲載しない"].includes(status)) return null;
    return {
      title, start, end,
      venue: venueColumn < 0 ? "" : row[venueColumn]?.trim(),
      hours: hoursColumn < 0 ? "" : row[hoursColumn]?.trim(),
      url: urlColumn < 0 ? null : publicLink(row[urlColumn]),
    };
  }).filter(Boolean);
}

function parseCsv(csv) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    if (inQuotes) {
      if (char === '"' && csv[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') inQuotes = false;
      else field += char;
    } else if (char === '"') inQuotes = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && csv[i + 1] === "\n") i += 1;
      rows.push([...row, field]); row = []; field = "";
    } else field += char;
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
  } catch { return null; }
}

function showEvents(section, events) {
  const list = section.querySelector("ul");
  list.replaceChildren(...events.map(eventRow));
  section.hidden = events.length === 0;
}

function eventRow(event) {
  const row = document.createElement("li");
  const dates = document.createElement("div");
  dates.className = "event-dates";
  dates.append(eventTime(event.start));
  if (event.end !== event.start) dates.append(" – ", eventTime(event.end));

  const details = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = event.title;
  details.append(title);
  if (event.hours) {
    const hours = document.createElement("p");
    hours.textContent = event.hours;
    details.append(hours);
  }
  if (event.venue) {
    const venue = document.createElement("p");
    venue.textContent = event.venue;
    details.append(venue);
  }
  if (event.url) {
    const link = document.createElement("a");
    link.href = event.url;
    link.textContent = "開催情報";
    link.setAttribute("aria-label", event.title + "の開催情報");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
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
