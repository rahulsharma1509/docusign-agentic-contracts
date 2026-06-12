import crypto from 'node:crypto';
import { getConfig, missingDocuSignConfig } from '../_lib/config.js';
import { createEnvelope } from '../_lib/docusign.js';
import { handleOptions, methodNotAllowed, readJson, sendError, sendJson } from '../_lib/http.js';
import { getWorkflow, recordEvent, saveWorkflow } from '../_lib/store.js';

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);

  try {
    const config = getConfig(req);
    const body = await readJson(req);
    const workflow = getWorkflow(body.workflowId);

    if (!workflow) {
      const error = new Error('Workflow not found.');
      error.statusCode = 404;
      throw error;
    }

    if (!body.approved) {
      const rejected = saveWorkflow({
        ...workflow,
        status: 'rejected',
        approval: {
          ...workflow.approval,
          approved: false,
          reviewerName: body.reviewerName || 'Reviewer',
          reviewedAt: new Date().toISOString(),
          comments: body.comments || ''
        }
      });

      recordEvent({
        workflowId: workflow.id,
        eventType: 'human-review-rejected',
        status: rejected.status
      });

      return sendJson(res, 200, { workflow: rejected });
    }

    let envelope;
    let mode = 'docusign';
    if (missingDocuSignConfig(config).length) {
      mode = 'simulation';
      envelope = {
        envelopeId: `sim-${crypto.randomUUID()}`,
        status: 'sent-simulated'
      };
    } else {
      envelope = await createEnvelope(config.docusign, workflow);
    }

    const approved = saveWorkflow({
      ...workflow,
      status: envelope.status || 'sent',
      envelopeId: envelope.envelopeId,
      envelopeMode: mode,
      approval: {
        ...workflow.approval,
        approved: true,
        reviewerName: body.reviewerName || 'Reviewer',
        reviewedAt: new Date().toISOString(),
        comments: body.comments || ''
      }
    });

    recordEvent({
      workflowId: workflow.id,
      envelopeId: approved.envelopeId,
      eventType: mode === 'simulation' ? 'simulated-envelope-created' : 'docusign-envelope-created',
      status: approved.status
    });

    return sendJson(res, 200, { workflow: approved });
  } catch (error) {
    return sendError(res, error);
  }
}
