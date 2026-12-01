import { createAppBridge, createGameSdkFromConfig, RESULT_RULE_CODES } from 'whack-game-sdk';
import 'whack-game-sdk/styles.css';
import type { JumpGameHost } from './game/main';
import type { PkMatchResult } from './game/pkMatch';

type ResultRule = { rule_code?: string };

/**
 * Map PK result to the room's enabled `result_rules`.
 * - `DISTANCE`: non-negative safe integer centimeters (`meters * 100`)
 * - `TIME`: non-negative safe integer milliseconds
 * - `SCORE` / legacy `MAX_SCORE`: integer meters
 */
export function buildCommunityScores (
    result: PkMatchResult,
    rules?: ResultRule[]
): { type: string; score: number }[]
{
    const bestMeters = Number.isFinite(result.bestMeters)
        ? Math.max(0, Math.floor(result.bestMeters))
        : 0;
    const elapsedMs = Number.isFinite(result.elapsedMs)
        ? Math.max(0, Math.round(result.elapsedMs))
        : 0;

    const uniqueCodes = Array.isArray(rules)
        ? Array.from(new Set(
            rules
                .map(rule => rule?.rule_code)
                .filter((code): code is string => typeof code === 'string' && code.trim().length > 0)
        ))
        : [];

    const codes = uniqueCodes.length > 0 ? uniqueCodes : [ RESULT_RULE_CODES.DISTANCE ];

    return codes.map(type =>
    {
        if (type === RESULT_RULE_CODES.DISTANCE)
        {
            return { type, score: Math.min(Number.MAX_SAFE_INTEGER, Math.round(bestMeters * 100)) };
        }
        if (type === RESULT_RULE_CODES.TIME)
        {
            return { type, score: Math.min(Number.MAX_SAFE_INTEGER, elapsedMs) };
        }
        return { type, score: Math.min(Number.MAX_SAFE_INTEGER, bestMeters) };
    });
}

export async function startWhackLobby (
    root: HTMLElement,
    surface: HTMLElement,
    host: JumpGameHost
): Promise<void>
{
    const appBridge = createAppBridge();

    function useAppLobbyInset ()
    {
        const { Android } = window as Window & { Android?: { JSQueryInitInfo?: unknown } };
        if (typeof Android?.JSQueryInitInfo === 'function')
        {
            root.style.setProperty('--whack-lobby-top-inset', '0px');
        }
    }

    useAppLobbyInset();

    let sdkRef: { getRoomInfo(): { result_rules?: ResultRule[] } | null } | undefined;

    const sdk = await createGameSdkFromConfig({
        root,
        configUrl: './sdk.config.json',
        appBridge,
        requireCommunityRoom: true,
        title: '外卖跳一跳',
        onAppUser: useAppLobbyInset,
        game: {
            async prepare ({ container, signal })
            {
                await host.ready;
                if (signal.aborted) return;

                container.append(surface);
                surface.hidden = false;
                host.refreshScale();

                await host.preparePkRound(signal);
            },
            async start ({ container, payload, signal, finish })
            {
                await host.ready;
                if (signal.aborted) return;

                if (surface.parentElement !== container)
                {
                    container.append(surface);
                }
                if (surface.hidden)
                {
                    surface.hidden = false;
                    host.refreshScale();
                }

                const result = await host.playPkMatch(signal);
                if (signal.aborted) return;

                const rules = payload?.resultRules?.length
                    ? payload.resultRules
                    : sdkRef?.getRoomInfo()?.result_rules;
                finish({ scores: buildCommunityScores(result, rules) });
            },
            stop ()
            {
                surface.hidden = true;
                document.body.insertBefore(surface, root);
                host.stop();
            }
        },
        onError: (error, operation) => console.error(`WhackGameSDK: ${operation}`, error)
    }).catch(error =>
    {
        appBridge.destroy();
        throw error;
    });

    sdkRef = sdk;
    sdk.start();

    window.addEventListener('pagehide', event =>
    {
        if (event.persisted) return;
        sdk.destroy();
        appBridge.destroy();
        host.destroy();
    });
}
