import type { VenueWithSlots, FormattedSlot } from "../api/types.js";

const RESY_RED = "#FF462D";
const RESY_DARK = "#1A1A1A";
const RESY_GRAY = "#F5F5F5";

export function generateCarouselHtml(
  venues: VenueWithSlots[],
  searchInfo: { location: string; date: string; partySize: number }
): string {
  const styles = `
    <style>
      .resy-carousel-container {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
        max-width: 100%;
        overflow: hidden;
      }

      .resy-header {
        padding: 16px;
        text-align: center;
        border-bottom: 1px solid #eee;
      }

      .resy-header h2 {
        margin: 0 0 4px 0;
        font-size: 18px;
        color: ${RESY_DARK};
      }

      .resy-header p {
        margin: 0;
        font-size: 14px;
        color: #666;
      }

      .resy-carousel {
        display: flex;
        overflow-x: auto;
        scroll-snap-type: x mandatory;
        -webkit-overflow-scrolling: touch;
        padding: 16px;
        gap: 16px;
        scrollbar-width: none;
      }

      .resy-carousel::-webkit-scrollbar {
        display: none;
      }

      .resy-card {
        flex: 0 0 280px;
        scroll-snap-align: start;
        background: white;
        border-radius: 12px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        overflow: hidden;
        transition: transform 0.2s, box-shadow 0.2s;
      }

      .resy-card:hover {
        transform: translateY(-4px);
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
      }

      .resy-card-image {
        width: 100%;
        height: 160px;
        object-fit: cover;
        background-color: ${RESY_GRAY};
      }

      .resy-card-content {
        padding: 16px;
      }

      .resy-card-name {
        margin: 0 0 4px 0;
        font-size: 16px;
        font-weight: 600;
        color: ${RESY_DARK};
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .resy-card-details {
        margin: 0 0 12px 0;
        font-size: 13px;
        color: #666;
      }

      .resy-card-cuisine {
        font-size: 12px;
        color: #888;
        margin-bottom: 12px;
      }

      .resy-slots {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: space-between;
      }

      .resy-slot {
        display: inline-block;
        padding: 10px 8px;
        min-width: 60px;
        flex: 1 1 calc(50% - 4px);
        max-width: calc(50% - 4px);
        text-align: center;
        box-sizing: border-box;
        background-color: ${RESY_RED};
        color: white;
        text-decoration: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        transition: background-color 0.2s, transform 0.1s;
      }

      .resy-slot:hover {
        background-color: #e63e27;
        transform: scale(1.02);
      }

      .resy-no-slots {
        color: #999;
        font-size: 13px;
        font-style: italic;
      }

      .resy-footer {
        padding: 12px 16px;
        text-align: center;
        border-top: 1px solid #eee;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }

      .resy-footer span {
        font-size: 12px;
        color: #999;
      }

      .resy-logo {
        height: 16px;
        width: auto;
      }

      .resy-empty {
        padding: 40px 20px;
        text-align: center;
        color: #666;
      }

      .resy-empty h3 {
        margin: 0 0 8px 0;
        color: ${RESY_DARK};
      }
    </style>
  `;

  const formatDateDisplay = (date: string): string => {
    const d = new Date(date + "T00:00:00");
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  };

  if (venues.length === 0) {
    return `
      ${styles}
      <div class="resy-carousel-container">
        <div class="resy-header">
          <h2>Restaurant Search</h2>
          <p>${searchInfo.location} \u2022 ${formatDateDisplay(searchInfo.date)} \u2022 Party of ${searchInfo.partySize}</p>
        </div>
        <div class="resy-empty">
          <h3>No restaurants found</h3>
          <p>Try adjusting your search criteria or date</p>
        </div>
        <div class="resy-footer">
          <span>Powered by</span>
          <svg class="resy-logo" viewBox="0 0 60 20" fill="${RESY_RED}">
            <text x="0" y="16" font-family="Arial, sans-serif" font-weight="bold" font-size="16">resy</text>
          </svg>
        </div>
      </div>
    `;
  }

  const cards = venues
    .filter((item) => item?.venue) // Filter out items without venue data
    .map((item) => {
      // Safely access venue properties
      const venue = item.venue;
      const venueName = venue?.name ?? "Unknown Restaurant";
      const imageUrl = venue?.imageUrl;
      const neighborhood = venue?.neighborhood || venue?.city || "New York";
      const priceRange = venue?.priceRange || "$$";
      const cuisine = venue?.cuisine ?? [];
      const rating = venue?.rating;
      const ratingCount = venue?.ratingCount;

      const imageHtml = `<img class="resy-card-image" src="${imageUrl}" alt="${venueName}" loading="lazy">`;

      // Safely access slots
      const slots = item?.slots ?? [];
      const slotsHtml =
        slots.length > 0
          ? slots
              .map((slot) => {
                const displayTime = slot?.displayTime ?? "Time TBD";
                const bookingUrl = slot?.bookingUrl ?? "#";
                return `<a href="${bookingUrl}" class="resy-slot" target="_blank" rel="noopener">${displayTime}</a>`;
              })
              .join("")
          : `<span class="resy-no-slots">No available times</span>`;

      const cuisineText = cuisine.slice(0, 2).join(", ") || "Restaurant";
      const ratingHtml = rating && rating > 0
        ? `<span class="resy-rating">\u2B50 ${rating.toFixed(1)}${ratingCount ? ` (${ratingCount})` : ""}</span>`
        : "";

      return `
        <div class="resy-card">
          ${imageHtml}
          <div class="resy-card-content">
            <h3 class="resy-card-name">${venueName}</h3>
            <p class="resy-card-details">${neighborhood} \u2022 ${priceRange} ${ratingHtml}</p>
            <p class="resy-card-cuisine">${cuisineText}</p>
            <div class="resy-slots">
              ${slotsHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    ${styles}
    <div class="resy-carousel-container">
      <div class="resy-header">
        <h2>Available Restaurants</h2>
        <p>${searchInfo.location} \u2022 ${formatDateDisplay(searchInfo.date)} \u2022 Party of ${searchInfo.partySize}</p>
      </div>
      <div class="resy-carousel">
        ${cards}
      </div>
      <div class="resy-footer">
        <span>Powered by</span>
        <svg class="resy-logo" viewBox="0 0 60 20" fill="${RESY_RED}">
          <text x="0" y="16" font-family="Arial, sans-serif" font-weight="bold" font-size="16">resy</text>
        </svg>
      </div>
    </div>
  `;
}

export function generateSlotsHtml(
  slots: FormattedSlot[],
  venueInfo: { name?: string; date: string; partySize: number }
): string {
  const formatDateDisplay = (date: string): string => {
    const d = new Date(date + "T00:00:00");
    return d.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  };

  const styles = `
    <style>
      .resy-slots-container {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
        padding: 20px;
        max-width: 600px;
      }

      .resy-slots-header {
        margin-bottom: 16px;
      }

      .resy-slots-header h2 {
        margin: 0 0 4px 0;
        font-size: 20px;
        color: ${RESY_DARK};
      }

      .resy-slots-header p {
        margin: 0;
        font-size: 14px;
        color: #666;
      }

      .resy-slots-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }

      .resy-slot-btn {
        display: inline-block;
        padding: 12px 24px;
        background-color: ${RESY_RED};
        color: white;
        text-decoration: none;
        border-radius: 8px;
        font-size: 15px;
        font-weight: 500;
        transition: background-color 0.2s, transform 0.1s;
      }

      .resy-slot-btn:hover {
        background-color: #e63e27;
        transform: scale(1.02);
      }

      .resy-slot-type {
        display: block;
        font-size: 11px;
        opacity: 0.9;
        margin-top: 2px;
      }

      .resy-no-slots {
        padding: 20px;
        text-align: center;
        color: #666;
      }
    </style>
  `;

  const title = venueInfo.name || "Available Times";

  if (slots.length === 0) {
    return `
      ${styles}
      <div class="resy-slots-container">
        <div class="resy-slots-header">
          <h2>${title}</h2>
          <p>${formatDateDisplay(venueInfo.date)} \u2022 Party of ${venueInfo.partySize}</p>
        </div>
        <div class="resy-no-slots">
          <p>No available times for this date. Try another date or party size.</p>
        </div>
      </div>
    `;
  }

  const slotsHtml = slots
    .map(
      (slot) => `
        <a href="${slot.bookingUrl}" class="resy-slot-btn" target="_blank" rel="noopener">
          ${slot.displayTime}
          <span class="resy-slot-type">${slot.type}</span>
        </a>
      `
    )
    .join("");

  return `
    ${styles}
    <div class="resy-slots-container">
      <div class="resy-slots-header">
        <h2>${title}</h2>
        <p>${formatDateDisplay(venueInfo.date)} \u2022 Party of ${venueInfo.partySize}</p>
      </div>
      <div class="resy-slots-grid">
        ${slotsHtml}
      </div>
    </div>
  `;
}
