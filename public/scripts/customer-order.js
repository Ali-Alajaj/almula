/**
 * customer-order.js - Customer Order Detail Page
 *
 * Loads order data from localStorage using the orderid URL parameter.
 * Renders order details without delivery option/price, without the
 * "تحديث الحالة" button, and without extra quantity labels above prices.
 */

import { formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const contentContainer = document.getElementById('order-detail-content');

// ---------------------------------------------------------------------------
// Get order ID from URL (case-insensitive: orderid or orderId)
// ---------------------------------------------------------------------------
function getOrderIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  // Try lowercase first (as used in dashboard links), then uppercase
  return params.get('orderid') || params.get('orderId');
}

// ---------------------------------------------------------------------------
// Get order from localStorage
// ---------------------------------------------------------------------------
function getOrderFromLocal(orderId) {
  const ordersRaw = localStorage.getItem('almula_orders');
  if (!ordersRaw) return null;
  try {
    const orders = JSON.parse(ordersRaw);
    return orders.find(o => o.id === orderId) || null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Calculate order status (same logic as tracking.js)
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
    return { text: 'تم التوصيل', icon: 'check_circle', color: 'bg-primary/20 text-primary' };
  } else if (progressPercent >= 33) {
    return { text: 'قيد التوصيل', icon: 'local_shipping', color: 'bg-savings-gold/20 text-on-surface-variant' };
  } else {
    return { text: 'يتم التجهيز', icon: 'inventory_2', color: 'bg-surface-container-high text-on-surface-variant' };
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
// Render order details
// ---------------------------------------------------------------------------
function renderOrder(order) {
  if (!order) {
    contentContainer.innerHTML = `
      <div class="text-center py-20">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">error_outline</span>
        <h2 class="text-2xl font-bold text-on-surface mb-2">الطلب غير موجود</h2>
        <p class="text-text-muted mb-6">لم يتم العثور على الطلب.</p>
        <a href="dashboard.html" class="bg-primary text-on-primary px-8 py-3 rounded-lg font-bold hover:bg-primary-container transition-colors inline-block">العودة إلى لوحة التحكم</a>
      </div>`;
    return;
  }

  const status = calculateStatus(order.timestamps);

  contentContainer.innerHTML = `
    <!-- Page Header -->
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 border-b border-outline-variant pb-6">
      <div class="flex items-center gap-4">
        <a href="dashboard.html" class="text-on-surface-variant hover:text-primary transition-colors rounded-full p-2 hover:bg-surface-container">
          <span class="material-symbols-outlined">arrow_forward</span>
        </a>
        <h1 class="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-primary">طلب رقم ${order.id}</h1>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Main Content Column -->
      <div class="lg:col-span-2 flex flex-col gap-6">
        <!-- Order Summary Card -->
        <section class="bg-surface-white rounded-xl shadow-sm border border-outline-variant p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-1">تاريخ الطلب</p>
            <p class="font-body-lg text-body-lg text-on-surface">${formatDate(order.timestamps.ordered)}</p>
          </div>
          <div>
            <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-1">المبلغ الإجمالي</p>
            <p class="font-price-lg text-price-lg text-on-surface">${formatPrice(order.summary.total)}</p>
          </div>
          <div class="sm:text-left text-right w-full sm:w-auto">
            <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-2">الحالة</p>
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${status.color} font-label-md text-label-md">
              <span class="material-symbols-outlined text-sm">${status.icon}</span>
              ${status.text}
            </span>
          </div>
        </section>

        <!-- Order Items Card -->
        <section class="bg-surface-white rounded-xl shadow-sm border border-outline-variant overflow-hidden">
          <div class="p-6 border-b border-outline-variant">
            <h2 class="font-headline-md text-headline-md text-on-surface">عناصر الطلب</h2>
          </div>
          <div class="flex flex-col">
            ${order.items.map((item, index) => {
              const isLast = index === order.items.length - 1;
              return `
                <div class="p-6 ${isLast ? '' : 'border-b border-outline-variant'} flex flex-col sm:flex-row items-start sm:items-center gap-6">
                  <div class="w-24 h-24 flex-shrink-0 bg-surface-container rounded-lg overflow-hidden border border-outline-variant/20">
                    <img class="w-full h-full object-cover" src="${item.image}" alt="${item.name}" loading="lazy"
                      onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27100%27 height=%27100%27%3E%3Crect fill=%27%23e0e3e6%27 width=%27100%27 height=%27100%27/%3E%3Ctext fill=%27%235A5E62%27 font-size=%2712%27 font-family=%27sans-serif%27 x=%2750%25%27 y=%2750%25%27 text-anchor=%27middle%27 dy=%27.3em%27%3E${item.name.substring(0, 3)}%3C/text%3E%3C/svg%3E'"
                    />
                  </div>
                  <div class="flex-grow">
                    <h3 class="font-label-md text-label-md text-on-surface mb-1">${item.name}</h3>
                    <div class="flex items-center gap-2 mb-1">
                      <span class="font-body-sm text-body-sm text-on-surface-variant">الكمية:</span>
                      <span class="font-body-sm text-body-sm text-on-surface font-semibold">${item.quantity}</span>
                    </div>
                    <p class="font-price-sm text-price-sm text-primary">${formatPrice(item.price)}</p>
                  </div>
                  <div class="text-left min-w-[100px]">
                    <p class="font-body-sm text-body-sm text-on-surface-variant mb-1">المجموع</p>
                    <p class="font-price-sm text-price-sm text-on-surface font-bold">${formatPrice(item.total)}</p>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      </div>

      <!-- Sidebar Column -->
      <div class="flex flex-col gap-6">
        <!-- Customer Info Card -->
        <section class="bg-surface-white rounded-xl shadow-sm border border-outline-variant p-6">
          <h2 class="font-headline-md text-headline-md text-on-surface mb-4 flex items-center gap-2">
            <span class="material-symbols-outlined text-primary">person</span>
            معلومات العميل
          </h2>
          <div class="mb-4">
            <p class="font-label-md text-label-md text-on-surface mb-1">${order.customer?.name || '—'}</p>
            <p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-2">
              <span class="material-symbols-outlined text-sm">call</span>
              ${order.customer?.phone || '—'}
            </p>
          </div>
          <div class="border-t border-outline-variant pt-4 mt-4">
            <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-2 text-xs">عنوان الشحن</p>
            <p class="font-body-sm text-body-sm text-on-surface">${order.customer?.description || '—'}</p>
          </div>
        </section>

        <!-- Financial Summary Card (no delivery charges) -->
        <section class="bg-surface-white rounded-xl shadow-sm border border-outline-variant p-6">
          <h2 class="font-headline-md text-headline-md text-on-surface mb-6 flex items-center gap-2">
            <span class="material-symbols-outlined text-primary">receipt_long</span>
            الملخص المالي
          </h2>
          <div class="flex flex-col gap-3 font-body-sm text-body-sm text-on-surface-variant">
            <div class="flex justify-between">
              <span>المجموع الفرعي</span>
              <span class="text-on-surface">${formatPrice(order.summary.subtotal)}</span>
            </div>
            <div class="flex justify-between border-b border-outline-variant pb-3">
              <span>الضريبة (${order.summary.taxPercent}%)</span>
              <span class="text-on-surface">${formatPrice(order.summary.tax)}</span>
            </div>
            <div class="flex justify-between pt-1 font-label-md text-label-md text-on-surface">
              <span>المجموع</span>
              <span class="font-price-sm text-price-sm text-primary">${formatPrice(order.summary.total)}</span>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- Back to Dashboard Button -->
    <div class="text-center mt-8">
      <a href="dashboard.html" class="inline-flex items-center gap-2 px-8 py-4 rounded-xl border border-outline-variant bg-surface-white text-text-main font-label-md text-label-md hover:bg-surface-container-low transition-colors duration-200">
        <span class="material-symbols-outlined">arrow_forward</span>
        العودة إلى لوحة التحكم
      </a>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Initialize page
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge(getCartCount());

  const orderId = getOrderIdFromUrl();
  if (!orderId) {
    contentContainer.innerHTML = `
      <div class="text-center py-20">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">link_off</span>
        <h2 class="text-2xl font-bold text-on-surface mb-2">لم يتم تحديد الطلب</h2>
        <p class="text-text-muted mb-6">يرجى اختيار طلب من لوحة التحكم.</p>
        <a href="dashboard.html" class="bg-primary text-on-primary px-8 py-3 rounded-lg font-bold hover:bg-primary-container transition-colors inline-block">العودة إلى لوحة التحكم</a>
      </div>`;
    return;
  }

  const order = getOrderFromLocal(orderId);
  renderOrder(order);
});
