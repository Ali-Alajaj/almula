/**
 * products.js - Browse & Search Page
 * 
 * Fetches products from the server, generates product cards dynamically,
 * handles search (by name, type, keywords), category filtering, and pagination.
 */

import { addToCart, formatPrice, getCartCount, updateCartBadge } from '../data/cart.js';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let allProducts = [];
let filteredProducts = [];
let currentPage = 1;
const PRODUCTS_PER_PAGE = 20;

// DOM element references
const productsGrid = document.getElementById('products-grid');
const searchInput = document.getElementById('search-input');
const searchInputMobile = document.getElementById('search-input-mobile');
const paginationContainer = document.getElementById('pagination-container');

// ---------------------------------------------------------------------------
// Normalize product data (handles both old & new format from products.json)
// The new format uses: priceCents, imageUrl, keyWords (no unit field)
// The old format uses: price, image, keywords, unit
// ---------------------------------------------------------------------------
function normalizeProduct(p) {
  return {
    id: p.id,
    name: p.name || '',
    nameEn: p.nameEn || '',
    type: p.type || '',
    unit: p.unit || '',            // may be missing in new format
    price: p.priceCents ?? p.price ?? 0,   // new: priceCents, old: price
    image: p.imageUrl ?? p.image ?? '',    // new: imageUrl, old: image
    keywords: p.keyWords ?? p.keywords ?? [], // new: keyWords, old: keywords
  };
}

// ---------------------------------------------------------------------------
// Fetch products from the server
// ---------------------------------------------------------------------------
async function fetchProducts() {
  try {
    const [productsRes, categoriesRes] = await Promise.all([
      fetch('/api/products'),
      fetch('/api/products/categories')
    ]);

    const productsData = await productsRes.json();
    const categoriesData = await categoriesRes.json();

    if (productsData.success) {
      // Normalize all products so the rest of the code works with consistent fields
      allProducts = productsData.products.map(normalizeProduct);
      filteredProducts = [...allProducts];

      // Populate category checkboxes after products are loaded
      if (categoriesData.success) {
        generateCategoryCheckboxes(categoriesData.categories);
      }

      applyFilters();
    } else {
      console.error('Failed to fetch products:', productsData.error);
    }
  } catch (err) {
    console.error('Error fetching products:', err.message);
    productsGrid.innerHTML = `
      <div class="col-span-full text-center py-16">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">error_outline</span>
        <p class="text-text-muted text-lg">تعذر تحميل المنتجات. تأكد من تشغيل الخادم.</p>
      </div>`;
  }
}

// ---------------------------------------------------------------------------
// Map product types (English from new JSON) to Arabic display names
// The reverse map is used when filtering so selected Arabic categories
// get converted back to the raw type values stored in products.
// ---------------------------------------------------------------------------
const TYPE_DISPLAY_MAP = {
  'dairy': 'ألبان',
  'drink': 'مشروبات',
  'meat': 'لحوم',
  'fruits/vegetable': 'خضار وفواكه',
  'home': 'أغراض منزلية',
  'bakery': 'مخبوزات',
};

// ---------------------------------------------------------------------------
// Generate category checkboxes from API data (for both sidebar and mobile drawer)
// ---------------------------------------------------------------------------
function generateCategoryCheckboxes(categories) {
  const desktopList = document.getElementById('desktop-category-list');
  const mobileList = document.getElementById('mobile-category-list');

  const checkboxHTML = categories.map(cat => {
    const displayName = TYPE_DISPLAY_MAP[cat] || cat;
    // Use the raw type value as the checkbox value so filtering works correctly
    return `
      <li>
        <label class="flex items-center gap-3 cursor-pointer group">
          <input type="checkbox" value="${cat}" class="category-checkbox w-5 h-5 rounded border-outline-variant text-primary focus:ring-primary/20"/>
          <span class="font-body-md text-on-surface group-hover:text-primary transition-colors">${displayName}</span>
        </label>
      </li>
    `;
  }).join('');

  if (desktopList) desktopList.innerHTML = checkboxHTML;
  if (mobileList) mobileList.innerHTML = checkboxHTML;

  // Re-attach change listeners to new checkboxes
  document.querySelectorAll('.category-checkbox').forEach(cb => {
    cb.addEventListener('change', applyFilters);
  });
}

// ---------------------------------------------------------------------------
// Apply search and category filters
// ---------------------------------------------------------------------------
function applyFilters() {
  const searchTerm = (searchInput?.value || searchInputMobile?.value || '').toLowerCase().trim();
  const selectedCategories = getSelectedCategories();

  filteredProducts = allProducts.filter(product => {
    // Category filter
    if (selectedCategories.length > 0 && !selectedCategories.includes(product.type)) {
      return false;
    }

    // Search filter - checks name, type, and keywords
    if (searchTerm) {
      const keywordMatch = product.keywords.some(k => k.toLowerCase().includes(searchTerm));
      const nameMatch = product.name.toLowerCase().includes(searchTerm) ||
                        (product.nameEn && product.nameEn.toLowerCase().includes(searchTerm));
      const typeMatch = product.type.toLowerCase().includes(searchTerm);

      if (!keywordMatch && !nameMatch && !typeMatch) {
        return false;
      }
    }

    return true;
  });

  currentPage = 1;
  renderProducts();
  renderPagination();
}

// ---------------------------------------------------------------------------
// Get selected categories from checkboxes (queries DOM fresh each time)
// ---------------------------------------------------------------------------
function getSelectedCategories() {
  const selected = [];
  document.querySelectorAll('.category-checkbox').forEach(cb => {
    if (cb.checked) {
      selected.push(cb.value);
    }
  });
  return selected;
}

// ---------------------------------------------------------------------------
// Render product cards
// ---------------------------------------------------------------------------
function renderProducts() {
  if (!productsGrid) return;

  const startIndex = (currentPage - 1) * PRODUCTS_PER_PAGE;
  const endIndex = startIndex + PRODUCTS_PER_PAGE;
  const pageProducts = filteredProducts.slice(startIndex, endIndex);

  if (pageProducts.length === 0) {
    productsGrid.innerHTML = `
      <div class="col-span-full text-center py-16">
        <span class="material-symbols-outlined text-6xl text-text-muted mb-4">search_off</span>
        <p class="text-text-muted text-lg mb-2">لا توجد منتجات تطابق بحثك</p>
        <p class="text-text-muted text-sm">حاول استخدام كلمات أخرى أو تصفح الفئات المتاحة</p>
      </div>`;
    return;
  }

  productsGrid.innerHTML = pageProducts.map(product => `
    <div class="bg-surface-white rounded-lg overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.04)] hover:-translate-y-1 hover:shadow-[0px_8px_16px_rgba(0,0,0,0.08)] transition-all duration-300 border border-outline-variant/20 flex flex-col group">
      <div class="relative pt-[100%] bg-surface-container-low">
        <img
          class="absolute inset-0 w-full h-full object-cover"
          src="${product.image}"
          alt="${product.name}"
          loading="lazy"
          onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27400%27 height=%27400%27%3E%3Crect fill=%27%23e0e3e6%27 width=%27400%27 height=%27400%27/%3E%3Ctext fill=%27%235A5E62%27 font-size=%2718%27 font-family=%27sans-serif%27 x=%2750%25%27 y=%2750%25%27 text-anchor=%27middle%27 dy=%27.3em%27%3E${product.name.substring(0, 3)}%3C/text%3E%3C/svg%3E'"
        />
      </div>
      <div class="p-4 flex flex-col flex-grow">
        <h3 class="font-body-md text-body-md text-on-surface font-semibold mb-1 line-clamp-2">${product.name}</h3>
        ${product.unit ? `<p class="font-body-sm text-body-sm text-text-muted mb-4">${product.unit}</p>` : ''}
        <div class="mt-auto flex items-end justify-between">
          <div>
            <div class="font-price-lg text-price-lg text-on-surface">
              ${formatPrice(product.price)}
            </div>
          </div>
          <button
            class="add-to-cart-btn bg-primary hover:bg-primary-container text-on-primary rounded-lg p-2 transition-colors flex items-center justify-center h-10 w-10"
            data-product-id="${product.id}"
            aria-label="أضف للسلة"
          >
            <span class="material-symbols-outlined">add</span>
          </button>
        </div>
      </div>
    </div>
  `).join('');

  // Attach event listeners to "Add to cart" buttons
  document.querySelectorAll('.add-to-cart-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const productId = btn.dataset.productId;
      const product = allProducts.find(p => p.id == productId);
      if (product) {
        addToCart(product);
        // Visual feedback
        btn.classList.add('bg-primary-container', 'scale-110');
        setTimeout(() => {
          btn.classList.remove('bg-primary-container', 'scale-110');
        }, 300);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Render pagination
// ---------------------------------------------------------------------------
function renderPagination() {
  if (!paginationContainer) return;

  const totalPages = Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE);

  if (totalPages <= 1) {
    paginationContainer.innerHTML = '';
    return;
  }

  let html = '';

  // Previous button
  html += `
    <button class="w-10 h-10 flex items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-low transition-colors ${currentPage === 1 ? 'opacity-50 cursor-not-allowed' : ''}"
      data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>
      <span class="material-symbols-outlined">chevron_right</span>
    </button>`;

  // Page numbers
  for (let i = 1; i <= totalPages; i++) {
    html += `
      <button class="w-10 h-10 flex items-center justify-center rounded-lg font-label-md text-label-md transition-colors
        ${i === currentPage
          ? 'bg-primary text-on-primary shadow-sm'
          : 'border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'}"
        data-page="${i}">
        ${i}
      </button>`;
  }

  // Next button
  html += `
    <button class="w-10 h-10 flex items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-low transition-colors ${currentPage === totalPages ? 'opacity-50 cursor-not-allowed' : ''}"
      data-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled' : ''}>
      <span class="material-symbols-outlined">chevron_left</span>
    </button>`;

  paginationContainer.innerHTML = html;

  // Attach pagination click handlers
  paginationContainer.querySelectorAll('button[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      const page = parseInt(btn.dataset.page);
      if (page >= 1 && page <= totalPages) {
        currentPage = page;
        renderProducts();
        renderPagination();
        // Scroll to top of products
        productsGrid?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  fetchProducts();

  // Search input handler (debounced)
  function handleSearch() {
    applyFilters();
  }

  let searchTimeout;
  searchInput?.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(handleSearch, 300);
    // Sync mobile search
    if (searchInputMobile) searchInputMobile.value = searchInput.value;
  });

  searchInputMobile?.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(handleSearch, 300);
    // Sync desktop search
    if (searchInput) searchInput.value = searchInputMobile.value;
  });

  // Category filter change is handled in generateCategoryCheckboxes after checkboxes are created

  // Update cart badge on page load
  updateCartBadge(getCartCount());
});
