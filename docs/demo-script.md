# Demo Script

## Opening

"This demo shows how AI can assist the agreement workflow before DocuSign envelope creation. The AI drafts and flags risk, but a human still approves before anything is sent."

## Step 1 - Enter Deal Data

Show the CRM-style form:

- deal name
- customer
- amount
- discount
- term
- signer
- special terms

Narration:

"This is the structured business context an agent might receive from Salesforce, n8n, or a SaaS product."

## Step 2 - Generate AI Draft

Click:

```text
Generate AI draft
```

Narration:

"The agent turns structured deal data into a reviewable agreement summary. It also flags risk and missing fields."

Callouts:

- Summary is draft content.
- Risk flags are decision support.
- Missing fields prevent bad automation.
- DocuSign plan prepares the handoff.

## Step 3 - Human Review

Show:

- recommended terms
- risk flags
- missing fields
- approval reason

Narration:

"This checkpoint is intentional. The AI can assist, but the reviewer owns the decision."

## Step 4 - Approve And Send

Click:

```text
Approve and send
```

Narration:

"After approval, the backend sends or simulates the DocuSign envelope. If DocuSign credentials are configured, this is where the real envelope is created."

## Step 5 - Status Updates

Show workflow history.

Narration:

"DocuSign webhook events update the workflow after sending. In production this status would sync back to the CRM or SaaS platform."

## Closing

"The important pattern is not autonomous contract sending. It is AI-assisted preparation plus human-approved DocuSign execution."
