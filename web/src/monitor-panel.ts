interface MonitorAlert {
  id: string; eventId: string; title: string; detail: string; value: string;
  status: 'active' | 'cleared' | 'unknown'; firstSeenAt: string; lastSeenAt: string; runId: string;
  acknowledgedAt?: string; sourceUrl?: string;
}
interface MonitorSnapshot {
  enabled: boolean; notice: string; lastRunId?: string; lastRunAt?: string; previousRunId?: string;
  counts: { active: number; unacknowledged: number; acknowledged: number; unknown: number };
  changes: { id: string; title: string; kind: 'new' | 'changed' | 'cleared' | 'unknown'; before: string | null; after: string | null; detail: string }[];
  alerts: MonitorAlert[];
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag); if (text !== undefined) element.textContent = text; if (className) element.className = className; return element;
}
export function createMonitorPanel(appId: string, canEdit: () => boolean): { element: HTMLElement; refresh(): Promise<void>; sync(): void } {
  const element = node('section', undefined, 'screen-panel'); element.dataset.monitorPanel = 'true';
  const refreshButton = node('button', 'Refresh', 'button button-secondary'); refreshButton.type = 'button';
  const feedback = node('p', '', 'notice'); feedback.setAttribute('role', 'status'); feedback.hidden = true;
  const content = node('div');
  element.append(node('h2', 'Latest monitoring'), node('p', 'Reflects the latest completed monitored update, which may differ from the historical run selected above. Scheduled monitoring runs while the server is on; check here for updates.', 'field-help'), refreshButton, feedback, content);
  let snapshot: MonitorSnapshot | undefined, busy = false, refreshRequired = false, refreshQueued = false;
  let actions: HTMLButtonElement[] = [];
  function sync(): void { feedback.hidden = !feedback.textContent; refreshButton.disabled = busy; for (const button of actions) button.disabled = busy || refreshRequired || !canEdit(); }
  async function request(path: string, init?: RequestInit): Promise<unknown> {
    const controller = new AbortController(); const timer = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(`/api/apps/${encodeURIComponent(appId)}/monitor${path}`, { ...init, credentials: 'same-origin', signal: controller.signal });
      if (!response.ok) throw Object.assign(new Error('Monitoring request failed.'), { status: response.status });
      return await response.json();
    } finally { window.clearTimeout(timer); }
  }
  function render(): void {
    if (!snapshot) return; const value = snapshot; actions = []; content.replaceChildren();
    content.append(node('p', value.notice, 'notice'));
    if (!value.enabled) { content.append(node('p', 'No monitoring events are configured for this application.', 'field-help')); return; }
    content.append(node('p', value.lastRunId ? `Latest data record: ${value.lastRunId}${value.lastRunAt ? ` · ${value.lastRunAt}` : ''}` : 'No completed monitored update yet.', 'field-help'));
    if (value.lastRunId && !value.previousRunId) content.append(node('p', 'Baseline recorded. Changes will be compared with the next completed monitored update.', 'field-help'));
    const counts = value.counts;
    content.append(node('p', `${counts.active} active · ${counts.unacknowledged} unacknowledged · ${counts.acknowledged} acknowledged · ${counts.unknown} unknown`));
    if (counts.unknown) content.append(node('p', 'Some monitoring results are unknown. Unknown results do not mean all clear.', 'notice'));
    content.append(node('h3', 'Change summary'));
    if (!value.changes.length) content.append(node('p', 'No recorded changes in the latest monitored update.', 'field-help'));
    for (const change of value.changes.slice(0, 50)) {
      const item = node('details'); item.append(node('summary', `${change.title} · ${change.kind}`), node('p', change.detail), node('p', `Before: ${change.before ?? 'Unavailable'} → After: ${change.after ?? 'Unavailable'}`, 'field-help')); content.append(item);
    }
    if (value.changes.length > 50) content.append(node('p', `Showing 50 of ${value.changes.length} changes.`, 'field-help'));
    content.append(node('h3', 'Alerts'));
    if (!value.alerts.length) content.append(node('p', 'No recorded alerts.', 'field-help'));
    for (const alert of value.alerts.slice(0, 50)) {
      const card = node('article', undefined, 'screen-panel'); card.append(node('h4', `${alert.title} · ${alert.status}`), node('p', alert.detail), node('p', `Value: ${alert.value}`), node('p', `First seen: ${alert.firstSeenAt} · Last seen: ${alert.lastSeenAt} · Data record: ${alert.runId}`, 'field-help'));
      if (alert.acknowledgedAt) card.append(node('p', `Acknowledged: ${alert.acknowledgedAt}`, 'field-help'));
      if (alert.sourceUrl) {
        try { const url = new URL(alert.sourceUrl); if (url.protocol === 'https:' && !url.username && !url.password) { const link = node('a', 'Source'); link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; card.append(link); } } catch { /* Invalid sources have no link. */ }
      }
      if (alert.status !== 'cleared') {
        const button = node('button', alert.acknowledgedAt ? 'Reopen' : 'Acknowledge', 'button button-secondary'); button.type = 'button';
        button.addEventListener('click', () => { void acknowledge(alert.id, !alert.acknowledgedAt); }); actions.push(button); card.append(button);
      }
      content.append(card);
    }
    if (value.alerts.length > 50) content.append(node('p', `Showing 50 of ${value.alerts.length} alerts. Counts include all alerts.`, 'field-help'));
    sync();
  }
  async function finishRequest(): Promise<void> {
    busy = false; sync();
    const queued = refreshQueued; refreshQueued = false;
    if (queued && element.isConnected) await refresh();
  }
  async function refresh(): Promise<void> {
    if (!element.isConnected) return;
    if (busy) { refreshQueued = true; return; }
    busy = true; sync();
    try { const value = await request('') as MonitorSnapshot; if (!element.isConnected) return; snapshot = value; refreshRequired = false; feedback.textContent = ''; render(); }
    catch { refreshRequired = true; if (element.isConnected) feedback.textContent = 'Monitoring could not be loaded. Refresh to try again.'; }
    finally { await finishRequest(); }
  }
  async function acknowledge(alertId: string, acknowledged: boolean): Promise<void> {
    if (busy || refreshRequired || !canEdit() || !element.isConnected) return; busy = true; sync();
    try {
      await request('/ack', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Blocks-Request': '1' }, body: JSON.stringify({ alertId, acknowledged }) });
      if (!element.isConnected) return;
      // Read authoritative state after saving; never infer an acknowledgment timestamp locally.
      snapshot = await request('') as MonitorSnapshot;
      if (!element.isConnected) return; feedback.textContent = acknowledged ? 'Acknowledgment saved.' : 'Alert reopened.'; render();
    } catch (error) {
      if (!element.isConnected) return; refreshRequired = true;
      feedback.textContent = error && typeof error === 'object' && 'status' in error && error.status === 409
        ? 'This alert changed. Refresh before acknowledging its latest revision.'
        : 'Acknowledgment is unconfirmed. Refresh to check the saved state.';
    } finally { await finishRequest(); }
  }
  refreshButton.addEventListener('click', () => { void refresh(); });
  return { element, refresh, sync };
}
