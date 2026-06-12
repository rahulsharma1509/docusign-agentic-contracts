import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const envLoadedKey = Symbol.for('docusignAgenticContracts.envLoaded');

function parseEnvValue(raw) {
  let value = raw.trim();
  const quote = value[0];
  if ((quote === '"' || quote === "'") && value[value.length - 1] === quote) {
    value = value.slice(1, -1);
  }
  return value.replace(/\\n/g, '\n');
}

function loadEnvFile(filePath, originalEnvKeys) {
  if (!fs.existsSync(filePath)) return;

  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    if (!key || originalEnvKeys.has(key)) continue;
    process.env[key] = parseEnvValue(trimmed.slice(separator + 1));
  }
}

export function loadEnvFiles() {
  if (globalThis[envLoadedKey]) return;
  const originalEnvKeys = new Set(Object.keys(process.env));
  loadEnvFile(path.join(projectRoot, '.env'), originalEnvKeys);
  loadEnvFile(path.join(projectRoot, '.env.local'), originalEnvKeys);
  globalThis[envLoadedKey] = true;
}

function cleanUrl(value) {
  return String(value || '').replace(/\/+$/, '');
}

function requestBaseUrl(req) {
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  if (!host) return '';
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${host}`;
}

export function getConfig(req) {
  loadEnvFiles();
  const appBaseUrl = cleanUrl(process.env.APP_BASE_URL || requestBaseUrl(req) || 'http://localhost:3200');

  return {
    appBaseUrl,
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini'
    },
    docusign: {
      integrationKey: process.env.DOCUSIGN_INTEGRATION_KEY || '',
      userId: process.env.DOCUSIGN_USER_ID || '',
      accountId: process.env.DOCUSIGN_ACCOUNT_ID || '',
      privateKey: process.env.DOCUSIGN_PRIVATE_KEY || '',
      authServer: process.env.DOCUSIGN_AUTH_SERVER || 'account-d.docusign.com',
      basePath: process.env.DOCUSIGN_BASE_PATH || 'demo.docusign.net/restapi',
      webhookUrl: `${appBaseUrl}/api/webhooks/docusign`,
      webhookSecret: process.env.DOCUSIGN_WEBHOOK_SECRET || ''
    }
  };
}

export function missingDocuSignConfig(config) {
  const required = {
    DOCUSIGN_INTEGRATION_KEY: config.docusign.integrationKey,
    DOCUSIGN_USER_ID: config.docusign.userId,
    DOCUSIGN_ACCOUNT_ID: config.docusign.accountId,
    DOCUSIGN_PRIVATE_KEY: config.docusign.privateKey
  };

  return Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);
}

export function publicConfig(config) {
  const missing = missingDocuSignConfig(config);
  return {
    aiMode: config.openai.apiKey ? 'openai' : 'simulation',
    docusignMode: missing.length ? 'simulation' : 'docusign',
    missingDocuSign: missing,
    openaiModel: config.openai.model,
    appBaseUrl: config.appBaseUrl,
    webhookUrl: config.docusign.webhookUrl
  };
}
