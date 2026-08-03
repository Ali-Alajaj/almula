/**
 * cart.js - Shopping Cart Management
 * 
 * Manages the shopping cart using localStorage.
 * All prices are stored in halalas (cents) to avoid floating-point issues.
 * 1 SAR = 100 halalas, so divide by 100 to get the display value.
 * 
 * Example: 1200 halalas = 12.00 SAR
 */

// ---------------------------------------------------------------------------
// Keys for localStorage
// ---------------------------------------------------------------------------
const CART_STORAGE_KEY = 'almula_cart';

// ---------------------------------------------------------------------------
// Helper: Get cart from localStorage
// ---------------------------------------------------------------------------
export function getCart() {
  try {
    const cartRaw = localStorage.getItem(CART_STORAGE_KEY);
    return cartRaw ? JSON.parse(cartRaw) : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Helper: Save cart to localStorage
// ---------------------------------------------------------------------------
function saveCart(cart) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

// ---------------------------------------------------------------------------
// Normalize a product object so it always has consistent field names
// Handles both new format (priceCents, imageUrl) and old format (price, image)
// ---------------------------------------------------------------------------
function normalizeProduct(p) {
  return {
    id: p.id,
    name: p.name || '',
    price: p.priceCents ?? p.price ?? 0,
    unit: p.unit || '',
    image: p.imageUrl ?? p.image ?? '',
  };
}

// ---------------------------------------------------------------------------
// Add an item to the cart
// If the item already exists, increase its quantity
// ---------------------------------------------------------------------------
export function addToCart(product) {
  const normalized = normalizeProduct(product);
  const cart = getCart();
  const existingIndex = cart.findIndex(item => item.id === normalized.id);

  if (existingIndex !== -1) {
    // Item exists -> increase quantity by 1
    cart[existingIndex].quantity += 1;
  } else {
    // New item -> add with quantity 1
    cart.push({
      id: normalized.id,
      name: normalized.name,
      price: normalized.price,
      unit: normalized.unit,
      image: normalized.image,
      quantity: 1
    });
  }

  saveCart(cart);
  dispatchCartUpdate();
  return cart;
}

// ---------------------------------------------------------------------------
// Remove an item from the cart completely
// ---------------------------------------------------------------------------
export function removeFromCart(productId) {
  const cart = getCart();
  const updatedCart = cart.filter(item => item.id !== productId);
  saveCart(updatedCart);
  dispatchCartUpdate();
  return updatedCart;
}

// ---------------------------------------------------------------------------
// Update the quantity of an item
// If quantity is 0 or less, remove the item
// ---------------------------------------------------------------------------
export function updateQuantity(productId, newQuantity) {
  const cart = getCart();

  if (newQuantity <= 0) {
    // Remove the item
    return removeFromCart(productId);
  }

  const item = cart.find(item => item.id === productId);
  if (item) {
    item.quantity = newQuantity;
    saveCart(cart);
    dispatchCartUpdate();
  }

  return cart;
}

// ---------------------------------------------------------------------------
// Clear the entire cart
// ---------------------------------------------------------------------------
export function clearCart() {
  localStorage.removeItem(CART_STORAGE_KEY);
  dispatchCartUpdate();
  return [];
}

// ---------------------------------------------------------------------------
// Get the total number of items in the cart
// ---------------------------------------------------------------------------
export function getCartCount() {
  const cart = getCart();
  return cart.reduce((sum, item) => sum + item.quantity, 0);
}

// ---------------------------------------------------------------------------
// Get the subtotal in halalas
// ---------------------------------------------------------------------------
export function getCartSubtotal() {
  const cart = getCart();
  return cart.reduce((sum, item) => {
    // item.price is in halalas (e.g., 1200 = 12.00 SAR)
    return sum + (item.price * item.quantity);
  }, 0);
}

// ---------------------------------------------------------------------------
// Format price from halalas to display string with ر.س
// 1 SAR = 100 halalas, so divide by 100
// ---------------------------------------------------------------------------
export function formatPrice(halalas) {
  const num = halalas / 100;
  return num.toFixed(2) + ' ر.س';
}

// ---------------------------------------------------------------------------
// Dispatch a custom event so other scripts know the cart was updated
// ---------------------------------------------------------------------------
function dispatchCartUpdate() {
  window.dispatchEvent(new CustomEvent('cartUpdated', {
    detail: { count: getCartCount() }
  }));
}

// ---------------------------------------------------------------------------
// Initialize cart from localStorage
// ---------------------------------------------------------------------------
export function initCart() {
  const count = getCartCount();
  updateCartBadge(count);
  return count;
}

// ---------------------------------------------------------------------------
// Update the cart badge across all pages
// ---------------------------------------------------------------------------
export function updateCartBadge(count) {
  const badges = document.querySelectorAll('.cart-badge');
  badges.forEach(badge => {
    badge.textContent = count;
    badge.classList.toggle('hidden', count === 0);
  });
}

// Listen for cart updates to sync badge
window.addEventListener('cartUpdated', (e) => {
  updateCartBadge(e.detail.count);
});
