const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const pool = require('../config/db');
const { requireRole } = require('../middleware/auth');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `p_${Date.now()}_${Math.round(Math.random() * 1e6)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype))
      return cb(new Error('Only JPG, PNG or WEBP images are allowed'));
    cb(null, true);
  }
});

/* ---- Public: browse gallery ---- */
router.get('/', async (req, res) => {
  const { q, category } = req.query;
  
  // Show products where the user is approved OR the user is the admin
  let sql = `
    SELECT p.id, p.name, p.description, p.category, p.price, p.stock, p.image_path,
           u.full_name AS seller_name
    FROM products p
    JOIN users u ON u.id = p.seller_id
    WHERE p.status = 'active' AND (u.status = 'approved' OR u.role = 'admin')`;
  const params = [];

  if (category && category !== 'All') {
    sql += ' AND p.category = ?';
    params.push(category);
  }
  if (q) {
    sql += ' AND (p.name LIKE ? OR p.description LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }
  sql += ' ORDER BY p.created_at DESC LIMIT 200';

  const [rows] = await pool.query(sql, params);
  res.json(rows);
});

router.get('/categories', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT DISTINCT category FROM products WHERE status='active' ORDER BY category`
  );
  res.json(rows.map((r) => r.category));
});

/* ---- Admin/Seller: get own products ---- */
router.get('/mine', requireRole('admin', 'seller'), async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM products WHERE seller_id = ? ORDER BY created_at DESC',
    [req.session.user.id]
  );
  res.json(rows);
});

/* ---- Admin/Seller: create product ---- */
router.post('/', requireRole('admin', 'seller'), upload.single('image'), async (req, res) => {
  try {
    const { name, description, category, price, stock } = req.body;
    if (!name || !price) return res.status(400).json({ error: 'Name and price are required' });
    if (Number(price) <= 0) return res.status(400).json({ error: 'Price must be greater than 0' });

    const image_path = req.file ? `/uploads/${req.file.filename}` : null;

    const [result] = await pool.query(
      `INSERT INTO products (seller_id, name, description, category, price, stock, image_path)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        req.session.user.id,
        name,
        description || '',
        category || 'General',
        Number(price),
        Number(stock) || 0,
        image_path
      ]
    );

    res.status(201).json({ id: result.insertId, image_path });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ---- Admin/Seller: update product ---- */
router.put('/:id', requireRole('admin', 'seller'), async (req, res) => {
  const { name, description, category, price, stock, status } = req.body;
  const [result] = await pool.query(
    `UPDATE products SET name=?, description=?, category=?, price=?, stock=?, status=?
     WHERE id=? AND seller_id=?`,
    [name, description, category, Number(price), Number(stock), status,
     req.params.id, req.session.user.id]
  );
  if (!result.affectedRows) return res.status(404).json({ error: 'Product not found' });
  res.json({ ok: true });
});

/* ---- Admin/Seller: delete product ---- */
router.delete('/:id', requireRole('admin', 'seller'), async (req, res) => {
  const [rows] = await pool.query(
    'SELECT image_path FROM products WHERE id=? AND seller_id=?',
    [req.params.id, req.session.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Product not found' });

  if (rows[0].image_path) {
    const file = path.join(__dirname, '..', 'public', rows[0].image_path);
    fs.promises.unlink(file).catch(() => {});
  }

  await pool.query('DELETE FROM products WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

/* ---- Get Single Product Details ---- */
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, u.full_name AS seller_name 
      FROM products p 
      JOIN users u ON u.id = p.seller_id 
      WHERE p.id = ? AND p.status = 'active'
    `, [req.params.id]);

    if (!rows.length) return res.status(404).json({ error: 'Product not found' });
    
    const product = rows[0];

    // Get recommended products (same category, different ID)
    const [recommended] = await pool.query(`
      SELECT id, name, price, image_path, category 
      FROM products 
      WHERE category = ? AND id != ? AND status = 'active' 
      LIMIT 4
    `, [product.category, product.id]);

    res.json({ product, recommended });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;