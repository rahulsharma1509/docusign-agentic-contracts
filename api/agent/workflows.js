import { getConfig } from '../_lib/config.js';
import { generateContractDraft } from '../_lib/contractAgent.js';
import { handleOptions, methodNotAllowed, readJson, sendError, sendJson } from '../_lib/http.js';
import { listEventsForWorkflow, listWorkflows, recordEvent, saveWorkflow } from '../_lib/store.js';

const requiredFields = ['dealName', 'customerName', 'signerName', 'signerEmail'];

function validateDeal(body) {
  const missing = requiredFields.filter((field) => !body[field]);
  if (!missing.length) return;

  const error = new Error('Missing required deal fields.');
  error.statusCode = 400;
  error.details = { missing };
  throw error;
}

function normalizeDeal(body) {
  return {
    dealName: String(body.dealName || '').trim(),
    customerName: String(body.customerName || '').trim(),
    signerName: String(body.signerName || '').trim(),
    signerEmail: String(body.signerEmail || '').trim(),
    amount: body.amount || '',
    currency: body.currency || 'USD',
    termMonths: body.termMonths || 12,
    discountPercent: body.discountPercent || 0,
    region: body.region || 'US',
    product: body.product || 'Agreement Cloud',
    specialTerms: body.specialTerms || '',
    source: body.source || 'crm-demo'
  };
}

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;

  try {
    if (req.method === 'GET') {
      const workflows = listWorkflows().map((workflow) => ({
        ...workflow,
        events: listEventsForWorkflow(workflow.id).slice(0, 5)
      }));
      return sendJson(res, 200, { workflows });
    }

    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);

    const config = getConfig(req);
    const body = await readJson(req);
    validateDeal(body);

    const deal = normalizeDeal(body);
    const draft = await generateContractDraft(config, deal);
    const workflow = saveWorkflow({
      ...deal,
      status: 'draft-ready',
      draft,
      agentMode: draft.mode,
      approval: {
        required: true,
        approved: false,
        reason: draft.approvalReason
      }
    });

    recordEvent({
      workflowId: workflow.id,
      eventType: 'agent-draft-created',
      status: workflow.status,
      riskLevel: draft.riskLevel
    });

    return sendJson(res, 201, { workflow });
  } catch (error) {
    return sendError(res, error);
  }
}
