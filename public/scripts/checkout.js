/**
 * checkout.js - Checkout Page
 *
 * Displays cart items, allows quantity adjustment and item removal.
 * Clicking the checkout button shows a form with name, phone, location description, and Google Maps embed.
 * Submits order to the server and redirects to confirmed.html on success.
 */

import { getCart, updateQuantity, removeFromCart, clearCart, formatPrice, getCartSubtotal, getCartCount, updateCartBadge } from '../data/cart.js';

// Store location (تموينات الملا)
const STORE_LAT = 26.6482717;
const STORE_LNG = 49.9646123;
const STORE_NAME = 'تموينات الملا';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const cartItemsContainer = document.getElementById('cart-items');
const checkoutSummary = document.getElementById('checkout-summary');
const checkoutBtn = document.getElementById('checkout-btn');
const orderFormModal = document.getElementById('order-form-modal');
const orderForm = document.getElementById('order-form');
const closeFormBtn = document.getElementById('close-form-btn');
const mapIframe = document.getElementById('map-iframe');
const selectedLocationDisplay = document.getElementById('selected-location');

// User's selected delivery location (default: near store)
let userLat = STORE_LAT + 0.002; // Slightly offset as default
let userLng = STORE_LNG + 0.002;

// ---------------------------------------------------------------------------
// Render cart items dynamically
// ---------------------------------------------------------------------------
function renderCartItems() {
  const cart = getCart();

  if (cart.length === 0) {
    cartItemsContainer.innerHTML = `
      <div class="text-center py-16 col-span-full">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">shopping_cart</span>
        <p class="text-text-muted text-lg mb-2">سلتك فارغة</p>
        <a href="browse.html" class="text-primary hover:underline font-semibold">تسوق الآن</a>
      </div>`;
    checkoutBtn.disabled = true;
    checkoutBtn.classList.add('opacity-50', 'cursor-not-allowed');
    updateSummary(cart);
    return;
  }

  checkoutBtn.disabled = false;
  checkoutBtn.classList.remove('opacity-50', 'cursor-not-allowed');

  cartItemsContainer.innerHTML = cart.map(item => {
    const itemTotal = item.price * item.quantity;
    return `
      <div class="bg-surface-white rounded-lg border border-outline-variant shadow-sm overflow-hidden p-6 cart-item" data-id="${item.id}">
        <div class="flex flex-col sm:flex-row gap-6">
          <div class="w-full sm:w-32 h-32 flex-shrink-0 bg-surface-container-low rounded-md overflow-hidden border border-outline-variant">
            <img
              class="w-full h-full object-contain p-2"
              src="${item.image}"
              alt="${item.name}"
              loading="lazy"
              onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27200%27 height=%27200%27%3E%3Crect fill=%27%23e0e3e6%27 width=%27200%27 height=%27200%27/%3E%3Ctext fill=%27%235A5E62%27 font-size=%2714%27 font-family=%27sans-serif%27 x=%2750%25%27 y=%2750%25%27 text-anchor=%27middle%27 dy=%27.3em%27%3E${item.name.substring(0, 3)}%3C/text%3E%3C/svg%3E'"
            />
          </div>
          <div class="flex-grow">
            <h3 class="font-headline-md text-headline-md text-on-background mb-2">${item.name}</h3>
            ${item.unit ? `<p class="font-body-sm text-body-sm text-text-muted mb-2">${item.unit}</p>` : ''}
            <div class="font-price-sm text-price-sm text-primary mb-4">${formatPrice(item.price)}</div>
            <div class="flex items-center gap-4 mb-4">
              <span class="font-label-md text-label-md text-on-surface-variant">الكمية:</span>
              <div class="flex items-center border border-outline-variant rounded-md">
                <button class="qty-btn px-3 py-1 text-on-surface hover:bg-surface-container-low transition-colors font-bold" data-id="${item.id}" data-action="decrease">−</button>
                <span class="qty-display w-12 text-center border-x border-outline-variant py-1 font-body-sm text-body-sm text-on-surface">${item.quantity}</span>
                <button class="qty-btn px-3 py-1 text-on-surface hover:bg-surface-container-low transition-colors font-bold" data-id="${item.id}" data-action="increase">+</button>
              </div>
              <button class="delete-btn flex items-center gap-1 text-error hover:text-on-error-container transition-colors font-label-md text-label-md mr-4" data-id="${item.id}">
                <span class="material-symbols-outlined text-sm">delete</span>
                حذف
              </button>
            </div>
            <div class="font-body-md text-body-md text-on-background">
              المجموع الفرعي: <span class="font-bold">${formatPrice(itemTotal)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Attach quantity button handlers
  document.querySelectorAll('.qty-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      const cart = getCart();
      const item = cart.find(i => i.id == id);
      if (!item) return;

      const newQty = action === 'increase' ? item.quantity + 1 : item.quantity - 1;
      updateQuantity(id, newQty);
      renderCartItems();
      updateSummary(getCart());
      updateCartBadge(getCartCount());
    });
  });

  // Attach delete button handlers
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      removeFromCart(id);
      renderCartItems();
      updateSummary(getCart());
      updateCartBadge(getCartCount());
    });
  });

  updateSummary(cart);
}

// ---------------------------------------------------------------------------
// Update the order summary sidebar
// ---------------------------------------------------------------------------
function updateSummary(cart) {
  if (!checkoutSummary) return;

  const subtotal = getCartSubtotal();
  const taxPercent = 8;
  const tax = Math.round((subtotal * taxPercent) / 100);
  const total = subtotal + tax;
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  checkoutSummary.innerHTML = `
    <h2 class="font-headline-md text-headline-md text-on-background border-b border-outline-variant pb-4 mb-4">ملخص الطلب</h2>
    <div class="space-y-3 font-body-md text-body-md text-on-surface mb-6">
      <div class="flex justify-between">
        <span>العناصر (${itemCount}):</span>
        <span>${formatPrice(subtotal)}</span>
      </div>
      <div class="border-t border-outline-variant pt-3 mt-3 flex justify-between">
        <span>المجموع قبل الضريبة:</span>
        <span>${formatPrice(subtotal)}</span>
      </div>
      <div class="flex justify-between">
        <span>الضريبة المقدرة (${taxPercent}%):</span>
        <span>${formatPrice(tax)}</span>
      </div>
    </div>
    <div class="flex justify-between items-center border-t border-outline-variant pt-4 mb-6">
      <span class="font-headline-md text-headline-md text-on-background">إجمالي الطلب:</span>
      <span class="font-price-lg text-price-lg text-primary">${formatPrice(total)}</span>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Geolocation permission denied UI (injected into the form)
// ---------------------------------------------------------------------------
const LOCATION_DENIED_HTML = `<div style="text-align:center;padding:30px 16px;">
  <div style="font-size:42px;margin-bottom:10px;">⚠️</div>
  <h3 style="margin:0 0 6px;font-size:17px;font-weight:700;color:#191c1e;">الموقع غير مفعل</h3>
  <p style="margin:0 0 16px;font-size:13px;color:#5a5e62;line-height:1.8;">
    يجب السماح بالوصول إلى موقعك لإتمام الطلب.<br>
    اختر جهازك أدناه لمعرفة كيفية التفعيل:
  </p>

  <div style="text-align:right;font-size:13px;color:#191c1e;line-height:2;margin:0 auto 16px;max-width:300px;">

    <details style="margin-bottom:10px;background:#f8fafc;border-radius:10px;padding:10px 14px;cursor:pointer;">
      <summary style="font-weight:700;color:#2563eb;">الآيفون (Safari)</summary>
      <div style="padding:8px 4px 4px 4px;font-size:12px;line-height:2.2;">
        <div><strong>1. تأكد أن خدمات الموقع مفعلة</strong></div>
        <div style="margin-right:12px;">- افتح <strong>الإعدادات</strong> ← <strong>الخصوصية والأمان</strong> ← <strong>خدمات الموقع</strong></div>
        <div style="margin-right:12px;">- تأكد أن <strong>خدمات الموقع</strong> <strong>مفعلة</strong></div>
        <br>
        <div><strong>2. اسمح لـ Safari باستخدام موقعك</strong></div>
        <div style="margin-right:12px;">- في <strong>الإعدادات</strong> ← <strong>الخصوصية والأمان</strong> ← <strong>خدمات الموقع</strong>، اسفل واختر <strong>Safari</strong></div>
        <div style="margin-right:12px;">- اختر <strong>أثناء استخدام التطبيق</strong> (مُوصى به)</div>
        <div style="margin-right:12px;">- شغّل <strong>الموقع الدقيق</strong> للحصول على نتائج أدق</div>
        <br>
        <div><strong>3. تحقق من إعدادات الموقع في Safari</strong></div>
        <div style="margin-right:12px;">- افتح <strong>الإعدادات</strong> ← <strong>Safari</strong></div>
        <div style="margin-right:12px;">- اسفل إلى <strong>إعدادات المواقع الإلكترونية</strong> ← <strong>الموقع</strong></div>
        <div style="margin-right:12px;">- اختر <strong>طلب</strong> أو <strong>السماح</strong>، وليس <strong>رفض</strong></div>
        <br>
        <div><strong>4. إذا سبق ورفضت الموقع</strong></div>
        <div style="margin-right:12px;">- افتح الموقع في Safari</div>
        <div style="margin-right:12px;">- اضغط على <strong>aA</strong> في شريط العنوان ← <strong>إعدادات الموقع</strong></div>
        <div style="margin-right:12px;">- غيّر <strong>الموقع</strong> من <strong>رفض</strong> إلى <strong>السماح</strong> أو <strong>طلب</strong></div>
        <br>
        <div><strong>5. أعد تشغيل Safari</strong></div>
        <div style="margin-right:12px;">- اسحب Safari للأعلى وأغلقه، ثم افتحه مرة أخرى</div>
        <br>
        <div>6. أعد تحميل الصفحة</div>
        <div style="color:#5a5e62;margin-top:6px;">إذا كنت تستخدم <strong>Chrome</strong> للآيفون: الإعدادات ← الخصوصية ← خدمات الموقع ← Chrome ← أثناء الاستخدام</div>
      </div>
    </details>

    <details style="margin-bottom:10px;background:#f8fafc;border-radius:10px;padding:10px 14px;cursor:pointer;">
      <summary style="font-weight:700;color:#2563eb;">أندرويد (Chrome)</summary>
      <div style="padding:8px 4px 4px 4px;font-size:12px;line-height:2.2;">
        <div>1. افتح <strong>الإعدادات</strong></div>
        <div>2. اذهب إلى <strong>التطبيقات</strong> ← <strong>Chrome</strong></div>
        <div>3. اختر <strong>الأذونات</strong> ← <strong>الموقع</strong></div>
        <div>4. اختر <strong>السماح</strong></div>
        <div>5. أعد تحميل الصفحة</div>
      </div>
    </details>

    <details style="margin-bottom:10px;background:#f8fafc;border-radius:10px;padding:10px 14px;cursor:pointer;">
      <summary style="font-weight:700;color:#2563eb;">الكمبيوتر (Chrome / Edge)</summary>
      <div style="padding:8px 4px 4px 4px;font-size:12px;line-height:2.2;">
        <div>1. انقر على أيقونة <strong>القفل</strong> في شريط العنوان</div>
        <div>2. اختر <strong>إعدادات الموقع</strong></div>
        <div>3. ابحث عن <strong>الموقع</strong> ← اختر <strong>السماح</strong></div>
        <div>4. أعد تحميل الصفحة</div>
      </div>
    </details>

    <details style="margin-bottom:10px;background:#f8fafc;border-radius:10px;padding:10px 14px;cursor:pointer;">
      <summary style="font-weight:700;color:#2563eb;">فايرفوكس (Firefox)</summary>
      <div style="padding:8px 4px 4px 4px;font-size:12px;line-height:2.2;">
        <div>1. انقر على أيقونة <strong>القفل</strong> في شريط العنوان</div>
        <div>2. اختر <strong>تعديل الأذونات</strong></div>
        <div>3. اختر <strong>السماح</strong> بجانب الموقع</div>
        <div>4. أعد تحميل الصفحة</div>
      </div>
    </details>

    <details style="background:#f8fafc;border-radius:10px;padding:10px 14px;cursor:pointer;">
      <summary style="font-weight:700;color:#2563eb;">سافاري (Mac)</summary>
      <div style="padding:8px 4px 4px 4px;font-size:12px;line-height:2.2;">
        <div>1. من القائمة العلوية: <strong>Safari</strong> ← <strong>الإعدادات</strong></div>
        <div>2. اختر تبويب <strong>المواقع الإلكترونية</strong></div>
        <div>3. من القائمة الجانبية اختر <strong>خدمات الموقع</strong></div>
        <div>4. ابحث عن هذا الموقع ← اختر <strong>السماح</strong></div>
        <div>5. أعد تحميل الصفحة</div>
      </div>
    </details>

  </div>

  <button onclick="location.reload()" style="
    background:#2563eb;color:#fff;border:none;border-radius:10px;
    padding:11px 28px;font-size:13px;font-weight:600;cursor:pointer;
    font-family:'Noto Kufi Arabic',sans-serif;
  ">إعادة تحميل الصفحة</button>
</div>`;

// ---------------------------------------------------------------------------
// Open order form modal
// ---------------------------------------------------------------------------
function openOrderForm() {
  const cart = getCart();
  if (cart.length === 0) return;

  // Restore visibility of location section and submit button
  // (they may have been hidden by a previous permission denial)
  const locSection = document.querySelector('.location-section');
  const subSection = document.querySelector('.submit-section');
  if (locSection) locSection.style.display = '';
  if (subSection) subSection.style.display = '';
  const oldBanner = document.getElementById('location-deny-banner');
  if (oldBanner) oldBanner.remove();

  orderFormModal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  // Initialize the map embed with the store location
  updateMapEmbed(userLat, userLng);
  updateSelectedLocationDisplay(userLat, userLng);

  // Check location permission asynchronously
  checkLocationBeforeOrder();
}

function closeOrderForm() {
  orderFormModal.classList.add('hidden');
  document.body.style.overflow = '';
}

// ---------------------------------------------------------------------------
// Check geolocation permission before allowing order submission
// ---------------------------------------------------------------------------
async function checkLocationBeforeOrder() {
  const permState = await window.checkGeolocationState();

  if (permState === 'denied') {
    showLocationDenied();
    return;
  }

  if (permState === 'prompt') {
    // Trigger the browser permission prompt
    const result = await window.requestGeolocation();
    if (result === 'granted') {
      // Get precise position and update map
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userLat = pos.coords.latitude;
          userLng = pos.coords.longitude;
          updateMapEmbed(userLat, userLng);
          updateSelectedLocationDisplay(userLat, userLng);
        },
        () => {}
      );
    } else {
      showLocationDenied();
    }
    return;
  }

  // 'granted' - get precise position to update map
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      userLat = pos.coords.latitude;
      userLng = pos.coords.longitude;
      updateMapEmbed(userLat, userLng);
      updateSelectedLocationDisplay(userLat, userLng);
    },
    () => {}
  );
}

function showLocationDenied() {
  const locationSection = document.querySelector('.location-section');
  const submitSection = document.querySelector('.submit-section');
  if (locationSection) locationSection.style.display = 'none';
  if (submitSection) submitSection.style.display = 'none';

  let banner = document.getElementById('location-deny-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'location-deny-banner';
    const form = document.getElementById('order-form');
    if (form) form.insertBefore(banner, form.firstChild);
  }
  banner.innerHTML = LOCATION_DENIED_HTML;
}

// ---------------------------------------------------------------------------
// Update the Google Maps embed iframe with a specific location
// Uses the public Google Maps embed URL which works without an API key.
// Shows a pin at the user's selected delivery location near the store.
// ---------------------------------------------------------------------------
function updateMapEmbed(lat, lng) {
  // Use the public Google Maps embed with coordinates
  // Format: center=(lat,lng)&zoom=15&markers=color:red%7C(lat,lng)
  const embedUrl = `https://www.google.com/maps?q=${lat},${lng}&z=15&output=embed`;
  mapIframe.src = embedUrl;
}

// ---------------------------------------------------------------------------
// Display selected location info
// ---------------------------------------------------------------------------
function updateSelectedLocationDisplay(lat, lng) {
  const distance = calculateDistance(STORE_LAT, STORE_LNG, lat, lng);
  selectedLocationDisplay.innerHTML = `
    <div class="flex items-center gap-2 text-sm text-text-muted">
      <span class="material-symbols-outlined text-primary text-base">location_on</span>
      <span>خط العرض: ${lat.toFixed(6)}, خط الطول: ${lng.toFixed(6)}</span>
    </div>
    <div class="text-sm text-text-muted">
      المسافة من المتجر: ${distance < 1000 ? `${Math.round(distance)} متر` : `${(distance / 1000).toFixed(2)} كم`}
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Haversine distance calculation (in meters)
// ---------------------------------------------------------------------------
function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// ---------------------------------------------------------------------------
// Submit the order
// ---------------------------------------------------------------------------
async function submitOrder(formData) {
  const cart = getCart();
  if (cart.length === 0) {
    alert('سلتك فارغة!');
    return;
  }

  const orderData = {
    items: cart.map(item => ({
      id: item.id,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      unit: item.unit,
      image: item.image
    })),
    customer: {
      name: formData.get('customer-name'),
      phone: formData.get('customer-phone'),
      description: formData.get('customer-description')
    },
    location: {
      lat: userLat,
      lng: userLng,
      address: formData.get('customer-description')
    }
  };

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData)
    });

    const data = await res.json();

    if (data.success) {
      // Save order to localStorage (both as last-order and to the orders array)
      localStorage.setItem('almula_last_order', JSON.stringify(data.order));

      // Append to the almula_orders array in localStorage
      const existingOrders = JSON.parse(localStorage.getItem('almula_orders') || '[]');
      existingOrders.unshift(data.order);
      localStorage.setItem('almula_orders', JSON.stringify(existingOrders));

      // Clear the cart
      clearCart();
      updateCartBadge(0);
      // Redirect to confirmed page
      window.location.href = `confirmed.html?orderId=${data.order.id}`;
    } else {
      alert(data.error || 'حدث خطأ أثناء إنشاء الطلب');
    }
  } catch (err) {
    console.error('Order submission error:', err);
    alert('تعذر الاتصال بالخادم. تأكد من تشغيل الخادم وحاول مرة أخرى.');
  }
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  renderCartItems();
  updateCartBadge(getCartCount());

  // "إتمام الطلب" button - opens the order form
  checkoutBtn?.addEventListener('click', openOrderForm);

  // Close form button
  closeFormBtn?.addEventListener('click', closeOrderForm);

  // Click outside modal to close
  orderFormModal?.addEventListener('click', (e) => {
    if (e.target === orderFormModal) closeOrderForm();
  });

  // Order form submission
  orderForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(orderForm);
    await submitOrder(formData);
  });

  // "تحديد موقعي الحالي" button - approximates user location and updates map
  document.getElementById('detect-location-btn')?.addEventListener('click', () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          userLat = position.coords.latitude;
          userLng = position.coords.longitude;
          updateMapEmbed(userLat, userLng);
          updateSelectedLocationDisplay(userLat, userLng);
        },
        () => {
          alert('تعذر تحديد موقعك. يرجى اختيار موقع على الخريطة بدلاً من ذلك.');
        }
      );
    } else {
      alert('ميزة تحديد الموقع غير متاحة في متصفحك.');
    }
  });

  // Listen for cart updates (e.g., from other tabs)
  window.addEventListener('storage', (e) => {
    if (e.key === 'almula_cart') {
      renderCartItems();
      updateCartBadge(getCartCount());
    }
  });
});
