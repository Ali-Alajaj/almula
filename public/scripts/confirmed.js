/**
 * confirmed.js - Order Confirmation Page
 *
 * Shows the real order summary after successful checkout.
 * Retrieves order data from localStorage (no server fetch needed).
 * Displays items, totals in SAR, and removes shipping/delivery info.
 */

import { formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const orderIdDisplay = document.getElementById('order-id-display');
const orderItemsContainer = document.getElementById('order-items');
const totalsContainer = document.getElementById('totals-container');
const grandTotalDisplay = document.getElementById('grand-total-display');
const viewOrdersBtn = document.getElementById('view-orders-btn');
const continueShoppingBtn = document.getElementById('continue-shopping-btn');

// ---------------------------------------------------------------------------
// Get order ID from URL
// ---------------------------------------------------------------------------
function getOrderIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('orderId');
}

// ---------------------------------------------------------------------------
// Get order from localStorage
// ---------------------------------------------------------------------------
function getOrderFromLocal(orderId) {
  // First check almula_orders array
  const ordersRaw = localStorage.getItem('almula_orders');
  if (ordersRaw) {
    try {
      const orders = JSON.parse(ordersRaw);
      const found = orders.find(o => o.id === orderId);
      if (found) return found;
    } catch { /* ignore */ }
  }

  // Fallback: check last order
  const lastOrderRaw = localStorage.getItem('almula_last_order');
  if (lastOrderRaw) {
    try {
      const lastOrder = JSON.parse(lastOrderRaw);
      if (lastOrder.id === orderId) return lastOrder;
    } catch { /* ignore */ }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Render the order confirmation
// ---------------------------------------------------------------------------
function renderOrder(order) {
  if (!order) {
    document.querySelector('main').innerHTML = `
      <div class="text-center py-20">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">error_outline</span>
        <h2 class="text-2xl font-bold text-on-surface mb-2">الطلب غير موجود</h2>
        <p class="text-text-muted mb-6">لم يتم العثور على الطلب. قد يكون قد انتهت صلاحيته.</p>
        <a href="browse.html" class="bg-primary text-on-primary px-8 py-3 rounded-lg font-bold hover:bg-primary-container transition-colors">تسوق الآن</a>
      </div>`;
    return;
  }

  // Display order ID
  orderIdDisplay.textContent = order.id;

  // Display items
  orderItemsContainer.innerHTML = order.items.map(item => `
    <div class="flex flex-col md:flex-row md:items-center gap-6 py-6 border-b border-outline-variant/30">
      <div class="w-32 h-32 rounded-xl bg-surface-container-lowest flex-shrink-0 overflow-hidden border border-outline-variant/20 shadow-sm">
        <img
          class="w-full h-full object-cover"
          src="${item.image}"
          alt="${item.name}"
          loading="lazy"
          onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27200%27 height=%27200%27%3E%3Crect fill=%27%23e0e3e6%27 width=%27200%27 height=%27200%27/%3E%3Ctext fill=%27%235A5E62%27 font-size=%2714%27 font-family=%27sans-serif%27 x=%2750%25%27 y=%2750%25%27 text-anchor=%27middle%27 dy=%27.3em%27%3E${item.name.substring(0, 3)}%3C/text%3E%3C/svg%3E'"
        />
      </div>
      <div class="flex-grow">
        <h3 class="font-headline-md text-headline-md text-text-main mb-2">${item.name}</h3>
        <p class="font-body-md text-body-md text-text-muted mb-1">الكمية: ${item.quantity}</p>
        ${item.unit ? `<p class="font-body-sm text-body-sm text-text-muted">${item.unit}</p>` : ''}
      </div>
      <div class="font-price-lg text-price-lg text-text-main md:text-right mt-4 md:mt-0">
        ${formatPrice(item.total)}
      </div>
    </div>
  `).join('');

  // Display totals (without shipping/delivery - removed as requested)
  const { subtotal, tax, total } = order.summary;
  totalsContainer.innerHTML = `
    <div class="flex justify-between items-center">
      <span>المجموع الفرعي</span>
      <span class="text-text-main">${formatPrice(subtotal)}</span>
    </div>
    <div class="flex justify-between items-center">
      <span>الضرائب المقدرة (${order.summary.taxPercent}%)</span>
      <span class="text-text-main">${formatPrice(tax)}</span>
    </div>
  `;

  // Grand total
  grandTotalDisplay.innerHTML = `
    <div class="flex flex-col">
      <span class="font-body-sm text-body-sm text-text-muted mb-1">الإجمالي الكلي</span>
      <span class="font-display-lg text-display-lg text-text-main leading-none">${formatPrice(total)}</span>
    </div>
  `;

  // Customer info display
  const customerInfo = document.getElementById('customer-info');
  if (customerInfo && order.customer) {
    customerInfo.innerHTML = `
      <div class="bg-surface-container-low rounded-xl p-4 mb-6">
        <h3 class="font-headline-md text-headline-md text-text-main mb-3">معلومات التوصيل</h3>
        <div class="space-y-2 text-body-md text-text-muted">
          <p><span class="font-semibold text-text-main">الاسم:</span> ${order.customer.name}</p>
          <p><span class="font-semibold text-text-main">رقم الهاتف:</span> ${order.customer.phone}</p>
          <p><span class="font-semibold text-text-main">الموقع:</span> ${order.customer.description}</p>
          ${order.distanceMeters ? `<p><span class="font-semibold text-text-main">المسافة من المتجر:</span> ${order.distanceMeters < 1000 ? `${order.distanceMeters} متر` : `${(order.distanceMeters / 1000).toFixed(2)} كم`}</p>` : ''}
        </div>
      </div>
    `;
  }
}

// ---------------------------------------------------------------------------
// Initialize page
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge(getCartCount());

  const orderId = getOrderIdFromUrl();
  const order = orderId ? getOrderFromLocal(orderId) : null;

  renderOrder(order);

  // Button handlers
  viewOrdersBtn?.addEventListener('click', () => {
    window.location.href = 'orders.html';
  });

  continueShoppingBtn?.addEventListener('click', () => {
    window.location.href = 'browse.html';
  });
});
