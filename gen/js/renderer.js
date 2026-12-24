import { TileIcons } from './svgIcons.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const TERRAIN = { empty: '#ddd', mountain: '#acacac', city: '#555' };
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 6;

export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.zoomFactor = 1;
        this.icons = {};
        this.loadIcons();
        this.setupInteractions();
        this.createZoomControls();

        this.resizeObserver = new ResizeObserver(() => this.scheduleDraw());
        this.resizeObserver.observe(canvas);
        this.observeResolution();
    }

    observeResolution() {
        // Moving the window to another display can change DPR without changing CSS size.
        matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
            this.observeResolution();
            this.scheduleDraw();
        }, { once: true });
    }

    loadIcons() {
        for (const [type, source] of Object.entries(TileIcons)) {
            const image = new Image();
            image.onload = () => {
                this.icons[type] = image;
                this.viewKey = null;
                this.scheduleDraw();
            };
            image.src = source;
        }
    }

    createZoomControls() {
        const controls = document.createElement('div');
        controls.className = 'zoom-controls';
        for (const [symbol, label, action] of [
            ['+', '放大', () => this.zoom(1.25)],
            ['−', '缩小', () => this.zoom(0.8)],
            ['⟲', '适应画布', () => this.resetZoom()]
        ]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'zoom-button';
            button.textContent = symbol;
            button.title = label;
            button.setAttribute('aria-label', label);
            button.addEventListener('click', action);
            controls.append(button);
        }
        this.canvas.parentElement.append(controls);
    }

    setupInteractions() {
        const { canvas } = this;
        const pointers = new Map();
        canvas.style.touchAction = 'none';
        canvas.style.cursor = 'grab';
        canvas.addEventListener('pointerdown', event => {
            if (!this.game || event.button !== 0 || pointers.size >= 2) return;
            canvas.setPointerCapture(event.pointerId);
            pointers.set(event.pointerId, event);
            canvas.style.cursor = 'grabbing';
        });
        const release = event => {
            pointers.delete(event.pointerId);
            if (!pointers.size) canvas.style.cursor = 'grab';
        };
        canvas.addEventListener('pointerup', release);
        canvas.addEventListener('pointercancel', release);
        canvas.addEventListener('lostpointercapture', release);
        canvas.addEventListener('pointermove', event => {
            const previous = pointers.get(event.pointerId);
            if (!previous || !this.game) return;

            pointers.set(event.pointerId, event);
            let dx = event.clientX - previous.clientX;
            let dy = event.clientY - previous.clientY;
            if (pointers.size === 2) {
                const [a, b] = pointers.values();
                const other = event === a ? b : a;
                const distance = p => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
                const bounds = canvas.getBoundingClientRect();
                // Zoom around the old midpoint, then pan to the new midpoint.
                this.zoom(distance(event) / Math.max(1, distance(previous)),
                    (previous.clientX + other.clientX) / 2 - bounds.left,
                    (previous.clientY + other.clientY) / 2 - bounds.top);
                dx /= 2;
                dy /= 2;
            }
            this.centerX -= dx / this.cellSize;
            this.centerY -= dy / this.cellSize;
            this.scheduleDraw();
        });
        canvas.addEventListener('wheel', event => {
            if (!this.game || event.metaKey || event.ctrlKey) return;
            event.preventDefault();
            const delta = event.deltaY * (event.deltaMode === 0 ? 1 : 16);
            this.zoom(Math.exp(-clamp(delta, -150, 150) / 500), event.offsetX, event.offsetY);
        }, { passive: false });
    }

    zoom(factor, x = this.originX, y = this.originY) {
        if (!this.game || !this.cellSize) return;
        const next = clamp(this.zoomFactor * factor, MIN_ZOOM, MAX_ZOOM);
        const size = this.cellSize * next / this.zoomFactor;
        // Keep the cell beneath the cursor stationary.
        this.centerX += (x - this.originX) * (1 / this.cellSize - 1 / size);
        this.centerY += (y - this.originY) * (1 / this.cellSize - 1 / size);
        this.zoomFactor = next;
        this.cellSize = size;
        this.scheduleDraw();
    }

    resetZoom() {
        this.zoomFactor = 1;
        this.layoutKey = null;
        this.centerX = this.game ? this.game.width / 2 : 0;
        this.centerY = this.game ? this.game.height / 2 : 0;
        this.scheduleDraw();
    }

    scheduleDraw() {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = null;
            this.draw();
        });
    }

    render(game) {
        const resized = game?.width !== this.game?.width || game?.height !== this.game?.height;
        this.game = game;
        if (resized) this.resetZoom();
        this.draw();
    }

    fitBoard(width, height) {
        // Keep the original full-screen canvas. At the initial zoom, fit the
        // board beside the leaderboard or below it, whichever gives larger tiles.
        const info = document.getElementById('gameInfoPanel').getBoundingClientRect();
        const bar = document.querySelector('.game-controls').offsetHeight;
        const counter = document.querySelector('.turn-counter-panel').offsetHeight;
        const bottom = height - bar - 38;
        const top = info.bottom + counter + 18;
        const right = info.left - 10;
        const side = Math.min((right - 10) / this.game.width, (bottom - 10) / this.game.height);
        const zoom = document.querySelector('.zoom-controls').getBoundingClientRect();
        const belowRight = zoom.left - 6;
        const below = Math.min((belowRight - 8) / this.game.width, (bottom - top) / this.game.height);
        this.fit = Math.max(1, side, below);
        this.originX = Math.min(width / 2, (side >= below ? right : belowRight) - this.fit * this.game.width / 2);
        this.originY = (bottom + (side >= below ? 10 : top)) / 2;
    }

    draw() {
        const { game, canvas, ctx } = this;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;

        const ratio = window.devicePixelRatio || 1;
        const w = Math.round(width * ratio);
        const h = Math.round(height * ratio);
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        if (!game) {
            ctx.clearRect(0, 0, w, h);
            this.viewKey = null;
            return;
        }

        // Camera coordinates are in cells. Resizing preserves the focus and relative zoom.
        this.centerX = clamp(this.centerX, 0, game.width);
        this.centerY = clamp(this.centerY, 0, game.height);
        const layout = width + 'x' + height;
        if (this.layoutKey !== layout) {
            this.fitBoard(width, height);
            this.layoutKey = layout;
        }
        this.cellSize = this.fit * this.zoomFactor;
        const size = this.cellSize * ratio;
        const left = this.originX * ratio - this.centerX * size;
        const top = this.originY * ratio - this.centerY * size;
        const gap = Math.max(1, Math.round(Math.min(2 * ratio, size / 15)));
        const key = [w, h, game.width, game.height, size, left, top, gap].join(',');
        if (key !== this.viewKey) {
            this.viewKey = key;
            this.tiles = new Array(game.width * game.height);
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = '#222';
            const x = Math.round(left) - gap;
            const y = Math.round(top) - gap;
            ctx.fillRect(x, y, Math.round(left + game.width * size) - x, Math.round(top + game.height * size) - y);
            ctx.imageSmoothingQuality = 'high';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.font = `${Math.min(size * 0.68, Math.max(10 * ratio, size / 2.2))}px Arial`;
        }

        // Round shared tile edges in device pixels. Empty gutters form the grid.
        const firstX = Math.max(0, Math.floor(-left / size));
        const firstY = Math.max(0, Math.floor(-top / size));
        const lastX = Math.min(game.width, Math.ceil((w - left) / size));
        const lastY = Math.min(game.height, Math.ceil((h - top) / size));
        for (let y = firstY; y < lastY; y++) {
            const py = Math.round(top + y * size);
            const tileH = Math.round(top + (y + 1) * size) - py - gap;
            for (let x = firstX; x < lastX; x++) {
                const { owner, type, units } = game.grid[y][x];
                const color = game.players[owner]?.color ?? TERRAIN[type] ?? TERRAIN.empty;
                const index = y * game.width + x;
                const previous = this.tiles[index];
                if (previous?.color === color && previous.type === type && previous.units === units) continue;
                this.tiles[index] = { color, type, units };
                const px = Math.round(left + x * size);
                const tileW = Math.round(left + (x + 1) * size) - px - gap;
                this.drawCell(color, type, units, px, py, tileW, tileH);
            }
        }
    }

    drawCell(color, type, units, x, y, w, h) {
        const { ctx } = this;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        const icon = this.icons[type];
        if (icon) ctx.drawImage(icon, x, y, w, h);
        if (units > 0) {
            const cx = x + w / 2;
            const cy = y + h * 0.53;
            ctx.lineWidth = Math.max(1, h * 0.075);
            ctx.strokeStyle = 'rgba(0, 0, 0, .66)';
            ctx.strokeText(units, cx, cy, w * 0.9);
            ctx.fillStyle = '#fff';
            ctx.fillText(units, cx, cy, w * 0.9);
        }
    }
}
