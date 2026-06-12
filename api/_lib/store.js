const storeKey = Symbol.for('docusignAgenticContracts.store');

function getStore() {
  if (!globalThis[storeKey]) {
    globalThis[storeKey] = {
      workflows: new Map(),
      envelopeIndex: new Map(),
      events: []
    };
  }
  return globalThis[storeKey];
}

export function listWorkflows() {
  return Array.from(getStore().workflows.values())
    .sort((left, right) => new Date(right.updatedAt) - new Date(left.updatedAt));
}

export function getWorkflow(id) {
  return getStore().workflows.get(id) || null;
}

export function getWorkflowByEnvelopeId(envelopeId) {
  const store = getStore();
  const id = store.envelopeIndex.get(envelopeId);
  return id ? getWorkflow(id) : null;
}

export function saveWorkflow(workflow) {
  const store = getStore();
  const now = new Date().toISOString();
  const existing = workflow.id ? store.workflows.get(workflow.id) || {} : {};
  const id = workflow.id || crypto.randomUUID();
  const next = {
    ...existing,
    ...workflow,
    id,
    updatedAt: now,
    createdAt: existing.createdAt || workflow.createdAt || now
  };

  store.workflows.set(id, next);
  if (next.envelopeId) store.envelopeIndex.set(next.envelopeId, id);
  return next;
}

export function recordEvent(event) {
  const stored = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    receivedAt: new Date().toISOString(),
    ...event
  };

  const store = getStore();
  store.events.unshift(stored);
  store.events = store.events.slice(0, 100);
  return stored;
}

export function listEventsForWorkflow(workflowId) {
  return getStore().events.filter((event) => event.workflowId === workflowId);
}
