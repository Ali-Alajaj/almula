import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import dayjs from 'dayjs';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// Load environment variables FIRST, before anything reads process.env
dotenv.config();

// ---------------------------------------------------------------------------
// OpenRouter model cache
// ---------------------------------------------------------------------------
let openRouterModel = null;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';

// Using a specific free model for reliability (Gemma 4 is excellent at Arabic)
const DEFAULT_FREE_MODEL = 'google/gemma-4-31b-it:free';

async function findFreeOpenRouterModel() {
  if (!OPENROUTER_API_KEY) {
    console.warn('⚠️ OPENROUTER_API_KEY not set in .env - chatbot will not work');
    openRouterModel = DEFAULT_FREE_MODEL;
    return;
  }
  try {
    const response = await fetch('https://openrouter.ai/api/v1/models', {
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`
      }
    });
    if (!response.ok) {
      console.warn(`⚠️ OpenRouter models API returned ${response.status}, using openrouter/free as fallback`);
      openRouterModel = DEFAULT_FREE_MODEL;
      return;
    }
    const data = await response.json();

    // Filter to free models that are actual chat models (not safety/guard models)
    const EXCLUDED_KEYWORDS = ['guard', 'safety', 'moderation', 'classifier', 'reward'];
    let freeModels = (data.data || []).filter(m => {
      const pricing = m.pricing || {};
      const isFree = String(pricing.prompt) === '0' && String(pricing.completion) === '0';
      const isChatModel = !EXCLUDED_KEYWORDS.some(kw => m.id.toLowerCase().includes(kw));
      return isFree && isChatModel;
    });

    if (freeModels.length > 0) {
      // Prefer known reliable chat models
      const PREFERRED = ['gemma', 'gemini', 'mistral', 'llama', 'phi', 'deepseek'];
      const ranked = [...freeModels].sort((a, b) => {
        const aPref = PREFERRED.findIndex(p => a.id.includes(p));
        const bPref = PREFERRED.findIndex(p => b.id.includes(p));
        const aRank = aPref === -1 ? 999 : aPref;
        const bRank = bPref === -1 ? 999 : bPref;
        if (aRank !== bRank) return aRank - bRank;
        return (b.context_length || 0) - (a.context_length || 0);
      });
      openRouterModel = ranked[0].id;
      console.log(`🤖 Found ${freeModels.length} free chat models, using: ${openRouterModel}`);
    } else {
      openRouterModel = DEFAULT_FREE_MODEL;
      console.log(`🤖 No safe free models found, using ${DEFAULT_FREE_MODEL}`);
    }
  } catch (err) {
    console.error('❌ Failed to fetch OpenRouter models:', err.message);
    openRouterModel = DEFAULT_FREE_MODEL;
    console.log(`🤖 Falling back to ${DEFAULT_FREE_MODEL}`);
  }
}

const app = express();
const PORT = process.env.PORT || 5000;

// Get current directory (ES module equivalent of __dirname)
const __dirname = dirname(fileURLToPath(import.meta.url));

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Support larger payloads for maps data
app.use(express.static(join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Normalize a product object so it always has consistent field names
// The new JSON format uses: priceCents, imageUrl, keyWords (capital W), no unit
// The old format used: price, image, keywords (lowercase), unit
// We map them all to a consistent set before using them anywhere.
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

// ---------------------------------------------------------------------------
// Load products from products.json
// ---------------------------------------------------------------------------
let products = [];
try {
  const productsRaw = readFileSync(join(__dirname, 'products.json'), 'utf-8');
  const rawProducts = JSON.parse(productsRaw);
  // Normalize immediately so all downstream code uses consistent field names
  products = rawProducts.map(normalizeProduct);
  console.log(`✅ Loaded ${products.length} products`);
} catch (err) {
  console.error('❌ Failed to load products.json:', err.message);
  process.exit(1);
}


// ---------------------------------------------------------------------------
// API: GET /api/products
// Query params:
//   search  - search term (checks name, type, keywords)
//   type    - filter by product type/category
// ---------------------------------------------------------------------------
app.get('/api/products', (req, res) => {
  try {
    let { search, type } = req.query;
    let filteredProducts = [...products];

    // Filter by type/category
    if (type) {
      const types = Array.isArray(type) ? type : [type];
      filteredProducts = filteredProducts.filter(p => types.includes(p.type));
    }

    // Search by name, type, or keywords
    if (search && search.trim()) {
      const searchTerm = search.trim().toLowerCase();
      filteredProducts = filteredProducts.filter(p => {
        // Check 1: search term exists in keywords
        const keywordMatch = p.keywords.some(k => k.toLowerCase().includes(searchTerm));

        // Check 2: search term exists in the name (or name contains search term)
        const nameMatch = p.name.toLowerCase().includes(searchTerm) ||
                          (p.nameEn && p.nameEn.toLowerCase().includes(searchTerm));

        // Check 3: search term exists in the type
        const typeMatch = p.type.toLowerCase().includes(searchTerm);

        return keywordMatch || nameMatch || typeMatch;
      });
    }

    res.json({ success: true, products: filteredProducts });
  } catch (err) {
    console.error('❌ Error fetching products:', err.message);
    res.status(500).json({ success: false, error: 'حدث خطأ في جلب المنتجات' });
  }
});

// ---------------------------------------------------------------------------
// API: GET /api/products/categories
// ---------------------------------------------------------------------------
app.get('/api/products/categories', (req, res) => {
  try {
    const categories = [...new Set(products.map(p => p.type))];
    res.json({ success: true, categories });
  } catch (err) {
    console.error('❌ Error fetching categories:', err.message);
    res.status(500).json({ success: false, error: 'حدث خطأ في جلب الفئات' });
  }
});

// ---------------------------------------------------------------------------
// API: POST /api/orders - Create a new order
// Body:
//   items       - array of { id, name, price, quantity, unit, image }
//   customer    - { name, phone, description }
//   location    - { lat, lng, address }
// ---------------------------------------------------------------------------
app.post('/api/orders', (req, res) => {
  try {
    const { items, customer, location } = req.body;

    // ======================================================================
    // Validation - ensure all required fields are present and valid
    // ======================================================================
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'يجب إضافة عنصر واحد على الأقل إلى الطلب'
      });
    }

    if (!customer || !customer.name || !customer.phone || !customer.description) {
      return res.status(400).json({
        success: false,
        error: 'يرجى إكمال جميع معلومات العميل (الاسم، رقم الهاتف، وصف الموقع)'
      });
    }

    if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
      return res.status(400).json({
        success: false,
        error: 'يرجى تحديد موقع التوصيل على الخريطة'
      });
    }

    // Validate phone number (simple check for Saudi numbers)
    const phoneClean = customer.phone.replace(/[\s\-\(\)]/g, '');
    if (phoneClean.length < 9) {
      return res.status(400).json({
        success: false,
        error: 'رقم الهاتف غير صالح، يرجى إدخال رقم صحيح'
      });
    }

    // Validate items structure
    for (const item of items) {
      if (!item.id || !item.name || typeof item.price !== 'number' || !item.quantity || item.quantity < 1) {
        return res.status(400).json({
          success: false,
          error: `بيانات المنتج "${item.name || 'غير معروف'}" غير صالحة`
        });
      }
    }

    // ======================================================================
    // Calculate totals using safe integer arithmetic
    // ======================================================================
    let subtotalCents = 0;
    const processedItems = items.map(item => {
      // item.price is already in the base unit (e.g., 2500 for 2.500 ر.س)
      const itemTotal = item.price * item.quantity;
      subtotalCents += itemTotal;
      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        price: item.price,
        quantity: item.quantity,
        image: item.image || '',
        total: itemTotal
      };
    });

    const taxPercent = 8;
    const taxCents = Math.round((subtotalCents * taxPercent) / 100);
    const totalCents = subtotalCents + taxCents;

    // Calculate delivery time based on distance from store
    // Store location from environment variables
    const storeLat = parseFloat(process.env.STORE_LAT) || 26.6482717;
    const storeLng = parseFloat(process.env.STORE_LNG) || 49.9646123;

    // Haversine formula to calculate distance between two coordinates
    const R = 6371000; // Earth's radius in meters
    const dLat = (location.lat - storeLat) * Math.PI / 180;
    const dLng = (location.lng - storeLng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(storeLat * Math.PI / 180) * Math.cos(location.lat * Math.PI / 180) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceMeters = R * c; // Distance in meters

    // Delivery time: 10 minutes preparation + 1 minute per 200 meters travel
    const prepTimeMinutes = 10;
    const travelTimeMinutes = Math.ceil(distanceMeters / 200);
    const totalDeliveryMinutes = prepTimeMinutes + travelTimeMinutes;

    // Order timestamps
    const now = dayjs();
    const orderTime = now.toISOString();
    const deliveryTime = now.add(totalDeliveryMinutes, 'minute').toISOString();

    // Create order ID
    const orderId = 'MS-' + Math.random().toString(36).substring(2, 10).toUpperCase();

    // Build order object
    const order = {
      id: orderId,
      items: processedItems,
      customer: {
        name: customer.name,
        phone: customer.phone,
        description: customer.description
      },
      location: {
        lat: location.lat,
        lng: location.lng,
        address: location.address || ''
      },
      distanceMeters: Math.round(distanceMeters),
      summary: {
        subtotal: subtotalCents,
        taxPercent: taxPercent,
        tax: taxCents,
        total: totalCents
      },
      timestamps: {
        ordered: orderTime,
        estimatedDelivery: deliveryTime
      },
      status: 'preparing', // preparing -> delivering -> delivered
      createdAt: now.valueOf()
    };

    // Orders are saved to localStorage on the client side
    // The server only validates, calculates, and returns the order data
    res.status(201).json({ success: true, order });
  } catch (err) {
    console.error('❌ Error creating order:', err.message);
    res.status(500).json({ success: false, error: 'حدث خطأ أثناء إنشاء الطلب' });
  }
});



// ---------------------------------------------------------------------------
// API: POST /api/chat - Chatbot endpoint via OpenRouter
// Body: { messages: [{ role: 'user'|'assistant', content: string }] }
// ---------------------------------------------------------------------------
app.post('/api/chat', async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ success: false, error: 'الرسائل مطلوبة' });
    }

    if (!OPENROUTER_API_KEY) {
      return res.status(500).json({ success: false, error: 'مفتاح API غير مضبوط - يرجى إضافة OPENROUTER_API_KEY في ملف .env' });
    }

    // Build compact product list (includes id and image for the [ORDER:] token)
    const productList = products.map(p =>
      `[id:${p.id}] ${p.name} - ${(p.price / 100).toFixed(2)} ر.س - ${p.image}`
    ).join('\n');

    const systemPrompt = `أنت كاشير في متجر "الملا".

معلومات المتجر:
- مفتوح 24 ساعة
- الموقع: صفوى، شارع الخزان، قريب من مسجد الإمام الهادي

المنتجات والأسعار:
${productList}

اتبع هذه الخطوات بالترتيب:

الخطوة 1: الزبون يطلب منتجات. كرر الطلب مع الأسعار.
مثال: الزبون قال "6 زبادي" → ردك: "6 علب زبادي كامل الدسم = 36 ريال، قهوة سعودية = 25 ريال. تحتاج شي ثاني؟"

الخطوة 2: إذا قال "لا" أو "خلاص"، اعرض ملخص الطلب:
"الطلب: زبادي كامل الدسم × 6 = 36 ريال، قهوة سعودية × 1 = 25 ريال
المجموع: 61 ريال. هل هذا طلبك النهائي؟"

الخطوة 3: إذا أكد وقال "نعم" أو "أكد" أو "تمام" أو "خلاص"، أضف فوراً في نهاية رسالتك:
[ORDER:{"items":[{"id":"...","name":"...","price":...,"quantity":...,"image":"..."}],"total":...}]
- لا تسأل "هل هذا طلبك النهائي؟" مرة أخرى بعد التأكيد.
- لا تعرض ملخص الطلب مرة أخرى بعد التأكيد.
- السعر والtotal بالهللة (مثلاً 12 ريال = 1200)
- استخدم id و image و name من القائمة أعلاه
- لا تضف أي مسافات أو أسطر أو نص آخر قبل أو بعد [ORDER:...]
- اكتب الوسم بالضبط هكذا: [ORDER:{  بدون مسافة بعد النقطتين وبدون مسافة قبل القوس}

⚠️ قواعد:
- لا تكتب IDs أو JSON في كلامك للزبون.
- اكتب كلام عادي فيه اسم المنتج × الكمية = السعر.
- اسأل "تحتاج شي ثاني؟" مرة واحدة فقط.
- اسأل "هل هذا طلبك النهائي؟" مرة واحدة فقط.
- إذا الزبون قال لا، اسأله ماذا يريد تعديل.

أمثلة لردودك:
- "6 زبادي = 36 ريال، قهوة = 25 ريال. تحتاج شي ثاني؟"
- "طلبك: زبادي × 6 = 36 ريال، قهوة × 1 = 25 ريال. المجموع 61 ريال. هل هذا طلبك النهائي؟"
- بعد التأكيد: أضف [ORDER:...] في نهاية الرد ولا تكتب شي غيره`;

    // Use cached model (defaults to google/gemma-4-31b-it:free - excellent at Arabic)
    const model = openRouterModel || DEFAULT_FREE_MODEL;

    console.log(`🤖 Sending to model: ${model}`);

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'http://localhost:5000',
        'X-Title': 'Almula Store'
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages
        ],
        temperature: 0.7,
        max_tokens: 2000
      })
    });

    const data = await response.json();

    if (data.error) {
      console.error('❌ OpenRouter error:', JSON.stringify(data.error).substring(0, 500));
      return res.status(500).json({ success: false, error: data.error.message || 'خطأ من مزود الذكاء الاصطناعي' });
    }

    const reply = data.choices?.[0]?.message?.content || '';
    console.log(`🤖 Model replied (first 200 chars): "${reply.substring(0, 200)}"`);
    console.log(`🤖 Full response keys: ${Object.keys(data).join(', ')}`);

    if (!reply) {
      return res.status(500).json({ success: false, error: 'لم يتم الحصول على رد من المساعد' });
    }

    res.json({ success: true, reply });
  } catch (err) {
    console.error('❌ Chat error:', err.message);
    res.status(500).json({ success: false, error: 'حدث خطأ في معالجة الطلب' });
  }
});

// ---------------------------------------------------------------------------
// 404 handler for unknown API routes
// ---------------------------------------------------------------------------
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, error: 'المسار غير موجود' });
});

// ---------------------------------------------------------------------------
// Start the server
// ---------------------------------------------------------------------------
async function startServer() {
  console.log(`\n🚀 Almula Online Store`);
  console.log(`📍 Store location: ${process.env.STORE_LAT}, ${process.env.STORE_LNG}`);

  // Find a free OpenRouter model BEFORE the server accepts any requests,
  // so the very first chat message doesn't hit a race condition.
  await findFreeOpenRouterModel();

  app.listen(PORT, () => {
    console.log(`📡 Running on: http://localhost:${PORT}`);
    console.log('');
  });
}

startServer();
