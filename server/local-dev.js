import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import health from '../api/health.js';
import approve from '../api/agent/approve.js';
import workflows from '../api/agent/workflows.js';
import docusignWebhook from '../api/webhooks/docusign.js';
import { sendJson } from '../api/_lib/http.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = path.resolve(__dirname, '../public');
const port = Number(process.env.PORT || 3200);

const routes = [
  { method: 'GET', pattern: /^\/api\/health$/, handler: health },
  { method: 'GET', pattern: /^\/api\/agent\/workflows$/, handler: workflows },
  { method: 'POST', pattern: /^\/api\/agent\/workflows$/, handler: workflows },
  { method: 'POST', pattern: /^\/api\/agent\/approve$/, handler: approve },
  { method: 'POST', pattern: /^\/api\/webhooks\/docusign$/, handler: docusignWebhook }
];

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function matchRoute(req, pathname) {
  return routes.find((route) =>
    route.pattern.test(pathname) && (route.method === req.method || req.method === 'OPTIONS')
  )?.handler || null;
}

function serveStatic(res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.resolve(publicRoot, `.${decodeURIComponent(requested)}`);

  if (!filePath.startsWith(publicRoot)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', contentTypes[path.extname(filePath)] || 'application/octet-stream');
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || `localhost:${port}`}`);
  const handler = matchRoute(req, url.pathname);

  try {
    if (handler) {
      await handler(req, res);
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'API route not found.' });
      return;
    }

    serveStatic(res, url.pathname);
  } catch (error) {
    sendJson(res, error.statusCode || 500, {
      error: error.message || 'Unexpected server error',
      details: error.details
    });
  }
});

server.listen(port, () => {
  console.log(`DocuSign Agentic Contracts running at http://localhost:${port}`);
});
