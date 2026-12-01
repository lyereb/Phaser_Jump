import { AUTO, Game, Scale } from 'phaser';
import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { Game as MainGame, type GameSceneData } from './scenes/Game';
import { MainMenu } from './scenes/MainMenu';
import { Preloader } from './scenes/Preloader';
import { ReturnConfirmation } from './scenes/ReturnConfirmation';
import { Settings } from './scenes/Settings';
import { SkinShop } from './scenes/SkinShop';
import { WeeklyRanking } from './scenes/WeeklyRanking';
import { GAME_HEIGHT, GAME_WIDTH } from './layout';
import { PK_DURATION_MS, type PkMatchResult } from './pkMatch';

export type JumpGameHost = {
    readonly ready: Promise<void>;
    preparePkRound(signal: AbortSignal, durationMs?: number): Promise<void>;
    playPkMatch(signal: AbortSignal, durationMs?: number): Promise<PkMatchResult>;
    stop(): void;
    refreshScale(): void;
    destroy(): void;
};

const baseConfig: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#028af8',
    disableContextMenu: true,
    scale: {
        mode: Scale.FIT,
        autoCenter: Scale.CENTER_BOTH
    },
    scene: [
        Boot,
        Preloader,
        MainMenu,
        MainGame,
        ReturnConfirmation,
        GameOver,
        WeeklyRanking,
        SkinShop,
        Settings
    ]
};

export function createJumpGameHost (parent: HTMLElement | string): JumpGameHost
{
    let resolveReady!: () => void;
    const ready = new Promise<void>(resolve =>
    {
        resolveReady = resolve;
    });

    const game = new Game({
        ...baseConfig,
        parent,
        callbacks: {
            preBoot: (instance) =>
            {
                instance.registry.set('sdkMode', true);
                instance.events.once('assets-ready', () => resolveReady());
            }
        }
    });

    if (game.registry.get('assetsReady'))
    {
        resolveReady();
    }

    const onViewportResize = () =>
    {
        game.scale.refresh();
    };
    window.visualViewport?.addEventListener('resize', onViewportResize);

    // A lobby tap can unlock Web Audio before the opening broadcast arrives.
    const unlockAudio = () =>
    {
        try
        {
            if (game.sound?.locked) game.sound.unlock();
        }
        catch { /* Ignore restricted WebView audio unlock errors. */ }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    const getGameScene = () => game.scene.getScene('Game') as MainGame | null;

    const stop = () =>
    {
        try
        {
            if (game.scene.isActive('Game') || game.scene.isPaused('Game') || game.scene.isSleeping('Game'))
            {
                game.scene.stop('Game');
            }
            game.sound?.stopAll();
        }
        catch { /* Ignore teardown race during destroy. */ }
    };

    const refreshScale = () =>
    {
        game.scale.refresh();
        window.requestAnimationFrame(() => game.scale.refresh());
    };

    const waitAnimationFrame = (signal: AbortSignal) => new Promise<void>((resolve, reject) =>
    {
        if (signal.aborted)
        {
            reject(signal.reason);
            return;
        }
        const onAbort = () =>
        {
            window.cancelAnimationFrame(rafId);
            reject(signal.reason);
        };
        const rafId = window.requestAnimationFrame(() =>
        {
            signal.removeEventListener('abort', onAbort);
            resolve();
        });
        signal.addEventListener('abort', onAbort, { once: true });
    });

    const host: JumpGameHost = {
        ready,
        async preparePkRound (signal: AbortSignal, durationMs = PK_DURATION_MS): Promise<void>
        {
            signal.throwIfAborted();
            await ready;
            signal.throwIfAborted();
            refreshScale();

            const data: GameSceneData = {
                mode: 'pk',
                durationMs,
                waitForStart: true
            };

            stop();
            game.scene.start('Game', data);

            // Wait two frames so Phaser runs create(), layout(), and renders the initial static frame.
            await waitAnimationFrame(signal);
            await waitAnimationFrame(signal);
            signal.throwIfAborted();
        },
        async playPkMatch (signal: AbortSignal, durationMs = PK_DURATION_MS): Promise<PkMatchResult>
        {
            signal.throwIfAborted();
            await ready;
            signal.throwIfAborted();
            refreshScale();

            return new Promise<PkMatchResult>((resolve, reject) =>
            {
                let settled = false;
                let failsafeTimer: number | undefined;

                const cleanup = () =>
                {
                    if (failsafeTimer !== undefined)
                    {
                        window.clearTimeout(failsafeTimer);
                        failsafeTimer = undefined;
                    }
                    signal.removeEventListener('abort', onAbort);
                };

                const finish = (result: PkMatchResult) =>
                {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    resolve(result);
                };

                const onAbort = () =>
                {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    stop();
                    reject(signal.reason);
                };

                signal.addEventListener('abort', onAbort, { once: true });

                const preparedScene = getGameScene();
                if (preparedScene && game.scene.isActive('Game') && preparedScene.isPkWaitingForStart())
                {
                    preparedScene.beginPkPlay(finish, durationMs);
                }
                else
                {
                    const data: GameSceneData = {
                        mode: 'pk',
                        durationMs,
                        onPkFinish: finish
                    };
                    stop();
                    game.scene.start('Game', data);
                }

                // Backup deadline in case browser tab throttling delays Phaser's update tick.
                failsafeTimer = window.setTimeout(() =>
                {
                    const scene = getGameScene();
                    const result = scene?.finishPkNow() ?? {
                        bestMeters: 0,
                        currentMeters: 0,
                        falls: 0,
                        elapsedMs: Math.max(1000, Math.floor(durationMs))
                    };
                    finish(result);
                }, Math.max(1000, Math.floor(durationMs)) + 150);
            });
        },
        stop,
        refreshScale,
        destroy ()
        {
            window.visualViewport?.removeEventListener('resize', onViewportResize);
            window.removeEventListener('pointerdown', unlockAudio);
            window.removeEventListener('keydown', unlockAudio);
            stop();
            game.destroy(true);
        }
    };

    (window as unknown as { __jumpPk?: unknown }).__jumpPk = {
        game,
        getState: () => getGameScene()?.getPkState() ?? null
    };

    return host;
}

const StartGame = (parent: string) =>
{
    const game = new Game({ ...baseConfig, parent });

    window.visualViewport?.addEventListener('resize', () =>
    {
        game.scale.refresh();
    });

    return game;
};

export default StartGame;
