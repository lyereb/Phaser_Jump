import { GameObjects, Geom, Scene } from 'phaser';
import { playSfx } from './audio';
import { formatPkClock, PK_DURATION_MS } from './pkMatch';

const FONT = '"Microsoft YaHei", "PingFang SC", Arial, sans-serif';
const INK = 0x673642;
const URGENT_INK = 0xb92c34;
const PILL_W = 248;
const PILL_H = 82;
const BAR_X = -PILL_W / 2 + 18;
const BAR_Y = PILL_H / 2 - 14;
const BAR_W = PILL_W - 36;
const BAR_H = 8;
const BEST_Y = PILL_H / 2 + 24;
const TOTAL_H = PILL_H + 42;
const URGENT_MS = 10_000;

/** Top-center countdown timer and peak-altitude readout for 60s PK mode. */
export class PkTimerHud
{
    private root: GameObjects.Container;
    private pill: GameObjects.Container;
    private panel: GameObjects.Graphics;
    private bar: GameObjects.Graphics;
    private clockIcon: GameObjects.Graphics;
    private timeText: GameObjects.Text;
    private bestText: GameObjects.Text;
    private scale = 1;
    private urgent = false;
    private lastWholeSecond = Math.ceil(PK_DURATION_MS / 1000);
    private lastLabel = '';
    private bestMeters = 0;
    private ratio = 1;

    constructor (private scene: Scene, depth: number)
    {
        this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(depth);
        this.pill = scene.add.container(0, 0);
        this.panel = scene.add.graphics();
        this.bar = scene.add.graphics();
        this.clockIcon = scene.add.graphics();

        this.timeText = scene.add.text(22, -4, formatPkClock(PK_DURATION_MS), {
            fontFamily: FONT,
            fontSize: 40,
            fontStyle: 'bold',
            color: '#673642',
            stroke: '#fffaf0',
            strokeThickness: 4
        }).setOrigin(0.5);

        this.bestText = scene.add.text(0, BEST_Y, '最高 0 米', {
            fontFamily: FONT,
            fontSize: 25,
            fontStyle: 'bold',
            color: '#fff8de',
            stroke: '#70452e',
            strokeThickness: 5
        }).setOrigin(0.5);

        this.pill.add([ this.panel, this.bar, this.clockIcon, this.timeText ]);
        this.root.add([ this.pill, this.bestText ]);

        this.drawPanel(false);
        this.drawClock(1, false);
        this.drawBar(1, false);
        this.layout(scene.scale.width, scene.scale.height);

        scene.events.once('shutdown', () =>
        {
            scene.tweens.killTweensOf(this.pill);
            scene.tweens.killTweensOf(this.bestText);
        });
    }

    updateTime (remainingMs: number, durationMs = PK_DURATION_MS)
    {
        const clamped = Math.max(0, remainingMs);
        const ratio = durationMs > 0 ? Math.min(1, clamped / durationMs) : 0;
        const urgent = clamped <= URGENT_MS && clamped > 0;
        const label = formatPkClock(clamped);

        if (label !== this.lastLabel)
        {
            this.lastLabel = label;
            this.timeText.setText(label);
        }

        if (urgent !== this.urgent)
        {
            this.urgent = urgent;
            this.timeText.setColor(urgent ? '#d9333c' : '#673642');
            this.drawPanel(urgent);
        }

        const wholeSecond = Math.ceil(clamped / 1000);
        if (wholeSecond !== this.lastWholeSecond)
        {
            const tickedDown = wholeSecond < this.lastWholeSecond;
            this.lastWholeSecond = wholeSecond;
            if (tickedDown && wholeSecond > 0 && wholeSecond <= 10)
            {
                this.pulsePill();
                if (wholeSecond <= 5) playSfx(this.scene, 'ui');
            }
        }

        if (Math.abs(ratio - this.ratio) > 0.001 || urgent)
        {
            this.ratio = ratio;
            this.drawClock(ratio, urgent);
            this.drawBar(ratio, urgent);
        }
    }

    setBestMeters (meters: number, animate = true)
    {
        const next = Math.max(0, Math.floor(meters));
        const improved = next > this.bestMeters;
        this.bestMeters = next;
        this.bestText.setText(`最高 ${next} 米`);
        if (improved && animate)
        {
            this.scene.tweens.killTweensOf(this.bestText);
            this.bestText.setScale(1);
            this.scene.tweens.add({
                targets: this.bestText,
                scaleX: 1.18,
                scaleY: 1.18,
                duration: 110,
                yoyo: true,
                ease: 'Back.Out'
            });
        }
    }

    layout (width: number, height: number)
    {
        this.scale = Math.max(0.55, Math.min(1, (width - 36) / 480, height / 920));
        const topMargin = 22 * this.scale;
        this.root.setPosition(width / 2, topMargin + (PILL_H / 2) * this.scale).setScale(this.scale);
    }

    bounds (): Geom.Rectangle
    {
        const w = PILL_W * this.scale;
        const top = this.root.y - (PILL_H / 2) * this.scale;
        return new Geom.Rectangle(this.root.x - w / 2, top, w, TOTAL_H * this.scale);
    }

    private pulsePill ()
    {
        this.scene.tweens.killTweensOf(this.pill);
        this.pill.setScale(1);
        this.scene.tweens.add({
            targets: this.pill,
            scaleX: 1.08,
            scaleY: 1.08,
            duration: 110,
            yoyo: true,
            ease: 'Quad.Out'
        });
    }

    private drawPanel (urgent: boolean)
    {
        const g = this.panel;
        const left = -PILL_W / 2;
        const top = -PILL_H / 2;
        g.clear();
        g.fillStyle(0x4f3447, 0.24).fillRoundedRect(left + 3, top + 4, PILL_W, PILL_H, 24);
        g.fillStyle(urgent ? 0xfff0ee : 0xfff6e2, 0.96).fillRoundedRect(left, top, PILL_W, PILL_H, 24);
        g.lineStyle(4, urgent ? URGENT_INK : INK, 1).strokeRoundedRect(left, top, PILL_W, PILL_H, 24);
        g.fillStyle(0xe8d9c0, 0.85).fillRoundedRect(BAR_X, BAR_Y, BAR_W, BAR_H, BAR_H / 2);
    }

    private drawClock (ratio: number, urgent: boolean)
    {
        const g = this.clockIcon;
        const cx = -PILL_W / 2 + 46;
        const cy = -4;
        const r = 19;
        const stroke = urgent ? URGENT_INK : INK;

        g.clear();
        // Top crown button of stopwatch
        g.fillStyle(urgent ? 0xff7062 : 0xffd34b, 1).fillRoundedRect(cx - 6, cy - r - 6, 12, 6, 2);
        g.lineStyle(2.5, stroke, 1).strokeRoundedRect(cx - 6, cy - r - 6, 12, 6, 2);
        // Dial body
        g.fillStyle(urgent ? 0xffd7d2 : 0xffea9f, 1).fillCircle(cx, cy, r);
        g.lineStyle(3, stroke, 1).strokeCircle(cx, cy, r);
        // Inner face
        g.fillStyle(0xfffdf6, 1).fillCircle(cx, cy, r - 4);
        // Rotating hand matching remaining time
        const angle = -Math.PI / 2 - (1 - ratio) * Math.PI * 2;
        g.lineStyle(3, urgent ? 0xd9333c : INK, 1);
        g.lineBetween(cx, cy, cx + Math.cos(angle) * (r - 7), cy + Math.sin(angle) * (r - 7));
        g.fillStyle(stroke, 1).fillCircle(cx, cy, 2.5);
    }

    private drawBar (ratio: number, urgent: boolean)
    {
        const g = this.bar;
        g.clear();
        const w = Math.max(0, BAR_W * ratio);
        if (w <= 0.5) return;
        const color = urgent ? 0xff5548 : (ratio > 0.35 ? 0x77c259 : 0xffb338);
        g.fillStyle(color, 1).fillRoundedRect(BAR_X, BAR_Y, w, BAR_H, Math.min(BAR_H / 2, w / 2));
    }
}
