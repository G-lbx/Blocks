import { t, getLanguage } from "./i18n.js";
const chinese = {
    'Flagship applications': '旗舰应用', 'Start with invented demo inputs, or connect your own authorised data.': '使用虚构演示输入，或连接您获授权的数据。',
    'Research': '研究', 'Risk review': '风险复核', 'Client service': '客户服务',
    'Watchlist research, company comparisons and historical portfolio risk.': '自选研究、公司比较与历史组合风险。',
    'Explainable financial checks, disclosure evidence and recorded review.': '可解释财务核查、披露证据与复核记录。',
    'Client constraints, product eligibility, pipeline and follow-up work.': '客户约束、产品资格、商机与跟进工作。',
    'Explore demo': '查看演示', 'Connect my data': '连接我的数据',
    'Demo inputs are invented. Outputs are calculated by the platform.': '演示输入为虚构数据，结果由平台实际计算。',
    'Adding the application to your library…': '正在将应用添加到您的工作区…',
};
function label(text) { return getLanguage() === 'zh' ? chinese[text] ?? t(text) : t(text); }
function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined)
        node.textContent = text;
    if (className)
        node.className = className;
    return node;
}
export async function showTemplates(view, navigate) {
    view.replaceChildren(element('h1', label('Flagship applications')), element('p', label('Start with invented demo inputs, or connect your own authorised data.'), 'library-caption'));
    const feedback = element('p', '', 'notice');
    feedback.setAttribute('role', 'status');
    feedback.hidden = true;
    view.append(feedback);
    try {
        const established = await fetch('/api/apps', { credentials: 'same-origin' });
        if (!established.ok)
            throw new Error(t('Your library could not be opened.'));
        const response = await fetch('/api/examples');
        if (!response.ok)
            throw new Error(t('Templates could not be loaded.'));
        const { templates } = await response.json();
        if (!view.isConnected || !/^\/examples\/?$/.test(location.pathname))
            return;
        const grid = element('div', undefined, 'app-grid');
        for (const template of templates) {
            const card = element('article', undefined, 'screen-panel template-card');
            card.append(element('p', label(template.category), 'eyebrow'), element('h2', template.name), element('p', label(template.description)));
            const modes = ['demo', 'connect'];
            const controls = modes.map((mode) => {
                const button = element('button', label(mode === 'demo' ? 'Explore demo' : 'Connect my data'), mode === 'demo' ? 'button button-primary' : 'button button-secondary');
                button.type = 'button';
                button.addEventListener('click', async () => {
                    for (const item of Array.from(grid.querySelectorAll('button')))
                        item.disabled = true;
                    feedback.hidden = false;
                    feedback.textContent = label('Adding the application to your library…');
                    try {
                        const reply = await fetch(`/api/examples/${encodeURIComponent(template.id)}/import`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Blocks-Request': '1' }, body: JSON.stringify({ mode }) });
                        const result = await reply.json();
                        if (!reply.ok)
                            throw new Error(result.error?.message ?? t('The application could not be added.'));
                        if (view.isConnected && /^\/examples\/?$/.test(location.pathname))
                            navigate(`/apps/${encodeURIComponent(result.appId)}`);
                    }
                    catch (error) {
                        feedback.textContent = error instanceof Error ? t(error.message) : t('The application could not be added.');
                    }
                    finally {
                        for (const item of Array.from(grid.querySelectorAll('button')))
                            item.disabled = false;
                    }
                });
                return button;
            });
            const actions = element('div', undefined, 'heading-actions');
            actions.append(...controls);
            card.append(actions, element('p', label('Demo inputs are invented. Outputs are calculated by the platform.'), 'field-help'));
            grid.append(card);
        }
        view.append(grid);
    }
    catch (error) {
        feedback.hidden = false;
        feedback.textContent = error instanceof Error ? t(error.message) : t('Templates could not be loaded.');
    }
}
