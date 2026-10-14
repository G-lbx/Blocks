import type { AppSummary, LibraryApp, LibraryIssue, LibraryErrorBody, ImportAppResponse } from './app-types.ts';

const MAX_DOCUMENT_BYTES = 1024 * 1024;
const view = requiredElement<HTMLDivElement>('view');
const announcements = requiredElement<HTMLDivElement>('announcements');
const dialog = requiredElement<HTMLDialogElement>('import-dialog');
const form = requiredElement<HTMLFormElement>('import-form');
const fileInput = requiredElement<HTMLInputElement>('app-file');
const contentInput = requiredElement<HTMLTextAreaElement>('app-content');
const importFeedback = requiredElement<HTMLDivElement>('import-feedback');
const submitImport = requiredElement<HTMLButtonElement>('submit-import');
const closeImport = requiredElement<HTMLButtonElement>('close-import');
const cancelImport = requiredElement<HTMLButtonElement>('cancel-import');
let renderSequence = 0;
let importing = false;
let returnAppId: string | undefined;
let importOpener: HTMLElement | null = null;

class LibraryRequestError extends Error {
  issues: LibraryIssue[];
  code: string;

  constructor(message: string, code = 'REQUEST_FAILED', issues: LibraryIssue[] = []) {
    super(message);
    this.name = 'LibraryRequestError';
    this.issues = issues;
    this.code = code;
  }
}

function requiredElement<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error('The page could not be opened. Please refresh and try again.');
  return found as T;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function button(text: string, action: () => void, className = 'button button-primary'): HTMLButtonElement {
  const result = element('button', className, text);
  result.type = 'button';
  result.addEventListener('click', action);
  return result;
}

function appIcon(name: string): HTMLSpanElement {
  const icon = element('span', 'app-icon', Array.from(name.trim())[0]?.toLocaleUpperCase() ?? 'B');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function routeLink(text: string, path: string, className: string, appId?: string): HTMLAnchorElement {
  const link = element('a', className, text);
  link.href = path;
  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (appId) returnAppId = appId;
    navigate(path);
  });
  return link;
}

function navigate(path: string): void {
  if (window.location.pathname !== path) window.history.pushState(null, '', path);
  announcements.replaceChildren();
  void render(true);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(path, { ...options, credentials: 'same-origin', signal: controller.signal });
    body = await response.json();
  } catch {
    throw new LibraryRequestError(options.method === 'POST'
      ? 'The import could not be confirmed. Close this window and refresh your library before trying again.'
      : 'We could not connect to your library. Please try again.');
  } finally {
    window.clearTimeout(timeout);
  }
  if (!response.ok) {
    const error = (body as LibraryErrorBody | null)?.error;
    throw new LibraryRequestError(
      typeof error?.message === 'string' ? error.message : 'Your request could not be completed. Please try again.',
      typeof error?.code === 'string' ? error.code : 'REQUEST_FAILED',
      Array.isArray(error?.issues) ? error.issues : [],
    );
  }
  return body as T;
}

function issueDetails(issues: LibraryIssue[], label: string): HTMLDetailsElement {
  const details = element('details', 'issues');
  details.append(element('summary', undefined, label));
  const list = element('ul');
  for (const issue of issues) {
    const item = element('li');
    item.append(element('span', undefined, issue.message));
    if (issue.hint) item.append(element('p', 'field-help', issue.hint));
    if (issue.pointer) item.append(element('span', 'issue-location', issue.pointer));
    list.append(item);
  }
  details.append(list);
  return details;
}

function showFailure(container: HTMLElement, error: unknown): void {
  const notice = element('div', 'notice');
  notice.tabIndex = -1;
  notice.setAttribute('role', 'alert');
  notice.append(element('p', 'notice-title', error instanceof Error ? error.message : 'Something went wrong. Please try again.'));
  if (error instanceof LibraryRequestError && error.issues.length > 0) {
    notice.append(issueDetails(error.issues, 'See what needs to be changed'));
  }
  container.replaceChildren(notice);
  notice.focus();
}

function listHeading(): HTMLElement {
  const header = element('header', 'page-heading');
  const text = element('div');
  text.append(element('p', 'eyebrow', 'YOUR LIBRARY'), element('h1', undefined, 'My Apps'), element('p', undefined, 'A home for the apps you make your own.'));
  header.append(text, button('＋ Import app', openImport));
  return header;
}

function focusPage(preferredId?: string): void {
  const card = preferredId ? Array.from(view.querySelectorAll<HTMLAnchorElement>('.app-card')).find((item) => item.dataset.appId === preferredId) : undefined;
  const heading = view.querySelector('h1');
  if (card) card.focus();
  else if (heading) {
    heading.tabIndex = -1;
    heading.focus();
  }
}

function showLibrary(apps: AppSummary[]): void {
  view.replaceChildren(listHeading());
  if (apps.length === 0) {
    const empty = element('section', 'empty-state');
    const illustration = element('div', 'empty-art');
    illustration.setAttribute('aria-hidden', 'true');
    illustration.append(element('span'), element('span', undefined, '+'));
    empty.append(illustration, element('h2', undefined, 'Your next useful app starts here'), element('p', undefined, 'Have an app someone shared with you? Import it and keep it in your library.'), button('Import your first app', openImport));
    view.append(empty);
    return;
  }
  view.append(element('p', 'library-caption', `${apps.length} ${apps.length === 1 ? 'app' : 'apps'} in your library`));
  const grid = element('ul', 'app-grid');
  for (const app of apps) {
    const item = element('li');
    const card = routeLink('', `/apps/${encodeURIComponent(app.id)}`, 'app-card', app.id);
    card.dataset.appId = app.id;
    card.setAttribute('aria-label', `Open ${app.name}`);
    card.append(appIcon(app.name), element('h2', undefined, app.name), element('p', undefined, app.description));
    const footer = element('div', 'app-card-footer');
    const arrow = element('span', 'open-arrow', '↗');
    arrow.setAttribute('aria-hidden', 'true');
    footer.append(element('span', undefined, `Saved ${dateLabel(app.createdAt)}`), arrow);
    card.append(footer);
    item.append(card);
    grid.append(item);
  }
  view.append(grid);
}

function showApp(app: LibraryApp): void {
  const back = routeLink('← Back to My Apps', '/apps', 'text-button detail-back');
  const header = element('header', 'detail-header');
  header.append(appIcon(app.doc.meta.name), element('span', 'saved-badge', 'Saved to your library'), element('h1', undefined, app.doc.meta.name), element('p', undefined, app.doc.meta.description));
  const note = element('section', 'app-note');
  const symbol = element('span', 'note-symbol', '◷');
  symbol.setAttribute('aria-hidden', 'true');
  const copy = element('div');
  copy.append(element('h2', undefined, 'Your app is saved'), element('p', undefined, 'Running apps is not available yet. You can open this app and return to your library at any time.'));
  note.append(symbol, copy);
  const dates = element('dl', 'app-dates');
  for (const [label, value] of [['Added to your library', app.createdAt], ['Last updated', app.updatedAt]] as const) {
    const group = element('div');
    group.append(element('dt', undefined, label), element('dd', undefined, dateLabel(value)));
    dates.append(group);
  }
  view.replaceChildren(back, header, note, dates);
}

async function render(moveFocus = false, importedId?: string): Promise<void> {
  const sequence = ++renderSequence;
  const match = /^\/apps\/([^/]+)\/?$/.exec(window.location.pathname);
  const loading = element('p', 'loading-message', match ? 'Opening your app…' : 'Loading your apps…');
  loading.setAttribute('role', 'status');
  view.replaceChildren(loading);
  try {
    if (match?.[1]) {
      const id = decodeURIComponent(match[1]);
      const { app } = await request<{ app: LibraryApp }>(`/api/apps/${encodeURIComponent(id)}`);
      if (sequence !== renderSequence) return;
      returnAppId = app.id;
      showApp(app);
    } else {
      const { apps } = await request<{ apps: AppSummary[] }>('/api/apps');
      if (sequence !== renderSequence) return;
      showLibrary(apps);
    }
    if (moveFocus) focusPage(match ? undefined : importedId ?? returnAppId);
  } catch (error) {
    if (sequence !== renderSequence) return;
    view.replaceChildren(match ? routeLink('← Back to My Apps', '/apps', 'text-button detail-back') : listHeading());
    const feedback = element('div');
    view.append(feedback);
    showFailure(feedback, error);
    if (!(error instanceof LibraryRequestError && error.code === 'APP_NOT_FOUND')) {
      view.append(button('Try again', () => { void render(true); }, 'button button-secondary'));
    }
  }
}

function openImport(): void {
  importOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  form.reset();
  form.querySelector('details')?.removeAttribute('open');
  importFeedback.replaceChildren();
  dialog.showModal();
  fileInput.focus();
}

function setImportBusy(value: boolean): void {
  importing = value;
  dialog.setAttribute('aria-busy', String(value));
  for (const control of [fileInput, contentInput, submitImport, closeImport, cancelImport]) control.disabled = value;
  submitImport.textContent = value ? 'Importing…' : 'Import app';
}

async function importDocument(): Promise<void> {
  if (importing) return;
  setImportBusy(true);
  importFeedback.replaceChildren();
  try {
    const file = fileInput.files?.[0];
    if (file && !/\.json$/i.test(file.name)) throw new Error('Choose a JSON app file, or paste the app document below.');
    if (file && file.size > MAX_DOCUMENT_BYTES) throw new Error('This file is too large. Choose an app document smaller than 1 MB.');
    const text = file ? await file.text() : contentInput.value;
    if (!text.trim()) throw new Error('Choose an app file or paste an app document to continue.');
    if (new TextEncoder().encode(text).byteLength > MAX_DOCUMENT_BYTES) throw new Error('This document is too large. Use an app document smaller than 1 MB.');
    const result = await request<ImportAppResponse>('/api/apps/import', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Blocks-Request': '1' },
      body: text,
    });
    dialog.close();
    const notice = element('div', 'notice');
    notice.append(element('p', 'notice-title', `${result.app.doc.meta.name} was added to your library.`));
    if (result.warnings.length > 0) {
      notice.append(element('p', undefined, 'The app was saved with a few things to review.'), issueDetails(result.warnings, `Review ${result.warnings.length} ${result.warnings.length === 1 ? 'note' : 'notes'}`));
    }
    announcements.replaceChildren(notice);
    if (window.location.pathname !== '/apps') window.history.pushState(null, '', '/apps');
    await render(true, result.app.id);
  } catch (error) {
    showFailure(importFeedback, error);
  } finally {
    setImportBusy(false);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void importDocument();
});
closeImport.addEventListener('click', () => dialog.close());
cancelImport.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', (event) => { if (importing) event.preventDefault(); });
dialog.addEventListener('close', () => { if (importOpener?.isConnected) importOpener.focus(); });
fileInput.addEventListener('change', () => { if (fileInput.files?.length) contentInput.value = ''; });
contentInput.addEventListener('input', () => { if (contentInput.value.length > 0) fileInput.value = ''; });
window.addEventListener('popstate', () => {
  if (dialog.open && !importing) dialog.close();
  announcements.replaceChildren();
  void render(true);
});
for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>('.brand, .nav-item'))) {
  link.addEventListener('click', (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate('/apps');
  });
}
void render();
