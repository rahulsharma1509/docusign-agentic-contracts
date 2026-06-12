import crypto from 'node:crypto';
import { missingDocuSignConfig } from './config.js';

const tokenCacheKey = Symbol.for('docusignAgenticContracts.tokenCache');

function tokenCache() {
  if (!globalThis[tokenCacheKey]) globalThis[tokenCacheKey] = new Map();
  return globalThis[tokenCacheKey];
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function normalizeBasePath(basePath) {
  return String(basePath || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

function ensureConfigured(config) {
  const missing = missingDocuSignConfig({ docusign: config });
  if (!missing.length) return;

  const error = new Error('DocuSign environment is not fully configured.');
  error.statusCode = 500;
  error.details = { missing };
  throw error;
}

function createJwt(config) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({
    iss: config.integrationKey,
    sub: config.userId,
    aud: config.authServer,
    iat: now,
    exp: now + 3600,
    scope: 'signature impersonation'
  }));

  const signingInput = `${header}.${payload}`;
  const signature = crypto.sign(
    'RSA-SHA256',
    Buffer.from(signingInput),
    String(config.privateKey).replace(/\\n/g, '\n').trim()
  );
  return `${signingInput}.${base64Url(signature)}`;
}

async function getAccessToken(config) {
  ensureConfigured(config);

  const cacheKey = `${config.integrationKey}:${config.userId}:${config.authServer}`;
  const cached = tokenCache().get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60000) return cached.value;

  const response = await fetch(`https://${config.authServer}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: createJwt(config)
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error_description || payload.error || 'DocuSign token request failed.');
    error.statusCode = response.status;
    error.details = payload;
    throw error;
  }

  tokenCache().set(cacheKey, {
    value: payload.access_token,
    expiresAt: Date.now() + Number(payload.expires_in || 3600) * 1000
  });
  return payload.access_token;
}

async function docusignRequest(config, apiPath, options = {}) {
  const token = await getAccessToken(config);
  const response = await fetch(`https://${normalizeBasePath(config.basePath)}${apiPath}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const text = await response.text();
    let details = text;
    try { details = JSON.parse(text); } catch {}
    const error = new Error(details.message || details.error || details || 'DocuSign API request failed.');
    error.statusCode = response.status;
    error.details = details;
    throw error;
  }

  return response.json();
}

function escapePdfText(value) {
  return String(value || '').replace(/[()\\]/g, ' ');
}

function agreementPdfBase64(workflow) {
  const draft = workflow.draft || {};
  const terms = (draft.recommendedTerms || []).slice(0, 5);
  const lines = [
    `BT /F1 18 Tf 72 730 Td (${escapePdfText(draft.title || workflow.dealName || 'AI Draft Agreement')}) Tj ET\n`,
    `BT /F1 12 Tf 72 690 Td (Customer: ${escapePdfText(workflow.customerName)}) Tj ET\n`,
    `BT /F1 12 Tf 72 670 Td (Deal: ${escapePdfText(workflow.dealName)}) Tj ET\n`,
    `BT /F1 12 Tf 72 650 Td (Risk: ${escapePdfText(draft.riskLevel || 'unknown')}) Tj ET\n`,
    ...terms.map((term, index) => `BT /F1 10 Tf 72 ${610 - index * 18} Td (- ${escapePdfText(term)}) Tj ET\n`),
    'BT /F1 12 Tf 72 500 Td (Signature:) Tj ET\n',
    'BT /F1 12 Tf 150 500 Td (/sn1/) Tj ET\n',
    'BT /F1 12 Tf 72 460 Td (Date:) Tj ET\n',
    'BT /F1 12 Tf 150 460 Td (/date1/) Tj ET\n'
  ].join('');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(lines)} >>\nstream\n${lines}endstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets[index + 1] = Buffer.byteLength(pdf);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf).toString('base64');
}

export function canUseDocuSign(config) {
  return missingDocuSignConfig(config).length === 0;
}

export async function createEnvelope(config, workflow) {
  const envelope = {
    emailSubject: `AI-prepared agreement ready for signature: ${workflow.dealName}`,
    emailBlurb: 'This agreement was prepared through a human-approved AI-assisted workflow.',
    status: 'sent',
    documents: [{
      documentBase64: agreementPdfBase64(workflow),
      name: workflow.draft?.docusignPlan?.documentName || `${workflow.dealName || 'agreement'}.pdf`,
      fileExtension: 'pdf',
      documentId: '1'
    }],
    recipients: {
      signers: [{
        name: workflow.signerName,
        email: workflow.signerEmail,
        recipientId: '1',
        routingOrder: '1',
        tabs: {
          signHereTabs: [{ anchorString: '/sn1/', anchorUnits: 'pixels', anchorXOffset: '0', anchorYOffset: '12' }],
          dateSignedTabs: [{ anchorString: '/date1/', anchorUnits: 'pixels', anchorXOffset: '0', anchorYOffset: '-2' }]
        }
      }]
    },
    customFields: {
      textCustomFields: [
        { name: 'workflowId', value: workflow.id, show: 'false' },
        { name: 'agentMode', value: workflow.agentMode, show: 'false' },
        { name: 'riskLevel', value: workflow.draft?.riskLevel || 'unknown', show: 'false' }
      ]
    },
    eventNotification: {
      url: config.webhookUrl,
      loggingEnabled: 'true',
      requireAcknowledgment: 'true',
      includeDocuments: 'false',
      envelopeEvents: [
        { envelopeEventStatusCode: 'sent' },
        { envelopeEventStatusCode: 'delivered' },
        { envelopeEventStatusCode: 'completed' },
        { envelopeEventStatusCode: 'declined' },
        { envelopeEventStatusCode: 'voided' }
      ],
      eventData: {
        version: 'restv2.1',
        format: 'json',
        includeData: ['custom_fields', 'recipients']
      }
    }
  };

  return docusignRequest(config, `/v2.1/accounts/${config.accountId}/envelopes`, {
    method: 'POST',
    body: JSON.stringify(envelope)
  });
}
