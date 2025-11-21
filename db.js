
// db.js: Adapter wrapper. Only export the correct adapter based on environment.
if ((process.env.DB_TYPE && process.env.DB_TYPE.toLowerCase() === 'sqlite') || process.env.USE_SQLITE) {
  module.exports = require('./db_sqlite');
} else {
  module.exports = require('./db_json');
}
