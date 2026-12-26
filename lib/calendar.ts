import { Temporal } from "@js-temporal/polyfill";
import type { Estimate, Shipment } from "./types";
import { STATUS_LABEL } from "./types";
export function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone }).format();
    return true;
  } catch {
    return false;
  }
}
export function dateInZone(value: string, zone: string) {
  return Temporal.Instant.from(value)
    .toZonedDateTimeISO(zone)
    .toPlainDate()
    .toString();
}
export function instant(value: string, zone: string) {
  return /(?:Z|[+-]\d\d:\d\d)$/.test(value)
    ? Temporal.Instant.from(value)
    : Temporal.PlainDateTime.from(value)
        .toZonedDateTime(zone, { disambiguation: "reject" })
        .toInstant();
}
// Times the app can store and show: four-digit years in every time zone.
// Outside this range date formatting and calendar export throw.
const EARLIEST = Date.UTC(1000, 0, 2);
const LATEST = Date.UTC(9999, 11, 30);
export function supportedTime(epochMilliseconds: number) {
  return epochMilliseconds >= EARLIEST && epochMilliseconds <= LATEST;
}
function supportedInstant(value: string, zone: string) {
  const result = instant(value, zone);
  if (!supportedTime(result.epochMilliseconds))
    throw new Error("Delivery time is outside the supported range.");
  return result;
}
export function normalizeEstimate(e: Estimate | null): Estimate | null {
  if (!e) return null;
  if (!validZone(e.timeZone)) throw new Error("Choose a valid time zone.");
  if (e.kind === "date" || e.kind === "date_range") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.start))
      throw new Error("Delivery date must use YYYY-MM-DD.");
    const start = Temporal.PlainDate.from(e.start);
    if (e.kind === "date_range") {
      if (!e.end || !/^\d{4}-\d{2}-\d{2}$/.test(e.end))
        throw new Error("A date range needs an end date.");
      if (Temporal.PlainDate.compare(start, Temporal.PlainDate.from(e.end)) > 0)
        throw new Error("Delivery end date must follow the start date.");
    }
    return { ...e, end: e.kind === "date" ? null : e.end };
  }
  const start = supportedInstant(e.start, e.timeZone);
  if (e.kind === "window") {
    if (
      !e.end ||
      Temporal.Instant.compare(start, supportedInstant(e.end, e.timeZone)) >= 0
    )
      throw new Error("Delivery end time must follow the start time.");
  }
  return { ...e, end: e.kind === "window" ? e.end : null };
}
export function nextDay(date: string) {
  return Temporal.PlainDate.from(date).add({ days: 1 }).toString();
}
export type CalendarFields = {
  summary: string;
  description: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  transparency: "transparent";
  status: "confirmed" | "cancelled";
  location: string;
};
export function calendarFields(
  s: Shipment,
  appOrigin: string,
  timeZone: string,
): CalendarFields | null {
  if (s.dismissedAt || s.archivedAt) return null;
  let estimate = s.estimate;
  // Quick delivery confirmations leave deliveredAt unknown. Use the recorded
  // status date in that case, never updatedAt (which also changes on later edits).
  const deliveryTimestamp =
    s.status === "delivered" ? s.deliveredAt || s.statusAt : null;
  if (deliveryTimestamp) {
    const deliveryDate = dateInZone(deliveryTimestamp, timeZone);
    // Keep the displayed window start unless delivery predates that window.
    estimate = {
      kind: "date_range",
      start:
        estimate?.kind === "date_range" &&
        Temporal.PlainDate.compare(estimate.start, deliveryDate) < 0
          ? estimate.start
          : deliveryDate,
      end: deliveryDate,
      timeZone,
      label: null,
    };
  }
  if (!estimate) return null;
  estimate = normalizeEstimate(estimate)!;
  const itemNames = s.items
    .map((x) => x.name + (x.quantity > 1 ? ` × ${x.quantity}` : ""))
    .join(", ");
  const lines = [
    itemNames,
    `Status: ${STATUS_LABEL[s.status]}`,
    deliveryTimestamp && !s.deliveredAt
      ? "Actual delivery date unknown; calendar ends on the date delivery was recorded."
      : "",
    s.orderNumber ? `Order: ${s.orderNumber}` : "",
    s.carrier ? `Carrier: ${s.carrier}` : "",
    s.trackingNumber ? `Tracking: ${s.trackingNumber}` : "",
    s.trackingUrl || "",
    estimate.label || "",
    `View package: ${appOrigin}/?shipment=${s.id}`,
  ].filter(Boolean);
  let start: CalendarFields["start"], end: CalendarFields["end"];
  if (
    estimate.kind === "date" ||
    estimate.kind === "date_range" ||
    estimate.kind === "deadline"
  ) {
    const d =
      estimate.kind === "deadline"
        ? instant(estimate.start, estimate.timeZone)
            .toZonedDateTimeISO(estimate.timeZone)
            .toPlainDate()
            .toString()
        : estimate.start;
    start = { date: d };
    end = { date: nextDay(estimate.kind === "date_range" ? estimate.end! : d) };
    if (estimate.kind === "deadline")
      lines.push(
        `Delivery deadline: ${estimate.start} (${estimate.timeZone}). A deadline is not a delivery window.`,
      );
  } else {
    const i = instant(estimate.start, estimate.timeZone);
    start = { dateTime: i.toString(), timeZone: estimate.timeZone };
    end = {
      dateTime:
        estimate.kind === "window"
          ? instant(estimate.end!, estimate.timeZone).toString()
          : i.add({ seconds: 60 }).toString(),
      timeZone: estimate.timeZone,
    };
    if (estimate.kind === "point")
      lines.push(
        "Approximate arrival time. The one-minute calendar marker does not represent a delivery window.",
      );
  }
  return {
    summary: `${s.status === "delivered" ? "Delivered" : s.status === "cancelled" ? "Cancelled" : "Delivery"} · ${s.merchant}${itemNames ? " — " + itemNames : ""}`,
    description: lines.join("\n"),
    start,
    end,
    transparency: "transparent",
    status: s.status === "cancelled" ? "cancelled" : "confirmed",
    location: "Home",
  };
}
export function escapeIcs(s: string) {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}
function stamp(value: string) {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z/, "Z");
}
export function foldIcs(line: string) {
  let result = "",
    current = "",
    size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      result += current + "\r\n";
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  return result + current;
}
export function calendarFeed(
  shipments: Shipment[],
  appOrigin: string,
  timeZone: string,
) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PorchPong//Package Deliveries//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Package Deliveries",
  ];
  for (const s of shipments) {
    let e: CalendarFields | null;
    try {
      e = calendarFields(s, appOrigin, timeZone);
    } catch {
      // One stored estimate that cannot be exported must not fail the feed.
      continue;
    }
    if (!e) continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@doorstep`,
      `DTSTAMP:${stamp(s.updatedAt)}`,
      `LAST-MODIFIED:${stamp(s.updatedAt)}`,
      `SEQUENCE:${Math.floor(new Date(s.updatedAt).getTime() / 1000)}`,
      `SUMMARY:${escapeIcs(e.summary)}`,
      `DESCRIPTION:${escapeIcs(e.description)}`,
      `URL:${appOrigin}/?shipment=${s.id}`,
      "TRANSP:TRANSPARENT",
      `STATUS:${s.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    );
    if (e.start.date)
      lines.push(
        `DTSTART;VALUE=DATE:${e.start.date.replaceAll("-", "")}`,
        `DTEND;VALUE=DATE:${e.end.date!.replaceAll("-", "")}`,
      );
    else
      lines.push(
        `DTSTART:${stamp(e.start.dateTime!)}`,
        `DTEND:${stamp(e.end.dateTime!)}`,
      );
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldIcs).join("\r\n") + "\r\n";
}
