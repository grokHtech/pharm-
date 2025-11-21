const db = require('../db');

(async ()=>{
  try {
    await db.seedIfEmpty();
    console.log('Database seeded/ready.');
  } catch (err) {
    console.error('Failed to seed DB:', err);
    process.exit(1);
  }
})();
