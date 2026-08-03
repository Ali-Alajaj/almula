/**
 * featured.js - Featured Products on Homepage
 *
 * Fetches 4 random products from the server and displays them
 * as featured items on the homepage.
 */

import { addToCart, formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// Normalize product data (handles both old & new format from products.json)
// ---------------------------------------------------------------------------
function normalizeProduct(p) {
  return {
    id: p.id,
    name: p.name || '',
    nameEn: p.nameEn || '',
    type: p.type || '',
    unit: p.unit || '',
    price: p.priceCents ?? p.price ?? 0,
    image: p.imageUrl ?? p.image ?? '',
    keywords: p.keyWords ?? p.keywords ?? [],
  };
}

document.addEventListener('DOMContentLoaded', async () => {
  const featuredContainer = document.getElementById('featured-products');
  if (!featuredContainer) return;

  try {
    const res = await fetch('/api/products');
    const data = await res.json();

    if (data.success && data.products.length > 0) {
      // Normalize and pick 4 random products
      const normalized = data.products.map(normalizeProduct);
      const shuffled = [...normalized].sort(() => Math.random() - 0.5);
      const featured = shuffled.slice(0, 4);

      featuredContainer.innerHTML = featured.map(product => `
        <article class="product-card border border-surface-container rounded overflow-hidden flex flex-col bg-surface-container-lowest">
          <div class="h-64 bg-surface-container-low flex items-center justify-center p-4">
            <img
              class="h-full object-contain mix-blend-multiply"
              src="${product.image}"
              alt="${product.name}"
              loading="lazy"
              onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27300%27 height=%27300%27%3E%3Crect fill=%27%23e0e3e6%27 width=%27300%27 height=%27300%27/%3E%3Ctext fill=%27%235A5E62%27 font-size=%2716%27 font-family=%27sans-serif%27 x=%2750%25%27 y=%2750%25%27 text-anchor=%27middle%27 dy=%27.3em%27%3E${product.name.substring(0, 3)}%3C/text%3E%3C/svg%3E'"
            />
          </div>
          <div class="p-5 flex-grow flex flex-col text-center">
            <h3 class="text-xl font-bold mb-2">${product.name}</h3>
            ${product.unit ? `<p class="text-text-muted text-sm mb-4">${product.unit}</p>` : ''}
            <div class="mt-auto">
              <span class="text-2xl font-bold text-primary block mb-4">${formatPrice(product.price)}</span>
              <button class="featured-add-btn w-full bg-primary hover:bg-opacity-90 text-white font-bold py-3 rounded transition" data-product-id="${product.id}">
                أضف للسلة
              </button>
            </div>
          </div>
        </article>
      `).join('');

      // Attach add to cart handlers
      document.querySelectorAll('.featured-add-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const productId = btn.dataset.productId;
          const product = normalized.find(p => p.id == productId);
          if (product) {
            addToCart(product);
            updateCartBadge(getCartCount());
            // Visual feedback
            btn.textContent = '✓ تمت الإضافة';
            btn.classList.add('bg-primary-container');
            setTimeout(() => {
              btn.textContent = 'أضف للسلة';
              btn.classList.remove('bg-primary-container');
            }, 1500);
          }
        });
      });
    }
  } catch (err) {
    console.error('Error loading featured products:', err.message);
  }
});
