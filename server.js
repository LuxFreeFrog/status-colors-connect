const express = require('express');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const storage = require('./storage');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.RENDER_EXTERNAL_URL   // Render sets this automatically
             || process.env.BASE_URL               // manual override (ngrok, etc.)
             || `http://localhost:${PORT}`;

app.use(bodyParser.json());
app.use(express.static('public'));

// ─── Connect descriptor ───────────────────────────────────────────────────────
app.get('/atlassian-connect.json', (req, res) => {
  res.json({
    name: 'Status Colors',
    description: 'Customize colors for every Jira status — configure once, works for the whole team',
    key: 'com.statuscolors.app',
    baseUrl: BASE_URL,
    vendor: { name: 'Your Company', url: BASE_URL },
    authentication: { type: 'jwt' },
    apiVersion: 1,
    lifecycle: {
      installed:   '/lifecycle/installed',
      uninstalled: '/lifecycle/uninstalled'
    },
    scopes: ['READ'],
    modules: {
      // Inject our script on EVERY Jira page
      webResources: [{
        key: 'status-colors-inject',
        resources: [{ type: 'script', src: '/inject.js' }],
        context: ['atl.general']
      }],
      // Admin settings page: Jira Settings → Apps → Status Colors
      adminPages: [{
        key:  'status-colors-admin',
        name: { value: 'Status Colors' },
        url:  '/admin.html',
        location: 'admin_plugins_menu/global_settings_section'
      }]
    }
  });
});

// ─── Lifecycle hooks ──────────────────────────────────────────────────────────
// Called once when a Jira site installs the app
app.post('/lifecycle/installed', (req, res) => {
  const { clientKey, sharedSecret, baseUrl, displayUrl } = req.body;
  storage.saveTenant(clientKey, { clientKey, sharedSecret, baseUrl, displayUrl });
  console.log('Installed on:', displayUrl || baseUrl);
  res.sendStatus(204);
});

app.post('/lifecycle/uninstalled', (req, res) => {
  storage.deleteTenant(req.body.clientKey);
  res.sendStatus(204);
});

// ─── JWT middleware ───────────────────────────────────────────────────────────
function requireJwt(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^JWT\s+/, '')
             || req.query.jwt;

  if (!token) return res.status(401).json({ error: 'Missing token' });

  try {
    // Decode without verification to read the issuer (= clientKey)
    const payload = jwt.decode(token);
    if (!payload?.iss) throw new Error('No issuer');

    const tenant = storage.getTenant(payload.iss);
    if (!tenant) return res.status(401).json({ error: 'Unknown tenant' });

    // Verify signature with the tenant's shared secret
    jwt.verify(token, tenant.sharedSecret, { algorithms: ['HS256'] });

    req.tenant = tenant;
    next();
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// ─── API: get colors ──────────────────────────────────────────────────────────
// Called from inject.js (runs on every Jira page) and admin.html
app.get('/api/colors', requireJwt, (req, res) => {
  res.json({ colors: storage.getColors(req.tenant.clientKey) });
});

// ─── API: save colors ─────────────────────────────────────────────────────────
// Called from admin.html when admin clicks Save
app.post('/api/colors', requireJwt, (req, res) => {
  const { colors } = req.body;
  if (!colors || typeof colors !== 'object') {
    return res.status(400).json({ error: 'Invalid payload' });
  }
  storage.saveColors(req.tenant.clientKey, colors);
  res.json({ ok: true });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Status Colors server running at ${BASE_URL}`);
  console.log(`Descriptor: ${BASE_URL}/atlassian-connect.json`);
});
