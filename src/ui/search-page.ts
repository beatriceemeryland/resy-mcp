// HTML template for the search results UI page
// This page fetches data from /api/search?sid=... and renders the carousel

export function generateSearchPage(searchId: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Restaurant Availability - Resy</title>
  <style>
    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 0;
      background: #f5f5f5;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      min-height: 100vh;
    }

    .loading {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      color: #666;
    }

    .loading-spinner {
      width: 40px;
      height: 40px;
      border: 3px solid #eee;
      border-top-color: #FF462D;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin-bottom: 16px;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .error {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      color: #666;
      padding: 20px;
      text-align: center;
    }

    .error h2 {
      color: #1A1A1A;
      margin-bottom: 8px;
    }

    .resy-carousel-container {
      max-width: 100%;
      min-height: 100vh;
      background: white;
    }

    .resy-header {
      padding: 20px 16px;
      text-align: center;
      border-bottom: 1px solid #eee;
      background: white;
      position: sticky;
      top: 0;
      z-index: 10;
    }

    .resy-header h1 {
      margin: 0 0 4px 0;
      font-size: 22px;
      color: #1A1A1A;
      font-weight: 600;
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
      padding: 20px 16px;
      gap: 16px;
      scrollbar-width: none;
    }

    .resy-carousel::-webkit-scrollbar {
      display: none;
    }

    .resy-card {
      flex: 0 0 300px;
      scroll-snap-align: start;
      background: white;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
      overflow: hidden;
      transition: transform 0.2s, box-shadow 0.2s;
    }

    .resy-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
    }

    .resy-card-image {
      width: 100%;
      height: 180px;
      object-fit: cover;
      background-color: #f5f5f5;
    }

    .resy-card-content {
      padding: 16px;
    }

    .resy-card-name {
      margin: 0 0 6px 0;
      font-size: 18px;
      font-weight: 600;
      color: #1A1A1A;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .resy-card-details {
      margin: 0 0 8px 0;
      font-size: 14px;
      color: #666;
    }

    .resy-rating {
      color: #1A1A1A;
      font-weight: 500;
    }

    .resy-card-cuisine {
      font-size: 13px;
      color: #888;
      margin: 0 0 14px 0;
    }

    .resy-slots {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .resy-slot {
      display: inline-block;
      padding: 12px 10px;
      min-width: 70px;
      flex: 1 1 calc(50% - 4px);
      max-width: calc(50% - 4px);
      text-align: center;
      box-sizing: border-box;
      background-color: #FF462D;
      color: white;
      text-decoration: none;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 500;
      transition: background-color 0.2s, transform 0.1s;
      cursor: pointer;
      border: none;
    }

    .resy-slot:hover {
      background-color: #e63e27;
      transform: scale(1.03);
    }

    .resy-slot:active {
      transform: scale(0.98);
    }

    .resy-no-slots {
      color: #999;
      font-size: 14px;
      font-style: italic;
      padding: 8px 0;
    }

    .resy-footer {
      padding: 16px;
      text-align: center;
      border-top: 1px solid #eee;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: white;
    }

    .resy-footer span {
      font-size: 13px;
      color: #999;
    }

    .resy-logo {
      height: 18px;
      width: auto;
    }

    .resy-logo-link {
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      transition: opacity 0.2s;
    }

    .resy-logo-link:hover {
      opacity: 0.8;
    }

    /* Mobile responsive */
    @media (max-width: 640px) {
      .resy-card {
        flex: 0 0 85vw;
      }

      .resy-carousel {
        padding: 16px 12px;
      }
    }
  </style>
</head>
<body>
  <div id="app">
    <div class="loading">
      <div class="loading-spinner"></div>
      <p>Loading restaurants...</p>
    </div>
  </div>

  <script>
    const SEARCH_ID = "${searchId}";

    async function loadResults() {
      const app = document.getElementById('app');

      try {
        const response = await fetch('/api/search?sid=' + SEARCH_ID);

        if (!response.ok) {
          if (response.status === 404) {
            app.innerHTML = renderError('Search Expired', 'This search has expired. Please start a new search.');
          } else {
            app.innerHTML = renderError('Error', 'Failed to load results. Please try again.');
          }
          return;
        }

        const data = await response.json();
        app.innerHTML = renderCarousel(data);

      } catch (error) {
        console.error('Failed to load results:', error);
        app.innerHTML = renderError('Connection Error', 'Could not connect to the server. Please check your connection.');
      }
    }

    function renderError(title, message) {
      return \`
        <div class="error">
          <h2>\${title}</h2>
          <p>\${message}</p>
        </div>
      \`;
    }

    function formatDate(dateStr) {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    }

    function renderCarousel(data) {
      const { venues, searchLocation, date, partySize } = data;

      if (!venues || venues.length === 0) {
        return \`
          <div class="resy-carousel-container">
            <div class="resy-header">
              <h1>No Restaurants Found</h1>
              <p>\${searchLocation} \\u2022 \${formatDate(date)} \\u2022 Party of \${partySize}</p>
            </div>
            <div class="error">
              <p>No restaurants with availability match your criteria. Try adjusting your search.</p>
            </div>
            \${renderFooter()}
          </div>
        \`;
      }

      const cards = venues.map(item => renderCard(item)).join('');

      return \`
        <div class="resy-carousel-container">
          <div class="resy-header">
            <h1>Available Restaurants</h1>
            <p>\${searchLocation} \\u2022 \${formatDate(date)} \\u2022 Party of \${partySize}</p>
          </div>
          <div class="resy-carousel">
            \${cards}
          </div>
          \${renderFooter()}
        </div>
      \`;
    }

    function renderCard(item) {
      const venue = item.venue;
      const slots = item.slots || [];

      const name = venue.name || 'Unknown Restaurant';
      const imageUrl = venue.imageUrl || '';
      const neighborhood = venue.neighborhood || venue.city || '';
      const priceRange = venue.priceRange || '$$';
      const cuisine = (venue.cuisine || []).slice(0, 2).join(', ') || 'Restaurant';
      const rating = venue.rating;
      const ratingCount = venue.ratingCount;

      const ratingHtml = rating && rating > 0
        ? \`<span class="resy-rating">\\u2B50 \${rating.toFixed(1)}\${ratingCount ? ' (' + ratingCount + ')' : ''}</span>\`
        : '';

      const slotsHtml = slots.length > 0
        ? slots.map(slot => \`
            <a href="\${slot.bookingUrl}" class="resy-slot" target="_blank" rel="noopener">
              \${slot.displayTime}
            </a>
          \`).join('')
        : '<span class="resy-no-slots">No available times</span>';

      return \`
        <div class="resy-card">
          <img class="resy-card-image" src="\${imageUrl}" alt="\${name}" loading="lazy" onerror="this.style.display='none'">
          <div class="resy-card-content">
            <h3 class="resy-card-name">\${name}</h3>
            <p class="resy-card-details">\${neighborhood} \\u2022 \${priceRange} \${ratingHtml}</p>
            <p class="resy-card-cuisine">\${cuisine}</p>
            <div class="resy-slots">
              \${slotsHtml}
            </div>
          </div>
        </div>
      \`;
    }

    function renderFooter() {
      return \`
        <div class="resy-footer">
          <span>Powered by</span>
          <a href="https://resy.com" target="_blank" rel="noopener" class="resy-logo-link">
            <svg class="resy-logo" viewBox="0 0 60 20" fill="#FF462D">
              <text x="0" y="16" font-family="Arial, sans-serif" font-weight="bold" font-size="16">Resy</text>
            </svg>
          </a>
        </div>
      \`;
    }

    // Load results on page load
    loadResults();
  </script>
</body>
</html>`;
}
