// Simple file-based storage — in production replace with PostgreSQL/Redis
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return { tenants: {}, colors: {} };
  }
}

function save(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

module.exports = {
  saveTenant(clientKey, info) {
    const data = load();
    data.tenants[clientKey] = info;
    save(data);
  },

  getTenant(clientKey) {
    return load().tenants[clientKey] || null;
  },

  deleteTenant(clientKey) {
    const data = load();
    delete data.tenants[clientKey];
    delete data.colors[clientKey];
    save(data);
  },

  saveColors(clientKey, colors) {
    const data = load();
    data.colors[clientKey] = colors;
    save(data);
  },

  getColors(clientKey) {
    return load().colors[clientKey] || {};
  }
};
