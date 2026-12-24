(function () {
    // Smooth, seamless noise. Sample it at two scales instead of hashing eight
    // lattice points for every cell on every frame.
    function createNoiseTile() {
        const points = Float32Array.from({ length: 16 * 16 }, () => Math.random());
        const tile = new Float32Array(256 * 256);
        for (let y = 0; y < 256; y++) {
            const row = (y >> 4) * 16;
            const nextRow = (row + 16) & 255;
            const v = (y % 16) / 16;
            for (let x = 0; x < 256; x++) {
                const col = x >> 4;
                const nextCol = (col + 1) & 15;
                const u = (x % 16) / 16;
                const top = points[row + col] * (1 - u) + points[row + nextCol] * u;
                const bottom = points[nextRow + col] * (1 - u) + points[nextRow + nextCol] * u;
                tile[y * 256 + x] = top * (1 - v) + bottom * v;
            }
        }
        return tile;
    }

    function createPixelIcon(href, size) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('width', size);
        svg.setAttribute('height', size);
        const use = document.createElementNS(svg.namespaceURI, 'use');
        use.setAttribute('href', href);
        svg.appendChild(use);
        return svg;
    }

    class ChristmasEffectsManager {
        constructor() {
            this.isActive = false;
            this.lightAnimationFrame = null;
            this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
            this.updatePlayback = this.updatePlayback.bind(this);
            this.updateMouseLight = this.updateMouseLight.bind(this);
            this.handleResize = this.handleResize.bind(this);
            this.handleDocumentClick = this.handleDocumentClick.bind(this);
            this.queueLight = this.queueLight.bind(this);
            this.animateGridLight = this.animateGridLight.bind(this);
        }

        start() {
            if (this.isActive) return;
            this.isActive = true;
            this.clickCount = 0;
            this.nextFireworkClick = this.getNextFireworkClick();
            this.applyDecorations();

            this.gridCanvas = document.createElement('canvas');
            this.gridCanvas.className = 'bg-grid-canvas';
            this.gridCanvas.setAttribute('aria-hidden', 'true');
            this.gridCtx = this.gridCanvas.getContext('2d');
            document.body.appendChild(this.gridCanvas);
            this.noise ??= createNoiseTile();
            this.handleResize();

            document.addEventListener('click', this.handleDocumentClick);
            document.addEventListener('pointermove', this.updateMouseLight);
            document.addEventListener('visibilitychange', this.updatePlayback);
            this.reducedMotion.addEventListener('change', this.updatePlayback);
            window.addEventListener('resize', this.handleResize);
            this.updatePlayback();
        }

        stop() {
            if (!this.isActive) return;
            this.isActive = false;
            this.updatePlayback();
            this.resetDecorations();
            document.removeEventListener('click', this.handleDocumentClick);
            document.removeEventListener('pointermove', this.updateMouseLight);
            document.removeEventListener('visibilitychange', this.updatePlayback);
            this.reducedMotion.removeEventListener('change', this.updatePlayback);
            window.removeEventListener('resize', this.handleResize);
            this.gridCanvas.remove();
            this.gridCanvas = this.gridCtx = this.image = this.falloff = null;
            this.mouseX = this.mouseY = null;
        }

        updatePlayback() {
            clearInterval(this.snowInterval);
            clearInterval(this.lightInterval);
            cancelAnimationFrame(this.lightAnimationFrame);
            this.lightAnimationFrame = null;
            if (!this.isActive || document.hidden || this.reducedMotion.matches) {
                clickParticles.clear();
                document.querySelectorAll('.christmas-snowflake, .christmas-message').forEach(el => el.remove());
            }
            if (!this.isActive || document.hidden) return;

            this.queueLight();
            if (this.reducedMotion.matches) return;
            this.snowInterval = setInterval(() => this.createFallingSnowflake(), 2000 + Math.random() * 2000);
            // Slow ambient flicker. Pointer input can still schedule the very next frame.
            this.lightInterval = setInterval(this.queueLight, 100);
        }

        applyDecorations() {
            const bgIcons = ['#px-snowflake', '#px-bell', '#px-gift', '#px-tree'];
            const catBgs = document.querySelectorAll('.cat-bg use');
            catBgs.forEach((use, index) => {
                use.setAttribute('href', bgIcons[index % bgIcons.length]);
            });
        }

        resetDecorations() {
            const catBgs = document.querySelectorAll('.cat-bg use');
            catBgs.forEach((use) => {
                use.setAttribute('href', '#px-cat');
            });
        }

        updateMouseLight(event) {
            if (this.reducedMotion.matches || (event.clientX === this.mouseX && event.clientY === this.mouseY)) return;
            this.mouseX = event.clientX;
            this.mouseY = event.clientY;
            this.gradientDirty = true;
            this.queueLight();
        }

        handleResize() {
            if (!this.gridCtx) return;
            const width = Math.max(1, Math.ceil(window.innerWidth / 8));
            const height = Math.max(1, Math.ceil(window.innerHeight / 8));
            if (this.image?.width !== width || this.image?.height !== height) {
                this.gridCanvas.width = width;
                this.gridCanvas.height = height;
                this.image = this.gridCtx.createImageData(width, height);
                this.falloff = new Float32Array(width * height);
            }
            this.gradientDirty = true;
            this.queueLight();
        }

        queueLight() {
            if (this.gridCtx && !document.hidden) {
                this.lightAnimationFrame ??= requestAnimationFrame(this.animateGridLight);
            }
        }

        // Color and distance only depend on the cursor, not the flicker.
        updateGradient() {
            const { data, width, height } = this.image;
            const mx = Math.min(this.mouseX ?? innerWidth / 2, innerWidth) * width / innerWidth;
            const my = Math.min(this.mouseY ?? innerHeight / 2, innerHeight) * height / innerHeight;
            let i = 0;
            for (let y = 0; y < height; y++) {
                const dy = Math.abs(y + 0.5 - my);
                for (let x = 0; x < width; x++, i++) {
                    const dx = Math.abs(x + 0.5 - mx);
                    const distance = Math.cbrt(dx * dx * dx + dy * dy * dy);
                    const t = Math.max(0, Math.min(1, (distance - 16) / 12));
                    data[i * 4] = 244 - 14 * t;
                    data[i * 4 + 1] = 162 - 105 * t;
                    data[i * 4 + 2] = 97 - 27 * t;
                    this.falloff[i] = 20 / (1 + distance / 15);
                }
            }
            this.gradientDirty = false;
        }

        animateGridLight(timestamp) {
            this.lightAnimationFrame = null;
            if (this.gradientDirty) this.updateGradient();

            const { data, width, height } = this.image;
            const { noise, falloff } = this;
            const shiftX = Math.floor(timestamp * 0.008);
            const shiftY = Math.floor(timestamp * 0.005);
            let i = 0;
            for (let y = 0; y < height; y++) {
                const rowA = ((y * 2 + shiftY) & 255) * 256;
                const rowB = ((y + shiftX + 128) & 255) * 256;
                for (let x = 0; x < width; x++, i++) {
                    const a = noise[rowA + ((x * 2 + shiftX) & 255)];
                    const b = noise[rowB + ((x + shiftX + shiftY) & 255)];
                    const level = Math.floor(falloff[i] * (0.8 + (a + b) * 0.1));
                    data[i * 4 + 3] = level * (255 / 20);
                }
            }
            this.gridCtx.putImageData(this.image, 0, 0);
        }

        createFallingSnowflake() {
            const snowflake = createPixelIcon('#px-snowflake', 24);
            snowflake.classList.add('christmas-snowflake');
            snowflake.style.left = Math.random() * (window.innerWidth - 24) + 'px';

            const duration = 8 + Math.random() * 7;
            snowflake.style.animationDuration = duration + 's';

            document.body.appendChild(snowflake);

            snowflake.addEventListener('animationend', () => snowflake.remove(), { once: true });
        }

        getNextFireworkClick() {
            return Math.floor(Math.random() * 5) + 3;
        }

        handleDocumentClick(event) {
            if (this.reducedMotion.matches || event.target.closest('a, button')) return;

            // A tap may produce a click without a preceding pointer move.
            this.updateMouseLight(event);
            this.clickCount += 1;
            if (this.clickCount % 10 === 0) this.showChristmasMessage();

            const firework = this.clickCount === this.nextFireworkClick;
            if (firework) this.nextFireworkClick += this.getNextFireworkClick();
            clickParticles.emit(event.clientX, event.clientY, firework ? 'firework' : 'sparkle');
        }

        showChristmasMessage() {
            const messages = [
                'Merry Christmas!',
                'Let it snow!',
                'Ho Ho Ho!',
                'Season\'s Greetings!',
                'Joy to the world!',
                'Jingle all the way!',
                'Magic is in the air!',
                'Peace on Earth!',
                'Happy Holidays!',
                'Believe in the magic!'
            ];

            const message = messages[Math.floor(Math.random() * messages.length)];
            const messageEl = document.createElement('div');
            messageEl.className = 'christmas-message';
            messageEl.setAttribute('role', 'status');
            const sparkle = createPixelIcon('#px-sparkle', 16);
            messageEl.append(sparkle, message, sparkle.cloneNode(true));
            document.querySelector('.christmas-message')?.remove();
            document.body.appendChild(messageEl);

            messageEl.addEventListener('animationend', () => messageEl.remove(), { once: true });
        }
    }

    window.createChristmasEffectsManager = function () {
        return new ChristmasEffectsManager();
    };
})();
