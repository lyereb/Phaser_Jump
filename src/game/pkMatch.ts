export const PK_DURATION_MS = 60_000;

export type PkMatchResult = {
    bestMeters: number;
    currentMeters: number;
    falls: number;
    elapsedMs: number;
};

const wholeMeters = (value: number) => Number.isFinite(value)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value)))
    : 0;

/** 60-second PK match state: falling resets current tower height while keeping peak meters and countdown running. */
export class PkMatch
{
    readonly durationMs: number;
    readonly startedAt: number;
    readonly deadline: number;
    private _bestMeters = 0;
    private _currentMeters = 0;
    private _falls = 0;
    private _finished = false;

    constructor (durationMs = PK_DURATION_MS, now = performance.now())
    {
        this.durationMs = Math.max(1000, Math.floor(durationMs));
        this.startedAt = now;
        this.deadline = now + this.durationMs;
    }

    get bestMeters (): number
    {
        return this._bestMeters;
    }

    get currentMeters (): number
    {
        return this._currentMeters;
    }

    get falls (): number
    {
        return this._falls;
    }

    get finished (): boolean
    {
        return this._finished;
    }

    remainingMs (now = performance.now()): number
    {
        if (this._finished) return 0;
        return Math.max(0, this.deadline - now);
    }

    secondsLeft (now = performance.now()): number
    {
        return this.remainingMs(now) / 1000;
    }

    ratio (now = performance.now()): number
    {
        return this.durationMs > 0 ? Math.min(1, Math.max(0, this.remainingMs(now) / this.durationMs)) : 0;
    }

    isExpired (now = performance.now()): boolean
    {
        return this._finished || this.remainingMs(now) <= 0;
    }

    recordMeters (meters: number): number
    {
        if (this._finished) return this._bestMeters;
        this._currentMeters = wholeMeters(meters);
        if (this._currentMeters > this._bestMeters)
        {
            this._bestMeters = this._currentMeters;
        }
        return this._bestMeters;
    }

    recordFall (): void
    {
        if (this._finished) return;
        this._falls += 1;
        this._currentMeters = 0;
    }

    finish (now = performance.now()): PkMatchResult
    {
        this._finished = true;
        return {
            bestMeters: this._bestMeters,
            currentMeters: this._currentMeters,
            falls: this._falls,
            elapsedMs: Math.min(this.durationMs, Math.max(0, Math.round(now - this.startedAt)))
        };
    }
}

export function formatPkClock (remainingMs: number): string
{
    const clamped = Math.max(0, remainingMs);
    if (clamped <= 0) return '0.0s';
    if (clamped < 10_000) return `${(clamped / 1000).toFixed(1)}s`;
    return `${Math.ceil(clamped / 1000)}s`;
}
