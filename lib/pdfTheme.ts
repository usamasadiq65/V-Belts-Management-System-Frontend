export type PdfTheme = 'AMAM' | 'WAJID';
export type PrintMode = 'color' | 'bw';

export function askPrintMode(): Promise<PrintMode | null> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return Promise.resolve(null);
    }

    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = 'rgba(0,0,0,0.55)';
        overlay.style.zIndex = '99999';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';

        const modal = document.createElement('div');
        modal.style.width = 'min(420px, calc(100vw - 32px))';
        modal.style.background = 'var(--color-bg-card, #1c1f2e)';
        modal.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        modal.style.borderRadius = '10px';
        modal.style.padding = '16px';
        modal.style.boxShadow = '0 18px 40px rgba(0,0,0,0.45)';
        modal.style.color = 'var(--color-text-primary, #f1f3f5)';

        const title = document.createElement('div');
        title.textContent = 'Select Print Mode';
        title.style.fontWeight = '700';
        title.style.fontSize = '16px';
        title.style.marginBottom = '10px';

        const select = document.createElement('select');
        select.style.width = '100%';
        select.style.padding = '10px 12px';
        select.style.borderRadius = '8px';
        select.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        select.style.background = 'var(--color-bg-input, #1c1f2e)';
        select.style.color = 'var(--color-text-primary, #f1f3f5)';
        select.style.marginBottom = '14px';

        const optColor = document.createElement('option');
        optColor.value = 'color';
        optColor.text = 'Color Print';
        const optBw = document.createElement('option');
        optBw.value = 'bw';
        optBw.text = 'Black & White Print';
        select.appendChild(optColor);
        select.appendChild(optBw);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.justifyContent = 'flex-end';
        actions.style.gap = '8px';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.padding = '8px 12px';
        cancelBtn.style.borderRadius = '8px';
        cancelBtn.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        cancelBtn.style.background = 'transparent';
        cancelBtn.style.color = 'var(--color-text-primary, #f1f3f5)';
        cancelBtn.style.cursor = 'pointer';

        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.textContent = 'Continue';
        okBtn.style.padding = '8px 12px';
        okBtn.style.borderRadius = '8px';
        okBtn.style.border = 'none';
        okBtn.style.background = 'var(--color-primary, #1a73e8)';
        okBtn.style.color = '#fff';
        okBtn.style.cursor = 'pointer';

        actions.appendChild(cancelBtn);
        actions.appendChild(okBtn);

        modal.appendChild(title);
        modal.appendChild(select);
        modal.appendChild(actions);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        select.focus();

        const close = (value: PrintMode | null) => {
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            resolve(value);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close(null);
            if (event.key === 'Enter') close((select.value as PrintMode) || 'color');
        };

        document.addEventListener('keydown', onKeyDown);
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) close(null);
        });
        cancelBtn.addEventListener('click', () => close(null));
        okBtn.addEventListener('click', () => close((select.value as PrintMode) || 'color'));
    });
}

export function askPdfTheme(): Promise<PdfTheme | null> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return Promise.resolve(null);
    }

    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = 'rgba(0,0,0,0.55)';
        overlay.style.zIndex = '99999';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';

        const modal = document.createElement('div');
        modal.style.width = 'min(420px, calc(100vw - 32px))';
        modal.style.background = 'var(--color-bg-card, #1c1f2e)';
        modal.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        modal.style.borderRadius = '10px';
        modal.style.padding = '16px';
        modal.style.boxShadow = '0 18px 40px rgba(0,0,0,0.45)';
        modal.style.color = 'var(--color-text-primary, #f1f3f5)';

        const title = document.createElement('div');
        title.textContent = 'Select PDF Company';
        title.style.fontWeight = '700';
        title.style.fontSize = '16px';
        title.style.marginBottom = '10px';

        const select = document.createElement('select');
        select.style.width = '100%';
        select.style.padding = '10px 12px';
        select.style.borderRadius = '8px';
        select.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        select.style.background = 'var(--color-bg-input, #1c1f2e)';
        select.style.color = 'var(--color-text-primary, #f1f3f5)';
        select.style.marginBottom = '14px';

        const optAmam = document.createElement('option');
        optAmam.value = 'AMAM';
        optAmam.text = 'AMAM ENTERPRISES';
        const optWajid = document.createElement('option');
        optWajid.value = 'WAJID';
        optWajid.text = 'WAJID ENTERPRISES';
        select.appendChild(optAmam);
        select.appendChild(optWajid);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.justifyContent = 'flex-end';
        actions.style.gap = '8px';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.padding = '8px 12px';
        cancelBtn.style.borderRadius = '8px';
        cancelBtn.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        cancelBtn.style.background = 'transparent';
        cancelBtn.style.color = 'var(--color-text-primary, #f1f3f5)';
        cancelBtn.style.cursor = 'pointer';

        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.textContent = 'Generate PDF';
        okBtn.style.padding = '8px 12px';
        okBtn.style.borderRadius = '8px';
        okBtn.style.border = 'none';
        okBtn.style.background = 'var(--color-primary, #1a73e8)';
        okBtn.style.color = '#fff';
        okBtn.style.cursor = 'pointer';

        actions.appendChild(cancelBtn);
        actions.appendChild(okBtn);

        modal.appendChild(title);
        modal.appendChild(select);
        modal.appendChild(actions);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        select.focus();

        const close = (value: PdfTheme | null) => {
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            resolve(value);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close(null);
            if (event.key === 'Enter') close((select.value as PdfTheme) || 'AMAM');
        };

        document.addEventListener('keydown', onKeyDown);
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) close(null);
        });
        cancelBtn.addEventListener('click', () => close(null));
        okBtn.addEventListener('click', () => close((select.value as PdfTheme) || 'AMAM'));
    });
}

export interface PdfOptionsResult {
    includePreviousBalance: boolean;
    includeAddress: boolean;
    includeCell: boolean;
    includePtcl: boolean;
}

export function askPdfOptions(defaultPrevBal = false): Promise<PdfOptionsResult | null> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return Promise.resolve(null);
    }

    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = 'rgba(0,0,0,0.55)';
        overlay.style.zIndex = '99999';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';

        const modal = document.createElement('div');
        modal.style.width = 'min(420px, calc(100vw - 32px))';
        modal.style.background = 'var(--color-bg-card, #1c1f2e)';
        modal.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        modal.style.borderRadius = '10px';
        modal.style.padding = '18px';
        modal.style.boxShadow = '0 18px 40px rgba(0,0,0,0.45)';
        modal.style.color = 'var(--color-text-primary, #f1f3f5)';

        const title = document.createElement('div');
        title.textContent = 'Select PDF Fields to Include';
        title.style.fontWeight = '700';
        title.style.fontSize = '16px';
        title.style.marginBottom = '14px';

        const createCheckbox = (label: string, defaultChecked: boolean) => {
            const row = document.createElement('label');
            row.style.display = 'flex';
            row.style.alignItems = 'center';
            row.style.gap = '10px';
            row.style.marginBottom = '12px';
            row.style.cursor = 'pointer';
            row.style.fontSize = '14px';

            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.checked = defaultChecked;
            chk.style.width = '16px';
            chk.style.height = '16px';
            chk.style.cursor = 'pointer';
            chk.style.accentColor = 'var(--color-primary, #1a73e8)';

            const text = document.createElement('span');
            text.textContent = label;

            row.appendChild(chk);
            row.appendChild(text);
            return { row, chk };
        };

        const prevBalObj = createCheckbox('Include Previous Balance', defaultPrevBal);
        const addressObj = createCheckbox('Include Address', true);
        const cellObj = createCheckbox('Include Cell', true);
        const ptclObj = createCheckbox('Include PTCL', true);

        const container = document.createElement('div');
        container.style.marginBottom = '16px';
        container.appendChild(prevBalObj.row);
        container.appendChild(addressObj.row);
        container.appendChild(cellObj.row);
        container.appendChild(ptclObj.row);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.justifyContent = 'flex-end';
        actions.style.gap = '8px';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.padding = '8px 14px';
        cancelBtn.style.borderRadius = '8px';
        cancelBtn.style.border = '1px solid var(--color-border, rgba(255,255,255,0.12))';
        cancelBtn.style.background = 'transparent';
        cancelBtn.style.color = 'var(--color-text-primary, #f1f3f5)';
        cancelBtn.style.cursor = 'pointer';

        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.textContent = 'Continue';
        okBtn.style.padding = '8px 14px';
        okBtn.style.borderRadius = '8px';
        okBtn.style.border = 'none';
        okBtn.style.background = 'var(--color-primary, #1a73e8)';
        okBtn.style.color = '#fff';
        okBtn.style.cursor = 'pointer';

        actions.appendChild(cancelBtn);
        actions.appendChild(okBtn);

        modal.appendChild(title);
        modal.appendChild(container);
        modal.appendChild(actions);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        prevBalObj.chk.focus();

        const getResult = (): PdfOptionsResult => ({
            includePreviousBalance: prevBalObj.chk.checked,
            includeAddress: addressObj.chk.checked,
            includeCell: cellObj.chk.checked,
            includePtcl: ptclObj.chk.checked,
        });

        const close = (val: PdfOptionsResult | null) => {
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            resolve(val);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close(null);
            if (event.key === 'Enter') close(getResult());
        };

        document.addEventListener('keydown', onKeyDown);
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) close(null);
        });
        cancelBtn.addEventListener('click', () => close(null));
        okBtn.addEventListener('click', () => close(getResult()));
    });
}
