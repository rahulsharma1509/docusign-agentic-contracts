# DocuSign Agentic Contracts

Agentic AI + DocuSign proof of concept for turning a SaaS business event into a reviewed contract workflow.

This is the fourth project in the DocuSign portfolio series:

1. [`docusign-iam-poc`](https://github.com/rahulsharma1509/docusign-iam-poc) - eSignature API, embedded signing, webhooks
2. [`docusign-saas-bridge`](https://github.com/rahulsharma1509/docusign-saas-bridge) - SaaS/n8n/Salesforce trigger bridge
3. [`docusign-partner-workshop`](https://github.com/rahulsharma1509/docusign-partner-workshop) - partner workshop and enablement package
4. `docusign-agentic-contracts` - AI-assisted contract drafting, risk review, human approval, and DocuSign handoff

## What It Does

The app simulates an AI contract workflow:

```text
CRM/deal trigger
  -> AI contract agent drafts agreement summary
  -> agent identifies risks and required approvals
  -> human reviews and approves
  -> backend sends or simulates DocuSign envelope
  -> webhook updates workflow status
```

## Key Capabilities

- Generates a contract draft from deal/customer inputs
- Produces risk flags and approval recommendations
- Keeps a human approval checkpoint before sending
- Creates a simulated envelope when DocuSign credentials are missing
- Can call DocuSign when credentials are configured
- Can call OpenAI when `OPENAI_API_KEY` is configured
- Runs locally without external dependencies

## Local Setup

```bash
cp .env.example .env
npm run dev
```

Open:

```text
http://localhost:3200
```

## API Routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Shows AI and DocuSign configuration state |
| `POST` | `/api/agent/workflows` | Creates an AI-drafted contract workflow |
| `POST` | `/api/agent/approve` | Approves workflow and sends/simulates DocuSign envelope |
| `GET` | `/api/agent/workflows` | Lists recent workflows |
| `POST` | `/api/webhooks/docusign` | Receives DocuSign Connect events |

## Production Notes

For production, add:

- Durable workflow storage
- Human approval identity and audit trail
- Strong prompt/evaluation test cases
- Contract template controls
- Legal clause library integration
- HMAC validation for DocuSign webhooks
- Queue-based retries for envelope creation and status sync
- Guardrails that prevent fully autonomous sending without approval
