const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');

const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(__dirname, 'db.json');

const DEFAULT = {
  products: [
    { id: uuidv4(), name: 'Paracetamol 500mg', price: 400, quantity: 120 },
    { id: uuidv4(), name: 'Amoxicillin 500mg', price: 1500, quantity: 60 },
    { id: uuidv4(), name: 'Cough Syrup 100ml', price: 800, quantity: 40 }
  ],
  invoices: [],
  inventoryMovements: [],
  settings: {
    companyName: 'Acme Pharmacy',
    address: '123 Health St, Lagos, Nigeria',
    email: 'billing@acmepharmacy.example',
    logoUrl: ''
  },
  users: []
};

async function readDb() {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return { ...DEFAULT };
  }
}

async function writeDb(data) {
  await fs.writeFile(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

async function seedIfEmpty() {
  try {
    await fs.access(DB_PATH);
    const d = await readDb();
    if (!d.products) {
      await writeDb(DEFAULT);
    }
    // ensure admin user
    if (!d.users || d.users.length === 0) {
      const pw = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin', 10);
      d.users = [{ id: uuidv4(), username: 'admin', passwordHash: pw }];
      await writeDb(d);
    }
  } catch (err) {
    // create file
    const copy = { ...DEFAULT };
    const pw = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin', 10);
    copy.users = [{ id: uuidv4(), username: 'admin', passwordHash: pw }];
    await writeDb(copy);
  }
}

async function getProducts() { const d = await readDb(); return d.products || []; }
async function addProduct(p) { const d = await readDb(); const product = { id: uuidv4(), name: p.name||'Unnamed', price: Number(p.price)||0, quantity: Number(p.quantity)||0 }; d.products = d.products||[]; d.products.push(product); await writeDb(d); return product; }
async function updateProduct(id, patch) { const d = await readDb(); d.products = d.products||[]; const idx = d.products.findIndex(x=>x.id===id); if (idx===-1) throw new Error('Product not found'); const prod = d.products[idx]; prod.name = patch.name!==undefined?patch.name:prod.name; prod.price = patch.price!==undefined?Number(patch.price):prod.price; prod.quantity = patch.quantity!==undefined?Number(patch.quantity):prod.quantity; d.products[idx]=prod; await writeDb(d); return prod; }
async function deleteProduct(id) { const d = await readDb(); d.products = (d.products||[]).filter(x=>x.id!==id); await writeDb(d); }

async function getInvoices() { const d = await readDb(); return d.invoices||[]; }
async function addInvoice(inv) {
  const d = await readDb(); d.invoices = d.invoices||[]; const invoice = { id: uuidv4(), createdAt: new Date().toISOString(), items: inv.items||[], currency: inv.currency||'NGN', totalNGN: Number(inv.totalNGN)||0 };
  // validate
  for (const it of invoice.items) { const product = d.products.find(p=>p.id===it.id); if (!product) throw new Error(`Product not found: ${it.id}`); const removed = Number(it.qty||0); const avail = Number(product.quantity||0); if (removed>avail) throw new Error(`Insufficient stock for product '${product.name}' (requested ${removed}, available ${avail})`); }
  for (const it of invoice.items) { const product = d.products.find(p=>p.id===it.id); const removed = Number(it.qty||0); product.quantity = Math.max(0,(product.quantity||0)-removed); d.inventoryMovements = d.inventoryMovements||[]; d.inventoryMovements.push({ id: uuidv4(), productId: product.id, type: 'OUT', qty: removed, reason: 'sale', createdAt: new Date().toISOString(), resultingQty: product.quantity }); }
  d.invoices.push(invoice); await writeDb(d); return invoice;
}

async function recordMovement({ productId, type, qty, reason }) { const d = await readDb(); d.products = d.products||[]; const product = d.products.find(p=>p.id===productId); if (!product) throw new Error('Product not found'); const q = Number(qty)||0; if (type==='IN') { product.quantity = (product.quantity||0)+q; } else if (type==='OUT') { const avail = Number(product.quantity||0); if (q>avail) throw new Error(`Insufficient stock for product '${product.name}': requested=${q}, available=${avail}`); product.quantity = avail - q; } else throw new Error('Invalid movement type'); d.inventoryMovements = d.inventoryMovements||[]; const mv = { id: uuidv4(), productId, type, qty: q, reason: reason||null, createdAt: new Date().toISOString(), resultingQty: product.quantity }; d.inventoryMovements.push(mv); await writeDb(d); return mv; }
async function addStock(productId, qty, reason){ return recordMovement({ productId, type:'IN', qty, reason }); }
async function removeStock(productId, qty, reason){ return recordMovement({ productId, type:'OUT', qty, reason }); }
async function getInventoryMovements(){ const d = await readDb(); return d.inventoryMovements||[]; }
async function getSettings(){ const d = await readDb(); return d.settings||{}; }
async function updateSettings(updates){ const d = await readDb(); d.settings = Object.assign({}, d.settings||{}, updates||{}); await writeDb(d); return d.settings; }

// Users
async function createUser(username, password){ const d = await readDb(); d.users = d.users||[]; const pwHash = await bcrypt.hash(password, 10); const user = { id: uuidv4(), username, passwordHash: pwHash }; d.users.push(user); await writeDb(d); return user; }
async function findUser(username){ const d = await readDb(); d.users = d.users||[]; return d.users.find(u=>u.username===username); }
async function verifyUser(username, password){ const u = await findUser(username); if (!u) return false; return bcrypt.compare(password, u.passwordHash); }

module.exports = { seedIfEmpty, getProducts, addProduct, updateProduct, deleteProduct, getInvoices, addInvoice, recordMovement, addStock, removeStock, getInventoryMovements, getSettings, updateSettings, createUser, findUser, verifyUser };
