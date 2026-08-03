/**
 * tracking.js - Order Tracking Page
 *
 * Shows estimated delivery time and a working progress bar.
 * Reads order data from localStorage (no server fetch needed).
 * The progress bar uses the formula: ((currentTime - orderTime) / (deliveryTime - orderTime)) * 100
 * Progress segments: 0-33% = 1/3, 33-66% = 2/3, 66-100% = 3/3 (complete)
 * Changes time dynamically on each page refresh.
 * Shows all products in the order, not just one.
 */

import { formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// Store location (تموينات الملا)
// ---------------------------------------------------------------------------
const STORE_LAT = 26.6482717;
const STORE_LNG = 49.9646123;

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const trackingContent = document.getElementById('tracking-content');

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
// Render tracking page
// ---------------------------------------------------------------------------
function renderTracking(order) {
  if (!order) {
    trackingContent.innerHTML = `
      <div class="text-center py-20">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">error_outline</span>
        <h2 class="text-2xl font-bold text-on-surface mb-2">الطلب غير موجود</h2>
        <p class="text-text-muted mb-6">لم يتم العثور على الطلب.</p>
        <a href="orders.html" class="bg-primary text-on-primary px-8 py-3 rounded-lg font-bold hover:bg-primary-container transition-colors">طلباتي</a>
      </div>`;
    return;
  }

  // Calculate timing
  const orderTime = new Date(order.timestamps.ordered).getTime();
  const deliveryTime = new Date(order.timestamps.estimatedDelivery).getTime();
  const now = Date.now();

  // Calculate remaining time
  const remainingMs = Math.max(0, deliveryTime - now);
  const totalDurationMs = deliveryTime - orderTime;

  // Calculate progress percentage using the formula
  // ((currentTime - orderTime) / (deliveryTime - orderTime)) * 100
  let progressPercent = 0;
  if (totalDurationMs > 0) {
    progressPercent = Math.min(100, Math.max(0, ((now - orderTime) / totalDurationMs) * 100));
  }

  // Determine progress level based on percentage
  let progressLevel = 0; // 0 = preparing, 1 = delivering, 2 = delivered
  let statusText = 'يتم التجهيز';
  let statusIcon = 'pending';

  if (progressPercent >= 100) {
    progressLevel = 2;
    statusText = 'تم التوصيل';
    statusIcon = 'check_circle';
  } else if (progressPercent >= 66) {
    progressLevel = 2;
    statusText = 'قيد التوصيل';
    statusIcon = 'local_shipping';
  } else if (progressPercent >= 33) {
    progressLevel = 1;
    statusText = 'قيد التوصيل';
    statusIcon = 'local_shipping';
  } else {
    progressLevel = 0;
    statusText = 'يتم التجهيز';
    statusIcon = 'inventory_2';
  }

  // Calculate how much of the progress bar to fill
  // 0-33% -> first third, 33-66% -> two thirds, 66-100% -> full
  let barFillPercent = 0;
  if (progressPercent >= 66) {
    barFillPercent = 100;
  } else if (progressPercent >= 33) {
    barFillPercent = 66;
  } else if (progressPercent > 0) {
    barFillPercent = 33;
  }

  // Calculate estimated remaining time text
  const remainingMinutes = Math.ceil(remainingMs / 60000);
  let timeText = '';
  if (remainingMinutes <= 0) {
    timeText = 'تم التوصيل!';
  } else if (remainingMinutes < 60) {
    timeText = `يصل بعد  ${remainingMinutes} دقيقة تقريباً`;
  } else {
    const hours = Math.floor(remainingMinutes / 60);
    const mins = remainingMinutes % 60;
    timeText = `يصل بعد  ${hours} ساعة و ${mins} دقيقة تقريباً`;
  }

  // Calculate distance text
  let distanceText = '';
  if (order.distanceMeters) {
    if (order.distanceMeters < 1000) {
      distanceText = `${order.distanceMeters} متر من المتجر`;
    } else {
      distanceText = `${(order.distanceMeters / 1000).toFixed(1)} كم من المتجر`;
    }
  }

  trackingContent.innerHTML = `
    <!-- Time Estimate Header -->
    <div class="text-center mb-10">
      <h1 class="font-display-lg text-display-lg text-text-main mb-4">${timeText}</h1>
      <p class="font-body-lg text-body-lg text-text-muted">رقم الطلب: ${order.id}</p>
      ${distanceText ? `<p class="font-body-md text-body-md text-text-muted mt-1">${distanceText}</p>` : ''}
    </div>

    <!-- Progress Steps -->
    <div class="bg-surface-white rounded-2xl shadow-md border border-outline-variant/30 p-8 md:p-10 mb-8">
      <!-- Progress Bar -->
      <div class="relative w-full h-3 bg-surface-container-low rounded-full overflow-hidden mb-8">
        <div class="absolute h-full bg-primary rounded-full transition-all duration-1000 ease-out"
             style="width: ${barFillPercent}%"></div>
      </div>

      <!-- Steps -->
      <div class="flex justify-between items-start">
        <!-- Step 1: Preparing -->
        <div class="flex flex-col items-center text-center flex-1 ${progressLevel >= 0 ? 'text-primary' : 'text-text-muted'}">
          <div class="w-12 h-12 rounded-full flex items-center justify-center mb-3 ${progressLevel >= 0 ? 'bg-primary-fixed/20' : 'bg-surface-container-low'}">
            <span class="material-symbols-outlined ${progressLevel >= 0 ? 'text-primary' : ''}">inventory_2</span>
          </div>
          <span class="font-label-md text-label-md">يتم التجهيز</span>
        </div>

        <!-- Connector 1 -->
        <div class="flex-1 flex items-center justify-center pt-6 px-2">
          <div class="h-0.5 w-full ${progressLevel >= 1 ? 'bg-primary' : 'bg-surface-container-low'}"></div>
        </div>

        <!-- Step 2: Delivering -->
        <div class="flex flex-col items-center text-center flex-1 ${progressLevel >= 1 ? 'text-primary' : 'text-text-muted'}">
          <div class="w-12 h-12 rounded-full flex items-center justify-center mb-3 ${progressLevel >= 1 ? 'bg-primary-fixed/20' : 'bg-surface-container-low'}">
            <span class="material-symbols-outlined ${progressLevel >= 1 ? 'text-primary' : ''}">local_shipping</span>
          </div>
          <span class="font-label-md text-label-md">قيد التوصيل</span>
        </div>

        <!-- Connector 2 -->
        <div class="flex-1 flex items-center justify-center pt-6 px-2">
          <div class="h-0.5 w-full ${progressLevel >= 2 ? 'bg-primary' : 'bg-surface-container-low'}"></div>
        </div>

        <!-- Step 3: Delivered -->
        <div class="flex flex-col items-center text-center flex-1 ${progressLevel >= 2 ? 'text-primary' : 'text-text-muted'}">
          <div class="w-12 h-12 rounded-full flex items-center justify-center mb-3 ${progressLevel >= 2 ? 'bg-primary-fixed/20' : 'bg-surface-container-low'}">
            <span class="material-symbols-outlined ${progressLevel >= 2 ? 'text-primary' : ''}">check_circle</span>
          </div>
          <span class="font-label-md text-label-md">تم التوصيل</span>
        </div>
      </div>
    </div>

    <!-- Order Details -->
    <div class="bg-surface-white rounded-2xl shadow-md border border-outline-variant/30 p-8 md:p-10">
      <div class="flex items-center gap-4 border-b border-outline-variant/30 pb-6 mb-6">
        <div class="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center text-primary">
          <span class="material-symbols-outlined">receipt_long</span>
        </div>
        <h2 class="font-headline-md text-headline-md text-text-main">تفاصيل الطلب</h2>
      </div>

      <!-- All Order Items (not just one product) -->
      <div class="space-y-4">
        ${order.items.map(item => `
          <div class="flex items-center gap-4 p-4 bg-surface-container-low rounded-xl">
            <div class="w-16 h-16 flex-shrink-0 bg-surface-white rounded-lg overflow-hidden border border-outline-variant/20">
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
              <p class="font-body-sm text-body-sm text-text-muted">الكمية: ${item.quantity}${item.unit ? ` | ${item.unit}` : ''}</p>
            </div>
            <div class="font-price-sm text-price-sm text-on-surface flex-shrink-0">
              ${formatPrice(item.total)}
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Summary -->
      <div class="border-t border-outline-variant/30 pt-6 mt-6 space-y-2 font-body-md text-body-md text-text-muted w-full md:w-1/2 mr-auto">
        <div class="flex justify-between">
          <span>المجموع الفرعي</span>
          <span class="text-text-main">${formatPrice(order.summary.subtotal)}</span>
        </div>
        <div class="flex justify-between">
          <span>الضريبة (${order.summary.taxPercent}%)</span>
          <span class="text-text-main">${formatPrice(order.summary.tax)}</span>
        </div>
        <div class="flex justify-between border-t border-outline-variant/20 pt-2">
          <span class="font-headline-md text-headline-md text-text-main">الإجمالي</span>
          <span class="font-headline-md text-headline-md text-primary">${formatPrice(order.summary.total)}</span>
        </div>
      </div>
    </div>

    <!-- Back to Orders Button -->
    <div class="text-center mt-8">
      <a href="orders.html" class="inline-flex items-center gap-2 px-8 py-4 rounded-xl border border-outline-variant bg-surface-white text-text-main font-label-md text-label-md hover:bg-surface-container-low transition-colors duration-200">
        <span class="material-symbols-outlined">arrow_forward</span>
        العودة إلى الطلبات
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
    trackingContent.innerHTML = `
      <div class="text-center py-20">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">link_off</span>
        <h2 class="text-2xl font-bold text-on-surface mb-2">لم يتم تحديد الطلب</h2>
        <p class="text-text-muted mb-6">يرجى اختيار طلب من قائمة الطلبات لتتبعه.</p>
        <a href="orders.html" class="bg-primary text-on-primary px-8 py-3 rounded-lg font-bold hover:bg-primary-container transition-colors">طلباتي</a>
      </div>`;
    return;
  }

  const order = getOrderFromLocal(orderId);
  renderTracking(order);
});
