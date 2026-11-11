type DesktopIpcRenderer = {
    invoke(channel: string, ...args: unknown[]): Promise<unknown>;
};

function getDesktopIpcRenderer(): DesktopIpcRenderer | null {
    if (typeof window === 'undefined') {
        return null;
    }

    const electronRequire = (window as Window & {
        require?: (moduleName: string) => unknown;
    }).require;

    if (!electronRequire) {
        return null;
    }

    try {
        const electron = electronRequire('electron') as { ipcRenderer?: DesktopIpcRenderer };
        return electron.ipcRenderer ?? null;
    } catch {
        return null;
    }
}

export async function saveDesktopState() {
    const ipcRenderer = getDesktopIpcRenderer();
    if (!ipcRenderer) {
        throw new Error('Save State is only available inside the desktop app');
    }

    return ipcRenderer.invoke('desktop-state:save');
}

export async function loadDesktopState() {
    const ipcRenderer = getDesktopIpcRenderer();
    if (!ipcRenderer) {
        throw new Error('Load State is only available inside the desktop app');
    }

    return ipcRenderer.invoke('desktop-state:load');
}
