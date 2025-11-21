// Load environment variables from .env when present
try { require('dotenv').config(); } catch (e) { /* dotenv optional */ }
const express = require('express');
const path = require('path');
const db = require('./db');
const rates = require('./rates.json');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// sessions for simple auth
const session = require('express-session');
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// simple auth middleware
function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.redirect('/login');
}

// login/logout
app.get('/login', (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.render('login', { error: 'Missing credentials' });
  try {
    const ok = await db.verifyUser(username, password);
    if (ok) {
      req.session.user = { username };
      return res.redirect('/admin');
    }
    return res.render('login', { error: 'Invalid credentials' });
  } catch (err) {
    console.error('Login error', err);
    return res.render('login', { error: 'Server error' });
  }
});

app.get('/logout', (req, res) => { req.session.destroy(()=>res.redirect('/login')); });

// Basic pages
app.get('/', (req, res) => res.redirect('/dashboard'));

app.get('/dashboard', async (req, res) => {
  const currency = req.query.currency || 'NGN';
  const products = await db.getProducts();
  const invoices = await db.getInvoices();
  res.render('dashboard', { products, invoices, rates, currency });
});

app.get('/inventory', async (req, res) => {
  const currency = req.query.currency || 'NGN';
  const products = await db.getProducts();
  res.render('inventory', { products, rates, currency });
});

app.get('/billing', async (req, res) => {
  const currency = req.query.currency || 'NGN';
  const products = await db.getProducts();
  res.render('billing', { products, rates, currency });
});

// API
app.get('/api/products', async (req, res) => {
  const products = await db.getProducts();
  res.json(products);
});

app.post('/api/products', async (req, res) => {
  const item = req.body;
  try {
    const product = await db.addProduct(item);
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const updated = await db.updateProduct(req.params.id, req.body);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    await db.deleteProduct(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/rates', (req, res) => {
  res.json(rates);
});

app.get('/api/invoices', async (req, res) => {
  const invoices = await db.getInvoices();
  res.json(invoices);
});

app.post('/api/invoices', async (req, res) => {
  try {
    const invoice = await db.addInvoice(req.body);
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Inventory in/out endpoints
app.post('/api/inventory/in', async (req, res) => {
  const { id, qty, reason } = req.body;
  if (!id || !qty) return res.status(400).json({ error: 'id and qty required' });
  try {
    const mv = await db.addStock(id, Number(qty), reason);
    res.json(mv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/inventory/out', async (req, res) => {
  const { id, qty, reason } = req.body;
  if (!id || !qty) return res.status(400).json({ error: 'id and qty required' });
  try {
    const mv = await db.removeStock(id, Number(qty), reason);
    res.json(mv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/inventory/movements', async (req, res) => {
  try {
    // support filtering via query params for AJAX
    const { productId, type, from, to } = req.query;
    let movements = await db.getInventoryMovements();
    if (productId) movements = movements.filter(m => m.productId === productId);
    if (type) movements = movements.filter(m => m.type === type);
    if (from) {
      const fromTs = Date.parse(from);
      if (!Number.isNaN(fromTs)) movements = movements.filter(m => Date.parse(m.createdAt) >= fromTs);
    }
    if (to) {
      const toTs = Date.parse(to);
      if (!Number.isNaN(toTs)) movements = movements.filter(m => Date.parse(m.createdAt) <= toTs);
    }
    // sort desc
    movements.sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    res.json(movements);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CSV export of movements
app.get('/api/inventory/movements/csv', async (req, res) => {
  try {
    // support filtering via query params: productId, type, from, to
    const { productId, type, from, to } = req.query;
    let movements = await db.getInventoryMovements();
    const products = await db.getProducts();
    if (productId) movements = movements.filter(m => m.productId === productId);
    if (type) movements = movements.filter(m => m.type === type);
    if (from) {
      const fromTs = Date.parse(from);
      if (!Number.isNaN(fromTs)) movements = movements.filter(m => Date.parse(m.createdAt) >= fromTs);
    }
    if (to) {
      const toTs = Date.parse(to);
      if (!Number.isNaN(toTs)) movements = movements.filter(m => Date.parse(m.createdAt) <= toTs);
    }
    const lines = [];
    lines.push(['id','productId','productName','type','qty','reason','createdAt','resultingQty'].join(','));
    for (const m of movements) {
      const prod = products.find(p => p.id === m.productId);
      const name = prod ? prod.name.replace(/"/g, '""') : '';
      const row = [
        `"${m.id}"`,
        `"${m.productId}"`,
        `"${name}"`,
        m.type,
        m.qty,
        `"${(m.reason||'').replace(/"/g,'""')}"`,
        `"${m.createdAt}"`,
        m.resultingQty
      ].join(',');
      lines.push(row);
    }
    const csv = lines.join('\n');
    res.setHeader('Content-Disposition', 'attachment; filename="inventory-movements.csv"');
    res.type('text/csv');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Pages: movements and invoices
app.get('/movements', async (req, res) => {
  const currency = req.query.currency || 'NGN';
  const { productId, type, from, to } = req.query;
  let movements = await db.getInventoryMovements();
  const products = await db.getProducts();

  if (productId) movements = movements.filter(m => m.productId === productId);
  if (type) movements = movements.filter(m => m.type === type);
  if (from) {
    const fromTs = Date.parse(from);
    if (!Number.isNaN(fromTs)) movements = movements.filter(m => Date.parse(m.createdAt) >= fromTs);
  }
  if (to) {
    const toTs = Date.parse(to);
    if (!Number.isNaN(toTs)) movements = movements.filter(m => Date.parse(m.createdAt) <= toTs);
  }

  // sort desc
  movements.sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  res.render('movements', { movements, products, rates, currency, filters: { productId, type, from, to } });
});

app.get('/invoices', async (req, res) => {
  const currency = req.query.currency || 'NGN';
  const invoices = await db.getInvoices();
  res.render('invoices', { invoices, rates, currency });
});

app.get('/invoice/:id', async (req, res) => {
  const invoices = await db.getInvoices();
  const invoice = invoices.find(i => i.id === req.params.id);
  if (!invoice) return res.status(404).send('Invoice not found');
  const settings = await db.getSettings();
  res.render('invoice', { invoice, rates, settings });
});

// Admin dashboard and settings
app.get('/admin', requireAuth, async (req, res) => {
  const products = await db.getProducts();
  const invoices = await db.getInvoices();
  const movements = await db.getInventoryMovements();
  const settings = await db.getSettings();
  res.render('admin', { products, invoices, movements, settings });
});

app.get('/admin/settings', requireAuth, async (req, res) => {
  const settings = await db.getSettings();
  res.render('settings', { settings });
});

app.post('/admin/settings', requireAuth, async (req, res) => {
  try {
    const updates = {
      companyName: req.body.companyName,
      address: req.body.address,
      email: req.body.email,
      logoUrl: req.body.logoUrl
    };
    await db.updateSettings(updates);
    res.redirect('/admin');
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get('/api/settings', requireAuth, async (req, res) => {
  const settings = await db.getSettings();
  res.json(settings);
});

app.post('/api/settings', requireAuth, async (req, res) => {
  try {
    const settings = await db.updateSettings(req.body);
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start server after ensuring DB exists
// If this file is run directly, start the server. When required (for tests), don't listen.
if (require.main === module) {
  db.seedIfEmpty().then(() => {
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  }).catch(err => {
    console.error('Failed to seed DB:', err);
  });
} else {
  // allow tests to seed/setup the DB as needed
  module.exports = app;
}
