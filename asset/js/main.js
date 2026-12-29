// 组件路由器实例
let Router = null;
let catAnimationController = null;
let surfaceEffectSequence = 0;
let hiddenTextMosaicSequence = 0;

// 初始化组件路由系统
function initRouter() {
    if (typeof ComponentRouter !== 'function') {
        return;
    }

    Router = new ComponentRouter();
    
    // 配置所有路由 - 纯组件思维，统一管理所有页面元素
    Router
        // 首页：顶部导航 + 侧边栏 + 个人卡片 + 主内容 + 首页内容 + 底部
        .register('/', {
            components: ['topbar', 'sidebar', 'profile-card', 'links-card', 'main-content', 'home', 'footer'],
            afterEnter: async () => {
                setHeaderNavigation('home');
                document.title = 'Cirno Nya';
            }
        })
        
        // 博客首页：顶部导航 + 侧边栏 + 个人卡片 + 主内容 + 博客内容 + 博客导航 + 底部
        .register('/blog', {
            components: ['topbar', 'sidebar', 'profile-card', 'main-content', 'blog', 'blog-navigation', 'footer'],
            refreshComponents: ['blog'],
            onLoading({ readyToRender }) {
                setHeaderNavigation('blog');
                document.title = 'Blog · Cirno Nya';
                const system = ensureBlogSystemInstance();
                if (system && system.posts.length === 0) {
                    system.scheduleLoading('Fetching blog posts...', 100, readyToRender);
                }
            },
            async handler({ readyToRender }) {
                const system = ensureBlogSystemInstance();
                await system.showHome({ readyToRender });
            },
            async afterEnter() {
                setHeaderNavigation('blog');
                document.title = 'Blog · Cirno Nya';
            }
        })
        
        // 博客文章：顶部导航 + 侧边栏 + 个人卡片 + 主内容 + 博客内容 + 文章目录 + 底部
        .register('/post/:id', {
            components: ['topbar', 'sidebar', 'profile-card', 'main-content', 'blog', 'article-toc-card', 'footer'],
            refreshComponents: ['blog'],
            onLoading({ readyToRender }) {
                setHeaderNavigation('blog');
                const system = ensureBlogSystemInstance();
                system.scheduleLoading('Loading post...', 100, readyToRender);
            },
            async beforeLeave({ to }) {
                if (to.config.pattern !== '/post/:id') {
                    window.blogSystem?.cleanupArticleUI();
                }
            },
            async handler({ params, readyToRender }) {
                const system = ensureBlogSystemInstance();
                return system.showPost(params.id, { readyToRender });
            },
            async afterEnter() {
                setHeaderNavigation('blog');
            }
        })
        
        // Fun页面：顶部导航 + 侧边栏 + 个人卡片 + 主内容 + Fun内容 + 底部
        .register('/fun', {
            components: ['topbar', 'sidebar', 'profile-card', 'main-content', 'fun', 'footer'],
            afterEnter: async () => {
                setHeaderNavigation('fun');
                document.title = 'Fun · Cirno Nya';
            }
        })

        // 未知 hash 使用站点独立的 404 页面。
        .setFallback({
            redirect: '404.html'
        });
    
    window.Router = Router; // 全局暴露路由器实例
}

// Initialize navigation system
function initNavigation() {
    const navBtns = document.querySelectorAll('.nav-btn');

    // Add click listeners
    navBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const pageId = btn.getAttribute('data-page');
            
            e.preventDefault();
            
            // 使用组件路由器导航
            if (pageId === 'home') {
                Router.navigate('');
            } else if (pageId === 'blog') {
                Router.navigate('blog');
            } else if (pageId === 'fun') {
                Router.navigate('fun');
            }
        });
    });
}

// Background cats mouse follow effect
function initCatAnimation() {
    catAnimationController?.stop();

    const cats = Array.from(document.querySelectorAll('.cat-bg'));
    if (cats.length === 0) {
        catAnimationController = null;
        return null;
    }

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let animationFrameId = null;

    const updatePosition = () => {
        animationFrameId = null;
        const dx = mx - window.innerWidth / 2;
        const dy = my - window.innerHeight / 2;
        cats.forEach((el, i) => {
            const strength = 0.008 + i * 0.002;
            el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
        });
    };

    const scheduleUpdate = () => {
        animationFrameId ??= requestAnimationFrame(updatePosition);
    };
    const handleMouseMove = (e) => {
        mx = e.clientX;
        my = e.clientY;
        scheduleUpdate();
    };

    document.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('resize', scheduleUpdate);

    catAnimationController = {
        stop() {
            document.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('resize', scheduleUpdate);
            if (animationFrameId !== null) {
                cancelAnimationFrame(animationFrameId);
                animationFrameId = null;
            }
        }
    };

    return catAnimationController;
}

// Avatar click interaction
function initAvatarInteraction() {
    const avatar = document.getElementById('avatar-face');
    let isClicked = false;
    
    avatar?.addEventListener('click', () => {
        isClicked = !isClicked;
        avatar.style.transform = isClicked ? 'scale(1.1) rotate(5deg)' : 'scale(1) rotate(0deg)';
        setTimeout(() => {
            avatar.style.transform = 'scale(1) rotate(0deg)';
        }, 200);
    });
}

function pixelEffectHash(seed, step) {
    const value = Math.sin(seed * 91.317 + step * 47.853) * 43758.5453;
    return value - Math.floor(value);
}

function pixelEffectSmoothNoise(time, seed) {
    const step = Math.floor(time);
    const fraction = time - step;
    const eased = fraction * fraction * (3 - 2 * fraction);
    const start = pixelEffectHash(seed, step);
    const end = pixelEffectHash(seed, step + 1);
    return start + (end - start) * eased;
}

function renderHiddenTextMosaic(canvas, context, element, timestamp, effectIndex) {
    // Pixel-glass corner lights render 2x2 logical cells on a 4x canvas scale.
    // Use the same 8px apparent cell size here.
    const pixelSize = 8;
    const elementRect = element.getBoundingClientRect();
    const contentRange = document.createRange();
    contentRange.selectNodeContents(element);
    contentRange.setEndBefore(canvas);
    const contentRect = contentRange.getBoundingClientRect();
    const displayWidth = Math.max(1, contentRect.width);
    const displayHeight = Math.max(1, contentRect.height);
    const targetWidth = Math.max(1, Math.ceil(displayWidth / pixelSize));
    const targetHeight = Math.max(1, Math.ceil(displayHeight / pixelSize));

    canvas.style.left = `${contentRect.left - elementRect.left}px`;
    canvas.style.top = `${contentRect.top - elementRect.top}px`;
    canvas.style.width = `${displayWidth}px`;
    canvas.style.height = `${displayHeight}px`;

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        context.imageSmoothingEnabled = false;
    } else {
        context.clearRect(0, 0, targetWidth, targetHeight);
    }

    const readChannels = (propertyName, fallback) => {
        const channels = getComputedStyle(element)
            .getPropertyValue(propertyName)
            .match(/\d+(?:\.\d+)?/g)
            ?.slice(0, 3)
            .map(Number);
        return channels?.length === 3 && channels.every(Number.isFinite)
            ? channels
            : fallback;
    };
    const sunlightChannels = readChannels('--sunlight-rgb', [255, 254, 242]);
    const [red, green, blue] = sunlightChannels;
    const time = timestamp / 1000 + effectIndex * 0.37;

    for (let x = 0; x < targetWidth; x += 1) {
        for (let y = 0; y < targetHeight; y += 1) {
            const seed = x * 97 + y * 193 + effectIndex * 389;
            const slowNoise = pixelEffectSmoothNoise(time * 0.82, seed + 17);
            const mediumNoise = pixelEffectSmoothNoise(time * 1.47, seed + 41);
            const fastNoise = pixelEffectSmoothNoise(time * 2.31, seed + 83);
            const brightness = Math.max(
                0.04,
                Math.min(0.58, 0.06 + slowNoise * 0.34 + mediumNoise * 0.24 - fastNoise * 0.12)
            );
            const quantizedBrightness = Math.round(brightness * 20) / 20;

            context.fillStyle = `rgba(${red}, ${green}, ${blue}, ${quantizedBrightness})`;
            context.fillRect(x, y, 1, 1);
        }
    }
}

function initHiddenTextMosaics(root = document) {
    const selector = '.blog-post-content .hidden-text';
    const elements = [
        ...(root?.matches?.(selector) ? [root] : []),
        ...(root?.querySelectorAll?.(selector) ?? [])
    ];
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    elements.forEach((element) => {
        if (element.querySelector(':scope > .hidden-text-mosaic')) {
            return;
        }

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) {
            return;
        }

        const effectIndex = hiddenTextMosaicSequence++;
        canvas.className = 'hidden-text-mosaic';
        canvas.width = 1;
        canvas.height = 1;
        canvas.dataset.pixelSize = '8';
        canvas.setAttribute('aria-hidden', 'true');
        element.appendChild(canvas);

        let animationFrameId = null;
        let lastUpdate = 0;
        const render = (timestamp) => {
            renderHiddenTextMosaic(canvas, context, element, timestamp, effectIndex);
        };
        const animate = (timestamp) => {
            if (!element.isConnected) {
                animationFrameId = null;
                return;
            }
            if (timestamp - lastUpdate >= 50) {
                render(timestamp);
                lastUpdate = timestamp;
            }
            animationFrameId = requestAnimationFrame(animate);
        };

        if (reduceMotion) {
            render(0);
        } else {
            animationFrameId = requestAnimationFrame(animate);
        }
    });
}

const cornerLightSize = 28;
const cornerLightCells = buildCornerLightCells(cornerLightSize);

// Every card uses the same glow shape. Only the flicker varies over time.
function buildCornerLightCells(size) {
    const cells = [];
    for (let x = 0; x < size; x += 2) {
        for (let y = 0; y < size; y += 2) {
            const u = 1 - x / (size - 1);
            const v = 1 - y / (size - 1);
            const curve = u ** 0.55 + v ** 0.55;
            const intensity = 8 * Math.exp(-2 - 20 * (curve - 0.5) ** 2
                - 4 * (u - 0.35) ** 2 - 4 * (v - 0.35) ** 2);
            if (intensity > 0.04) {
                cells.push({ x, y, intensity, seed: x * 97 + y * 193 });
            }
        }
    }
    return cells;
}

function renderPixelCornerLight(context, timestamp, itemIndex, color) {
    const time = timestamp / 1000 + itemIndex * 0.37;
    context.clearRect(0, 0, cornerLightSize, cornerLightSize);
    context.fillStyle = color;
    for (const cell of cornerLightCells) {
        const seed = cell.seed + itemIndex * 389;
        const slowNoise = pixelEffectSmoothNoise(time * 0.72, seed + 41);
        const fastNoise = pixelEffectSmoothNoise(time * 1.46, seed + 83);
        const brightness = cell.intensity + slowNoise * 0.1 - fastNoise * 0.5;
        if (brightness >= 0.05) {
            context.globalAlpha = Math.floor(Math.min(1, brightness) * 20) / 20;
            context.fillRect(cell.x, cell.y, 2, 2);
        }
    }
}

const shadowInsetCells = 2;
const shadowSpreadCells = 3;
const shadowFalloff = Array.from({ length: shadowSpreadCells }, (_, distance) =>
    (1 - distance / shadowSpreadCells) ** 1.35);

function resizePixelBorderShadow(canvas, rect) {
    const pixelSize = 4;
    const padding = shadowInsetCells + shadowSpreadCells;
    const width = Math.max(1, Math.round(rect.width / pixelSize)) + padding;
    const height = Math.max(1, Math.round(rect.height / pixelSize)) + padding;
    // Keep the display size in CSS so inactive layers still follow the card.
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
}

function renderPixelBorderShadow(context, timestamp, effectIndex, color) {
    const { width, height } = context.canvas;
    const time = timestamp / 1000 + effectIndex * 0.43;
    const cardRight = width - shadowSpreadCells;
    const cardBottom = height - shadowSpreadCells;
    const firstCell = shadowInsetCells + 2;
    const firstBottomRow = Math.ceil(cardBottom / 2) * 2;
    context.clearRect(0, 0, width, height);
    context.fillStyle = color;

    // Skip the card interior. Only the rightmost columns need the full height.
    for (let x = firstCell; x < width; x += 2) {
        const inRightBand = x >= cardRight;
        for (let y = inRightBand ? firstCell : firstBottomRow; y < height; y += 2) {
            const inBottomBand = y >= cardBottom;
            const distance = Math.min(
                inRightBand ? x - cardRight : shadowSpreadCells,
                inBottomBand ? y - cardBottom : shadowSpreadCells
            );
            const seed = x * 131 + y * 197 + effectIndex * 433;
            const slowNoise = pixelEffectSmoothNoise(time * 0.58, seed + 211);
            const fastNoise = pixelEffectSmoothNoise(time * 1.24, seed + 367);
            const cornerBoost = inRightBand && inBottomBand ? 1.12 : 1;
            const brightness = Math.min(
                0.5,
                (0.4 + slowNoise * 0.17 - fastNoise * 0.5) * shadowFalloff[distance] * cornerBoost
            );
            if (brightness >= 0.08) {
                context.globalAlpha = Math.round(brightness / 0.02) * 0.02 / 5.5;
                context.fillRect(x, y, 2, 2);
            }
        }
    }
}

function initPixelLightEffects(item, kind, effectIndex) {
    const isFun = kind === 'fun';
    const lightCanvas = document.createElement('canvas');
    const shadowCanvas = document.createElement('canvas');
    const lightContext = lightCanvas.getContext('2d');
    const shadowContext = shadowCanvas.getContext('2d');
    if (!lightContext || !shadowContext) {
        return;
    }

    lightCanvas.className = `${kind}-light-canvas`;
    lightCanvas.width = lightCanvas.height = cornerLightSize;
    lightCanvas.setAttribute('aria-hidden', 'true');
    shadowCanvas.className = `${kind}-shadow-canvas`;
    shadowCanvas.width = shadowCanvas.height = 1;
    shadowCanvas.setAttribute('aria-hidden', 'true');
    if (isFun) {
        item.closest('.fun-item-shell')?.insertBefore(shadowCanvas, item);
    } else {
        item.prepend(shadowCanvas);
    }
    item.appendChild(lightCanvas);

    let animationFrameId = null;
    let lastUpdate = -Infinity;
    let pointerInside = false;
    let resizeObserver;
    let sizeDirty = true;
    let theme, lightColor, shadowColor;

    const clearEffects = () => {
        if (animationFrameId !== null) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
        resizeObserver?.disconnect();
        lightContext.clearRect(0, 0, cornerLightSize, cornerLightSize);
        shadowContext.clearRect(0, 0, shadowCanvas.width, shadowCanvas.height);
    };

    const render = (timestamp) => {
        if (!lightColor || theme !== document.body.dataset.theme) {
            theme = document.body.dataset.theme;
            const style = getComputedStyle(item);
            const readColor = (name, fallback) => {
                const channels = style.getPropertyValue(name).match(/\d+(?:\.\d+)?/g)?.slice(0, 3);
                return channels?.length === 3 ? `rgb(${channels.join(',')})` : fallback;
            };
            lightColor = readColor('--sunlight-rgb', 'rgb(255,254,242)');
            shadowColor = isFun
                ? readColor('--fun-ink-shadow', 'rgb(100,100,100)')
                : readColor('--surface-shadow-rgb', 'rgb(184,230,211)');
        }
        if (sizeDirty || !resizeObserver) {
            const rect = item.getBoundingClientRect();
            if (!rect.width || !rect.height) {
                clearEffects();
                return;
            }
            resizePixelBorderShadow(shadowCanvas, rect);
            sizeDirty = false;
        }
        renderPixelCornerLight(lightContext, timestamp, effectIndex, lightColor);
        renderPixelBorderShadow(shadowContext, timestamp, effectIndex, shadowColor);
    };

    const animate = (timestamp) => {
        if (!item.isConnected) {
            clearEffects();
            return;
        }
        animationFrameId = requestAnimationFrame(animate);
        if (timestamp - lastUpdate >= 50) {
            render(timestamp);
            lastUpdate = timestamp;
        }
    };

    const startEffects = () => {
        if (animationFrameId !== null) {
            return;
        }
        sizeDirty = true;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            render(0);
            return;
        }
        if ('ResizeObserver' in window) {
            resizeObserver ??= new ResizeObserver(() => { sizeDirty = true; });
            resizeObserver.observe(item);
        }
        lastUpdate = -Infinity;
        animationFrameId = requestAnimationFrame(animate);
    };

    const stopIfInactive = () => {
        if (!pointerInside && (isFun || !item.matches(':focus-within'))) {
            clearEffects();
        }
    };
    item.addEventListener('pointerenter', () => {
        pointerInside = true;
        startEffects();
    });
    item.addEventListener('pointerleave', () => {
        pointerInside = false;
        stopIfInactive();
    });
    if (!isFun) {
        item.addEventListener('focusin', startEffects);
        item.addEventListener('focusout', () => requestAnimationFrame(stopIfInactive));
    }
}

function initFunLightEffects() {
    document.querySelectorAll('#fun .fun-item').forEach((item, index) => {
        initPixelLightEffects(item, 'fun', index);
    });
}

function initHomeSurfaceEffects(root = document) {
    const surfaceSelector = '.home-surface:not(.surface-publications):not(.surface-blog-list):not(.surface-blog-article)';
    const surfaces = [
        ...(root?.matches?.(surfaceSelector) ? [root] : []),
        ...(root?.querySelectorAll?.(surfaceSelector) ?? [])
    ];
    surfaces.forEach((surface) => {
        if (!surface.querySelector(':scope > .surface-light-canvas')) {
            initPixelLightEffects(surface, 'surface', surfaceEffectSequence++);
        }
    });
}

function initHomeRevealEffects() {
    const revealGroups = new Set();
    const configuredGroups = new WeakSet();
    let observer = null;

    const configureGroup = (root, items) => {
        if (!root || configuredGroups.has(root)) {
            return;
        }

        configuredGroups.add(root);
        root.classList.add('stagger-reveal');
        revealGroups.add(root);
        [...new Set(items.filter(Boolean))].forEach((item, index) => {
            const direction = index % 2 === 0 ? -1 : 1;
            const angle = direction * (0.8 + (index % 3) * 0.35);
            item.classList.add('surface-reveal-item');
            item.style.setProperty('--reveal-order', index);
            item.style.setProperty('--reveal-angle', `${angle}deg`);
        });
    };

    const getConnectedGroups = () => {
        revealGroups.forEach((group) => {
            if (!group.isConnected) {
                observer?.unobserve(group);
                revealGroups.delete(group);
            }
        });
        return [...revealGroups];
    };

    const registerBlogRevealGroups = (scope = document) => {
        const selector = [
            '.surface-blog-list',
            '.surface-blog-article',
            '.surface-blog-navigation',
            '.surface-blog-toc',
            '.surface-blog-state'
        ].join(', ');
        const groups = [
            ...(scope?.matches?.(selector) ? [scope] : []),
            ...(scope?.querySelectorAll?.(selector) ?? [])
        ];

        groups.forEach((group) => {
            if (group.matches('.surface-blog-list')) {
                configureGroup(group, [
                    group.querySelector(':scope > .section-title'),
                    group.querySelector(':scope > .pixel-divider'),
                    ...group.querySelectorAll(':scope > .blog-list > .blog-post-item')
                ]);
                return;
            }

            if (group.matches('.surface-blog-article')) {
                configureGroup(group, [
                    group.querySelector(':scope > .blog-nav'),
                    group.querySelector(':scope > .blog-post-header'),
                    group.querySelector(':scope > .pixel-divider'),
                    group.querySelector(':scope > .blog-post-content')
                ]);
                return;
            }

            if (group.matches('.surface-blog-navigation')) {
                configureGroup(group, [
                    group.querySelector(':scope > .blog-nav-title'),
                    group.querySelector(':scope > .blog-stats'),
                    group.querySelector(':scope > .blog-filter-section')
                ]);
                return;
            }

            if (group.matches('.surface-blog-toc')) {
                configureGroup(group, [
                    group.querySelector(':scope > .toc-title'),
                    group.querySelector(':scope > .toc-content')
                ]);
                return;
            }

            configureGroup(group, [
                group.querySelector(':scope > .loading-container'),
                group.querySelector(':scope > .error-container')
            ]);
        });
    };

    const profile = document.getElementById('profile-card');
    configureGroup(profile, [
        profile?.querySelector('.avatar'),
        profile?.querySelector('.profile-copy'),
        profile?.querySelector('.social-links')
    ]);

    const links = document.getElementById('links-card');
    configureGroup(links, [
        links?.querySelector('.sidebar-card-title'),
        links?.querySelector('.card-links')
    ]);

    const biography = document.querySelector('.surface-biography');
    configureGroup(biography, [
        biography?.querySelector('.section-title'),
        biography?.querySelector('.section-content > p'),
        biography?.querySelector('.pixel-divider'),
        ...(biography?.querySelectorAll('.bio-col') ?? [])
    ]);

    const publications = document.querySelector('.surface-publications');
    configureGroup(publications, [
        publications?.querySelector('.section-title'),
        publications?.querySelector('.pixel-divider'),
        ...(publications?.querySelectorAll('.surface-publication') ?? [])
    ]);

    const funGrid = document.querySelector('#fun .fun-grid');
    configureGroup(funGrid, [
        ...(funGrid?.querySelectorAll(':scope > .fun-item-shell') ?? [])
    ]);

    registerBlogRevealGroups();

    observer = 'IntersectionObserver' in window
        ? new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) {
                    return;
                }
                entry.target.classList.add('is-revealed');
                observer.unobserve(entry.target);
            });
        }, {
            threshold: 0.01,
            rootMargin: '0px 0px -6% 0px'
        })
        : null;

    const replayGroup = (group) => {
        observer?.unobserve(group);
        group.classList.remove('is-revealed');
        void group.offsetHeight;

        if (observer) {
            observer.observe(group);
        } else {
            group.classList.add('is-revealed');
        }
    };

    document.addEventListener('componentrouter:shown', (event) => {
        const component = event.detail?.element;
        if (!component) {
            return;
        }

        initHomeSurfaceEffects(component);
        initHiddenTextMosaics(component);
        registerBlogRevealGroups(component);
        getConnectedGroups()
            .filter((group) => (group.closest('.component') ?? group) === component)
            .forEach((group) => {
                group.classList.remove('is-internal-route-update');
                replayGroup(group);
            });
    });

    document.addEventListener('blog:visual-update', (event) => {
        const root = event.detail?.root;
        if (!root) {
            return;
        }

        initHomeSurfaceEffects(root);
        initHiddenTextMosaics(root);
        registerBlogRevealGroups(root);
        const owner = root.matches?.('.component') ? root : root.closest?.('.component');
        if (!owner?.classList.contains('active')) {
            return;
        }

        getConnectedGroups()
            .filter((group) => (group.closest('.component') ?? group) === owner)
            .forEach((group) => {
                group.classList.add('is-internal-route-update');
                replayGroup(group);
            });
    });

    getConnectedGroups().forEach((group) => {
        if (observer) {
            observer.observe(group);
        } else {
            group.classList.add('is-revealed');
        }
    });
}

function initTopbarCollapse() {
    const topbar = document.getElementById('topbar');
    if (!topbar) {
        return;
    }

    let ticking = false;

    const updateTopbarState = () => {
        ticking = false;
        const sticky = window.innerWidth > 720;
        const shouldCompact = sticky && window.scrollY > 144;
        const shouldCollapse = sticky && window.scrollY > 320;
        topbar.classList.toggle('is-scrolled', sticky && window.scrollY > 0 && !shouldCollapse);
        topbar.classList.toggle('is-compact', shouldCompact);
        topbar.classList.toggle('is-collapsed', shouldCollapse);
    };

    const onScrollOrResize = () => {
        if (ticking) {
            return;
        }
        ticking = true;
        requestAnimationFrame(updateTopbarState);
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize);
    updateTopbarState();
}

// Function to set navigation state
function setHeaderNavigation(activePageId) {
    const navBtns = document.querySelectorAll('.nav-btn');
    navBtns.forEach(btn => {
        btn.classList.remove('active');
    });
    
    const activeBtn = document.querySelector(`[data-page="${activePageId}"]`);
    if (activeBtn) {
        activeBtn.classList.add('active');
    }
}

// Theme switching functionality
function initThemeSwitcher() {
    const themeBtn = document.getElementById('theme-btn');
    if (!themeBtn) {
        return;
    }

    const themeIcon = themeBtn.querySelector('.theme-icon use');
    let themeIconTimer;
    const body = document.body;
    const christmasEffects = typeof window.createChristmasEffectsManager === 'function'
        ? window.createChristmasEffectsManager()
        : null;
    
    // Function to detect system theme preference
    function getSystemTheme() {
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    // Check if it's Christmas season (December 15 - December 31)
    function isChristmasSeason() {
        const now = new Date();
        const month = now.getMonth(); // 0-11
        const day = now.getDate();
        return month === 11 && day >= 15; // December (11) and day >= 15
    }
    
    // Check if it's Christmas season first
    let currentTheme;
    if (isChristmasSeason()) {
        // During Christmas season, always use Christmas theme
        currentTheme = 'christmas';
    } else {
        // Outside Christmas season, use saved preference or system theme
        const savedTheme = localStorage.getItem('theme');
        currentTheme = ['light', 'dark', 'halloween'].includes(savedTheme)
            ? savedTheme
            : getSystemTheme();
    }
    function syncThemeColorMeta(theme) {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) return;
        const colors = {
            light: '#F5A9B8',
            dark: '#1a1a1a',
            christmas: '#1e352f',
            halloween: '#1b1526'
        };
        meta.setAttribute('content', colors[theme] || colors.light);
    }
    function applyChristmasTheme() {
        body.setAttribute('data-theme', 'christmas');
        syncThemeColorMeta('christmas');
        if (themeIcon) {
            themeIcon.setAttribute('href', '#px-tree');
            themeIcon.style.opacity = '1';
        }
        themeBtn.title = 'Merry Christmas! 🎄';
        christmasEffects?.start();
    }
    function applyTheme(theme) {
        clearTimeout(themeIconTimer);
        if (theme === 'christmas') {
            applyChristmasTheme();
            return;
        }
        
        christmasEffects?.stop();
        
        const catBgs = document.querySelectorAll('.cat-bg use');
        catBgs.forEach(use => {
            use.setAttribute('href', '#px-cat');
        });
        
        if (theme === 'dark') {
            body.setAttribute('data-theme', 'dark');
        } else if (theme === 'halloween') {
            body.setAttribute('data-theme', 'halloween');
        } else {
            body.removeAttribute('data-theme');
        }
        syncThemeColorMeta(theme);
        
        // Update theme icon with gentle transition
        if (themeIcon) {
            themeIcon.style.transition = 'opacity 0.3s ease';
            themeIcon.style.opacity = '0';
            themeIconTimer = setTimeout(() => {
                const iconHref = theme === 'light'
                    ? '#px-sun'
                    : theme === 'halloween'
                        ? '#px-pumpkin'
                        : '#px-moon';
                themeIcon.setAttribute('href', iconHref);
                themeIcon.style.opacity = '1';
            }, 150);
        }
        
        // Save to localStorage
        localStorage.setItem('theme', theme);
        
        // Update button title
        themeBtn.title = theme === 'halloween'
            ? 'Happy Halloween!'
            : `Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`;
        
    }

    // Console entry point for previewing seasonal themes during development.
    window.setSeasonalTheme = function (theme) {
        const normalizedTheme = String(theme).toLowerCase();
        if (!['christmas', 'halloween'].includes(normalizedTheme)) {
            throw new TypeError('setSeasonalTheme(theme) expects "christmas" or "halloween".');
        }

        currentTheme = normalizedTheme;
        applyTheme(currentTheme);
        return currentTheme;
    };
    
    // Theme switch event listener
    themeBtn.addEventListener('click', () => {
        currentTheme = currentTheme === 'light' ? 'dark' : 'light';
        applyTheme(currentTheme);

        const rect = themeBtn.getBoundingClientRect();
        clickParticles.emit(rect.left + rect.width / 2, rect.top + rect.height / 2, 'theme');
    });

    // Initialize theme
    applyTheme(currentTheme);
}

const publicationsDataUrl = 'asset/data/publications.json';
const PUBLICATION_TYPE_LABELS = {
    conference: 'Conference',
    journal: 'Journal',
    submitted: 'Submitted',
    arxiv: 'Preprint'
};

function buildPublicationBibtex(publication) {
    if (typeof publication?.bibtex === 'string' && publication.bibtex.trim()) {
        return publication.bibtex.trim();
    }

    const title = String(publication?.title || '').trim();
    const venue = String(publication?.metadata?.venue || '').trim();
    const yearMatch = venue.match(/\b(20\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
    const coauthors = Array.isArray(publication?.coauthors)
        ? publication.coauthors.map((a) => a?.name).filter(Boolean)
        : [];
    const authors = [...coauthors, 'Can Zhou'].join(' and ');
    const key = String(publication?.id || 'paper').replace(/[^a-z0-9]+/gi, '');
    const entryType = publication?.metadata?.type === 'conference' ? 'inproceedings' : 'article';
    const venueField = entryType === 'inproceedings' ? 'booktitle' : 'journal';
    return `@${entryType}{${key}${year},\n  title={${title}},\n  author={${authors}},\n  ${venueField}={${venue || 'Manuscript'}},\n  year={${year}}\n}`;
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
}

function createPublicationElement(publication, index) {
    if (!publication || typeof publication.title !== 'string') {
        return null;
    }

    const publicationId = String(publication.id || index + 1)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || `publication-${index + 1}`;
    const item = document.createElement('div');
    item.className = 'home-item publication home-surface surface-publication';
    item.dataset.publication = publicationId;

    const indicator = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    indicator.classList.add('expand-indicator');
    indicator.setAttribute('aria-hidden', 'true');
    const indicatorUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    indicatorUse.setAttribute('href', '#px-triangle');
    indicator.appendChild(indicatorUse);

    const title = document.createElement('div');
    title.className = 'home-item-title';
    title.textContent = publication.title;
    title.setAttribute('role', 'button');
    title.setAttribute('tabindex', '0');
    title.setAttribute('aria-expanded', 'false');

    const abstractId = `publication-abstract-${publicationId}`;
    const abstract = document.createElement('div');
    abstract.className = 'abstract';
    abstract.id = abstractId;
    title.setAttribute('aria-controls', abstractId);

    const coauthors = Array.isArray(publication.coauthors) ? publication.coauthors : [];
    if (coauthors.length) {
        const authors = document.createElement('p');
        authors.className = 'publication-authors';
        const label = document.createElement('strong');
        label.textContent = 'Coauthors: ';
        authors.appendChild(label);

        coauthors.forEach((author, authorIndex) => {
            if (authorIndex > 0) {
                authors.appendChild(document.createTextNode(', '));
            }

            const name = typeof author?.name === 'string' ? author.name : '';
            if (typeof author?.url === 'string' && author.url) {
                const link = document.createElement('a');
                link.href = author.url;
                link.target = '_blank';
                link.rel = 'noreferrer';
                link.textContent = name;
                authors.appendChild(link);
            } else {
                authors.appendChild(document.createTextNode(name));
            }
        });
        authors.appendChild(document.createTextNode('.'));
        abstract.appendChild(authors);
    }

    const abstractParagraphs = Array.isArray(publication.abstract)
        ? publication.abstract
        : [publication.abstract];
    const abstractBody = document.createElement('div');
    abstractBody.className = 'publication-abstract';
    abstractParagraphs
        .filter((paragraph) => typeof paragraph === 'string' && paragraph.trim())
        .forEach((paragraph, paragraphIndex) => {
            const paragraphElement = document.createElement('p');
            if (paragraphIndex === 0) {
                const label = document.createElement('strong');
                label.textContent = 'Abstract: ';
                paragraphElement.appendChild(label);
            }
            paragraphElement.appendChild(document.createTextNode(paragraph));
            abstractBody.appendChild(paragraphElement);
        });
    abstract.appendChild(abstractBody);

    const metadata = publication.metadata && typeof publication.metadata === 'object'
        ? publication.metadata
        : {};
    const meta = document.createElement('div');
    meta.className = 'home-item-meta';
    const type = typeof metadata.type === 'string' && /^[a-z0-9-]+$/i.test(metadata.type)
        ? metadata.type.toLowerCase()
        : 'submitted';
    const typeLabel = PUBLICATION_TYPE_LABELS[type] || type;
    const typeMarker = document.createElement('span');
    typeMarker.className = `pub-type ${type}`;
    typeMarker.title = typeLabel;
    typeMarker.setAttribute('aria-label', typeLabel);
    meta.appendChild(typeMarker);

    if (typeof metadata.venue === 'string' && metadata.venue) {
        const venue = document.createElement('span');
        venue.textContent = metadata.venue;
        meta.appendChild(venue);
    }

    const links = Array.isArray(metadata.links) ? metadata.links : [];
    links.forEach((linkData) => {
        if (typeof linkData?.label !== 'string' || typeof linkData?.url !== 'string') {
            return;
        }
        const link = document.createElement('a');
        link.href = linkData.url;
        link.target = '_blank';
        link.rel = 'noreferrer';
        link.textContent = linkData.label;
        meta.appendChild(link);
    });

    const citeButton = document.createElement('button');
    citeButton.type = 'button';
    citeButton.className = 'pub-cite-btn';
    citeButton.textContent = 'cite';
    citeButton.title = 'Copy BibTeX';
    let citeResetTimer = null;
    citeButton.addEventListener('click', async (event) => {
        event.stopPropagation();
        try {
            await copyTextToClipboard(buildPublicationBibtex(publication));
            citeButton.textContent = 'copied!';
            citeButton.classList.add('is-copied');
            clearTimeout(citeResetTimer);
            citeResetTimer = setTimeout(() => {
                citeButton.textContent = 'cite';
                citeButton.classList.remove('is-copied');
            }, 1800);
        } catch (error) {
            console.error('Failed to copy BibTeX:', error);
        }
    });
    meta.appendChild(citeButton);

    item.append(indicator, title, abstract, meta);
    return item;
}

function createPublicationLegend(publications) {
    const presentTypes = [...new Set(
        publications
            .map((pub) => String(pub?.metadata?.type || '').toLowerCase())
            .filter((type) => type in PUBLICATION_TYPE_LABELS)
    )];
    if (!presentTypes.length) return null;

    const legend = document.createElement('div');
    legend.className = 'pub-legend';
    legend.setAttribute('aria-label', 'Publication types');

    presentTypes.forEach((type) => {
        const entry = document.createElement('span');
        entry.className = 'pub-legend-item';
        const dot = document.createElement('span');
        dot.className = `pub-type ${type}`;
        dot.setAttribute('aria-hidden', 'true');
        entry.append(dot, document.createTextNode(PUBLICATION_TYPE_LABELS[type]));
        legend.appendChild(entry);
    });

    return legend;
}

async function loadPublications() {
    const publicationList = document.getElementById('publication-list');
    if (!publicationList) {
        return;
    }

    publicationList.setAttribute('aria-busy', 'true');
    try {
        const response = await fetch(publicationsDataUrl);
        if (!response.ok) {
            throw new Error(`Unable to load publications (${response.status})`);
        }

        const payload = await response.json();
        const publications = Array.isArray(payload?.publications) ? payload.publications : [];
        const elements = publications
            .map(createPublicationElement)
            .filter(Boolean);
        if (!elements.length) {
            throw new Error('No valid publication metadata was found');
        }

        const legend = createPublicationLegend(publications);
        const nodes = legend ? [legend, ...elements] : elements;
        publicationList.replaceChildren(...nodes);
        initPublicationExpand(publicationList);
    } catch (error) {
        console.error('Failed to render publications:', error);
        const message = document.createElement('div');
        message.className = 'home-item publication-load-error';
        message.textContent = 'Publications are temporarily unavailable.';
        publicationList.replaceChildren(message);
    } finally {
        publicationList.removeAttribute('aria-busy');
    }
}

// Publication expand/collapse functionality
function initPublicationExpand(root = document) {
    const publications = root.querySelectorAll('.home-item.publication');
    
    publications.forEach(item => {
        const abstract = item.querySelector('.abstract');
        if (!abstract) {
            return;
        }

        const title = item.querySelector('.home-item-title');
        const setExpandedState = (expanded) => {
            title?.setAttribute('aria-expanded', String(expanded));
        };

        abstract.style.height = item.classList.contains('expanded') ? 'auto' : '0px';
        setExpandedState(item.classList.contains('expanded'));
        abstract.addEventListener('transitionend', (event) => {
            if (event.propertyName === 'height' && item.classList.contains('expanded')) {
                abstract.style.height = 'auto';
            }
        });

        const togglePublication = () => {
            const isExpanded = item.classList.contains('expanded');

            // Close all other publications
            publications.forEach(pub => {
                if (pub !== item && pub.classList.contains('expanded')) {
                    collapseAbstract(pub);
                }
            });

            // Toggle current publication
            if (isExpanded) {
                collapseAbstract(item);
            } else {
                expandAbstract(item);
            }
        };

        item.addEventListener('click', (e) => {
            if (window.getSelection()?.toString()) return;
            if (e.target.closest('a, .abstract')) return;
            if (!e.target.closest('.home-item-title, .expand-indicator')) return;
            togglePublication();
        });

        title?.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') {
                return;
            }
            event.preventDefault();
            togglePublication();
        });
    });
    
    function expandAbstract(item) {
        const abstract = item.querySelector('.abstract');
        if (!abstract) return;

        const currentHeight = abstract.getBoundingClientRect().height;
        abstract.style.height = `${currentHeight}px`;
        item.classList.add('expanded');
        item.querySelector('.home-item-title')?.setAttribute('aria-expanded', 'true');
        const targetHeight = abstract.scrollHeight;

        requestAnimationFrame(() => {
            abstract.style.height = `${targetHeight}px`;
        });
    }
    
    function collapseAbstract(item) {
        const abstract = item.querySelector('.abstract');
        if (!abstract) return;
        
        abstract.style.height = `${abstract.getBoundingClientRect().height}px`;
        abstract.offsetHeight;
        item.classList.remove('expanded');
        item.querySelector('.home-item-title')?.setAttribute('aria-expanded', 'false');

        requestAnimationFrame(() => {
            abstract.style.height = '0px';
        });
    }
}

// Math rendering function
function renderMathInHtml() {
    if (typeof renderMathInElement !== 'function') {
        return;
    }

    renderMathInElement(document.body, {
        delimiters: [
            {left: '$$', right: '$$', display: true},
            {left: '$', right: '$', display: false},
            {left: '\\(', right: '\\)', display: false},
            {left: '\\[', right: '\\]', display: true}
        ],
        throwOnError: false,
        errorColor: '#cc0000',
        strict: false
    });
}

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', async function() {
    initNavigation();
    initCatAnimation();
    initAvatarInteraction();
    initFunLightEffects();
    initRouter();
    await loadPublications();
    initHiddenTextMosaics();
    initHomeSurfaceEffects();
    initHomeRevealEffects();
    initTopbarCollapse();
    initThemeSwitcher();
    
    // Initialize KaTeX math rendering
    renderMathInHtml();
});
