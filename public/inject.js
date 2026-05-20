/**
 * Injected into every Jira page via Connect webResources.
 * Reads color config from the server and paints status lozenges.
 */
(function () {
  // Capture script URL immediately (document.currentScript is null in async callbacks)
  const BASE_URL = (function () {
    try { return new URL(document.currentScript.src).origin; } catch { return ''; }
  })();

  let colorMap = {}; // { 'IN PROGRESS': '#0052CC', ... }

  // CSS selectors that match status lozenges across Jira boards/lists/issue views
  const SELECTOR = [
    '[class*="lozenge"]',
    '[class*="Lozenge"]',
    '[data-testid*="status"] > span',
    '[class*="status-badge"]',
    '[class*="statusView"]'
  ].join(', ');

  function paint(el) {
    const text = el.textContent?.trim();
    if (!text) return;
    const color = colorMap[text.toUpperCase()];
    if (color) {
      el.style.setProperty('background-color', color, 'important');
      el.style.setProperty('color', '#ffffff', 'important');
      el.dataset.scColor = color;
    } else if (el.dataset.scColor) {
      // Status removed from config — restore original
      el.style.removeProperty('background-color');
      el.style.removeProperty('color');
      delete el.dataset.scColor;
    }
  }

  function paintAll() {
    if (!Object.keys(colorMap).length) return;
    document.querySelectorAll(SELECTOR).forEach(paint);
  }

  function loadColors() {
    if (!BASE_URL || typeof AP === 'undefined') return;

    AP.request(BASE_URL + '/api/colors', {
      type: 'GET',
      success(responseText) {
        try {
          const { colors = {} } = JSON.parse(responseText);
          colorMap = Object.fromEntries(
            Object.entries(colors).map(([k, v]) => [k.toUpperCase(), v])
          );
          paintAll();
        } catch {}
      }
    });
  }

  function init() {
    loadColors();

    // Re-paint when Jira renders new content (it's a SPA)
    new MutationObserver(function () {
      clearTimeout(window._scTimer);
      window._scTimer = setTimeout(paintAll, 120);
    }).observe(document.body, { childList: true, subtree: true });
  }

  // AP object may not be ready at script evaluation time
  if (typeof AP !== 'undefined') {
    init();
  } else {
    window.addEventListener('load', function () {
      if (typeof AP !== 'undefined') init();
    });
  }
})();
