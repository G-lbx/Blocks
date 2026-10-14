import { applyPreferences, getLanguage, getTheme, isTheme, setLanguage, setTheme, t } from "./i18n.js";
/** Shared controls on the library, chat, catalogue and example pages. */
export function mountPreferences() {
    applyPreferences();
    const host = document.querySelector('[data-preferences]');
    if (!host)
        return;
    const draw = () => {
        host.replaceChildren();
        for (const kind of ['theme', 'language']) {
            const label = document.createElement('label');
            const caption = document.createElement('span');
            caption.textContent = t(kind === 'theme' ? 'Theme' : 'Language');
            const select = document.createElement('select');
            select.id = `${kind}-picker`;
            const choices = kind === 'theme' ? [['daylight', t('Daylight')], ['night', t('Night')], ['paper', t('Paper')], ['desk', t('Desk')]] : [['en', 'English'], ['zh', '中文']];
            for (const [value, text] of choices) {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = text;
                select.append(option);
            }
            select.value = kind === 'theme' ? getTheme() : getLanguage();
            select.addEventListener('change', () => {
                if (kind === 'theme' && isTheme(select.value))
                    setTheme(select.value);
                else if (kind === 'language' && (select.value === 'en' || select.value === 'zh')) {
                    setLanguage(select.value);
                    document.getElementById('language-picker')?.focus();
                }
            });
            label.append(caption, select);
            host.append(label);
        }
    };
    draw();
    window.addEventListener('blocks:language', draw);
    window.addEventListener('storage', (event) => {
        if (event.key === 'blocks:theme' && isTheme(event.newValue)) {
            setTheme(event.newValue);
            draw();
        }
        if (event.key === 'blocks:language' && (event.newValue === 'en' || event.newValue === 'zh') && event.newValue !== getLanguage())
            setLanguage(event.newValue);
    });
}
