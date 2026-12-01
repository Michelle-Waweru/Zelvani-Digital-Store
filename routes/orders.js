const router = require('express').Router();
const pool = require('../config/db');
const { requireLogin, requireRole } = require('../middleware/auth');
const { stkPush, normalizePhone } = require('../config/mpesa');

/* ---- 1. Submit Inquiry (No M-Pesa trigger yet) ---- */
router.post('/checkout', requireLogin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { items, county, address } = req.body;

    if (!Array.isArray(items) || !items.length)
      return res.status(400).json({ error: 'Cart is empty' });

    const ids = items.map((i) => i.product_id);
    const [products] = await conn.query(
      `SELECT id, name, price, stock FROM products WHERE id IN (?) AND status='active'`,
      [ids]
    );
    if (products.length !== ids.length)
      return res.status(400).json({ error: 'One or more products are unavailable' });

    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    let total = 0;
    const lines = [];

    for (const item of items) {
      const p = byId[item.product_id];
      const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
      if (p.stock < qty)
        return res.status(400).json({ error: `Not enough stock for "${p.name}"` });
      total += Number(p.price) * qty;
      lines.push({ product_id: p.id, quantity: qty, unit_price: p.price });
    }

    await conn.beginTransaction();

    // Create order with 'inquiry' status (waiting for admin to negotiate shipping)
    const [orderRes] = await conn.query(
      `INSERT INTO orders (buyer_id, total, phone, county, address, status) 
       VALUES (?, ?, 'PENDING', ?, ?, 'inquiry')`,
      [req.session.user.id, total, county || 'Not specified', address || 'Not specified']
    );
    const orderId = orderRes.insertId;

    for (const l of lines) {
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)`,
        [orderId, l.product_id, l.quantity, l.unit_price]
      );
    }

    await conn.commit();

    // Do NOT trigger STK Push here.
    res.status(201).json({
      orderId,
      total,
      message: 'Inquiry received! We will contact you shortly to confirm delivery and shipping fees.'
    });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

/* ---- 2. Trigger M-Pesa Payment (After agreement) ---- */
router.post('/pay/:orderId', requireLogin, async (req, res) => {
  try {
    const { phone } = req.body;
    const orderId = req.params.orderId;
    const cleanPhone = normalizePhone(phone);

    const [orders] = await pool.query(
      `SELECT id, total, status FROM orders WHERE id = ? AND buyer_id = ?`,
      [orderId, req.session.user.id]
    );

    if (!orders.length) return res.status(404).json({ error: 'Order not found' });
    if (orders[0].status === 'paid') return res.status(400).json({ error: 'Order is already paid' });
    if (orders[0].status === 'cancelled') return res.status(400).json({ error: 'Order was cancelled' });

    const total = orders[0].total;

    const stk = await stkPush({
      phone: cleanPhone,
      amount: total,
      accountRef: `ZDS${orderId}`,
      description: `ZELVANI Digital Store #${orderId}`
    });

    // Update order phone and status to pending
    await pool.query(
      `UPDATE orders SET phone = ?, status = 'pending' WHERE id = ?`,
      [cleanPhone, orderId]
    );

    await pool.query(
      `INSERT INTO payments (order_id, merchant_request_id, checkout_request_id, amount, phone, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [orderId, stk.MerchantRequestID, stk.CheckoutRequestID, total, cleanPhone]
    );

    res.status(201).json({ 
      checkoutRequestId: stk.CheckoutRequestID, 
      message: stk.CustomerMessage || 'Check your phone and enter your M-Pesa PIN' 
    });
  } catch (err) {
    res.status(502).json({ error: 'Could not reach M-Pesa. ' + (err.response?.data?.errorMessage || err.message) });
  }
});

/* ---- 3. Get Buyer's Orders ---- */
router.get('/mine', requireLogin, async (req, res) => {
  const [orders] = await pool.query(
    `SELECT o.id, o.total, o.status, o.created_at, o.county, o.address,
            pay.mpesa_receipt, pay.status AS payment_status
     FROM orders o
     LEFT JOIN payments pay ON pay.order_id = o.id
     WHERE o.buyer_id = ?
     ORDER BY o.created_at DESC`,
    [req.session.user.id]
  );

  for (const o of orders) {
    const [items] = await pool.query(
      `SELECT oi.quantity, oi.unit_price, p.name, p.image_path
       FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?`,
      [o.id]
    );
    o.items = items;
  }

  res.json(orders);
});

/* ---- 4. Get Orders by Status (for the Account page) ---- */
router.get('/status/:status', requireLogin, async (req, res) => {
  try {
    const status = req.params.status;
    
    // Map frontend tabs to database statuses
    let dbStatuses = ['pending'];
    if (status === 'unpaid') dbStatuses = ['inquiry', 'pending'];
    if (status === 'shipped') dbStatuses = ['paid']; 
    if (status === 'review') dbStatuses = ['paid'];
    if (status === 'all') dbStatuses = ['inquiry', 'pending', 'paid', 'failed', 'cancelled'];

    const [orders] = await pool.query(
      `SELECT o.id, o.total, o.status, o.created_at, pay.mpesa_receipt
       FROM orders o
       LEFT JOIN payments pay ON pay.order_id = o.id
       WHERE o.buyer_id = ? AND o.status IN (?)
       ORDER BY o.created_at DESC`,
      [req.session.user.id, dbStatuses]
    );

    for (const o of orders) {
      const [items] = await pool.query(
        `SELECT oi.quantity, oi.unit_price, p.name, p.image_path
         FROM order_items oi JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = ?`,
        [o.id]
      );
      o.items = items;
    }

    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ---- 5. Seller Dashboard (if you ever use it) ---- */
router.get('/seller', requireRole('seller'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT o.id AS order_id, o.status, o.created_at, o.phone AS buyer_phone,
            p.name AS product_name, oi.quantity, oi.unit_price,
            (oi.quantity * oi.unit_price) AS line_total,
            pay.mpesa_receipt
     FROM order_items oi
     JOIN products p  ON p.id = oi.product_id
     JOIN orders   o  ON o.id = oi.order_id
     LEFT JOIN payments pay ON pay.order_id = o.id
     WHERE p.seller_id = ?
     ORDER BY o.created_at DESC`,
    [req.session.user.id]
  );

  const [summary] = await pool.query(
    `SELECT
        COALESCE(SUM(CASE WHEN o.status='paid' THEN oi.quantity*oi.unit_price END),0) AS revenue,
        COUNT(DISTINCT CASE WHEN o.status='paid' THEN o.id END) AS paid_orders,
        COUNT(DISTINCT o.id) AS total_orders
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     JOIN orders o   ON o.id = oi.order_id
     WHERE p.seller_id = ?`,
    [req.session.user.id]
  );

  res.json({ orders: rows, summary: summary[0] });
});

module.exports = router;