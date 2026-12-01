const router = require('express').Router();
const pool = require('../config/db');
const { requireRole } = require('../middleware/auth');

router.use(requireRole('admin'));

router.get('/sellers/pending', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, phone, created_at
     FROM users WHERE role='seller' AND status='pending' ORDER BY created_at`
  );
  res.json(rows);
});

router.post('/sellers/:id/approve', async (req, res) => {
  await pool.query(`UPDATE users SET status='approved' WHERE id=? AND role='seller'`,
    [req.params.id]);
  res.json({ ok: true });
});

router.post('/sellers/:id/suspend', async (req, res) => {
  await pool.query(`UPDATE users SET status='suspended' WHERE id=? AND role='seller'`,
    [req.params.id]);
  res.json({ ok: true });
});

router.get('/sellers', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, phone, status, created_at
     FROM users WHERE role='seller' ORDER BY created_at DESC`
  );
  res.json(rows);
});

// Get all transactions (Includes Address)
router.get('/transactions', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT o.id AS order_id, o.total, o.status AS order_status, o.created_at, o.county, o.address,
            u.full_name AS buyer, u.phone AS buyer_phone, pay.mpesa_receipt, pay.status AS payment_status,
            pay.result_desc
     FROM orders o
     JOIN users u ON u.id = o.buyer_id
     LEFT JOIN payments pay ON pay.order_id = o.id
     ORDER BY o.created_at DESC LIMIT 200`
  );
  res.json(rows);
});

// Update Shipping Fee
router.post('/orders/:id/shipping', async (req, res) => {
  try {
    const { shipping_fee } = req.body;
    const orderId = req.params.id;

    const [items] = await pool.query(
      'SELECT SUM(quantity * unit_price) as product_total FROM order_items WHERE order_id = ?',
      [orderId]
    );

    const productTotal = items[0].product_total || 0;
    const newTotal = Number(productTotal) + Number(shipping_fee);

    await pool.query(
      `UPDATE orders SET total = ?, shipping_fee = ? WHERE id = ?`,
      [newTotal, shipping_fee, orderId]
    );

    res.json({ ok: true, newTotal });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stats', async (_req, res) => {
  const [[sellers]]  = await pool.query(`SELECT COUNT(*) c FROM users WHERE role='seller' AND status='approved'`);
  const [[buyers]]   = await pool.query(`SELECT COUNT(*) c FROM users WHERE role='buyer'`);
  const [[products]] = await pool.query(`SELECT COUNT(*) c FROM products WHERE status='active'`);
  const [[paid]]     = await pool.query(
    `SELECT COUNT(*) c, COALESCE(SUM(total),0) amt FROM orders WHERE status='paid'`
  );
  res.json({
    sellers: sellers.c,
    buyers: buyers.c,
    products: products.c,
    paidOrders: paid.c,
    revenue: paid.amt
  });
});

module.exports = router;