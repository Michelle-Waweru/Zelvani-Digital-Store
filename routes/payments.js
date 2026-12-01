const router = require('express').Router();
const pool = require('../config/db');
const { requireLogin } = require('../middleware/auth');

router.post('/callback', async (req, res) => {
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });

  try {
    const cb = req.body?.Body?.stkCallback;
    if (!cb) return console.warn('[ZDS] Bad callback payload', req.body);

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = cb;

    let receipt = null, amount = null, phone = null;

    if (ResultCode === 0 && CallbackMetadata?.Item) {
      for (const item of CallbackMetadata.Item) {
        if (item.Name === 'MpesaReceiptNumber') receipt = item.Value;
        if (item.Name === 'Amount') amount = item.Value;
        if (item.Name === 'PhoneNumber') phone = String(item.Value);
      }
    }

    const status = ResultCode === 0 ? 'success' : 'failed';

    const [rows] = await pool.query(
      'SELECT order_id FROM payments WHERE checkout_request_id = ?',
      [CheckoutRequestID]
    );
    if (!rows.length) return console.warn('[ZDS] Unknown CheckoutRequestID', CheckoutRequestID);
    const orderId = rows[0].order_id;

    await pool.query(
      `UPDATE payments
       SET status=?, result_code=?, result_desc=?, mpesa_receipt=?, amount=COALESCE(?,amount),
           phone=COALESCE(?,phone), raw_callback=?
       WHERE checkout_request_id=?`,
      [status, ResultCode, ResultDesc, receipt, amount, phone,
       JSON.stringify(req.body), CheckoutRequestID]
    );

    if (status === 'success') {
      await pool.query(`UPDATE orders SET status='paid' WHERE id=?`, [orderId]);

      const [lines] = await pool.query(
        'SELECT product_id, quantity FROM order_items WHERE order_id=?',
        [orderId]
      );
      for (const l of lines) {
        await pool.query(
          'UPDATE products SET stock = GREATEST(stock - ?, 0) WHERE id = ?',
          [l.quantity, l.product_id]
        );
      }
      console.log(`[ZDS] ✅ Order ${orderId} PAID — receipt ${receipt}`);
    } else {
      await pool.query(`UPDATE orders SET status='failed' WHERE id=?`, [orderId]);
      console.log(`[ZDS] ❌ Order ${orderId} FAILED — ${ResultDesc}`);
    }
  } catch (err) {
    console.error('[ZDS] Callback processing error:', err);
  }
});

router.get('/status/:checkoutRequestId', requireLogin, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT pay.status, pay.result_desc, pay.mpesa_receipt,
            o.id AS order_id, o.status AS order_status, o.total
     FROM payments pay
     JOIN orders o ON o.id = pay.order_id
     WHERE pay.checkout_request_id = ? AND o.buyer_id = ?`,
    [req.params.checkoutRequestId, req.session.user.id]
  );

  if (!rows.length) return res.status(404).json({ error: 'Payment not found' });
  res.json(rows[0]);
});

module.exports = router;