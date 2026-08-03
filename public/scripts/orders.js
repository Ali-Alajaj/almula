/**
 * orders.js - My Orders Page
 *
 * Reads orders from localStorage (no server fetch needed).
 * Each order card groups all items delivered at the same time,
 * with a single tracking button per order.
 * Prices displayed in SAR instead of KWD.
 */

import { addToCart, formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const ordersContainer = document.getElementById('orders-container');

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
// Get a specific order from localStorage by ID
// ---------------------------------------------------------------------------
function getOrderFromLocal(orderId) {
  const orders = getOrdersFromLocal();
  return orders.find(o => o.id === orderId) || null;
}

// ---------------------------------------------------------------------------
// Show empty state when there are no orders
// ---------------------------------------------------------------------------
function showEmptyState() {
  ordersContainer.innerHTML = `
    <div class="text-center py-20 bg-surface-white rounded-lg border border-outline-variant shadow-sm">
      <span class="material-symbols-outlined text-6xl text-text-muted mb-4">receipt_long</span>
      <h2 class="text-2xl font-bold text-on-surface mb-2">لا توجد طلبات بعد</h2>
      <p class="text-text-muted mb-6">قم بتسوق منتجاتك المفضلة الآن!</p>
      <a href="browse.html" class="bg-primary text-on-primary px-8 py-3 rounded-lg font-bold hover:bg-primary-container transition-colors inline-block">تسوق الآن</a>
    </div>`;
}

// ---------------------------------------------------------------------------
// Render orders
// ---------------------------------------------------------------------------
function renderOrders(orders) {
  if (!orders || orders.length === 0) {
    showEmptyState();
    return;
  }

  ordersContainer.innerHTML = orders.map(order => {
    const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);

    return `
      <div class="bg-surface-white rounded-lg border border-outline-variant shadow-sm overflow-hidden transition-shadow hover:shadow-md order-card" data-order-id="${order.id}">
        <!-- Order Header -->
        <div class="bg-surface-container-low px-3 py-2 border-b border-outline-variant flex flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div>
            <span class="block text-text-muted font-label-md text-[11px] mb-0.5">رقم الطلب #</span>
            <span class="font-body-sm text-body-sm text-on-surface font-semibold">${order.id.substring(0, 10)}</span>
          </div>
          <div>
            <span class="block text-text-muted font-label-md text-[11px] mb-0.5">تاريخ الطلب</span>
            <span class="font-body-sm text-body-sm text-on-surface">${formatDate(order.timestamps.ordered)}</span>
          </div>
          <div>
            <span class="block text-text-muted font-label-md text-[11px] mb-0.5">الإجمالي</span>
            <span class="font-body-sm text-body-sm text-on-surface font-semibold">${formatPrice(order.summary.total)}</span>
          </div>
        </div>

        <!-- Order Items -->
        <div class="p-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            ${order.items.map(item => `
              <div class="flex items-center gap-4 bg-surface-container-lowest rounded-lg p-3 border border-outline-variant/20">
                <div class="w-16 h-16 flex-shrink-0 bg-surface-container rounded-lg overflow-hidden border border-outline-variant">
                  <img
                    class="w-full h-full object-cover"
                    src="${item.image}"
                    alt="${item.name}"
                    loading="lazy"
                    onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27100%27 height=%27100%27%3E%3Crect fill=%27%23e0e3e6%27 width=%27100%27 height=%27100%27/%3E%3Ctext fill=%27%235A5E62%27 font-size=%2712%27 font-family=%27sans-serif%27 x=%2750%25%27 y=%2750%25%27 text-anchor=%27middle%27 dy=%27.3em%27%3E${item.name.substring(0, 3)}%3C/text%3E%3C/svg%3E'"
                  />
                </div>
                <div class="flex-grow min-w-0">
                  <h4 class="font-body-md text-body-md text-on-surface font-semibold truncate">${item.name}</h4>
                  <p class="font-body-sm text-body-sm text-text-muted">الكمية: ${item.quantity} × ${formatPrice(item.price)}</p>
                </div>
                <div class="font-price-sm text-price-sm text-on-surface flex-shrink-0">
                  ${formatPrice(item.total)}
                </div>
              </div>
            `).join('')}
          </div>

          <!-- Order Actions -->
          <div class="flex flex-col sm:flex-row gap-3 justify-end border-t border-outline-variant/30 pt-4">
            <button class="track-order-btn px-6 py-3 rounded-xl border border-primary text-primary font-label-md text-label-md hover:bg-primary-fixed/10 transition-colors duration-200 flex items-center justify-center gap-2" data-order-id="${order.id}">
              <span class="material-symbols-outlined text-sm">local_shipping</span>
              تتبع الشحنة
            </button>
            <button class="reorder-btn px-6 py-3 rounded-xl bg-primary text-on-primary font-label-md text-label-md shadow-sm hover:bg-primary-container transition-all duration-200 flex items-center justify-center gap-2" data-order-id="${order.id}">
              <span class="material-symbols-outlined text-sm">replay</span>
              إعادة الطلب
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Attach event listeners
  document.querySelectorAll('.track-order-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.dataset.orderId;
      window.location.href = `tracking.html?orderId=${orderId}`;
    });
  });

  document.querySelectorAll('.reorder-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.dataset.orderId;
      reorderItems(orderId);
    });
  });
}

// ---------------------------------------------------------------------------
// Reorder items - get items from localStorage and add them to cart
// ---------------------------------------------------------------------------
function reorderItems(orderId) {
  const order = getOrderFromLocal(orderId);
  if (!order) {
    alert('الطلب غير موجود');
    return;
  }

  // Add each item to cart
  order.items.forEach(item => {
    for (let i = 0; i < item.quantity; i++) {
      addToCart({
        id: item.id,
        name: item.name,
        price: item.price,
        unit: item.unit,
        image: item.image
      });
    }
  });

  updateCartBadge(getCartCount());
  alert('تم إضافة المنتجات إلى سلة التسوق!');
  window.location.href = 'checkout.html';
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
// Initialize page
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  const orders = getOrdersFromLocal();
  renderOrders(orders);
  updateCartBadge(getCartCount());
});
