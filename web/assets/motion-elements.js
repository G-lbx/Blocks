/** Decorations preserve the native control, accessible name and click handler. */
export function magneticButton(button) {
    if (button.querySelector(':scope > .magnetic-face'))
        return button;
    const face = document.createElement('span');
    face.className = 'magnetic-face';
    while (button.firstChild)
        face.append(button.firstChild);
    button.append(face);
    button.dataset.magnetic = '';
    return button;
}
export function expandingTool(button, symbol) {
    const text = button.textContent ?? '';
    button.setAttribute('aria-label', text);
    button.title = text;
    button.dataset.expandTool = '';
    const icon = document.createElement('span');
    icon.className = 'tool-icon';
    icon.textContent = symbol;
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'tool-label';
    label.textContent = text;
    button.replaceChildren(icon, label);
    return button;
}
