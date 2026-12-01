const router = require('express').Router();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { normalizePhone } = require('../config/mpesa');

router.post('/register', async (req, res) => {
  try {
    const { full_name, email, phone, password } = req.body;

    if (!full_name || !email || !phone || !password)
      return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const cleanPhone = normalizePhone(phone);
    
    // FORCE ALL NEW SIGNUPS TO BE CUSTOMERS (BUYERS)
    const wantedRole = 'buyer'; 
    const accountStatus = 'approved';

    const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (exists.length) return res.status(409).json({ error: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [full_name, email, cleanPhone, hash, wantedRole, accountStatus]
    );

    res.status(201).json({
      message: 'Account created successfully. You can log in now.',
      userId: result.insertId
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (!rows.length) return res.status(401).json({ error: 'Invalid credentials' });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    if (user.status === 'pending')
      return res.status(403).json({ error: 'Your account is awaiting approval' });
    if (user.status === 'suspended')
      return res.status(403).json({ error: 'Account suspended' });

    req.session.user = {
      id: user.id,
      name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role
    };
    res.json({ user: req.session.user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

/* ---- FORGOT PASSWORD FLOW ---- */

// 1. Request Reset Code
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    
    if (!rows.length) {
      return res.status(404).json({ error: 'No account found with that email address.' });
    }

    // Generate a 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    // Code expires in 15 minutes
    const expires = new Date(Date.now() + 15 * 60000); 

    await pool.query(
      'UPDATE users SET reset_code = ?, reset_expires = ? WHERE email = ?',
      [code, expires, email]
    );

    // TESTING ONLY: Sending the code in the response so we can see it.
    // In production, you would send this via SMS (Africa's Talking) or Email (Nodemailer).
    res.json({ 
      message: 'Verification code generated.',
      test_code: code 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Reset Password with Code
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const [rows] = await pool.query(
      'SELECT id, reset_expires FROM users WHERE email = ? AND reset_code = ?',
      [email, code]
    );

    if (!rows.length) {
      return res.status(400).json({ error: 'Invalid verification code.' });
    }

    if (new Date() > new Date(rows[0].reset_expires)) {
      return res.status(400).json({ error: 'Code has expired. Please request a new one.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);

    // Update password and clear the reset code
    await pool.query(
      'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires = NULL WHERE email = ?',
      [hash, email]
    );

    res.json({ message: 'Password reset successfully! You can now log in.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;