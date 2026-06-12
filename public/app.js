const $ = (selector) => document.querySelector(selector);

const state = {
  activeWorkflow: null
};

const els = {
  aiBadge: $('#aiBadge'),
  amount: $('#amount'),
  approveButton: $('#approveButton'),
  customerName: $('#customerName'),
  dealName: $('#dealName'),
  discountPercent: $('#discountPercent'),
  docusignBadge: $('#docusignBadge'),
  docusignPlan: $('#docusignPlan'),
  draftButton: $('#draftButton'),
  draftCard: $('#draftCard'),
  draftSummary: $('#draftSummary'),
  draftTitle: $('#draftTitle'),
  emptyDraft: $('#emptyDraft'),
  missingList: $('#missingList'),
  product: $('#product'),
  refreshButton: $('#refreshButton'),
  region: $('#region'),
  rejectButton: $('#rejectButton'),
  reviewComments: $('#reviewComments'),
  reviewerName: $('#reviewerName'),
  riskList: $('#riskList'),
  riskPill: $('#riskPill'),
  signerEmail: $('#signerEmail'),
  signerName: $('#signerName'),
  specialTerms: $('#specialTerms'),
  termMonths: $('#termMonths'),
  termsList: $('#termsList'),
  toast: $('#toast'),
  workflowForm: $('#workflowForm'),
  workflows: $('#workflows')
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.add('hidden'), 4200);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Request failed');
  return payload;
}

function pillClass(value = '') {
  const normalized = value.toLowerCase();
  if (['high', 'rejected', 'declined', 'voided'].some((item) => normalized.includes(item))) return 'error';
  if (['medium', 'simulation', 'draft', 'sent'].some((item) => normalized.includes(item))) return 'warning';
  return '';
}

function listItems(items) {
  const safe = items?.length ? items : ['None'];
  return safe.map((item) => `<li>${item}</li>`).join('');
}

function renderConfig(config) {
  els.aiBadge.textContent = config.aiMode === 'openai' ? `AI: ${config.openaiModel}` : 'AI: simulation';
  els.aiBadge.className = `pill ${config.aiMode === 'openai' ? '' : 'warning'}`;
  els.docusignBadge.textContent = config.docusignMode === 'docusign' ? 'DocuSign ready' : 'DocuSign simulation';
  els.docusignBadge.className = `pill ${config.docusignMode === 'docusign' ? '' : 'warning'}`;
}

function renderDraft(workflow) {
  state.activeWorkflow = workflow;
  const draft = workflow.draft;
  els.emptyDraft.classList.add('hidden');
  els.draftCard.classList.remove('hidden');
  els.draftTitle.textContent = draft.title;
  els.draftSummary.textContent = draft.summary;
  els.riskPill.textContent = draft.riskLevel;
  els.riskPill.className = `pill ${pillClass(draft.riskLevel)}`;
  els.termsList.innerHTML = listItems(draft.recommendedTerms);
  els.riskList.innerHTML = listItems(draft.riskFlags);
  els.missingList.innerHTML = listItems(draft.missingFields);
  els.docusignPlan.textContent = `${draft.docusignPlan.documentName} / ${draft.docusignPlan.signingMode} / ${draft.docusignPlan.recipientRole}`;
  els.approveButton.disabled = workflow.status !== 'draft-ready';
  els.rejectButton.disabled = workflow.status !== 'draft-ready';
}

function renderWorkflows(workflows) {
  if (!workflows.length) {
    els.workflows.innerHTML = '<p class="meta">No agent workflows yet.</p>';
    return;
  }

  els.workflows.innerHTML = workflows.map((workflow) => `
    <article class="workflow-card">
      <div class="workflow-top">
        <div>
          <strong>${workflow.dealName}</strong>
          <p class="meta">${workflow.customerName} / ${workflow.signerEmail}</p>
        </div>
        <span class="pill ${pillClass(workflow.status)}">${workflow.status}</span>
      </div>
      <p class="meta">Risk: ${workflow.draft?.riskLevel || 'unknown'} / Agent: ${workflow.agentMode || 'unknown'}</p>
      <p class="meta mono">Workflow: ${workflow.id}</p>
      <p class="meta mono">Envelope: ${workflow.envelopeId || 'not sent'}</p>
      <button class="ghost-button" type="button" data-load="${workflow.id}">Load</button>
    </article>
  `).join('');
}

async function loadDashboard() {
  const [health, workflowPayload] = await Promise.all([
    api('/api/health'),
    api('/api/agent/workflows')
  ]);
  renderConfig(health);
  renderWorkflows(workflowPayload.workflows || []);
}

function dealPayload() {
  return {
    dealName: els.dealName.value,
    customerName: els.customerName.value,
    amount: els.amount.value,
    currency: 'USD',
    termMonths: els.termMonths.value,
    discountPercent: els.discountPercent.value,
    region: els.region.value,
    product: els.product.value,
    signerName: els.signerName.value,
    signerEmail: els.signerEmail.value,
    specialTerms: els.specialTerms.value
  };
}

async function createWorkflow(event) {
  event.preventDefault();
  els.draftButton.disabled = true;
  els.draftButton.textContent = 'Generating...';

  try {
    const payload = await api('/api/agent/workflows', {
      method: 'POST',
      body: JSON.stringify(dealPayload())
    });
    renderDraft(payload.workflow);
    await loadDashboard();
    showToast('Agent draft created.');
  } catch (error) {
    showToast(error.message);
  } finally {
    els.draftButton.disabled = false;
    els.draftButton.textContent = 'Generate AI draft';
  }
}

async function reviewWorkflow(approved) {
  if (!state.activeWorkflow) return;

  try {
    const payload = await api('/api/agent/approve', {
      method: 'POST',
      body: JSON.stringify({
        workflowId: state.activeWorkflow.id,
        approved,
        reviewerName: els.reviewerName.value,
        comments: els.reviewComments.value
      })
    });
    renderDraft(payload.workflow);
    await loadDashboard();
    showToast(approved ? 'Approved and sent.' : 'Draft rejected.');
  } catch (error) {
    showToast(error.message);
  }
}

document.addEventListener('click', async (event) => {
  const id = event.target.closest('[data-load]')?.dataset.load;
  if (!id) return;

  const payload = await api('/api/agent/workflows');
  const workflow = (payload.workflows || []).find((item) => item.id === id);
  if (workflow) renderDraft(workflow);
});

els.workflowForm.addEventListener('submit', createWorkflow);
els.approveButton.addEventListener('click', () => reviewWorkflow(true));
els.rejectButton.addEventListener('click', () => reviewWorkflow(false));
els.refreshButton.addEventListener('click', () => loadDashboard().catch((error) => showToast(error.message)));

loadDashboard().catch((error) => showToast(error.message));
