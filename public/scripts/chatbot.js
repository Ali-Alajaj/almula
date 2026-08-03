/**
 * chatbot.js - AI Chatbot for Almula Store
 *
 * Injects a floating chatbot button (blue circle, bottom-right) and a centered
 * chat window. Users can ask about products, place orders, and confirm them.
 * Uses OpenRouter API via the backend proxy at POST /api/chat.
 * Detects [ORDER:...] tokens in AI responses to trigger the checkout form.
 *
 * Added as a regular <script> (not module) on every page.
 */

(function () {
  'use strict';

  // ============================================================
  // STATE
  // ============================================================
  let isOpen = false;
  let isSending = false;
  let messages = []; // { role: 'user'|'assistant'|'system', content: string }
  let pendingOrderData = null; // parsed { items, total } from [ORDER:...]
  let isOrderFormVisible = false; // guard against rendering duplicate forms

  // Store location and user-selected delivery location (for map)
  const CHAT_STORE_LAT = 26.6482717;
  const CHAT_STORE_LNG = 49.9646123;
  let chatUserLat = CHAT_STORE_LAT + 0.002; // slightly offset as default
  let chatUserLng = CHAT_STORE_LNG + 0.002;

  // localStorage key for chat persistence
  const CHAT_STORAGE_KEY = 'almula_chat_messages';
  // localStorage key for a pending (not-yet-submitted) order form
  const CHAT_PENDING_ORDER_KEY = 'almula_chat_pending_order';

  // ============================================================
  // INJECT CSS
  // ============================================================
  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      /* ─── Chatbot Toggle Button ─── */
      #almula-chat-toggle {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 9999;
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: #2563eb;
        color: #fff;
        border: none;
        box-shadow: 0 4px 20px rgba(37, 99, 235, 0.4);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      #almula-chat-toggle:hover {
        transform: scale(1.08);
        box-shadow: 0 6px 28px rgba(37, 99, 235, 0.55);
      }
      #almula-chat-toggle:active {
        transform: scale(0.95);
      }
      #almula-chat-toggle .icon-bot {
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #almula-chat-toggle .icon-close {
        display: none;
        font-size: 28px;
        line-height: 1;
      }
      #almula-chat-toggle.is-open .icon-bot { display: none; }
      #almula-chat-toggle.is-open .icon-close { display: block; }

      /* ─── Tooltip bubble above toggle button ─── */
      #almula-chat-tooltip {
        position: fixed;
        bottom: 92px;
        right: 24px;
        z-index: 9998;
        background: #1e293b;
        color: #fff;
        padding: 10px 16px;
        border-radius: 12px;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 13px;
        line-height: 1.5;
        box-shadow: 0 4px 16px rgba(0,0,0,0.2);
        opacity: 0;
        transform: translateY(10px);
        transition: opacity 0.4s ease, transform 0.4s ease;
        pointer-events: none;
        white-space: nowrap;
        direction: rtl;
      }
      #almula-chat-tooltip::after {
        content: '';
        position: absolute;
        bottom: -8px;
        right: 22px;
        width: 0;
        height: 0;
        border-left: 8px solid transparent;
        border-right: 8px solid transparent;
        border-top: 8px solid #1e293b;
      }
      #almula-chat-tooltip.is-visible {
        opacity: 1;
        transform: translateY(0);
      }

      /* ─── Gentle shake animation ─── */
      @keyframes almulaShake {
        0%, 100% { transform: translateX(0); }
        10%, 90% { transform: translateX(-2px); }
        20%, 80% { transform: translateX(2px); }
        30%, 50%, 70% { transform: translateX(-3px); }
        40%, 60% { transform: translateX(3px); }
      }
      #almula-chat-toggle.is-shaking {
        animation: almulaShake 1s ease-in-out 3;
      }

      /* ─── Chat Window Overlay ─── */
      #almula-chat-overlay {
        position: fixed;
        inset: 0;
        z-index: 9998;
        background: rgba(0, 0, 0, 0.4);
        backdrop-filter: blur(4px);
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.3s ease, visibility 0.3s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      #almula-chat-overlay.is-visible {
        opacity: 1;
        visibility: visible;
      }

      /* ─── Chat Window ─── */
      #almula-chat-window {
        width: 100%;
        max-width: 500px;
        height: min(85vh, 680px);
        background: #fff;
        border-radius: 20px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.25);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        transform: scale(0.9) translateY(20px);
        transition: transform 0.3s ease;
        position: relative;
      }
      #almula-chat-overlay.is-visible #almula-chat-window {
        transform: scale(1) translateY(0);
      }

      /* ─── Header ─── */
      #almula-chat-header {
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #fff;
        padding: 16px 20px;
        display: flex;
        align-items: center;
        gap: 12px;
        flex-shrink: 0;
      }
      #almula-chat-header .avatar {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: rgba(255,255,255,0.2);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 22px;
        flex-shrink: 0;
      }
      #almula-chat-header .info { flex-grow: 1; }
      #almula-chat-header .info h3 {
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 15px;
        font-weight: 700;
        margin: 0;
        line-height: 1.3;
      }
      #almula-chat-header .info p {
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 11px;
        opacity: 0.85;
        margin: 0;
        line-height: 1.3;
      }
      #almula-chat-header .close-btn {
        background: none;
        border: none;
        color: #fff;
        cursor: pointer;
        font-size: 24px;
        padding: 4px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        transition: background 0.2s;
      }
      #almula-chat-header .close-btn:hover {
        background: rgba(255,255,255,0.15);
      }
      #almula-chat-header .clear-btn {
        background: rgba(255,255,255,0.15);
        border: none;
        color: #fff;
        cursor: pointer;
        font-size: 12px;
        padding: 6px 10px;
        border-radius: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
        font-family: 'Noto Kufi Arabic', sans-serif;
        white-space: nowrap;
        font-weight: 600;
        margin-left: 4px;
      }
      #almula-chat-header .clear-btn:hover {
        background: rgba(255,255,255,0.3);
        transform: scale(1.05);
        box-shadow: 0 2px 8px rgba(0,0,0,0.15);
      }
      #almula-chat-header .clear-btn:active {
        transform: scale(0.95);
      }
      #almula-chat-header .clear-btn svg {
        width: 15px;
        height: 15px;
        flex-shrink: 0;
      }

      /* ─── Clear Chat Confirmation Modal ─── */
      #almula-clear-modal {
        position: fixed;
        inset: 0;
        z-index: 10000;
        background: rgba(0, 0, 0, 0.5);
        backdrop-filter: blur(4px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      #almula-clear-modal.is-visible {
        display: flex;
      }
      #almula-clear-modal .clear-dialog {
        background: #fff;
        border-radius: 16px;
        padding: 28px 24px 20px;
        max-width: 360px;
        width: 100%;
        text-align: center;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        font-family: 'Noto Kufi Arabic', sans-serif;
        direction: rtl;
      }
      #almula-clear-modal .clear-dialog h3 {
        margin: 0 0 10px;
        font-size: 17px;
        font-weight: 700;
        color: #191c1e;
      }
      #almula-clear-modal .clear-dialog p {
        margin: 0 0 20px;
        font-size: 13px;
        color: #5a5e62;
        line-height: 1.7;
      }
      #almula-clear-modal .clear-dialog .dialog-btns {
        display: flex;
        gap: 10px;
      }
      #almula-clear-modal .clear-dialog .dialog-btns button {
        flex: 1;
        padding: 10px;
        border-radius: 10px;
        border: none;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.2s, transform 0.15s;
      }
      #almula-clear-modal .clear-dialog .dialog-btns button:active {
        transform: scale(0.97);
      }
      #almula-clear-modal .clear-dialog .btn-cancel-dialog {
        background: #f0f2f5;
        color: #5a5e62;
      }
      #almula-clear-modal .clear-dialog .btn-cancel-dialog:hover {
        background: #e0e3e6;
      }
      #almula-clear-modal .clear-dialog .btn-confirm-clear {
        background: #dc2626;
        color: #fff;
      }
      #almula-clear-modal .clear-dialog .btn-confirm-clear:hover {
        background: #b91c1c;
      }

      /* ─── Messages Area ─── */
      #almula-chat-messages {
        flex-grow: 1;
        overflow-y: auto;
        padding: 16px 16px 8px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        background: #f7f9fc;
        scroll-behavior: smooth;
      }
      #almula-chat-messages::-webkit-scrollbar {
        width: 4px;
      }
      #almula-chat-messages::-webkit-scrollbar-thumb {
        background: #c4c7c9;
        border-radius: 4px;
      }

      /* ─── Message Bubbles ─── */
      .almula-msg {
        max-width: 88%;
        padding: 10px 14px;
        border-radius: 16px;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 14px;
        line-height: 1.6;
        word-wrap: break-word;
        animation: msgIn 0.25s ease-out;
      }
      @keyframes msgIn {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .almula-msg.user {
        align-self: flex-end;
        background: #2563eb;
        color: #fff;
        border-bottom-left-radius: 4px;
      }
      .almula-msg.assistant {
        align-self: flex-start;
        background: #fff;
        color: #191c1e;
        border: 1px solid #e0e3e6;
        border-bottom-right-radius: 4px;
        box-shadow: 0 1px 4px rgba(0,0,0,0.04);
      }
      .almula-msg.assistant strong {
        color: #2563eb;
      }

      /* ─── Typing Indicator ─── */
      .almula-typing {
        align-self: flex-start;
        display: flex;
        gap: 5px;
        padding: 14px 18px;
        background: #fff;
        border: 1px solid #e0e3e6;
        border-radius: 16px;
        border-bottom-right-radius: 4px;
      }
      .almula-typing span {
        width: 8px;
        height: 8px;
        background: #2563eb;
        border-radius: 50%;
        animation: typingBounce 1.2s infinite ease-in-out;
      }
      .almula-typing span:nth-child(2) { animation-delay: 0.2s; }
      .almula-typing span:nth-child(3) { animation-delay: 0.4s; }
      @keyframes typingBounce {
        0%, 60%, 100% { transform: translateY(0); }
        30% { transform: translateY(-8px); }
      }

      /* ─── Input Area ─── */
      #almula-chat-input-area {
        padding: 12px 16px 16px;
        background: #fff;
        border-top: 1px solid #e0e3e6;
        display: flex;
        gap: 8px;
        flex-shrink: 0;
      }
      #almula-chat-input-area input {
        flex-grow: 1;
        border: 1px solid #d0d3d6;
        border-radius: 24px;
        padding: 10px 16px;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 14px;
        outline: none;
        transition: border-color 0.2s;
      }
      #almula-chat-input-area input:focus {
        border-color: #2563eb;
      }
      #almula-chat-input-area input::placeholder {
        color: #9a9ea1;
      }
      #almula-chat-send {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: #2563eb;
        color: #fff;
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        flex-shrink: 0;
        transition: background 0.2s, transform 0.15s;
      }
      #almula-chat-send:hover {
        background: #1d4ed8;
      }
      #almula-chat-send:active {
        transform: scale(0.92);
      }
      #almula-chat-send:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }

      /* ─── Order Form (rendered inside chat) ─── */
      .almula-order-summary {
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 12px;
        padding: 12px;
        margin: 8px 0;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 13px;
        line-height: 1.6;
        color: #191c1e;
      }
      .almula-order-summary .item-row {
        display: flex;
        justify-content: space-between;
        padding: 4px 0;
        border-bottom: 1px dashed #93c5fd;
      }
      .almula-order-summary .item-row:last-child {
        border-bottom: none;
      }
      .almula-order-form {
        background: #fff;
        border: 2px solid #2563eb;
        border-radius: 16px;
        padding: 16px;
        margin: 8px 0;
        font-family: 'Noto Kufi Arabic', sans-serif;
      }
      .almula-order-form h4 {
        margin: 0 0 12px;
        font-size: 15px;
        font-weight: 700;
        color: #2563eb;
        text-align: center;
      }
      .almula-order-form input,
      .almula-order-form textarea {
        width: 100%;
        padding: 10px 12px;
        border: 1px solid #d0d3d6;
        border-radius: 10px;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 14px;
        margin-bottom: 10px;
        outline: none;
        transition: border-color 0.2s;
        box-sizing: border-box;
      }
      .almula-order-form input:focus,
      .almula-order-form textarea:focus {
        border-color: #2563eb;
      }
      .almula-order-form textarea {
        resize: vertical;
        min-height: 60px;
      }
      .almula-order-form .form-btns {
        display: flex;
        gap: 8px;
      }
      .almula-order-form .form-btns button {
        flex: 1;
        padding: 10px;
        border-radius: 10px;
        border: none;
        font-family: 'Noto Kufi Arabic', sans-serif;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.2s, transform 0.15s;
      }
      .almula-order-form .form-btns button:active {
        transform: scale(0.97);
      }
      .almula-order-form .btn-confirm {
        background: #2563eb;
        color: #fff;
      }
      .almula-order-form .btn-confirm:hover {
        background: #1d4ed8;
      }
      .almula-order-form .btn-confirm:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .almula-order-form .btn-cancel {
        background: #f0f2f5;
        color: #5a5e62;
      }
      .almula-order-form .btn-cancel:hover {
        background: #e0e3e6;
      }

      /* ─── Responsive ─── */
      @media (max-width: 540px) {
        #almula-chat-toggle {
          bottom: 16px;
          right: 16px;
          width: 52px;
          height: 52px;
        }
        #almula-chat-window {
          max-width: 100%;
          height: 100vh;
          height: 100dvh;
          border-radius: 0;
        }
        #almula-chat-overlay {
          padding: 0;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ============================================================
  // INJECT HTML
  // ============================================================
  function injectHTML() {
    const html = `
      <div id="almula-chat-tooltip">💬 تحدث مع المساعد الذكي</div>
      <button id="almula-chat-toggle" aria-label="فتح المساعد الذكي">
        <span class="icon-bot">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
        </span>
        <span class="icon-close">✕</span>
      </button>
      <div id="almula-chat-overlay">
        <div id="almula-chat-window">
          <div id="almula-chat-header">
            <div class="avatar">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                <path d="M9 10h.01M15 10h.01M12 14c.5 0 1-.2 1.5-.5S14.5 13 15 13"/>
              </svg>
            </div>
            <div class="info">
              <h3>مساعد الملا</h3>
              <p>متصل 🟢</p>
            </div>
            <button class="clear-btn" id="almula-chat-clear" aria-label="مسح المحادثة" title="مسح المحادثة">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                <line x1="10" y1="11" x2="10" y2="17"/>
                <line x1="14" y1="11" x2="14" y2="17"/>
              </svg>
              مسح
            </button>
            <button class="close-btn" id="almula-chat-close" aria-label="إغلاق">✕</button>
          </div>
          <div id="almula-chat-messages">
            <div class="almula-msg assistant">
              👋 مرحباً بك في <strong>متجر الملا</strong>!<br>
              يمكنني مساعدتك في:<br>
              • الاستفسار عن المنتجات والأسعار<br>
              • إنشاء طلب جديد وتأكيده<br>
              • معلومات عن المتجر<br><br>
              كيف يمكنني مساعدتك اليوم؟
            </div>
          </div>
          <div id="almula-chat-input-area">
            <input id="almula-chat-input" type="text" placeholder="اكتب رسالتك..." autocomplete="off">
            <button id="almula-chat-send" aria-label="إرسال">➤</button>
          </div>
        </div>
      <div id="almula-clear-modal">
        <div class="clear-dialog">
          <h3>مسح المحادثة</h3>
          <p>سيتم حذف جميع الرسائل والمحادثة الحالية بالكامل.<br>هل أنت متأكد من المتابعة؟</p>
          <div class="dialog-btns">
            <button class="btn-cancel-dialog" id="almula-clear-cancel">إلغاء</button>
            <button class="btn-confirm-clear" id="almula-clear-confirm">مسح المحادثة</button>
          </div>
        </div>
      </div>
    `;
    const wrapper = document.createElement('div');
    wrapper.id = 'almula-chat-root';
    wrapper.innerHTML = html;
    document.body.appendChild(wrapper);
  }

  // ============================================================
  // HELPERS
  // ============================================================
  function formatPrice(cents) {
    return (cents / 100).toFixed(2) + ' ر.س';
  }

  function addMessage(role, content) {
    messages.push({ role, content });
    const container = document.getElementById('almula-chat-messages');
    const div = document.createElement('div');
    div.className = `almula-msg ${role}`;
    div.innerHTML = content.replace(/\n/g, '<br>');
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    // Save to localStorage on every new message
    saveMessagesToStorage();
  }

  function showTyping() {
    const container = document.getElementById('almula-chat-messages');
    const div = document.createElement('div');
    div.className = 'almula-typing';
    div.id = 'almula-typing-indicator';
    div.innerHTML = '<span></span><span></span><span></span>';
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function hideTyping() {
    const el = document.getElementById('almula-typing-indicator');
    if (el) el.remove();
  }

  // ============================================================
  // LOCALSTORAGE PERSISTENCE
  // ============================================================
  function saveMessagesToStorage() {
    try {
      const savable = messages.filter(m => m.role === 'user' || m.role === 'assistant');
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(savable));
    } catch (e) {
      console.warn('Failed to save chat messages:', e);
    }
  }

  function loadMessagesFromStorage() {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
    } catch (e) {
      console.warn('Failed to load chat messages:', e);
      return [];
    }
  }

  function renderSavedMessages(savedMessages) {
    if (!savedMessages || savedMessages.length === 0) return;
    const container = document.getElementById('almula-chat-messages');
    // Clear the default welcome message
    container.innerHTML = '';
    savedMessages.forEach(msg => {
      const div = document.createElement('div');
      div.className = `almula-msg ${msg.role}`;
      div.innerHTML = msg.content.replace(/\n/g, '<br>');
      container.appendChild(div);
    });
    container.scrollTop = container.scrollHeight;
  }

  // ── Pending order persistence (so the form survives page refresh) ──
  function savePendingOrderToStorage() {
    try {
      if (pendingOrderData) {
        localStorage.setItem(CHAT_PENDING_ORDER_KEY, JSON.stringify(pendingOrderData));
      } else {
        localStorage.removeItem(CHAT_PENDING_ORDER_KEY);
      }
    } catch (e) {
      console.warn('Failed to save pending order:', e);
    }
  }

  function loadPendingOrderFromStorage() {
    try {
      const saved = localStorage.getItem(CHAT_PENDING_ORDER_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) return parsed;
      return null;
    } catch (e) {
      console.warn('Failed to load pending order:', e);
      return null;
    }
  }

  function clearPendingOrderFromStorage() {
    try {
      localStorage.removeItem(CHAT_PENDING_ORDER_KEY);
    } catch (e) {
      console.warn('Failed to clear pending order:', e);
    }
  }

  /**
   * Single getCurrentPosition call: requests permission (if needed) AND returns
   * the user's position in one step. Avoids the double-call race where a second
   * getCurrentPosition right after the browser prompt could fail to resolve,
   * leaving the order form unrendered after the user clicks Allow.
   */
  function getChatLocation() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ granted: false, state: 'unavailable', lat: CHAT_STORE_LAT + 0.002, lng: CHAT_STORE_LNG + 0.002 });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ granted: true, state: 'granted', lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve({ granted: false, state: 'denied', lat: CHAT_STORE_LAT + 0.002, lng: CHAT_STORE_LNG + 0.002 })
      );
    });
  }

  /** Safe wrapper around the shared geolocation-permission check. */
  async function safeCheckGeolocation() {
    try {
      if (typeof window.checkGeolocationState === 'function') {
        return await window.checkGeolocationState();
      }
    } catch (e) {
      console.warn('Geolocation state check failed:', e);
    }
    return 'denied';
  }

  // Location denied instructions HTML (placed INSIDE the form, not as a separate message)
  const CHAT_LOCATION_DENIED_HTML = `
    <div style="text-align:center;padding:16px 4px;">
      <div style="font-size:36px;margin-bottom:8px;">⚠️</div>
      <h4 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#191c1e;">الموقع غير مفعل</h4>
      <p style="margin:0 0 12px;font-size:12px;color:#5a5e62;line-height:1.8;">
        يجب السماح بالوصول إلى موقعك لإتمام الطلب.<br>
        اختر جهازك أدناه لمعرفة كيفية التفعيل:
      </p>
      <div style="text-align:right;font-size:12px;line-height:2;margin:0 auto;">
        <details style="margin-bottom:6px;background:#f8fafc;border-radius:8px;padding:8px 10px;cursor:pointer;">
          <summary style="font-weight:700;color:#2563eb;">الآيفون (Safari)</summary>
          <div style="padding:6px 4px 0;font-size:11px;line-height:2;">
            <div><strong>1. تأكد أن خدمات الموقع مفعلة</strong></div>
            <div style="margin-right:8px;">- الإعدادات ← الخصوصية والأمان ← خدمات الموقع ← شغّلها</div>
            <br>
            <div><strong>2. اسمح لـ Safari</strong></div>
            <div style="margin-right:8px;">- الإعدادات ← الخصوصية ← خدمات الموقع ← Safari ← أثناء الاستخدام</div>
            <br>
            <div><strong>3. إعدادات Safari</strong></div>
            <div style="margin-right:8px;">- الإعدادات ← Safari ← إعدادات المواقع ← الموقع ← السماح</div>
            <br>
            <div><strong>4. إذا سبق الرفض</strong></div>
            <div style="margin-right:8px;">- aA في شريط العنوان ← إعدادات الموقع ← الموقع ← السماح</div>
            <br>
            <div><strong>5. أعد تشغيل Safari وحمّل الصفحة</strong></div>
            <div style="color:#5a5e62;margin-top:4px;">Chrome للآيفون: الإعدادات ← الخصوصية ← خدمات الموقع ← Chrome</div>
          </div>
        </details>
        <details style="margin-bottom:6px;background:#f8fafc;border-radius:8px;padding:8px 10px;cursor:pointer;">
          <summary style="font-weight:700;color:#2563eb;">أندرويد (Chrome)</summary>
          <div style="padding:6px 4px 0;font-size:11px;line-height:2;">
            الإعدادات ← التطبيقات ← Chrome ← الأذونات ← الموقع ← السماح ← أعد تحميل الصفحة
          </div>
        </details>
        <details style="margin-bottom:6px;background:#f8fafc;border-radius:8px;padding:8px 10px;cursor:pointer;">
          <summary style="font-weight:700;color:#2563eb;">الكمبيوتر (Chrome / Edge)</summary>
          <div style="padding:6px 4px 0;font-size:11px;line-height:2;">
            القفل ← إعدادات الموقع ← الموقع ← السماح ← أعد تحميل الصفحة
          </div>
        </details>
        <details style="margin-bottom:6px;background:#f8fafc;border-radius:8px;padding:8px 10px;cursor:pointer;">
          <summary style="font-weight:700;color:#2563eb;">فايرفوكس (Firefox)</summary>
          <div style="padding:6px 4px 0;font-size:11px;line-height:2;">
            القفل ← تعديل الأذونات ← الموقع ← السماح ← أعد تحميل الصفحة
          </div>
        </details>
        <details style="background:#f8fafc;border-radius:8px;padding:8px 10px;cursor:pointer;">
          <summary style="font-weight:700;color:#2563eb;">سافاري (Mac)</summary>
          <div style="padding:6px 4px 0;font-size:11px;line-height:2;">
            Safari ← الإعدادات ← المواقع الإلكترونية ← خدمات الموقع ← السماح ← أعد تحميل الصفحة
          </div>
        </details>
      </div>
      <button onclick="location.reload()" style="
        margin-top:12px;background:#2563eb;color:#fff;border:none;border-radius:8px;
        padding:10px 24px;font-size:12px;font-weight:600;cursor:pointer;
        font-family:'Noto Kufi Arabic',sans-serif;
      ">إعادة تحميل الصفحة</button>
    </div>`;

  // ============================================================
  // DETECT [ORDER:...] IN AI RESPONSE
  // Uses brace-counting to find JSON regardless of whitespace/newlines.
  // ============================================================
  function extractOrderToken(text) {
    // Case-insensitive marker match (models sometimes write [order: or [Order:)
    const lowerText = text.toLowerCase();
    const marker = '[order:';
    const startIdx = lowerText.indexOf(marker);
    if (startIdx === -1) return null;

    // Skip any whitespace between the marker and the JSON object
    let jsonStart = startIdx + marker.length;
    while (jsonStart < text.length && /\s/.test(text[jsonStart])) jsonStart++;
    if (text[jsonStart] !== '{') return null;

    // Count braces to find the matching closing brace
    let depth = 0;
    let jsonEnd = -1;
    for (let i = jsonStart; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          jsonEnd = i + 1;
          break;
        }
      }
    }

    if (jsonEnd === -1) return null;

    try {
      const data = JSON.parse(text.substring(jsonStart, jsonEnd));
      if (data.items && Array.isArray(data.items) && data.items.length > 0) {
        return data;
      }
    } catch (e) {
      console.warn('Failed to parse ORDER token:', e);
    }
    return null;
  }

  // ============================================================
  // MAP HELPERS
  // ============================================================
  function updateChatMapEmbed(lat, lng) {
    const iframe = document.getElementById('chat-map-iframe');
    if (!iframe) return;
    iframe.src = `https://www.google.com/maps?q=${lat},${lng}&z=15&output=embed`;
  }

  function updateChatLocationDisplay(lat, lng) {
    const display = document.getElementById('chat-selected-location');
    if (!display) return;
    const distance = calculateChatDistance(CHAT_STORE_LAT, CHAT_STORE_LNG, lat, lng);
    const prepTime = 10;
    const travelTime = Math.ceil(distance / 200);
    const totalMinutes = prepTime + travelTime;
    display.innerHTML = `
      <div class="chat-loc-row">
        <span>📍 خط العرض: ${lat.toFixed(6)}, خط الطول: ${lng.toFixed(6)}</span>
      </div>
      <div class="chat-loc-row">
        <span>📏 المسافة من المتجر: ${distance < 1000 ? `${Math.round(distance)} متر` : `${(distance / 1000).toFixed(2)} كم`}</span>
      </div>
      <div class="chat-loc-row" style="color:#2563eb;font-weight:600;">
        <span>🕐 وقت التوصيل المتوقع: ${totalMinutes} دقيقة</span>
      </div>
    `;
  }

  function calculateChatDistance(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /** Remove [ORDER:...] from text for clean display */
  function stripOrderToken(text) {
    // Case-insensitive marker match
    const lowerText = text.toLowerCase();
    const marker = '[order:';
    const startIdx = lowerText.indexOf(marker);
    if (startIdx === -1) return text.trim();

    // Skip any whitespace between the marker and the JSON object
    let jsonStart = startIdx + marker.length;
    while (jsonStart < text.length && /\s/.test(text[jsonStart])) jsonStart++;
    if (text[jsonStart] !== '{') return text.trim();

    let depth = 0;
    let jsonEnd = -1;
    for (let i = jsonStart; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          jsonEnd = i + 1;
          break;
        }
      }
    }

    if (jsonEnd === -1) return text.trim();

    const before = text.substring(0, startIdx).trim();
    // jsonEnd points to the char after '}'. Skip any whitespace then the
    // closing ']' of the [ORDER:...] marker (models may write "} ]").
    let afterStart = jsonEnd;
    while (afterStart < text.length && /\s/.test(text[afterStart])) afterStart++;
    if (afterStart < text.length && text[afterStart] === ']') {
      afterStart++;
    }
    const after = text.substring(afterStart).trim();
    return (before + ' ' + after).trim();
  }

  // ============================================================
  // SHOW ORDER FORM INSIDE CHAT
  // ============================================================
  function buildSummaryHtml(orderData) {
    const itemsHtml = (orderData.items || []).map(item =>
      `<div class="item-row">
        <span>${item.name} × ${item.quantity}</span>
        <span>${formatPrice(item.price * item.quantity)}</span>
      </div>`
    ).join('');
    return `
      <div style="font-weight:700;margin-bottom:8px;color:#2563eb;">📋 ملخص الطلب</div>
      ${itemsHtml}
      <div class="item-row" style="font-weight:700;border-top:2px solid #2563eb;margin-top:6px;padding-top:6px;">
        <span>الإجمالي</span>
        <span>${formatPrice(orderData.total)}</span>
      </div>
    `;
  }

  async function renderOrderForm(options = {}) {
    if (!pendingOrderData) return;

    // A form is already visible — handle the two variants:
    if (isOrderFormVisible) {
      const hasConfirmButton = !!document.getElementById('almula-order-confirm');

      if (hasConfirmButton) {
        // Full form is showing — just refresh its summary to match the new
        // data (prevents stale orders if the AI sends a second token)
        const existingSummary = document.getElementById('almula-order-summary');
        if (existingSummary) {
          existingSummary.innerHTML = buildSummaryHtml(pendingOrderData);
        }
        savePendingOrderToStorage();
        return;
      }

      // "Location blocked" variant is showing — check whether location became
      // available, so we can upgrade the form to the full version with fields
      // + map. If the user is on 'prompt' (never answered) and is actively
      // chatting (a real user gesture), offer the browser prompt unless we're
      // on the page-restore path.
      let permState = 'denied';
      try {
        permState = await safeCheckGeolocation();
        if (permState === 'prompt' && !options.skipPrompt) {
          const loc = await getChatLocation();
          permState = loc.granted ? 'granted' : 'denied';
          if (loc.granted) {
            chatUserLat = loc.lat;
            chatUserLng = loc.lng;
          }
        }
      } catch (e) {
        permState = 'denied';
      }
      if (permState !== 'granted') {
        // Still blocked — keep the instructions, just refresh the summary
        const existingSummary = document.getElementById('almula-order-summary');
        if (existingSummary) {
          existingSummary.innerHTML = buildSummaryHtml(pendingOrderData);
        }
        savePendingOrderToStorage();
        return;
      }

      // Location is now granted — remove the old blocked form and fall
      // through to render the full form below.
      const oldForm = document.querySelector('#almula-chat-messages .almula-order-form');
      if (oldForm) oldForm.remove();
      const oldSummary = document.getElementById('almula-order-summary');
      if (oldSummary) oldSummary.remove();
      isOrderFormVisible = false;
    }

    isOrderFormVisible = true;
    savePendingOrderToStorage();

    const container = document.getElementById('almula-chat-messages');

    // Determine location availability with a SINGLE getCurrentPosition call
    // (requests permission and returns position together — never leaves the
    // form unrendered after the user clicks Allow).
    let isLocationBlocked = false;
    try {
      let loc;
      if (options.skipPrompt) {
        // Page-restore: never auto-trigger the browser's native prompt.
        const perm = await safeCheckGeolocation();
        if (perm === 'granted') {
          loc = await getChatLocation();
        } else {
          loc = { granted: false, state: perm, lat: CHAT_STORE_LAT + 0.002, lng: CHAT_STORE_LNG + 0.002 };
        }
      } else {
        loc = await getChatLocation();
      }

      if (loc.granted) {
        isLocationBlocked = false;
        chatUserLat = loc.lat;
        chatUserLng = loc.lng;
      } else if (loc.state === 'unavailable') {
        // No geolocation support at all — allow the order with default coords
        isLocationBlocked = false;
        chatUserLat = loc.lat;
        chatUserLng = loc.lng;
      } else {
        // denied (or prompt-blocked on restore) → show instructions
        isLocationBlocked = true;
      }
    } catch (e) {
      console.error('Chat location error:', e);
      isLocationBlocked = true;
    }

    // ---- Summary ----
    const summaryDiv = document.createElement('div');
    summaryDiv.className = 'almula-order-summary';
    summaryDiv.id = 'almula-order-summary';
    summaryDiv.innerHTML = buildSummaryHtml(pendingOrderData);
    container.appendChild(summaryDiv);

    // ---- Form with fields ----
    const formDiv = document.createElement('div');
    formDiv.className = 'almula-order-form';

    const locationSectionHtml = isLocationBlocked
      ? `<h4>⚠️ الموقع غير مفعل</h4>${CHAT_LOCATION_DENIED_HTML}
        <div class="form-btns" style="margin-top:12px;">
          <button class="btn-cancel" id="almula-order-cancel">إلغاء</button>
        </div>`
      : `
        <h4>📝 معلومات التوصيل</h4>
        <input type="text" id="almula-order-name" placeholder="الاسم الكامل *" required>
        <input type="tel" id="almula-order-phone" placeholder="رقم الهاتف *" required>
        <textarea id="almula-order-address" placeholder="وصف الموقع (مثال: بجانب مسجد السلام، شارع الملك فهد) *" required></textarea>

        <!-- Map Location Picker -->
        <div style="margin-bottom:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <label style="font-size:13px;font-weight:600;color:#191c1e;">📍 خريطة الموقع</label>
            <button type="button" id="chat-detect-location" style="font-size:12px;color:#2563eb;background:none;border:none;cursor:pointer;font-weight:600;">📡 تحديث موقعي</button>
          </div>
          <div style="border-radius:10px;overflow:hidden;border:1px solid #d0d3d6;">
            <iframe
              id="chat-map-iframe"
              title="خريطة الموقع"
              style="width:100%;height:200px;display:block;"
              loading="lazy"
              allowfullscreen=""
              referrerpolicy="no-referrer-when-downgrade"
            ></iframe>
          </div>
          <div id="chat-selected-location" style="margin-top:6px;font-size:12px;color:#5a5e62;"></div>
        </div>

        <div class="form-btns">
          <button class="btn-cancel" id="almula-order-cancel">إلغاء</button>
          <button class="btn-confirm" id="almula-order-confirm">تأكيد الطلب</button>
        </div>`;

    formDiv.innerHTML = locationSectionHtml;
    container.appendChild(formDiv);
    container.scrollTop = container.scrollHeight;

    // If location is not blocked, initialize the map and add event listeners
    if (!isLocationBlocked) {
      updateChatMapEmbed(chatUserLat, chatUserLng);
      updateChatLocationDisplay(chatUserLat, chatUserLng);

      document.getElementById('chat-detect-location').addEventListener('click', () => {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              chatUserLat = position.coords.latitude;
              chatUserLng = position.coords.longitude;
              updateChatMapEmbed(chatUserLat, chatUserLng);
              updateChatLocationDisplay(chatUserLat, chatUserLng);
            },
            () => {
              addMessage('assistant', '⚠️ تعذر تحديد موقعك. يرجى اختيار موقع على الخريطة بدلاً من ذلك.');
            }
          );
        } else {
          addMessage('assistant', '⚠️ ميزة تحديد الموقع غير متاحة في متصفحك.');
        }
      });

      document.getElementById('almula-order-confirm').addEventListener('click', async () => {
        const name = document.getElementById('almula-order-name').value.trim();
        const phone = document.getElementById('almula-order-phone').value.trim();
        const address = document.getElementById('almula-order-address').value.trim();
        const confirmBtn = document.getElementById('almula-order-confirm');

        if (!name || !phone || !address) {
          addMessage('assistant', '⚠️ يرجى تعبئة جميع الحقول المطلوبة.');
          return;
        }

        confirmBtn.disabled = true;
        confirmBtn.textContent = 'جاري إتمام الطلب...';

        await submitOrder(pendingOrderData, {
          name,
          phone,
          description: address,
          lat: chatUserLat,
          lng: chatUserLng
        });
      });
    }

    // Cancel button always visible
    document.getElementById('almula-order-cancel').addEventListener('click', () => {
      formDiv.remove();
      summaryDiv.remove();
      pendingOrderData = null;
      isOrderFormVisible = false;
      clearPendingOrderFromStorage();
      addMessage('assistant', '✅ تم إلغاء الطلب. يمكنك تعديل طلبك والتحدث معي مرة أخرى.');
    });
  }

  // ============================================================
  // SUBMIT ORDER (save to localStorage and redirect)
  // ============================================================
  async function submitOrder(orderData, customerInfo) {
    const subtotal = orderData.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const taxPercent = 8;
    const tax = Math.round((subtotal * taxPercent) / 100);
    const total = subtotal + tax;
    const now = new Date();
    const orderId = 'MS-' + Math.random().toString(36).substring(2, 10).toUpperCase();

    // Use location from the map picker, or fall back to default near the store
    const locationLat = customerInfo.lat || CHAT_STORE_LAT + 0.002;
    const locationLng = customerInfo.lng || CHAT_STORE_LNG + 0.002;

    // Calculate delivery time based on distance (same formula as server.js)
    const distanceMeters = calculateChatDistance(CHAT_STORE_LAT, CHAT_STORE_LNG, locationLat, locationLng);
    const prepTimeMinutes = 10;
    const travelTimeMinutes = Math.ceil(distanceMeters / 200);
    const totalDeliveryMinutes = prepTimeMinutes + travelTimeMinutes;

    const order = {
      id: orderId,
      items: orderData.items.map(item => ({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        image: item.image || '',
        unit: item.unit || '',
        total: item.price * item.quantity
      })),
      customer: {
        name: customerInfo.name,
        phone: customerInfo.phone,
        description: customerInfo.description
      },
      location: {
        lat: locationLat,
        lng: locationLng,
        address: customerInfo.description
      },
      distanceMeters: Math.round(distanceMeters),
      summary: {
        subtotal,
        taxPercent,
        tax,
        total
      },
      timestamps: {
        ordered: now.toISOString(),
        estimatedDelivery: new Date(now.getTime() + totalDeliveryMinutes * 60000).toISOString()
      },
      status: 'preparing',
      createdAt: now.getTime()
    };

    try {
      // Save to localStorage
      localStorage.setItem('almula_last_order', JSON.stringify(order));

      // Append to orders array
      const existingOrders = JSON.parse(localStorage.getItem('almula_orders') || '[]');
      existingOrders.unshift(order);
      localStorage.setItem('almula_orders', JSON.stringify(existingOrders));

      // Clear cart
      localStorage.setItem('almula_cart', '[]');

      // Order is confirmed — clear the pending form state
      isOrderFormVisible = false;
      clearPendingOrderFromStorage();

      // Redirect to confirmed page
      window.location.href = `confirmed.html?orderId=${order.id}`;
    } catch (err) {
      console.error('Order save error:', err);
      // Re-enable the confirm button so the user can retry
      const btn = document.getElementById('almula-order-confirm');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'تأكيد الطلب';
      }
      addMessage('assistant', '⚠️ حدث خطأ أثناء حفظ الطلب. يرجى المحاولة مرة أخرى.');
    }
  }

  // ============================================================
  // SEND MESSAGE TO BACKEND
  // ============================================================
  async function sendMessage(text) {
    if (isSending || !text.trim()) return;
    isSending = true;

    const sendBtn = document.getElementById('almula-chat-send');
    const input = document.getElementById('almula-chat-input');
    sendBtn.disabled = true;

    // Clear input immediately so the user knows their message was sent
    input.value = '';

    // Add user message
    addMessage('user', text);

    // Show typing indicator
    showTyping();

    let retries = 0;
    const maxRetries = 1;

    async function attemptFetch() {
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages })
        });

        hideTyping();

        const data = await res.json();

        if (data.success && data.reply) {
          // Extract order token (robust brace-counting)
          const orderData = extractOrderToken(data.reply);

          // Clean JSON token from display text
          let displayText = stripOrderToken(data.reply);

          // When the AI sends the order token it sometimes repeats the final
          // confirmation question alongside it ("...؟ [ORDER:{...}]"). Drop the
          // redundant question — the form itself is the confirmation step.
          if (orderData && displayText) {
            // Unconditionally assign: if the whole reply was just the repeated
            // question, displayText becomes empty so the fallback message is
            // used instead of showing the duplicate question again.
            displayText = displayText
              .replace(/هل\s+هذا\s+هو\s+طلبك\s+النهائي\s*[؟?]?/g, '')
              .replace(/هل\s+هذا\s+طلبك\s+النهائي\s*[؟?]?/g, '')
              .replace(/\s+/g, ' ')
              .trim();
          }

          // Only add message if we have meaningful text (ignore corrupted single chars)
          if (displayText && displayText.length > 1) {
            addMessage('assistant', displayText);
          }

          // If order detected, store data and render the form. Await it so the
          // form (including the location-permission flow) is fully rendered
          // before the send completes — no more missing forms after Allow.
          if (orderData) {
            pendingOrderData = orderData;
            // If the AI only sent the [ORDER:...] token with no text, add a
            // fallback message so the conversation history is continuous.
            // Skip it if a form is already visible (avoids duplicate bubbles).
            if (!isOrderFormVisible && (!displayText || displayText.length <= 1)) {
              addMessage('assistant', 'تم تجهيز طلبك. يمكنك تعبئة معلومات التوصيل أدناه.');
            }
            try {
              await renderOrderForm();
            } catch (e) {
              console.error('Failed to render order form:', e);
            }
          }
          return true; // success
        } else {
          addMessage('assistant', '⚠️ عذراً، حدث خطأ. يرجى المحاولة مرة أخرى.');
          return true; // not a network error, don't retry
        }
      } catch (err) {
        hideTyping();
        console.error('Chat send error (attempt ' + (retries + 1) + '):', err.message);
        if (retries < maxRetries) {
          retries++;
          // Wait 1.5s before retrying (gives server time to stabilize)
          await new Promise(r => setTimeout(r, 1500));
          showTyping();
          return attemptFetch();
        }
        addMessage('assistant', '⚠️ تعذر الاتصال بالخادم. تأكد من تشغيل الخادم وحاول مرة أخرى.');
        return false;
      }
    }

    await attemptFetch();

    isSending = false;
    sendBtn.disabled = false;
    input.focus();
  }

  // ============================================================
  // TOGGLE CHAT WINDOW
  // ============================================================
  // ============================================================
  // LANDING PAGE SHAKE + TOOLTIP (home & browse only)
  // ============================================================
  function isLandingPage() {
    const path = window.location.pathname;
    return path === '/' || path.endsWith('index.html') || path.endsWith('browse.html');
  }

  function showLandingPageHint() {
    if (!isLandingPage()) return;

    // Show tooltip
    const tooltip = document.getElementById('almula-chat-tooltip');
    if (tooltip) {
      tooltip.classList.add('is-visible');
    }

    // Gentle shake the button
    const toggle = document.getElementById('almula-chat-toggle');
    if (toggle) {
      toggle.classList.add('is-shaking');
      // Remove shake class after animation ends (3s = 3 iterations of 1s)
      setTimeout(() => {
        toggle.classList.remove('is-shaking');
      }, 2000);
    }

    // Hide tooltip after 5 seconds
    setTimeout(() => {
      if (tooltip) {
        tooltip.classList.remove('is-visible');
      }
    }, 5000);
  }

  function toggleChat() {
    const toggleBtn = document.getElementById('almula-chat-toggle');
    const overlay = document.getElementById('almula-chat-overlay');

    isOpen = !isOpen;

    if (isOpen) {
      toggleBtn.classList.add('is-open');
      overlay.classList.add('is-visible');
      document.body.style.overflow = 'hidden';
      // Focus input after animation
      setTimeout(() => {
        document.getElementById('almula-chat-input')?.focus();
      }, 400);
    } else {
      toggleBtn.classList.remove('is-open');
      overlay.classList.remove('is-visible');
      document.body.style.overflow = '';
    }
  }

  function closeChat() {
    if (!isOpen) return;
    const toggleBtn = document.getElementById('almula-chat-toggle');
    const overlay = document.getElementById('almula-chat-overlay');
    toggleBtn.classList.remove('is-open');
    overlay.classList.remove('is-visible');
    isOpen = false;
    document.body.style.overflow = '';
  }

  // ============================================================
  // CLEAR CHAT
  // ============================================================
  function showClearConfirmModal() {
    const modal = document.getElementById('almula-clear-modal');
    if (modal) modal.classList.add('is-visible');
  }

  function hideClearConfirmModal() {
    const modal = document.getElementById('almula-clear-modal');
    if (modal) modal.classList.remove('is-visible');
  }

  function clearChat() {
    // Clear in-memory messages
    messages = [];
    pendingOrderData = null;
    isOrderFormVisible = false;

    // Clear localStorage
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      localStorage.removeItem(CHAT_PENDING_ORDER_KEY);
    } catch (e) {
      console.warn('Failed to clear chat from storage:', e);
    }

    // Reset the messages container to the default welcome message
    const container = document.getElementById('almula-chat-messages');
    if (container) {
      container.innerHTML = `
        <div class="almula-msg assistant">
          👋 مرحباً بك في <strong>متجر الملا</strong>!<br>
          يمكنني مساعدتك في:<br>
          • الاستفسار عن المنتجات والأسعار<br>
          • إنشاء طلب جديد وتأكيده<br>
          • معلومات عن المتجر<br><br>
          كيف يمكنني مساعدتك اليوم؟
        </div>`;
    }

    hideClearConfirmModal();
  }

  // ============================================================
  // EVENT BINDING
  // ============================================================
  function bindEvents() {
    const toggleBtn = document.getElementById('almula-chat-toggle');
    const overlay = document.getElementById('almula-chat-overlay');
    const closeBtn = document.getElementById('almula-chat-close');
    const sendBtn = document.getElementById('almula-chat-send');
    const input = document.getElementById('almula-chat-input');

    const clearBtn = document.getElementById('almula-chat-clear');
    const clearCancel = document.getElementById('almula-clear-cancel');
    const clearConfirm = document.getElementById('almula-clear-confirm');
    const clearModal = document.getElementById('almula-clear-modal');

    toggleBtn.addEventListener('click', toggleChat);
    closeBtn.addEventListener('click', closeChat);

    if (clearBtn) {
      clearBtn.addEventListener('click', showClearConfirmModal);
    }
    if (clearCancel) {
      clearCancel.addEventListener('click', hideClearConfirmModal);
    }
    if (clearConfirm) {
      clearConfirm.addEventListener('click', clearChat);
    }
    if (clearModal) {
      clearModal.addEventListener('click', (e) => {
        if (e.target === clearModal) hideClearConfirmModal();
      });
    }

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeChat();
    });

    sendBtn.addEventListener('click', () => {
      sendMessage(input.value);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage(input.value);
      }
    });
  }

  // ============================================================
  // INIT
  // ============================================================
  function init() {
    injectStyles();
    injectHTML();

    // Restore saved chat messages from localStorage
    const savedMessages = loadMessagesFromStorage();
    if (savedMessages.length > 0) {
      messages = savedMessages;
      renderSavedMessages(savedMessages);
    }

    // Restore a pending order form (so it survives a page refresh).
    // skipPrompt avoids auto-firing the browser's location prompt on page load.
    const pendingOrder = loadPendingOrderFromStorage();
    if (pendingOrder) {
      pendingOrderData = pendingOrder;
      renderOrderForm({ skipPrompt: true });
    }

    bindEvents();

    // Show tooltip + button shake on home/browse pages
    showLandingPageHint();
  }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
