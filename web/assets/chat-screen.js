import { t, statusText } from "./i18n.js";
import { readChatStream } from "./chat-stream.js";
const key = 'blocks:chat:v1';
let state = { messages: [], input: '', attachments: [] };
try {
    const stored = sessionStorage.getItem(key);
    if (stored) {
        const saved = JSON.parse(stored);
        if (Array.isArray(saved.messages) && typeof saved.input === 'string' && Array.isArray(saved.attachments)) {
            state = saved;
            if (state.pending)
                state.messages.push({ role: 'assistant', text: 'The connection ended before completion was confirmed. Check My Apps before trying again.', system: true });
            state.pending = false;
        }
    }
}
catch { /* The conversation remains usable in memory. */ }
let active;
let uploading = false;
let progress = '';
let error = '';
let view;
let navigate;
const save = () => { try {
    sessionStorage.setItem(key, JSON.stringify({ ...state, messages: state.messages.slice(-60) }));
}
catch { /* Keep the open conversation usable. */ } };
function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined)
        el.textContent = text;
    if (className)
        el.className = className;
    return el;
}
function button(label, action, className = 'button button-secondary') {
    const el = node('button', t(label), className);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
}
function link(label, path) {
    const el = node('a', t(label), 'button button-primary');
    el.href = path;
    el.addEventListener('click', (event) => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        navigate?.(path);
    } });
    return el;
}
function uploadSummary(file) {
    const el = node('details', undefined, 'chat-file');
    el.append(node('summary', file.name));
    el.append(node('p', t('{count} rows · {columns} columns', { count: file.rowCount ?? '—', columns: file.fields.length }), 'field-help'));
    const list = node('ul');
    for (const field of file.fields.slice(0, 200))
        list.append(node('li', `${field.name} · ${statusText(field.type)}`));
    el.append(list);
    return el;
}
function redraw() { if (view?.isConnected && /^\/chat\/?$/.test(location.pathname))
    draw(); }
function draw() {
    if (!view)
        return;
    const focused = document.activeElement?.id === 'chat-message';
    const position = focused ? document.activeElement.selectionStart : undefined;
    const section = node('section', undefined, 'chat-screen');
    const heading = node('header', undefined, 'page-heading');
    const title = node('div');
    title.append(node('p', 'BLOCKS', 'eyebrow'), node('h1', t('Create app')));
    const fresh = button('New conversation', () => { state = { messages: [], input: '', attachments: [] }; progress = ''; error = ''; save(); redraw(); document.getElementById('chat-message')?.focus(); });
    fresh.disabled = !!active || uploading;
    heading.append(title, fresh);
    section.append(heading);
    if (!state.messages.length) {
        const welcome = node('div', undefined, 'chat-welcome');
        welcome.append(node('div', '✦', 'chat-mark'), node('h2', t('What would you like to build?')), node('p', t('Describe the task. Blocks will ask what it needs, then build an app you can keep using.')));
        const suggestions = node('div', undefined, 'chat-suggestions');
        for (const suggestion of ['Show a daily chart for the companies I follow.', 'Summarise my spreadsheet in a table and a few key numbers.', 'Compare companies using the metrics I choose.']) {
            const item = button(suggestion, () => { state.input = t(suggestion); save(); redraw(); document.getElementById('chat-message')?.focus(); });
            item.disabled = !!active;
            suggestions.append(item);
        }
        welcome.append(suggestions);
        section.append(welcome);
    }
    const transcript = node('div', undefined, 'chat-transcript');
    transcript.id = 'chat-transcript';
    transcript.setAttribute('role', 'log');
    transcript.setAttribute('aria-live', 'polite');
    transcript.setAttribute('aria-label', t('Message'));
    for (const message of state.messages) {
        const article = node('article', undefined, `chat-message chat-${message.role}`);
        article.append(node('p', t(message.role === 'user' ? 'You' : 'Blocks'), 'chat-speaker'));
        if (message.text)
            article.append(node('p', message.system ? t(message.text) : message.text, 'chat-prose'));
        for (const file of message.files ?? [])
            article.append(uploadSummary(file));
        if (message.built) {
            const card = node('div', undefined, 'chat-app-card');
            card.append(node('span', t(message.built.updated ? 'App updated' : 'App created'), 'saved-badge'), node('h3', message.built.name), node('p', message.built.description), link('Open app', `/apps/${encodeURIComponent(message.built.appId)}`));
            article.append(card);
        }
        if (message.draftId)
            article.append(link('View drafts in My Apps', '/apps'));
        transcript.append(article);
    }
    const status = node('p', active ? t(progress || 'Working on your app…') : '', 'chat-progress');
    status.id = 'chat-progress';
    status.setAttribute('role', 'status');
    transcript.append(status);
    section.append(transcript);
    const form = node('form', undefined, 'chat-composer');
    const label = node('label', t('Message'));
    label.htmlFor = 'chat-message';
    label.className = 'screen-visually-hidden';
    const input = node('textarea');
    input.id = 'chat-message';
    input.rows = 3;
    input.maxLength = 4000;
    input.value = state.input;
    input.placeholder = t('Describe an app, or ask for a change…');
    input.disabled = !!active;
    input.setAttribute('aria-describedby', 'chat-privacy chat-file-help');
    input.addEventListener('input', () => { state.input = input.value; save(); send.disabled = !!active || uploading || (!state.input.trim() && !state.attachments.length); });
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        if (!send.disabled)
            form.requestSubmit();
    } });
    const attachments = node('div', undefined, 'chat-attachments');
    for (const file of state.attachments) {
        const item = node('div', undefined, 'chat-attachment');
        item.append(uploadSummary(file));
        const remove = button('Remove attachment', () => { state.attachments = state.attachments.filter((upload) => upload.id !== file.id); save(); redraw(); });
        remove.disabled = !!active || uploading;
        item.append(remove);
        attachments.append(item);
    }
    const fileInput = node('input');
    fileInput.type = 'file';
    fileInput.multiple = true;
    fileInput.accept = '.csv,.tsv,.xlsx,.xls,.xlsm';
    fileInput.hidden = true;
    fileInput.addEventListener('change', () => { if (fileInput.files)
        void uploadFiles(Array.from(fileInput.files)); });
    const attach = button(uploading ? 'Uploading…' : 'Attach files', () => fileInput.click());
    attach.disabled = !!active || uploading || state.attachments.length >= 5;
    const send = node('button', t('Send'), 'button button-primary');
    send.type = 'submit';
    send.disabled = !!active || uploading || (!state.input.trim() && !state.attachments.length);
    const actions = node('div', undefined, 'chat-actions');
    actions.append(attach, fileInput);
    const fileHelp = node('span', t('CSV or Excel · Up to 5 files · 20 MB each'), 'field-help');
    fileHelp.id = 'chat-file-help';
    actions.append(fileHelp);
    if (active)
        actions.append(button('Stop', () => active?.abort()));
    else
        actions.append(send);
    const feedback = node('div');
    feedback.setAttribute('role', 'alert');
    if (error)
        feedback.append(node('p', t(error), 'notice'), link('Open My Apps', '/apps'));
    form.append(label, input, attachments, actions, feedback);
    form.addEventListener('submit', (event) => { event.preventDefault(); void submit(); });
    for (const type of ['dragover', 'dragenter'])
        section.addEventListener(type, (event) => { event.preventDefault(); form.classList.add('chat-drop'); });
    section.addEventListener('dragleave', (event) => { if (!section.contains(event.relatedTarget))
        form.classList.remove('chat-drop'); });
    section.addEventListener('drop', (event) => { event.preventDefault(); form.classList.remove('chat-drop'); if (event.dataTransfer?.files.length)
        void uploadFiles(Array.from(event.dataTransfer.files)); });
    const privacy = node('p', t('Files stay in this workspace. The builder sees column names, types and counts, not your rows. Attach files instead of pasting rows into chat.'), 'field-help');
    privacy.id = 'chat-privacy';
    section.append(form, privacy, node('p', t('Conversations expire after an hour of inactivity or a server restart. Saved apps remain in My Apps.'), 'field-help'));
    view.replaceChildren(section);
    if (focused && !active) {
        input.focus();
        if (position !== undefined)
            input.setSelectionRange(position, position);
    }
}
async function ready() {
    // This also establishes the HttpOnly browser library cookie on a direct /chat visit.
    const response = await fetch('/api/apps', { credentials: 'same-origin', signal: AbortSignal.timeout(30_000) });
    if (!response.ok)
        throw new Error('We could not connect to your library. Please try again.');
}
async function uploadFiles(files) {
    if (active || uploading)
        return;
    error = '';
    if (files.length + state.attachments.length > 5) {
        error = 'Attach at most 5 files per message.';
        redraw();
        return;
    }
    for (const file of files) {
        if (!/\.(csv|tsv|xlsx|xls|xlsm)$/i.test(file.name)) {
            error = 'Upload a CSV, TSV or Excel file.';
            redraw();
            return;
        }
        if (file.size > 20 * 1024 * 1024) {
            error = 'Upload a file no larger than 20 MB.';
            redraw();
            return;
        }
    }
    uploading = true;
    redraw();
    try {
        await ready();
        for (const file of files) {
            const response = await fetch(`/api/uploads?filename=${encodeURIComponent(file.name)}`, {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'X-Blocks-Request': '1' }, body: file, signal: AbortSignal.timeout(90_000),
            });
            const result = await response.json();
            if (!response.ok)
                throw new Error(result.error?.message ?? 'The file could not be uploaded. Try again.');
            const { id, name, fields, rowCount } = result.dataset;
            state.attachments.push({ id, name, fields, ...(rowCount === undefined ? {} : { rowCount }) });
            save();
        }
    }
    catch (cause) {
        error = cause instanceof Error && !(cause instanceof TypeError) && cause.name !== 'TimeoutError' ? cause.message : 'The file could not be uploaded. Try again.';
    }
    finally {
        uploading = false;
        redraw();
    }
}
async function submit() {
    if (active || uploading || (!state.input.trim() && !state.attachments.length))
        return;
    if (state.input.length > 4000) {
        error = 'Use at most 4,000 characters per message.';
        redraw();
        return;
    }
    const message = state.input.trim();
    const files = [...state.attachments];
    const previous = state.conversationId;
    const controller = new AbortController();
    active = controller;
    error = '';
    progress = '';
    state.pending = true;
    state.messages.push({ role: 'user', text: message, files });
    state.input = '';
    state.attachments = [];
    save();
    redraw();
    const timer = window.setTimeout(() => controller.abort(), 11 * 60_000);
    let accepted = false;
    try {
        await ready();
        const response = await fetch('/api/chat', { method: 'POST', credentials: 'same-origin', signal: controller.signal,
            headers: { 'Content-Type': 'application/json', 'X-Blocks-Request': '1' },
            body: JSON.stringify({ message, ...(previous ? { conversationId: previous } : {}), ...(files.length ? { uploads: files.map((file) => file.id) } : {}) }),
        });
        if (!response.ok) {
            const body = await response.json();
            throw new Error(body.error?.message ?? 'The chat could not be reached. Please try again.');
        }
        if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream'))
            throw new Error('The chat could not be reached. Please try again.');
        accepted = true;
        await readChatStream(response.body, (event) => {
            if (event.kind === 'conversation') {
                state.conversationId = event.conversationId;
                if (previous && event.conversationId !== previous)
                    state.messages.push({ role: 'assistant', text: 'Your earlier conversation expired or the server restarted. This message started a new conversation.', system: true });
            }
            else if (event.kind === 'progress') {
                progress = event.line;
                const status = document.getElementById('chat-progress');
                if (status)
                    status.textContent = t(progress);
                return;
            }
            else if (event.kind === 'question')
                state.messages.push({ role: 'assistant', text: event.questions.join('\n\n') });
            else if (event.kind === 'built')
                state.messages.push({ role: 'assistant', built: event });
            else
                state.messages.push({ role: 'assistant', text: event.summary, system: true, ...(event.draftId ? { draftId: event.draftId } : {}) });
            save();
            redraw();
        });
    }
    catch (cause) {
        error = controller.signal.aborted ? 'Sending stopped. A build may already have been saved; check My Apps before sending again.'
            : accepted ? 'The connection ended before completion was confirmed. Check My Apps before trying again.'
                : cause instanceof Error && !(cause instanceof TypeError) && cause.name !== 'TimeoutError' ? cause.message : 'The chat could not be reached. Please try again.';
        state.messages.push({ role: 'assistant', text: error, system: true });
        // Preserve the input for an explicit retry, never send a second request automatically.
        if (!accepted) {
            state.input = message;
            state.attachments = files;
        }
    }
    finally {
        window.clearTimeout(timer);
        active = undefined;
        state.pending = false;
        progress = '';
        save();
        redraw();
        document.getElementById('chat-message')?.focus();
    }
}
export function showChatScreen(target, go) { view = target; navigate = go; draw(); }
