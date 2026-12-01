declare module 'whack-game-sdk' {
    interface ResultRule {
        rule_code?: string;
        priority_weight?: number;
        rule_config?: string;
    }

    interface PrepareContext {
        container: HTMLElement;
        gameId: string;
        roundId: string;
        payload?: {
            resultRules?: ResultRule[];
            [key: string]: unknown;
        };
        signal: AbortSignal;
    }

    interface RoundContext extends PrepareContext {
        finish(data: { scores: { type: string; score: number }[] }): boolean;
        send(type: string, payload?: unknown): void;
    }

    interface AppBridge {
        readonly available: boolean;
        readonly platform: 'android' | 'ios' | null;
        call(method: string, params?: unknown): Promise<unknown>;
        destroy(): void;
    }

    interface GameSdk {
        start(): void;
        destroy(): void;
        getRoomInfo(): { result_rules?: ResultRule[]; [key: string]: unknown } | null;
    }

    export const RESULT_RULE_CODES: {
        readonly DISTANCE: 'DISTANCE';
        readonly TIME: 'TIME';
        readonly SCORE: 'SCORE';
    };

    export function createAppBridge(options?: { timeoutMs?: number }): AppBridge;

    export function createGameSdkFromConfig(options: {
        root: HTMLElement;
        configUrl?: string;
        appBridge?: AppBridge;
        requireCommunityRoom?: boolean;
        title?: string;
        onAppUser?(profile: { id: string; nickname: string; avatarUrl: string }): void;
        onGuestRequired?(detail: { gameId: string }): void;
        game: {
            prepare?(context: PrepareContext): Promise<void> | void;
            start(context: RoundContext): Promise<void> | void;
            stop(detail: { roundId: string; reason: string }): void;
        };
        onError?(error: unknown, operation: string): void;
    }): Promise<GameSdk>;
}

declare module 'whack-game-sdk/styles.css';
