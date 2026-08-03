/**
 * shared.js - Shared functionality for all pages
 * 
 * Provides shared UI functionality: header, cart badge, navigation drawers.
 * Imported as a module on every page.
 */

import { initCart, updateCartBadge, getCartCount } from '../data/cart.js';

// ---------------------------------------------------------------------------
// Initialize shared components when DOM is ready
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  initCart();
  initDrawers();
  initMobileFilter();
});

// ---------------------------------------------------------------------------
// Drawer (side panel) open/close functionality
// ---------------------------------------------------------------------------
function initDrawers() {
  // Make drawer functions available globally for onclick handlers
  window.openDrawer = function (drawerId) {
    const drawer = document.getElementById(drawerId);
    if (!drawer) return;
    const overlay = drawer.querySelector('.drawer-overlay');
    const panel = drawer.querySelector('.drawer-panel');
    if (!overlay || !panel) return;

    drawer.classList.remove('hidden');
    requestAnimationFrame(() => {
      overlay.classList.remove('opacity-0');
      panel.classList.remove('-translate-x-full');
    });
    document.body.style.overflow = 'hidden';
  };

  window.closeDrawer = function (drawerId) {
    const drawer = document.getElementById(drawerId);
    if (!drawer) return;
    const overlay = drawer.querySelector('.drawer-overlay');
    const panel = drawer.querySelector('.drawer-panel');
    if (!overlay || !panel) return;

    overlay.classList.add('opacity-0');
    panel.classList.add('-translate-x-full');
    setTimeout(() => {
      drawer.classList.add('hidden');
    }, 300);
    document.body.style.overflow = '';
  };

  window.switchDrawer = function (closeId, openId) {
    closeDrawer(closeId);
    setTimeout(() => { openDrawer(openId); }, 300);
  };
}

// ---------------------------------------------------------------------------
// Mobile filter drawer toggle
// ---------------------------------------------------------------------------
function initMobileFilter() {
  const filterBtn = document.getElementById('mobile-filter-btn');
  const filterDrawer = document.getElementById('filter-drawer');
  const filterOverlay = document.getElementById('filter-overlay');

  if (filterBtn && filterDrawer) {
    filterBtn.addEventListener('click', () => {
      filterDrawer.classList.remove('-translate-x-full');
      if (filterOverlay) {
        filterOverlay.classList.remove('hidden', 'opacity-0');
      }
      document.body.style.overflow = 'hidden';
    });

    const closeFilterBtn = document.getElementById('close-filter-btn');
    if (closeFilterBtn) {
      closeFilterBtn.addEventListener('click', closeMobileFilter);
    }

    if (filterOverlay) {
      filterOverlay.addEventListener('click', closeMobileFilter);
    }
  }

  function closeMobileFilter() {
    if (filterDrawer) {
      filterDrawer.classList.add('-translate-x-full');
    }
    if (filterOverlay) {
      filterOverlay.classList.add('opacity-0');
      setTimeout(() => {
        filterOverlay.classList.add('hidden');
      }, 300);
    }
    document.body.style.overflow = '';
  }
}

// ---------------------------------------------------------------------------
// Geolocation permission check (used by checkout.js and chatbot.js)
// ---------------------------------------------------------------------------

/**
 * Check the browser's geolocation permission state.
 * Returns a promise with 'granted', 'denied', 'prompt', or 'unavailable'.
 */
window.checkGeolocationState = async function () {
  if (!navigator.geolocation) return 'unavailable';
  try {
    const perm = await navigator.permissions.query({ name: 'geolocation' });
    return perm.state;
  } catch {
    // Some browsers don't support the permissions API for geolocation
    return 'prompt';
  }
};

/**
 * Request geolocation permission (shows the browser prompt).
 * Returns a promise that resolves to 'granted' or 'denied'.
 */
window.requestGeolocation = function () {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve('unavailable');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => resolve('granted'),
      () => resolve('denied')
    );
  });
};
