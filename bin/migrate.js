const fs = require('fs').promises;
const path = require('path');
const dbSqlite = require('../db_sqlite');

async function migrate() {
  const src = path.join(__dirname, '..', 'db.json');
  try {
    const raw = await fs.readFile(src, 'utf8');
    const d = JSON.parse(raw);
    console.log('Found db.json, migrating to SQLite...');
    await dbSqlite.seedIfEmpty();
    // insert products
    for (const p of d.products || []) {
      try {
        await dbSqlite.addProduct({ name: p.name, price: p.price, quantity: p.quantity, id: p.id });
      } catch (e) { /* ignore duplicates */ }
    }
    // insert movements
    for (const m of d.inventoryMovements || []) {
      try {
        await dbSqlite.recordMovement({ productId: m.productId, type: m.type, qty: m.qty, reason: m.reason });
      } catch (e) { /* ignore */ }
    }
    // insert invoices
    for (const inv of d.invoices || []) {
      try {
        await dbSqlite.addInvoice(inv);
      } catch (e) { /* ignore */ }
    }
    console.log('Migration complete.');
  } catch (err) {
    console.error('No db.json found or failed to migrate:', err.message);
    process.exit(1);
  }
}

migrate();
