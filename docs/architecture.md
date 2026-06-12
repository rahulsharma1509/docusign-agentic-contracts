# Architecture

## Workflow

```text
CRM or SaaS deal event
        |
        v
Agentic contract workflow
        |
        | draft, risk flags, DocuSign plan
        v
Human approval checkpoint
        |
        | approved
        v
DocuSign envelope creation
        |
        | Connect events
        v
Workflow status update
```

## Responsibilities

### CRM or SaaS Source

Owns:

- deal data
- customer identity
- signer details
- commercial context
- source event

### AI Contract Agent

Owns:

- draft summary
- recommended terms
- missing-field detection
- risk flags
- approval recommendation
- DocuSign preparation plan

The agent does not own final approval.

### Human Reviewer

Owns:

- approval decision
- comments
- accountability
- legal/commercial escalation

### DocuSign

Owns:

- envelope lifecycle
- signing ceremony
- recipient status
- certificate and completed document records
- Connect webhook events

## Why Human Approval Exists

Contracts can create legal and commercial obligations. The AI agent should help prepare context, but it should not autonomously send agreements. Human approval keeps the system safer and easier to trust.

## Production Data Model

Minimum workflow fields:

```json
{
  "id": "workflow-id",
  "source": "crm-demo",
  "dealName": "Acme renewal",
  "customerName": "Acme Corp",
  "signerEmail": "alex@example.com",
  "draft": {
    "riskLevel": "medium",
    "riskFlags": ["Discount is above threshold"]
  },
  "approval": {
    "required": true,
    "approved": false,
    "reviewerName": null,
    "reviewedAt": null
  },
  "envelopeId": null,
  "status": "draft-ready"
}
```

## Production Upgrade Path

- Replace in-memory storage with durable storage.
- Add reviewer authentication.
- Add approved clause library.
- Add structured evals for risk detection.
- Add queue-based envelope creation.
- Add webhook HMAC validation.
- Add CRM status sync.
