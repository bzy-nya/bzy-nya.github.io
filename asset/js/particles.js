// One low-resolution pixel layer for overlapping clicks, fireworks and theme changes.
const clickParticles = (() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const bursts = [];
    const colors = ['#fff6dc', '#ffcc66', '#ff655b', '#81e5c4'];
    const themeColors = ['#fffcdf', '#b8e6d3', '#ffce80', '#ff88a4'];
    const pixelSize = 4;
    let canvas, context;
    let frame = null;

    // Draw on whole cells. A star loses its outer pixels as it burns out.
    function drawStar(x, y, radius, color) {
        context.fillStyle = color;
        if (radius > 1) context.fillRect(x - 1, y - 1, 3, 3);
        context.fillRect(x - radius, y, 2 * radius + 1, 1);
        context.fillRect(x, y - radius, 1, 2 * radius + 1);
        context.fillStyle = '#fff6dc';
        context.fillRect(x, y, 1, 1);
    }

    function resize() {
        canvas.width = Math.ceil(window.innerWidth / pixelSize);
        canvas.height = Math.ceil(window.innerHeight / pixelSize);
        context.imageSmoothingEnabled = false;
    }

    function clear() {
        if (!canvas) return;
        cancelAnimationFrame(frame);
        frame = null;
        bursts.length = 0;
        canvas.remove();
        canvas = context = null;
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', clear);
        reducedMotion.removeEventListener('change', clear);
    }

    function emit(x, y, kind = 'sparkle') {
        if (document.hidden || reducedMotion.matches) return;
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.className = 'click-particles';
            canvas.setAttribute('aria-hidden', 'true');
            context = canvas.getContext('2d');
            if (!context) {
                canvas = null;
                return;
            }
            resize();
            document.body.appendChild(canvas);
            window.addEventListener('resize', resize);
            document.addEventListener('visibilitychange', clear);
            reducedMotion.addEventListener('change', clear);
        }

        const firework = kind === 'firework';
        const palette = kind === 'theme' ? themeColors : colors;
        const count = firework ? 30 : 12;
        const reach = (firework ? 170 : 76) / pixelSize;
        const lift = (firework ? 34 : 10) / pixelSize;
        const phase = Math.random() * Math.PI * 2;
        const sparks = [];
        for (let i = 0; i < count; i++) {
            // Alternating long and short rays keep the center lively as the stars spread.
            const angle = phase + (i + Math.random() * 0.45) * Math.PI * 2 / count;
            const radius = reach * (i % 2 ? 0.58 : 1) * (0.75 + Math.random() * 0.5);
            const color = palette[Math.floor(Math.random() * palette.length)];
            sparks.push({
                dx: radius * Math.cos(angle),
                dy: radius * Math.sin(angle) - lift,
                life: (firework ? 1300 : 680) * (0.7 + Math.random() * 0.3),
                color,
                star: i % 3 === 0
            });
        }
        if (bursts.length === 6) bursts.shift();
        bursts.push({
            x: Math.floor(x / pixelSize),
            y: Math.floor(y / pixelSize),
            start: performance.now(),
            gravity: (firework ? 144 : 28) / pixelSize,
            trail: firework ? 3 : 1,
            sparks
        });
        frame ??= requestAnimationFrame(draw);
    }

    function draw(now) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = bursts.length - 1; i >= 0; i--) {
            const { x, y, start, gravity, trail, sparks } = bursts[i];
            const age = Math.max(0, now - start);
            if (age < 160) {
                context.globalAlpha = 1 - age / 160;
                drawStar(x, y, age < 90 ? 3 : 2, colors[1]);
            }

            let alive = false;
            for (const spark of sparks) {
                const t = age / spark.life;
                if (t >= 1) continue;
                alive = true;
                const spread = 1 - (1 - t) ** 3;
                const fall = gravity * t * t;
                const px = Math.round(x + spark.dx * spread);
                const py = Math.round(y + spark.dy * spread + fall);
                const opacity = Math.ceil((1 - t * t) * 6) / 6;
                context.fillStyle = spark.color;

                // Dotted trails follow the same curved path as the leading spark.
                for (let j = 1; j <= trail; j++) {
                    const past = t - j * 0.06;
                    if (past < 0) break;
                    const distance = 1 - (1 - past) ** 3;
                    context.globalAlpha = opacity * 0.48 / j;
                    context.fillRect(Math.round(x + spark.dx * distance),
                        Math.round(y + spark.dy * distance + gravity * past * past), 1, 1);
                }
                context.globalAlpha = opacity;
                if (spark.star) {
                    drawStar(px, py, t < 0.14 || t > 0.6 ? 1 : 2, spark.color);
                } else {
                    const size = t < 0.58 ? 2 : 1;
                    context.fillRect(px, py, size, size);
                }
            }
            if (!alive) bursts.splice(i, 1);
        }
        if (bursts.length) {
            frame = requestAnimationFrame(draw);
        } else {
            clear();
        }
    }

    return { emit, clear };
})();
