const systemPrompt = `
You are a contract workflow assistant for a SaaS company.
Create a concise agreement draft from deal data.
Flag missing information and business/legal risk.
Never approve or send a contract yourself.
Return structured JSON only.
`;

export function buildAgentInput(deal) {
  return {
    dealName: deal.dealName || 'Untitled deal',
    customerName: deal.customerName || '',
    signerName: deal.signerName || '',
    signerEmail: deal.signerEmail || '',
    amount: deal.amount || '',
    currency: deal.currency || 'USD',
    termMonths: deal.termMonths || 12,
    discountPercent: deal.discountPercent || 0,
    region: deal.region || 'US',
    product: deal.product || 'Agreement Cloud',
    specialTerms: deal.specialTerms || ''
  };
}

export async function generateContractDraft(config, deal) {
  if (config.openai.apiKey) {
    try {
      return await generateWithOpenAI(config, deal);
    } catch (error) {
      return {
        ...generateSimulatedDraft(deal),
        mode: 'simulation-fallback',
        agentNotes: [`OpenAI request failed, using deterministic fallback: ${error.message}`]
      };
    }
  }

  return generateSimulatedDraft(deal);
}

async function generateWithOpenAI(config, deal) {
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'summary', 'recommendedTerms', 'riskLevel', 'riskFlags', 'missingFields', 'approvalRequired', 'approvalReason', 'docusignPlan', 'agentNotes'],
    properties: {
      title: { type: 'string' },
      summary: { type: 'string' },
      recommendedTerms: { type: 'array', items: { type: 'string' } },
      riskLevel: { type: 'string', enum: ['low', 'medium', 'high'] },
      riskFlags: { type: 'array', items: { type: 'string' } },
      missingFields: { type: 'array', items: { type: 'string' } },
      approvalRequired: { type: 'boolean' },
      approvalReason: { type: 'string' },
      docusignPlan: {
        type: 'object',
        additionalProperties: false,
        required: ['documentName', 'signingMode', 'recipientRole', 'customFields'],
        properties: {
          documentName: { type: 'string' },
          signingMode: { type: 'string' },
          recipientRole: { type: 'string' },
          customFields: { type: 'array', items: { type: 'string' } }
        }
      },
      agentNotes: { type: 'array', items: { type: 'string' } }
    }
  };

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openai.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: config.openai.model,
      input: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: JSON.stringify(buildAgentInput(deal), null, 2) }
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'contract_workflow_recommendation',
          schema,
          strict: true
        }
      }
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error?.message || 'OpenAI draft generation failed.');
    error.statusCode = response.status;
    throw error;
  }

  const text = payload.output_text || extractOutputText(payload);
  return {
    ...JSON.parse(text),
    mode: 'openai'
  };
}

function extractOutputText(payload) {
  return (payload.output || [])
    .flatMap((item) => item.content || [])
    .map((content) => content.text || '')
    .join('')
    .trim();
}

function generateSimulatedDraft(deal) {
  const input = buildAgentInput(deal);
  const missingFields = [];
  if (!input.customerName) missingFields.push('customerName');
  if (!input.signerEmail) missingFields.push('signerEmail');
  if (!input.amount) missingFields.push('amount');

  const discount = Number(input.discountPercent || 0);
  const amount = Number(input.amount || 0);
  const riskFlags = [];
  if (discount >= 25) riskFlags.push(`Discount is ${discount}%, which should be reviewed.`);
  if (amount >= 100000) riskFlags.push('Deal amount is above standard approval threshold.');
  if (String(input.specialTerms).trim()) riskFlags.push('Special terms were provided and should be reviewed.');
  if (missingFields.length) riskFlags.push('Required commercial data is missing.');

  const riskLevel = riskFlags.length >= 3 ? 'high' : riskFlags.length ? 'medium' : 'low';
  const approvalRequired = riskLevel !== 'low' || missingFields.length > 0;

  return {
    mode: 'simulation',
    title: `${input.customerName || 'Customer'} ${input.product} Agreement`,
    summary: `Draft agreement for ${input.customerName || 'the customer'} covering ${input.product} for ${input.termMonths} months at ${input.currency} ${input.amount || 'TBD'}.`,
    recommendedTerms: [
      `${input.termMonths}-month subscription term`,
      `Commercial value: ${input.currency} ${input.amount || 'TBD'}`,
      `Signer: ${input.signerName || 'TBD'} (${input.signerEmail || 'email needed'})`,
      input.specialTerms ? `Special terms to review: ${input.specialTerms}` : 'Standard service terms apply'
    ],
    riskLevel,
    riskFlags,
    missingFields,
    approvalRequired,
    approvalReason: approvalRequired
      ? 'Human approval is required before DocuSign envelope creation.'
      : 'Standard deal profile. Human approval is still required by workflow policy.',
    docusignPlan: {
      documentName: `${input.dealName || 'agreement'}-ai-draft.pdf`,
      signingMode: 'email',
      recipientRole: 'Customer Signer',
      customFields: ['dealName', 'customerName', 'riskLevel', 'agentMode']
    },
    agentNotes: [
      'This deterministic draft is safe for demo mode.',
      'A production version should use approved clause libraries and legal review rules.'
    ]
  };
}
