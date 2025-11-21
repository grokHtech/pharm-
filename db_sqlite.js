const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const bcrypt = require('bcrypt');

const DEFAULT_DB = path.join(__dirname, 'data.sqlite');
const DB_FILE = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : (process.env.SQLITE_PATH ? path.resolve(process.env.SQLITE_PATH) : DEFAULT_DB);

async function openDb() {
  // ensure directory exists
  const dir = path.dirname(DB_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return open({ filename: DB_FILE, driver: sqlite3.Database });
}

async function seedIfEmpty() {
  const db = await openDb();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT, price REAL, quantity INTEGER);
    CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, createdAt TEXT, currency TEXT, totalNGN REAL);
    CREATE TABLE IF NOT EXISTS invoice_items (invoiceId TEXT, productId TEXT, name TEXT, qty INTEGER, priceNGN REAL);
    CREATE TABLE IF NOT EXISTS movements (id TEXT PRIMARY KEY, productId TEXT, type TEXT, qty INTEGER, reason TEXT, createdAt TEXT, resultingQty INTEGER);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE, passwordHash TEXT);
  `);
  // ensure at least one admin user
  const row = await db.get('SELECT * FROM users WHERE username = ?', 'admin');
  if (!row) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin', 10);
    await db.run('INSERT INTO users (id, username, passwordHash) VALUES (?, ?, ?)', require('uuid').v4(), 'admin', hash);
  }
  // ensure default settings exist
  const s = await db.get('SELECT COUNT(*) as c FROM settings');
  if (s && s.c === 0) {
    const defaults = {
      companyName: 'Acme Pharmacy',
      address: '123 Health St, Lagos, Nigeria',
      email: 'billing@acmepharmacy.example',
      logoUrl: ''
    };
    for (const k of Object.keys(defaults)) {
      await db.run('INSERT INTO settings (key, value) VALUES (?, ?)', k, String(defaults[k]));
    }
  }
  await db.close();
}

// products
async function getProducts() { const db = await openDb(); const rows = await db.all('SELECT * FROM products'); await db.close(); return rows; }
async function addProduct(p) { const db = await openDb(); const id = require('uuid').v4(); await db.run('INSERT INTO products (id,name,price,quantity) VALUES (?,?,?,?)', id, p.name||'Unnamed', Number(p.price)||0, Number(p.quantity)||0); const prod = await db.get('SELECT * FROM products WHERE id = ?', id); await db.close(); return prod; }
async function updateProduct(id, patch) { const db = await openDb(); const prod = await db.get('SELECT * FROM products WHERE id = ?', id); if (!prod) { await db.close(); throw new Error('Product not found'); } const name = patch.name!==undefined?patch.name:prod.name; const price = patch.price!==undefined?Number(patch.price):prod.price; const qty = patch.quantity!==undefined?Number(patch.quantity):prod.quantity; await db.run('UPDATE products SET name=?, price=?, quantity=? WHERE id=?', name, price, qty, id); const updated = await db.get('SELECT * FROM products WHERE id = ?', id); await db.close(); return updated; }
async function deleteProduct(id) { const db = await openDb(); await db.run('DELETE FROM products WHERE id = ?', id); await db.close(); }

// invoices
async function getInvoices() { const db = await openDb(); const invoices = await db.all('SELECT * FROM invoices ORDER BY createdAt DESC'); for (const inv of invoices) { inv.items = await db.all('SELECT * FROM invoice_items WHERE invoiceId = ?', inv.id); } await db.close(); return invoices; }
async function addInvoice(inv) {
  const db = await openDb();
  // validate availability
  for (const it of inv.items) {
    const p = await db.get('SELECT * FROM products WHERE id = ?', it.id);
    if (!p) { await db.close(); throw new Error(`Product not found: ${it.id}`); }
    if (Number(it.qty) > Number(p.quantity)) { await db.close(); throw new Error(`Insufficient stock for ${p.name}`); }
  }
  const id = require('uuid').v4();
  await db.run('INSERT INTO invoices (id, createdAt, currency, totalNGN) VALUES (?, ?, ?, ?)', id, new Date().toISOString(), inv.currency||'NGN', Number(inv.totalNGN)||0);
  for (const it of inv.items) {
    await db.run('INSERT INTO invoice_items (invoiceId, productId, name, qty, priceNGN) VALUES (?, ?, ?, ?, ?)', id, it.id, it.name||'', Number(it.qty), Number(it.priceNGN));
    // decrement product
    const p = await db.get('SELECT * FROM products WHERE id = ?', it.id);
    const newQty = Math.max(0, (Number(p.quantity) || 0) - Number(it.qty));
    await db.run('UPDATE products SET quantity = ? WHERE id = ?', newQty, it.id);
    // record movement
    await db.run('INSERT INTO movements (id, productId, type, qty, reason, createdAt, resultingQty) VALUES (?, ?, ?, ?, ?, ?, ?)', require('uuid').v4(), it.id, 'OUT', Number(it.qty), 'sale', new Date().toISOString(), newQty);
  }
  const invoice = await db.get('SELECT * FROM invoices WHERE id = ?', id);
  invoice.items = await db.all('SELECT * FROM invoice_items WHERE invoiceId = ?', id);
  await db.close();
  return invoice;
}

// movements
async function recordMovement({ productId, type, qty, reason }) {
  const db = await openDb();
  const p = await db.get('SELECT * FROM products WHERE id = ?', productId);
  if (!p) { await db.close(); throw new Error('Product not found'); }
  const q = Number(qty) || 0;
  if (type === 'OUT') {
    if (q > Number(p.quantity)) { await db.close(); throw new Error('Insufficient stock'); }
    const newQty = Number(p.quantity) - q;
    await db.run('UPDATE products SET quantity = ? WHERE id = ?', newQty, productId);
    await db.run('INSERT INTO movements (id, productId, type, qty, reason, createdAt, resultingQty) VALUES (?, ?, ?, ?, ?, ?, ?)', require('uuid').v4(), productId, 'OUT', q, reason||null, new Date().toISOString(), newQty);
    await db.close();
    return { productId, type: 'OUT', qty: q, reason: reason||null, resultingQty: newQty };
  } else if (type === 'IN') {
    const newQty = (Number(p.quantity) || 0) + q;
    await db.run('UPDATE products SET quantity = ? WHERE id = ?', newQty, productId);
    await db.run('INSERT INTO movements (id, productId, type, qty, reason, createdAt, resultingQty) VALUES (?, ?, ?, ?, ?, ?, ?)', require('uuid').v4(), productId, 'IN', q, reason||null, new Date().toISOString(), newQty);
    await db.close();
    return { productId, type: 'IN', qty: q, reason: reason||null, resultingQty: newQty };
  }
  await db.close();
  throw new Error('Invalid movement type');
}
async function addStock(productId, qty, reason){ return recordMovement({ productId, type:'IN', qty, reason }); }
async function removeStock(productId, qty, reason){ return recordMovement({ productId, type:'OUT', qty, reason }); }
async function getInventoryMovements() { const db = await openDb(); const rows = await db.all('SELECT * FROM movements ORDER BY createdAt DESC'); await db.close(); return rows; }

// settings
async function getSettings() { const db = await openDb(); const rows = await db.all('SELECT key,value FROM settings'); const out = {}; for (const r of rows) out[r.key] = r.value; await db.close(); return out; }
async function updateSettings(updates) { const db = await openDb(); for (const k of Object.keys(updates||{})) { await db.run('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)', k, String(updates[k])); } const res = await getSettings(); await db.close(); return res; }

// users
async function findUser(username) { const db = await openDb(); const u = await db.get('SELECT * FROM users WHERE username = ?', username); await db.close(); return u; }
async function createUser(username, password) { const db = await openDb(); const id = require('uuid').v4(); const hash = await bcrypt.hash(password, 10); await db.run('INSERT INTO users (id, username, passwordHash) VALUES (?, ?, ?)', id, username, hash); const u = await db.get('SELECT * FROM users WHERE id = ?', id); await db.close(); return u; }
async function verifyUser(username, password) { const u = await findUser(username); if (!u) return false; return bcrypt.compare(password, u.passwordHash); }

module.exports = { seedIfEmpty, getProducts, addProduct, updateProduct, deleteProduct, getInvoices, addInvoice, recordMovement, addStock, removeStock, getInventoryMovements, getSettings, updateSettings, findUser, createUser, verifyUser };
