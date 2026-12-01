let ME = null;
let PRODUCTS = [];
let ACTIVE_CATEGORY = 'All';
let searchTimeout = null;

// --- SIDEBAR FUNCTIONS ---
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('active');
  document.getElementById('sidebar-overlay').classList.toggle('active');
}

async function handleLogout() {
  await API.post('/api/auth/logout', {});
  location.href = '/index.html';
}

// Initialize
(async function init() {
  ME = await renderHeader();
  await loadCategories();
  await loadProducts();

  document.getElementById('closeModal').onclick = closeModal;
  document.getElementById('checkoutModal').addEventListener('click', (e) => {
    if (e.target.id === 'checkoutModal') closeModal();
  });
  document.getElementById('payBtn').onclick = pay;

  renderCart();
  document.addEventListener('cart:changed', renderCart);
})();

// Header & Sidebar Logic
async function renderHeader() {
  const user = await currentUser();
  const el = document.getElementById('header-auth-area');
  const sidebarContent = document.getElementById('sidebar-content');
        if (user.role === 'admin') {
        html += `<li><a href="/admin.html">Admin Dashboard</a></li>`;
      }
  
  // New Header Icons (Cart + Hamburger Menu)
  if (el) {
    el.innerHTML = `
      <button class="icon-btn" onclick="window.location.href='/cart.html'">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
        <span id="cartCount">0</span>
      </button>
      <button class="icon-btn" onclick="toggleSidebar()">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
    `;
  }

  const updateCount = () => {
    const c = document.getElementById('cartCount');
    if (c) c.textContent = Cart.count();
  };
  updateCount();
  document.addEventListener('cart:changed', updateCount);

   // Sidebar Links
  if (sidebarContent) {
    let html = `<ul>`;
    html += `<li><a href="/index.html">Shop Home</a></li>`;
    
    // Add the new pages to the sidebar menu
    html += `<li><a href="/browse.html">Browse Categories</a></li>`;
    html += `<li><a href="/search.html">Search Products</a></li>`;

    if (user) {
      html += `<li><div style="padding: 15px 20px; background: var(--bg); border-bottom: 1px solid var(--border); font-size: 0.9rem; color: var(--muted);">Logged in as<br><strong style="color:var(--text); font-size:1.1rem;">${user.name}</strong></div></li>`;
      
      if (user.role === 'admin') {
        html += `<li><a href="/admin.html">Admin Dashboard</a></li>`;
      }
      
      // Point to the new account page
      html += `<li><a href="/account.html">My Account</a></li>`;
      html += `<li><a href="#" onclick="handleLogout(); return false;" style="color: var(--danger);">Log Out</a></li>`;
      
    } else {
      html += `<li><a href="/login.html">Log In</a></li>`;
      html += `<li><a href="/register.html">Create an Account</a></li>`;
    }
    
    html += `</ul>`;

    html += `<div style="padding:20px;">
      <a href="https://wa.me/254759927503" target="_blank" class="btn-primary" style="display:flex; padding:10px; justify-content:center; font-size:0.9rem; text-decoration:none;">
        Message Us on WhatsApp
      </a>
    </div>`;

    sidebarContent.innerHTML = html;
  }

  return user;
}

function debouncedSearch() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(loadProducts, 400);
}

async function loadCategories() {
  const cats = await API.get('/api/products/categories');
  const container = document.getElementById('category-pills');
  if(!container) return;
  
  let html = `<button class="cat-pill active" onclick="setCategory('All', this)">All Items</button>`;
  cats.forEach(c => {
    html += `<button class="cat-pill" onclick="setCategory('${c}', this)">${c}</button>`;
  });
  container.innerHTML = html;
}

function setCategory(cat, btn) {
  ACTIVE_CATEGORY = cat;
  document.querySelectorAll('.cat-pill').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  loadProducts();
}

async function loadProducts() {
  const searchInput = document.getElementById('search');
  const q = searchInput ? searchInput.value.trim() : '';
  const url = `/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(ACTIVE_CATEGORY)}`;
  
  try {
    PRODUCTS = await API.get(url);
    const countEl = document.getElementById('product-count');
    if (countEl) countEl.textContent = `Showing ${PRODUCTS.length} product(s)`;
    renderProducts();
  } catch (err) {
    toast('Failed to load products', 'err');
  }
}

// --- FIXED RENDER PRODUCTS FUNCTION ---
function renderProducts() {
  const box = document.getElementById('products');
  
  if (!PRODUCTS.length) {
    box.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--muted);">No products found.</div>`;
    return;
  }

    box.innerHTML = PRODUCTS.map((p) => `
    <div class="card" onclick="window.location.href='/product.html?id=${p.id}'" style="cursor:pointer;">
      <div class="thumb">
        ${p.image_path 
          ? `<img src="${p.image_path}" alt="${esc(p.name)}" loading="lazy">` 
          : `<div style="height:100%; display:flex; align-items:center; justify-content:center; color:#94a3b8;">No Image</div>`}
        <span class="tag">${esc(p.category)}</span>
      </div>
      
      <div class="name">${esc(p.name)}</div>
      
      <div style="font-size: 0.75rem; font-weight: 700; margin-bottom: 8px; margin-top: 2px;
                  color: ${p.stock > 0 ? 'var(--green)' : 'var(--danger)'};">
        ${p.stock > 0 ? 'In Stock' : 'Out of Stock'}
      </div>

      <div class="bottom">
        <div class="price">KES ${Number(p.price).toLocaleString()}</div>
        <!-- REMOVED THE ADD TO CART BUTTON HERE -->
      </div>
    </div>
  `).join('');

   box.querySelectorAll('[data-add]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation(); // This stops the page from changing when clicking "Add to Cart"
      const p = PRODUCTS.find((x) => x.id === Number(btn.dataset.add));
      Cart.add(p);
      toast(`Added "${p.name}" to cart`, 'ok');
    };
  });
}

// Render Cart (Light Theme)
function renderCart() {
  const items = Cart.read();
  const box = document.getElementById('cartItems');
  if (!box) return;

  if (!items.length) {
    box.innerHTML = `<p style="text-align:center; color:var(--muted); padding:20px;">Your cart is empty. Add some items above!</p>`;
    return;
  }

  box.innerHTML = items.map((i) => `
    <div class="cart-item">
      ${i.image_path ? `<img src="${i.image_path}">` : ''}
      <div style="flex:1;">
        <div style="font-weight:600; font-size:1rem; color:var(--text);">${esc(i.name)}</div>
        <div style="font-size:0.85rem; color:var(--muted);">KES ${Number(i.price).toLocaleString()} each</div>
      </div>
      <input type="number" min="1" value="${i.quantity}" data-qty="${i.product_id}" style="width:60px; padding:8px; text-align:center; border:1px solid var(--border); border-radius:6px;">
      <div style="font-weight:700; text-align:right; color:var(--text);">KES ${(i.price * i.quantity).toLocaleString()}</div>
      <button data-rm="${i.product_id}" style="background:none; border:none; color:var(--danger); font-size:1.2rem; cursor:pointer;">X</button>
    </div>`).join('') + `
    <div style="display:flex; justify-content:space-between; font-weight:700; font-size:1.3rem; padding-top:20px; color:var(--text);">
      <span>Total</span><span>KES ${Cart.total().toLocaleString()}</span>
    </div>
    <button class="btn-primary" id="checkoutBtn" style="width:100%; margin-top:15px; justify-content:center;">Checkout with M-Pesa</button>`;

  box.querySelectorAll('[data-qty]').forEach((inp) => {
    inp.onchange = () => Cart.setQty(Number(inp.dataset.qty), Number(inp.value));
  });
  box.querySelectorAll('[data-rm]').forEach((btn) => {
    btn.onclick = () => Cart.remove(Number(btn.dataset.rm));
  });

  document.getElementById('checkoutBtn').onclick = () => {
    if (!ME) { location.href = '/login.html?next=cart'; return; }
    openModal();
  };
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function openModal() {
  document.getElementById('modalTotal').textContent = 'KES ' + Cart.total().toLocaleString();
  document.getElementById('mpesaPhone').value = ME?.phone || '';
  document.getElementById('payStatus').textContent = '';
  document.getElementById('payBtn').disabled = false;
  document.getElementById('payBtn').textContent = 'Send STK Push';
  document.getElementById('checkoutModal').classList.add('show');
  
  // SAFE CHECK: Only try to clear the county if it actually exists on the page
  const countyDropdown = document.getElementById('deliveryCounty');
  if (countyDropdown) {
    countyDropdown.value = '';
  }
}

function closeModal() {
  document.getElementById('checkoutModal').classList.remove('show');
  stopPolling();
}

let pollTimer = null;
function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

async function pay() {
  const phone = document.getElementById('Phone').value.trim();
  const statusEl = document.getElementById('payStatus');
  const btn = document.getElementById('payBtn');

  if (!phone) return toast('Enter your  number', 'err');

  btn.disabled = true;
  btn.textContent = 'Sending...';
  statusEl.textContent = '';

  try {
    const items = Cart.read().map((i) => ({ product_id: i.product_id, quantity: i.quantity }));
    const county = document.getElementById('deliveryCounty').value; // Get County

    if (!county) {
      btn.disabled = false;
      btn.textContent = 'Send STK Push';
      return toast('Please select your delivery county', 'err');
    }

    const res = await API.post('/api/orders/checkout', { items, phone, county }); // Send County

    statusEl.innerHTML = `<strong style="color:var(--text);">${res.message}</strong><br><span style="color:var(--muted);">Order #${res.orderId}</span>`;
    btn.textContent = 'Waiting for PIN...';
    pollPayment(res.checkoutRequestId);
  } catch (err) {
    statusEl.innerHTML = `<span style="color:var(--danger);">${err.message}</span>`;
    btn.disabled = false;
    btn.textContent = 'Send STK Push';
  }
}

function pollPayment(checkoutRequestId) {
  let attempts = 0;
  stopPolling();

  pollTimer = setInterval(async () => {
    attempts++;
    if (attempts > 40) {
      stopPolling();
      document.getElementById('payStatus').innerHTML = '<span style="color:var(--danger);">Timed out. Check your M-Pesa messages.</span>';
      resetPayBtn();
      return;
    }

    try {
      const s = await API.get(`/api/payments/status/${checkoutRequestId}`);
      if (s.status === 'success') {
        stopPolling();
        document.getElementById('payStatus').innerHTML = `<span style="color:var(--green); font-weight:600;">Payment received! Receipt: ${s.mpesa_receipt}</span>`;
        Cart.clear();
        resetPayBtn();
        setTimeout(closeModal, 3500);
      } else if (s.status === 'failed') {
        stopPolling();
        document.getElementById('payStatus').innerHTML = `<span style="color:var(--danger);">${s.result_desc || 'Payment failed'}</span>`;
        resetPayBtn();
      }
    } catch { /* keep polling */ }
  }, 3000);
}

function resetPayBtn() {
  const btn = document.getElementById('payBtn');
  btn.disabled = false;
  btn.textContent = 'Send STK Push';
}