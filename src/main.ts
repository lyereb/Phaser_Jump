import { createJumpGameHost } from './game/main';
import { startWhackLobby } from './whack-lobby';

function showStartupError (root: HTMLElement, message: string)
{
    const notice = document.createElement('div');
    notice.className = 'whack-fatal';
    notice.setAttribute('role', 'alert');
    notice.textContent = message;
    root.replaceChildren(notice);
}

document.addEventListener('DOMContentLoaded', () =>
{
    const surface = document.querySelector<HTMLElement>('#game-surface');
    const container = document.querySelector<HTMLElement>('#game-container');
    const root = document.querySelector<HTMLElement>('#whack-root');

    if (!surface || !container || !root)
    {
        console.error('Missing required DOM containers (#game-surface, #game-container, #whack-root).');
        return;
    }

    // Boot and preload Phaser assets while the lobby loads so PK starts promptly on game_start.
    const host = createJumpGameHost(container);
    void host.ready.catch(error => console.error('Phaser preload failed', error));

    void startWhackLobby(root, surface, host).catch(error =>
    {
        console.error('WhackGameSDK initialization failed', error);
        showStartupError(root, '无法打开对战大厅，请检查游戏发布包。');
    });
});
