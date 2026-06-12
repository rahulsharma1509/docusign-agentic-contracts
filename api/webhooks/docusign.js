import crypto from 'node:crypto';
import { getConfig } from '../_lib/config.js';
import { getWorkflowByEnvelopeId, recordEvent, saveWorkflow } from '../_lib/store.js';
import { handleOptions, methodNotAllowed, readRawBody, sendError, sendJson } from '../_lib/http.js';

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left || '');
  const rightBuffer = Buffer.from(right || '');
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function verifySignature(config, req, rawBody) {
  const secret = config.docusign.webhookSecret;
  if (!secret) return { verified: false, skipped: true };

  const supplied = req.headers['x-docusign-signature-1'];
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
  if (!safeEqual(supplied, expected)) {
    const error = new Error('Invalid DocuSign webhook signature.');
    error.statusCode = 401;
    throw error;
  }
  return { verified: true, skipped: false };
}

function firstXmlMatch(xml, names) {
  for (const name of names) {
    const match = xml.match(new RegExp(`<${name}>([^<]+)</${name}>`, 'i'));
    if (match) return match[1];
  }
  return '';
}

function parsePayload(rawBody) {
  const text = rawBody.toString('utf8');
  try {
    const payload = JSON.parse(text);
    return {
      payload,
      envelopeId: payload.data?.envelopeId
        || payload.envelopeId
        || payload.envelopeSummary?.envelopeId
        || payload.data?.envelopeSummary?.envelopeId
        || '',
      status: payload.data?.envelopeSummary?.status
        || payload.envelopeSummary?.status
        || payload.status
        || payload.event
        || 'event-received',
      eventType: payload.event || payload.eventType || 'connect-json'
    };
  } catch {
    return {
      payload: text.slice(0, 5000),
      envelopeId: firstXmlMatch(text, ['EnvelopeID', 'EnvelopeId', 'envelopeId']),
      status: firstXmlMatch(text, ['Status', 'status']) || 'event-received',
      eventType: 'connect-xml'
    };
  }
}

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);

  try {
    const config = getConfig(req);
    const rawBody = await readRawBody(req);
    const signature = verifySignature(config, req, rawBody);
    const parsed = parsePayload(rawBody);
    const workflow = getWorkflowByEnvelopeId(parsed.envelopeId);

    const event = recordEvent({
      workflowId: workflow?.id || '',
      envelopeId: parsed.envelopeId,
      eventType: parsed.eventType,
      status: parsed.status,
      signature,
      payload: parsed.payload
    });

    let updatedWorkflow = workflow;
    if (workflow) {
      updatedWorkflow = saveWorkflow({
        ...workflow,
        status: parsed.status,
        lastWebhookAt: event.receivedAt
      });
    }

    return sendJson(res, 200, {
      ok: true,
      matchedWorkflow: Boolean(workflow),
      workflow: updatedWorkflow,
      event
    });
  } catch (error) {
    return sendError(res, error);
  }
}
