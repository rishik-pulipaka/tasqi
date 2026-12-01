import { Linking } from "react-native"

// Google Calendar integration.
//
// The device calendar path (utils/calendar, via expo-calendar) writes to
// whatever calendar the phone treats as default, which on iOS is the Apple
// Calendar store. That is why Apple Calendar "did not work" for users whose
// events live in Google Calendar. This service targets Google directly.
//
// It uses Google Calendar's official "create event" template link: opening
// the URL lands on a pre-filled Google Calendar event form, in the app if
// installed, otherwise the browser, and the user saves it into their own
// Google account. No API key, OAuth client, or backend is needed, which
// keeps it working in Expo Go.

export type GoogleCalendarEventInput = {
  title: string
  start: Date
  end: Date
  details?: string
  location?: string
}

// Formats a Date as the UTC stamp Google expects: 20261201T170000Z.
export function googleDateStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "")
}

// Builds the pre-filled Google Calendar "create event" URL.
export function googleCalendarUrl(input: GoogleCalendarEventInput): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${googleDateStamp(input.start)}/${googleDateStamp(input.end)}`,
  })
  if (input.details) params.set("details", input.details)
  if (input.location) params.set("location", input.location)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

// Opens the pre-filled Google Calendar form for this event.
// Resolves true if the link opened; never throws.
export async function openGoogleCalendarEvent(
  input: GoogleCalendarEventInput,
): Promise<boolean> {
  try {
    await Linking.openURL(googleCalendarUrl(input))
    return true
  } catch {
    return false
  }
}
