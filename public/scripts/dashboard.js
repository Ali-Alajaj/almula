/**
 * dashboard.js - Dashboard Page
 *
 * Loads all orders from localStorage and displays them in a table.
 * Calculates order status using the same logic as tracking.js.
 * "الاسم" replaces "العميل" as per user request.
 * Status options: "يتم التجهيز", "قيد التوصيل", "تم التوصيل"
 */

import { formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const ordersBody = document.getElementById('dashboard-orders-body');
const emptyState = document.getElementById('dashboard-empty');

// ---------------------------------------------------------------------------
// Get all orders from localStorage
// ---------------------------------------------------------------------------
function getOrdersFromLocal() {
  try {
    const raw = localStorage.getItem('almula_orders');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Calculate order status based on timestamps (same as tracking.js logic)
// ---------------------------------------------------------------------------
function calculateStatus(timestamps) {
  const orderTime = new Date(timestamps.ordered).getTime();
  const deliveryTime = new Date(timestamps.estimatedDelivery).getTime();
  const now = Date.now();
  const totalDurationMs = deliveryTime - orderTime;
  let progressPercent = 0;
  if (totalDurationMs > 0) {
    progressPercent = Math.min(100, Math.max(0, ((now - orderTime) / totalDurationMs) * 100));
  }

  if (progressPercent >= 100) {
    // White dot on the green badge (on-primary) so it stays visible
    return { text: 'تم التوصيل', color: 'bg-primary text-on-primary', dotColor: 'bg-on-primary' };
  } else if (progressPercent >= 33) {
    // Dark dot on the gold badge (on-surface) so it stays visible
    return { text: 'قيد التوصيل', color: 'bg-savings-gold text-on-surface', dotColor: 'bg-on-surface' };
  } else {
    return { text: 'يتم التجهيز', color: 'bg-surface-container-high text-on-surface', dotColor: 'bg-savings-gold' };
  }
}

// ---------------------------------------------------------------------------
// Format date for display
// ---------------------------------------------------------------------------
function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

// ---------------------------------------------------------------------------
// Render orders
// ---------------------------------------------------------------------------
function renderOrders(orders) {
  if (!orders || orders.length === 0) {
    ordersBody.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  ordersBody.innerHTML = orders.map(order => {
    const status = calculateStatus(order.timestamps);
    const customerName = order.customer?.name || '—';
    const customerPhone = order.customer?.phone || '—';

    return `
      <tr class="hover:bg-surface-container-lowest transition-colors group">
        <td class="py-4 px-4 md:px-6 font-body-md text-body-md text-on-surface">
          <span class="text-xs md:text-sm">${order.id}</span>
        </td>
        <td class="py-4 px-4 md:px-6 font-label-md text-label-md text-on-surface">${customerName}</td>
        <td class="py-4 px-4 md:px-6 font-body-sm text-body-sm text-on-surface-variant" dir="ltr">${customerPhone}</td>
        <td class="py-4 px-4 md:px-6 text-center">
          <span class="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full ${status.color} font-label-md text-[12px]">
            <span class="w-1.5 h-1.5 rounded-full ${status.dotColor}"></span>
            ${status.text}
          </span>
        </td>
        <td class="py-4 px-4 md:px-6">
          <a class="font-label-md text-label-md text-primary hover:text-primary-container transition-colors group-hover:underline" href="costumer-order.html?orderid=${order.id}">
            عرض التفاصيل
          </a>
        </td>
      </tr>
    `;
  }).join('');
}

// ---------------------------------------------------------------------------
// Initialize page
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge(getCartCount());
  const orders = getOrdersFromLocal();
  renderOrders(orders);
});
