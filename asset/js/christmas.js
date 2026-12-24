(function () {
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
            this.mouseX = window.innerWidth / 2;
            this.mouseY = window.innerHeight / 2;
            this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
            this.updatePlayback = this.updatePlayback.bind(this);
            this.updateMouseLight = this.updateMouseLight.bind(this);
            this.handleResize = this.handleResize.bind(this);
            this.handleDocumentClick = this.handleDocumentClick.bind(this);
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
            this.handleResize();

            document.addEventListener('click', this.handleDocumentClick);
            document.addEventListener('mousemove', this.updateMouseLight);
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
            document.removeEventListener('mousemove', this.updateMouseLight);
            document.removeEventListener('visibilitychange', this.updatePlayback);
            this.reducedMotion.removeEventListener('change', this.updatePlayback);
            window.removeEventListener('resize', this.handleResize);
            this.gridCanvas.remove();
            this.gridCanvas = this.gridCtx = this.image = null;
        }

        updatePlayback() {
            clearInterval(this.snowInterval);
            cancelAnimationFrame(this.lightAnimationFrame);
            this.lightAnimationFrame = null;
            if (!this.isActive || document.hidden || this.reducedMotion.matches) {
                clickParticles.clear();
                document.querySelectorAll('.christmas-snowflake, .christmas-message').forEach(el => el.remove());
            }
            if (!this.isActive || document.hidden) return;

            this.animateGridLight();
            if (this.reducedMotion.matches) return;
            this.snowInterval = setInterval(() => this.createFallingSnowflake(), 2000 + Math.random() * 2000);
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
            if (this.reducedMotion.matches) return;
            this.mouseX = event.clientX;
            this.mouseY = event.clientY;
        }

        handleResize() {
            if (!this.gridCtx) return;
            const pixelSize = 8;
            const width = Math.max(1, Math.ceil(window.innerWidth / pixelSize));
            const height = Math.max(1, Math.ceil(window.innerHeight / pixelSize));
            this.gridCanvas.style.width = window.innerWidth + 'px';
            this.gridCanvas.style.height = window.innerHeight + 'px';
            if (this.image?.width !== width || this.image?.height !== height) {
                this.gridCanvas.width = width;
                this.gridCanvas.height = height;
                this.image = this.gridCtx.createImageData(width, height);
            }
            if (!document.hidden && this.reducedMotion.matches) {
                this.lightAnimationFrame ??= requestAnimationFrame(this.animateGridLight);
            }
        }

        animateGridLight() {
            this.lightAnimationFrame = null;
            if (!this.isActive || document.hidden || !this.image) return;

            const time = Date.now() / 1000;
            const { data, width, height } = this.image;
            const pixelSize = window.innerWidth / width;
            const mouseGridX = this.mouseX / pixelSize;
            const mouseGridY = this.mouseY / pixelSize;

            let i = 0;
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++, i += 4) {
                    const dx = x - mouseGridX;
                    const dy = y - mouseGridY;
                    const distance = Math.pow(Math.abs(dx * dx * dx) + Math.abs(dy * dy * dy), 1 / 3);
                    const distanceFactor = 1 / (1 + distance / 15);

                    const noiseA = this.perlinNoise(x * 0.1 + time * 0.5, y * 0.1 + time * 0.3, 12345);
                    const noiseB = this.perlinNoise(x * 0.05 + time * 0.8, y * 0.05 + time * 0.6, 54321);

                    let brightness = distanceFactor * (0.8 + noiseA * 0.1 + noiseB * 0.1);
                    brightness = Math.max(0, Math.min(1, brightness));
                    brightness = Math.floor(brightness * 20) / 20;

                    if (brightness <= 0.01) {
                        data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
                        continue;
                    }

                    const normalizedDist = distance / 40;
                    let r;
                    let g;
                    let b;

                    if (normalizedDist < 0.4) {
                        r = 244;
                        g = 162;
                        b = 97;
                    } else if (normalizedDist < 0.7) {
                        const t = (normalizedDist - 0.4) / 0.3;
                        r = Math.floor(244 + (230 - 244) * t);
                        g = Math.floor(162 + (57 - 162) * t);
                        b = Math.floor(97 + (70 - 97) * t);
                    } else {
                        r = 230;
                        g = 57;
                        b = 70;
                    }

                    data[i] = r;
                    data[i + 1] = g;
                    data[i + 2] = b;
                    data[i + 3] = Math.round(brightness * 255);
                }
            }

            this.gridCtx.putImageData(this.image, 0, 0);
            if (!this.reducedMotion.matches) {
                this.lightAnimationFrame = requestAnimationFrame(this.animateGridLight);
            }
        }

        perlinNoise(x, y, seed) {
            const xFloor = Math.floor(x) & 255;
            const yFloor = Math.floor(y) & 255;
            const xf = x - Math.floor(x);
            const yf = y - Math.floor(y);

            const hash = (gridX, gridY) => {
                let h = seed + gridX * 374761393 + gridY * 668265263;
                h = (h ^ (h >> 13)) * 1274126177;
                return (h ^ (h >> 16)) & 255;
            };

            const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
            const lerp = (a, b, t) => a + t * (b - a);

            const u = fade(xf);
            const v = fade(yf);

            const a = hash(xFloor, yFloor);
            const b = hash(xFloor + 1, yFloor);
            const c = hash(xFloor, yFloor + 1);
            const d = hash(xFloor + 1, yFloor + 1);

            return lerp(lerp(a, b, u), lerp(c, d, u), v) / 255;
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
