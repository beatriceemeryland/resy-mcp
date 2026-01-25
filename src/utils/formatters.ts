import type { FormattedSlot } from "../api/types.js";

export function parseTimePreference(timePreference?: string): Date | null {
  if (!timePreference) {
    return null;
  }

  // Handle various time formats
  const normalized = timePreference.toLowerCase().trim();

  // Try parsing "7pm", "7:30pm", "19:00", etc.
  const timePatterns = [
    /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i, // 7:30pm, 19:00
    /^(\d{1,2})\s*(am|pm)$/i, // 7pm
    /^(\d{1,2})$/i, // 19 (24-hour)
  ];

  for (const pattern of timePatterns) {
    const match = normalized.match(pattern);
    if (match) {
      let hours = parseInt(match[1], 10);
      const minutes = match[2] ? parseInt(match[2], 10) : 0;
      const ampm = match[3]?.toLowerCase();

      if (ampm === "pm" && hours < 12) {
        hours += 12;
      } else if (ampm === "am" && hours === 12) {
        hours = 0;
      }

      const date = new Date();
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }

  // Handle descriptive times
  const descriptiveMap: Record<string, number> = {
    lunch: 12,
    noon: 12,
    afternoon: 14,
    "early dinner": 17,
    dinner: 19,
    "late dinner": 21,
    evening: 19,
  };

  for (const [key, hour] of Object.entries(descriptiveMap)) {
    if (normalized.includes(key)) {
      const date = new Date();
      date.setHours(hour, 0, 0, 0);
      return date;
    }
  }

  return null;
}

// Extract minutes from midnight from a time string like "2026-01-27 16:00:00"
function extractMinutesFromTimeString(timeStr: string): number {
  // Try to extract HH:MM from the string
  const timeMatch = timeStr.match(/(\d{2}):(\d{2})(?::\d{2})?$/);
  if (timeMatch) {
    const hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    return hours * 60 + minutes;
  }
  // Fallback: try Date parsing
  const d = new Date(timeStr);
  if (!isNaN(d.getTime())) {
    return d.getHours() * 60 + d.getMinutes();
  }
  return 0;
}

export function filterSlotsByTimePreference(
  slots: FormattedSlot[],
  timePreference?: string,
  maxSlots: number = 4
): FormattedSlot[] {
  if (slots.length === 0) {
    return [];
  }

  const preferredTime = parseTimePreference(timePreference);

  if (!preferredTime) {
    // No preference, return first slots
    return slots.slice(0, maxSlots);
  }

  // Get preferred time as minutes from midnight for comparison
  const preferredMinutes = preferredTime.getHours() * 60 + preferredTime.getMinutes();

  // Sort by proximity to preferred time (comparing time of day only)
  const sortedSlots = [...slots].sort((a, b) => {
    const minutesA = extractMinutesFromTimeString(a.time);
    const minutesB = extractMinutesFromTimeString(b.time);
    const diffA = Math.abs(minutesA - preferredMinutes);
    const diffB = Math.abs(minutesB - preferredMinutes);

    // If same difference (tie), sort by time ascending
    if (diffA === diffB) {
      return minutesA - minutesB;
    }
    return diffA - diffB;
  });

  // Get the closest slots and re-sort chronologically for display
  const closestSlots = sortedSlots.slice(0, maxSlots);
  closestSlots.sort((a, b) => {
    const minutesA = extractMinutesFromTimeString(a.time);
    const minutesB = extractMinutesFromTimeString(b.time);
    return minutesA - minutesB;
  });

  return closestSlots;
}

export function formatDate(date: string): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function validateDate(date: string): boolean {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) {
    return false;
  }

  const d = new Date(date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return !isNaN(d.getTime()) && d >= today;
}
