import {
  googleCalendarUrl,
  googleDateStamp,
} from "../../src/services/GoogleCalendar";

describe("googleDateStamp", () => {
  it("formats a UTC stamp with no separators", () => {
    expect(googleDateStamp(new Date("2026-12-01T17:00:00Z"))).toBe("20261201T170000Z");
    expect(googleDateStamp(new Date("2026-01-05T09:05:03Z"))).toBe("20260105T090503Z");
  });
});

describe("googleCalendarUrl", () => {
  const start = new Date("2026-12-01T17:00:00Z");
  const end = new Date("2026-12-01T18:00:00Z");

  it("builds a template URL with the title and date range", () => {
    const url = googleCalendarUrl({ title: "Submit lab report", start, end });
    expect(url.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    const params = new URLSearchParams(url.split("?")[1]);
    expect(params.get("action")).toBe("TEMPLATE");
    expect(params.get("text")).toBe("Submit lab report");
    expect(params.get("dates")).toBe("20261201T170000Z/20261201T180000Z");
  });

  it("includes details and location only when given", () => {
    const bare = new URLSearchParams(googleCalendarUrl({ title: "X", start, end }).split("?")[1]);
    expect(bare.get("details")).toBeNull();
    expect(bare.get("location")).toBeNull();

    const full = new URLSearchParams(
      googleCalendarUrl({
        title: "X",
        start,
        end,
        details: "Created from a Tasqi task.",
        location: "WCH 132",
      }).split("?")[1],
    );
    expect(full.get("details")).toBe("Created from a Tasqi task.");
    expect(full.get("location")).toBe("WCH 132");
  });

  it("encodes titles with spaces and symbols", () => {
    const url = googleCalendarUrl({ title: "Math & CS review!", start, end });
    expect(url).not.toContain("Math & CS");
    const params = new URLSearchParams(url.split("?")[1]);
    expect(params.get("text")).toBe("Math & CS review!");
  });
});
