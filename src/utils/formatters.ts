import type { FormattedSlot } from "../api/types.js";

export function parseTimePreference(timePreference?: string): Date | null {
  if (!timePreference) {
    return null;
  }

  const normalized = timePreference.toLowerCase().trim();
  let hours: number | null = null;
  let minutes = 0;

  // Pattern 1: "7:30pm", "7:30 pm", "19:30"
  const colonMatch = normalized.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (colonMatch) {
    hours = parseInt(colonMatch[1], 10);
    minutes = parseInt(colonMatch[2], 10);
    const ampm = colonMatch[3]?.toLowerCase();
    if (ampm === "pm" && hours < 12) hours += 12;
    if (ampm === "am" && hours === 12) hours = 0;
  }

  // Pattern 2: "7pm", "7 pm", "7am"
  if (hours === null) {
    const simpleMatch = normalized.match(/^(\d{1,2})\s*(am|pm)$/i);
    if (simpleMatch) {
      hours = parseInt(simpleMatch[1], 10);
      const ampm = simpleMatch[2].toLowerCase();
      if (ampm === "pm" && hours < 12) hours += 12;
      if (ampm === "am" && hours === 12) hours = 0;
    }
  }

  // Pattern 3: "19" (24-hour)
  if (hours === null) {
    const hourMatch = normalized.match(/^(\d{1,2})$/);
    if (hourMatch) {
      hours = parseInt(hourMatch[1], 10);
    }
  }

  // Descriptive times
  if (hours === null) {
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
        hours = hour;
        break;
      }
    }
  }

  if (hours === null) {
    return null;
  }

  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  console.error(`Parsed time preference "${timePreference}" → ${hours}:${String(minutes).padStart(2, '0')}`);
  return date;
}

// Extract minutes from midnight from a time string like "2026-01-27 16:00:00"
function extractMinutesFromTimeString(timeStr: string): number {
  // Try to extract HH:MM from the string - look for time portion after space
  const timeMatch = timeStr.match(/\s(\d{2}):(\d{2})/);
  if (timeMatch) {
    const hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    return hours * 60 + minutes;
  }
  // Fallback: try matching HH:MM anywhere
  const fallbackMatch = timeStr.match(/(\d{2}):(\d{2})/);
  if (fallbackMatch) {
    const hours = parseInt(fallbackMatch[1], 10);
    const minutes = parseInt(fallbackMatch[2], 10);
    return hours * 60 + minutes;
  }
  return 0;
}

// Maximum minutes away from preferred time to include a slot (3 hours = 180 minutes)
const MAX_TIME_DIFFERENCE_MINUTES = 180;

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
    // No preference, return first slots sorted by time
    const sorted = [...slots].sort((a, b) => {
      const minutesA = extractMinutesFromTimeString(a.time);
      const minutesB = extractMinutesFromTimeString(b.time);
      return minutesA - minutesB;
    });
    return sorted.slice(0, maxSlots);
  }

  // Get preferred time as minutes from midnight for comparison
  const preferredMinutes = preferredTime.getHours() * 60 + preferredTime.getMinutes();

  // Calculate difference for each slot
  const slotsWithDiff = slots.map(slot => {
    const slotMinutes = extractMinutesFromTimeString(slot.time);
    const diff = Math.abs(slotMinutes - preferredMinutes);
    return { slot, slotMinutes, diff };
  });

  // Debug logging
  if (slotsWithDiff.length > 0) {
    console.error(`Time filter: preferred=${preferredMinutes} min (${Math.floor(preferredMinutes/60)}:${String(preferredMinutes%60).padStart(2,'0')})`);
    console.error(`First 3 slots: ${slotsWithDiff.slice(0,3).map(s => `${s.slot.time}→${s.slotMinutes}min (diff=${s.diff})`).join(', ')}`);
  }

  // First, try to get slots within the acceptable time window
  const nearbySlots = slotsWithDiff.filter(s => s.diff <= MAX_TIME_DIFFERENCE_MINUTES);
  console.error(`Slots within ${MAX_TIME_DIFFERENCE_MINUTES} min window: ${nearbySlots.length}`);

  // Sort by proximity to preferred time
  nearbySlots.sort((a, b) => {
    if (a.diff === b.diff) {
      return a.slotMinutes - b.slotMinutes;
    }
    return a.diff - b.diff;
  });

  // Take the closest slots
  const selectedSlots = nearbySlots.slice(0, maxSlots);

  // Re-sort chronologically for display
  selectedSlots.sort((a, b) => a.slotMinutes - b.slotMinutes);

  return selectedSlots.map(s => s.slot);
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
