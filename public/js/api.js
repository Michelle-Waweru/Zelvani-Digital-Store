const API = {
  async req(url, opts = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },
  get(u) { return this.req(u); },
  post(u, b) { return this.req(u, { method: 'POST', body: b instanceof FormData ? b : JSON.stringify(b) }); },
  put(u, b) { return this.req(u, { method: 'PUT', body: JSON.stringify(b) }); },
  del(u) { return this.req(u, { method: 'DELETE' }); }
};

const money = (n) => 'KES ' + Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2 });

let toastTimer;
function toast(msg, type = '') {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast ' + type), 4200);
}

const Cart = {
  key: 'zelvani_ds_cart',
  read() { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch { return []; } },
  write(items) {
    localStorage.setItem(this.key, JSON.stringify(items));
    document.dispatchEvent(new Event('cart:changed'));
  },
  add(p, qty = 1) {
    const items = this.read();
    const found = items.find((i) => i.product_id === p.id);
    if (found) found.quantity += qty;
    else items.push({ product_id: p.id, name: p.name, price: Number(p.price), image_path: p.image_path, quantity: qty });
    this.write(items);
  },
  remove(id) { this.write(this.read().filter((i) => i.product_id !== id)); },
  setQty(id, qty) {
    const items = this.read();
    const it = items.find((i) => i.product_id === id);
    if (it) it.quantity = Math.max(1, qty);
    this.write(items);
  },
  clear() { this.write([]); },
  count() { return this.read().reduce((s, i) => s + i.quantity, 0); },
  total() { return this.read().reduce((s, i) => s + i.price * i.quantity, 0); }
};

async function currentUser() {
  try { return (await API.get('/api/auth/me')).user; } catch { return null; }
}

// Function to show orders (this was missing, causing a crash when clicking the menu link)
async function showMyOrders() {
  try {
    const orders = await API.get('/api/orders/mine');
    let box = document.getElementById('ordersModal');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ordersModal';
      box.className = 'modal';
      box.innerHTML = `<div class="box"><h3>My Orders</h3><div id="ordersBody"></div><button class="btn-gold" style="margin-top:16px; width:100%;" id="closeOrders">Close</button></div>`;
      document.body.appendChild(box);
      box.addEventListener('click', (e) => { if (e.target === box) box.classList.remove('show'); });
      box.querySelector('#closeOrders').onclick = () => box.classList.remove('show');
    }

    document.getElementById('ordersBody').innerHTML = orders.length
      ? orders.map((o) => `
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong>Order #${o.id}</strong>
              <span class="pill ${o.status}">${o.status}</span>
            </div>
            <div style="font-size:.84rem;color:var(--muted);margin:4px 0">${new Date(o.created_at).toLocaleString()}</div>
            ${o.items.map((i) => `<div style="font-size:.88rem">${i.quantity} x ${i.name}</div>`).join('')}
            <div style="margin-top:6px;font-weight:700">${money(o.total)}</div>
            ${o.mpesa_receipt ? `<div style="font-size:.8rem;color:var(--ok)">Receipt: ${o.mpesa_receipt}</div>` : ''}
          </div>`).join('')
      : '<p class="empty">No orders yet.</p>';

    box.classList.add('show');
  } catch (err) {
    toast('Failed to load orders', 'err');
  }
}