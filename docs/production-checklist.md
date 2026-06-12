# Production Checklist

## AI Controls

- Approved prompt stored and versioned.
- Structured output schema enforced.
- Risk eval cases maintained.
- Human approval required before sending.
- Clause library reviewed by legal.
- Generated content labeled as draft.

## Workflow Controls

- Durable workflow storage.
- Reviewer identity captured.
- Approval comments stored.
- Rejection path implemented.
- Idempotency key added for source deal.
- Audit trail exportable.

## DocuSign Controls

- Credentials stored in secret manager.
- JWT consent completed.
- HMAC webhook validation enabled.
- Envelope custom fields include workflow ID.
- Completed status updates stored.
- Document retention policy defined.

## Integration Controls

- CRM/n8n trigger authentication.
- Status sync retries.
- Error dashboard or logs.
- Monitoring and alerts.
- Rate-limit handling.
- Backfill/reconciliation job.
