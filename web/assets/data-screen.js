import { t, locale, statusText } from "./i18n.js";
function node(tag, text, className) {
    const result = document.createElement(tag);
    if (text !== undefined)
        result.textContent = text;
    if (className)
        result.className = className;
    return result;
}
const sources = { tushare: 'Tushare', upload: 'Uploaded file', api: 'Connected API' };
function action(label, run) {
    const button = node('button', label, 'button button-secondary');
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
}
async function metadata(path) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30_000);
    try {
        const response = await fetch(path, { credentials: 'same-origin', signal: controller.signal });
        if (response.status === 404)
            throw new Error(t('This dataset is no longer available. Refresh the list to choose another.'));
        if (!response.ok)
            throw new Error(t('Dataset details are unavailable. Please try again.'));
        return await response.json();
    }
    catch (error) {
        if (error instanceof Error && (error.message.startsWith('This dataset') || error.message.startsWith(t('Dataset details'))))
            throw error;
        throw new Error(t('We could not connect to the data service. Please try again.'));
    }
    finally {
        window.clearTimeout(timer);
    }
}
function summary(dataset) {
    const list = node('dl', undefined, 'data-summary');
    for (const [label, value] of [
        [t('Source'), t(sources[dataset.source])],
        [t('Columns'), String(dataset.fields.length)],
        [t('Rows'), dataset.rowCount === undefined ? t('Not reported') : dataset.rowCount.toLocaleString(locale())],
        [t('Date coverage'), dataset.coverageStart || dataset.coverageEnd
                ? t('{start} to {end}', { start: dataset.coverageStart ?? t('Start not reported'), end: dataset.coverageEnd ?? t('End not reported') }) : t('Not reported')],
    ]) {
        const item = node('div');
        item.append(node('dt', label), node('dd', value));
        list.append(item);
    }
    return list;
}
/** Combine shared provider metadata with uploads returned for this profile. */
export function visibleDatasets(catalogue, uploads) {
    const owned = uploads.filter((dataset) => dataset.source === 'upload');
    return [...new Map([...catalogue.filter((dataset) => dataset.source === 'tushare'), ...owned]
            .map((dataset) => [dataset.id, dataset])).values()];
}
/** Read-only dataset metadata; profile must match the surrounding workspace. */
export async function showDataScreen(view, options = {}) {
    const profile = options.profile && /^[A-Za-z0-9_-]{1,40}$/.test(options.profile) ? options.profile : 'default';
    const query = `?profile=${encodeURIComponent(profile)}`;
    const screen = node('section', undefined, 'data-screen');
    const header = node('header', undefined, 'page-heading');
    const title = node('div');
    const heading = node('h1', t('Data'));
    heading.tabIndex = -1;
    title.append(node('p', t('YOUR DATASETS'), 'eyebrow'), heading, node('p', t('Browse available datasets and their columns. Dataset contents stay in your workspace.')));
    const refresh = action(t('Refresh datasets'), () => { void showDataScreen(view, { profile, moveFocus: true }); });
    header.append(title, refresh);
    screen.append(header);
    const status = node('p', t('Loading dataset details…'), 'loading-message');
    status.setAttribute('role', 'status');
    screen.append(status);
    view.replaceChildren(screen);
    if (options.moveFocus)
        heading.focus();
    const active = () => view.contains(screen);
    try {
        // Both endpoints must enforce the requested profile on the server.
        const [catalogue, uploads] = await Promise.all([
            metadata(`/api/data/datasets${query}`),
            metadata(`/api/uploads${query}`),
        ]);
        if (!active())
            return;
        const datasets = visibleDatasets(catalogue.datasets, uploads.datasets);
        status.remove();
        if (!datasets.length) {
            const empty = node('div', undefined, 'empty-state');
            empty.append(node('h2', t('No datasets available')), node('p', t('Attach a file in chat or check the data service, then refresh this list.')));
            screen.append(empty);
            return;
        }
        const controls = node('div', undefined, 'data-controls');
        const searchLabel = node('label', t('Find a dataset'), 'run-setting');
        const search = node('input');
        search.type = 'search';
        search.placeholder = t('Search names or columns');
        searchLabel.append(search);
        const sourceLabel = node('label', t('Source'), 'run-setting');
        const source = node('select');
        for (const [value, label] of [['all', t('All sources')], ...Object.entries(sources)]) {
            const option = node('option', t(label));
            option.value = value ?? 'all';
            source.append(option);
        }
        sourceLabel.append(source);
        controls.append(searchLabel, sourceLabel);
        const count = node('p', undefined, 'library-caption');
        count.setAttribute('role', 'status');
        const layout = node('div', undefined, 'data-layout');
        const list = node('ul', undefined, 'data-list');
        list.setAttribute('aria-label', t('Datasets'));
        const detail = node('section', undefined, 'data-detail');
        detail.setAttribute('aria-label', t('Dataset details'));
        detail.append(node('h2', t('Choose a dataset')), node('p', t('Select a dataset to see its source, date coverage and column definitions.'), 'muted'));
        layout.append(list, detail);
        screen.append(controls, count, layout);
        let selection = 0;
        let selectedId;
        async function choose(dataset, button) {
            const request = ++selection;
            selectedId = dataset.id;
            for (const item of Array.from(list.querySelectorAll('button')))
                item.setAttribute('aria-pressed', String(item === button));
            const loading = node('p', t('Loading dataset details…'), 'loading-message');
            loading.setAttribute('role', 'status');
            detail.replaceChildren(loading);
            try {
                const current = dataset.source === 'upload' ? dataset
                    : (await metadata(`/api/data/datasets/${encodeURIComponent(dataset.id)}${query}`)).dataset;
                if (!active() || request !== selection)
                    return;
                const detailHeading = node('h2', current.name);
                detailHeading.tabIndex = -1;
                detail.replaceChildren(detailHeading, node('p', current.id, 'data-id'), summary(current));
                if (current.notes)
                    detail.append(node('p', current.notes, 'muted'));
                if (!current.fields.length)
                    detail.append(node('p', t('Column definitions are not available yet.'), 'notice'));
                else {
                    const scroll = node('div', undefined, 'data-columns');
                    scroll.tabIndex = 0;
                    scroll.setAttribute('role', 'region');
                    scroll.setAttribute('aria-label', t('Column definitions'));
                    const table = node('table');
                    table.append(node('caption', t('Column definitions')));
                    const head = node('thead');
                    const row = node('tr');
                    for (const label of [t('Column'), t('Type'), t('Unit'), t('Empty values')]) {
                        const cell = node('th', label);
                        cell.scope = 'col';
                        row.append(cell);
                    }
                    head.append(row);
                    const body = node('tbody');
                    for (const field of current.fields) {
                        const row = node('tr');
                        const name = node('th');
                        name.scope = 'row';
                        name.append(node('span', field.label || field.name), node('code', field.name));
                        row.append(name, node('td', statusText(field.type)), node('td', field.unit ?? t('Not reported')), node('td', field.nullable ? t('Allowed') : t('Not allowed')));
                        body.append(row);
                    }
                    table.append(head, body);
                    scroll.append(table);
                    detail.append(scroll);
                }
                detailHeading.focus();
            }
            catch (error) {
                if (!active() || request !== selection)
                    return;
                const notice = node('div', undefined, 'notice');
                notice.setAttribute('role', 'alert');
                notice.append(node('p', error instanceof Error ? error.message : t('Dataset details are unavailable.')), action(t('Try again'), () => { void choose(dataset, button); }));
                detail.replaceChildren(notice);
            }
        }
        function filter() {
            ++selection;
            selectedId = undefined;
            detail.replaceChildren(node('h2', t('Choose a dataset')), node('p', t('Select a dataset to see its column definitions.'), 'muted'));
            const term = search.value.trim().toLocaleLowerCase();
            const shown = datasets.filter((dataset) => (source.value === 'all' || dataset.source === source.value)
                && [dataset.name, dataset.id, ...dataset.fields.map((field) => `${field.name} ${field.label}`)].some((value) => value.toLocaleLowerCase().includes(term)));
            count.textContent = t('{count} of {total} datasets', { count: shown.length, total: datasets.length });
            list.replaceChildren();
            for (const dataset of shown) {
                const item = node('li');
                const select = action('', () => { void choose(dataset, select); });
                select.className = 'data-choice';
                select.setAttribute('aria-pressed', String(selectedId === dataset.id));
                select.append(node('strong', dataset.name), node('span', t('{source} · {count} columns', { source: t(sources[dataset.source]), count: dataset.fields.length }), 'muted'));
                item.append(select);
                list.append(item);
            }
            if (!shown.length)
                list.append(node('li', t('No datasets match. Try another name or source.'), 'notice'));
        }
        search.addEventListener('input', filter);
        source.addEventListener('change', filter);
        filter();
    }
    catch (error) {
        if (!active())
            return;
        status.remove();
        const notice = node('div', undefined, 'notice');
        notice.setAttribute('role', 'alert');
        notice.append(node('h2', t('Datasets could not be loaded.')), node('p', error instanceof Error ? error.message : t('Please try again.')), action(t('Try again'), () => { void showDataScreen(view, { profile, moveFocus: true }); }));
        screen.append(notice);
    }
}
