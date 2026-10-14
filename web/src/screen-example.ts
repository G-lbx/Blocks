import { t, locale, statusText } from './i18n.ts';
import { mountPreferences } from './preferences.ts';
import { renderScreen, mountScreenCharts, disposeScreenCharts } from './screen-elements.ts';
import type { buildScreenExample } from '../../src/platform/screen-example.ts';

type ScreenExample = Awaited<ReturnType<typeof buildScreenExample>>;
const output = document.getElementById('screen-output')!;
const feedback = document.getElementById('screen-feedback')!;
const exampleEndpoint = document.body.dataset.example === 'charts' ? '/api/chart-example' : '/api/screen-example';
let activeScreen: HTMLElement | undefined;
let savedExample: ScreenExample | undefined;

function paragraph(value: string, className: string): HTMLParagraphElement {
  const result = document.createElement('p');
  result.className = className;
  result.textContent = value;
  return result;
}

async function openExample(): Promise<void> {
  if (activeScreen) disposeScreenCharts(activeScreen);
  activeScreen = undefined;
  output.setAttribute('aria-busy', 'true');
  output.replaceChildren(paragraph(t('Preparing the example…'), 'loading-message'));
  feedback.replaceChildren();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 75_000);
  try {
    const response = await fetch(exampleEndpoint, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(t('The example could not be loaded. Please try again.'));
    const example = await response.json() as ScreenExample;
    savedExample = example;
    if (example.status === 'failed') throw new Error(t('The example could not finish running. Please try again.'));
    document.getElementById('screen-title')!.textContent = example.document.meta.name;
    document.getElementById('screen-description')!.textContent = example.document.meta.description;
    activeScreen = renderScreen(example.document.ui, new Map(example.results));
    output.replaceChildren(activeScreen);
    mountScreenCharts(activeScreen);
    if (example.warnings.length > 0) {
      const notice = paragraph(t('The example finished with notes to review.'), 'notice');
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = t('Review notes');
      const list = document.createElement('ul');
      for (const warning of example.warnings) {
        const item = document.createElement('li');
        item.textContent = warning;
        list.append(item);
      }
      details.append(summary, list);
      feedback.append(notice, details);
    }
  } catch (error) {
    const notice = paragraph(error instanceof Error && error.name !== 'AbortError'
      ? error.message : t('The example took too long to open. Please try again.'), 'notice');
    notice.setAttribute('role', 'alert');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'button button-secondary';
    retry.textContent = t('Try again');
    retry.addEventListener('click', () => { void openExample(); });
    output.replaceChildren(notice, retry);
  } finally {
    window.clearTimeout(timeout);
    output.setAttribute('aria-busy', 'false');
  }
}

window.addEventListener('pagehide', () => { if (activeScreen) disposeScreenCharts(activeScreen); });
window.addEventListener('pageshow', () => { if (activeScreen) mountScreenCharts(activeScreen); });
mountPreferences();
window.addEventListener('blocks:language', () => {
  if (!savedExample) return;
  if (activeScreen) disposeScreenCharts(activeScreen);
  activeScreen = renderScreen(savedExample.document.ui, new Map(savedExample.results));
  output.replaceChildren(activeScreen); mountScreenCharts(activeScreen);
});
void openExample();
