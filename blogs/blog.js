/**
 * 博客系统核心功能
 */
class BlogSystem {
    constructor() {
        this.posts = [];
        this.postsById = new Map();
        this.currentPost = null;
        this.isLoading = false;
        this.tocObserver = null;
        this.tocPositionHandler = null;
        this.loadingTimer = null;
        this.loadingVisible = false;
        this.markedInitialized = false;
        this.loadedAssets = new Map();
        this.markdownDepsPromise = null;
        this.prismDepsPromise = null;
        
        // 若 marked 已提前加载则立即初始化，否则在进入博客时按需加载
        if (typeof marked !== 'undefined') {
            this.initMarked();
        }
        this.initInlineCodeSelection();
    }

    loadScriptOnce(src) {
        if (this.loadedAssets.has(src)) {
            return this.loadedAssets.get(src);
        }

        const existing = document.querySelector(`script[src="${src}"]`);
        if (existing?.dataset.loaded === 'true') {
            const resolved = Promise.resolve();
            this.loadedAssets.set(src, resolved);
            return resolved;
        }

        const promise = new Promise((resolve, reject) => {
            const script = existing || document.createElement('script');
            script.src = src;
            script.async = false;
            script.addEventListener('load', () => {
                script.dataset.loaded = 'true';
                resolve();
            }, { once: true });
            script.addEventListener('error', () => {
                this.loadedAssets.delete(src);
                reject(new Error(`Failed to load script: ${src}`));
            }, { once: true });

            if (!existing) {
                document.head.appendChild(script);
            }
        });

        this.loadedAssets.set(src, promise);
        return promise;
    }

    loadStylesheetOnce(href) {
        if (this.loadedAssets.has(href)) {
            return this.loadedAssets.get(href);
        }

        const existing = document.querySelector(`link[rel="stylesheet"][href="${href}"]`);
        if (existing) {
            const resolved = Promise.resolve();
            this.loadedAssets.set(href, resolved);
            return resolved;
        }

        const promise = new Promise((resolve, reject) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            link.addEventListener('load', () => resolve(), { once: true });
            link.addEventListener('error', () => {
                this.loadedAssets.delete(href);
                reject(new Error(`Failed to load stylesheet: ${href}`));
            }, { once: true });
            document.head.appendChild(link);
        });

        this.loadedAssets.set(href, promise);
        return promise;
    }

    ensureMarkdownDeps() {
        if (this.markedInitialized && typeof marked !== 'undefined') {
            return Promise.resolve();
        }

        if (!this.markdownDepsPromise) {
            this.markdownDepsPromise = (async () => {
                if (typeof marked === 'undefined') {
                    await this.loadScriptOnce('https://cdn.jsdelivr.net/npm/marked@11.1.1/marked.min.js');
                }
                await Promise.all([
                    this.loadScriptOnce('blogs/marked_video_extension.js'),
                    this.loadScriptOnce('blogs/marked_align_extension.js')
                ]);
                this.initMarked();
            })().catch((error) => {
                this.markdownDepsPromise = null;
                throw error;
            });
        }

        return this.markdownDepsPromise;
    }

    ensurePrismDeps() {
        if (!this.prismDepsPromise) {
            this.prismDepsPromise = (async () => {
                window.Prism = window.Prism || {};
                window.Prism.manual = true;

                const prismBase = 'https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0';
                const cssPromise = this.loadStylesheetOnce(`${prismBase}/themes/prism-tomorrow.min.css`);
                await this.loadScriptOnce(`${prismBase}/components/prism-core.min.js`);
                await Promise.all([
                    this.loadScriptOnce(`${prismBase}/plugins/autoloader/prism-autoloader.min.js`),
                    this.loadScriptOnce(`${prismBase}/plugins/toolbar/prism-toolbar.min.js`)
                ]);
                await Promise.all([
                    this.loadScriptOnce(`${prismBase}/plugins/show-language/prism-show-language.min.js`),
                    this.loadScriptOnce(`${prismBase}/plugins/copy-to-clipboard/prism-copy-to-clipboard.min.js`),
                    cssPromise
                ]);
            })().catch((error) => {
                this.prismDepsPromise = null;
                console.warn('[Blog] Prism dependencies failed to load:', error);
            });
        }

        return this.prismDepsPromise;
    }

    ensureRenderDependencies() {
        return Promise.all([
            this.ensureMarkdownDeps(),
            this.ensurePrismDeps()
        ]);
    }

    announceVisualUpdate(...roots) {
        roots.filter(Boolean).forEach((root) => {
            document.dispatchEvent(new CustomEvent('blog:visual-update', {
                detail: { root }
            }));
        });
    }

    /**
     * 初始化 Marked.js 配置
     */
    initMarked() {
        if (this.markedInitialized || typeof marked === 'undefined') {
            return;
        }
        this.markedInitialized = true;
        if (typeof marked !== 'undefined') {
            // 配置renderer来处理表格对齐
            const renderer = new marked.Renderer();

            // 重写image renderer来处理图片标题和居中
            const originalImage = renderer.image;
            renderer.image = function(href, title, text) {
                const img = originalImage.call(this, href, title, text);
                const lazyImg = img.replace('<img ', '<img loading="lazy" decoding="async" ');
                
                // 如果有标题，包装在figure元素中并添加figcaption
                if (title) {
                    return `<figure class="blog-image">
                        ${lazyImg}
                        <figcaption class="blog-image-caption">${title}</figcaption>
                    </figure>`;
                } else {
                    // 即使没有标题也要居中
                    return `<figure class="blog-image">${lazyImg}</figure>`;
                }
            };

            renderer.listitem = (text, task, checked) => {
                if (task) {
                    return `<li class="task-list-item">${text}</li>`;
                }
                return `<li>${text}</li>`;
            }

            renderer.checkbox = (checked) => {
                return `<input class="task-list-item-checkbox" type="checkbox" ${checked ? 'checked' : ''} disabled>`;
            };

            const hiddenText = {
                name: 'hiddenText',
                level: 'inline',
                start(src) {
                    return src.indexOf('++');
                },
                tokenizer(src) {
                    const match = /^\+\+(?!\+)([^\n]+?)\+\+(?!\+)/.exec(src);
                    if (!match) {
                        return;
                    }

                    return {
                        type: 'hiddenText',
                        raw: match[0],
                        text: match[1],
                        tokens: this.lexer.inlineTokens(match[1])
                    };
                },
                renderer(token) {
                    return `<span class="hidden-text" tabindex="0">${this.parser.parseInline(token.tokens)}</span>`;
                },
                childTokens: ['tokens']
            };

            const expandableBlock = {
                name: 'expandableBlock',
                level: 'block',
                start(src) {
                    return src.indexOf('+++{');
                },
                tokenizer(src) {
                    const match = /^\+\+\+\{([^\n{}]+)\}[ \t]*\n([\s\S]*?)\n[ \t]*\+\+\+[ \t]*(?:\n|$)/.exec(src);
                    if (!match) {
                        return;
                    }

                    const lines = match[2].split('\n');
                    const indentation = lines.reduce((minimum, line) => {
                        if (!line.trim()) {
                            return minimum;
                        }
                        const width = line.match(/^[ \t]*/)?.[0].length ?? 0;
                        return Math.min(minimum, width);
                    }, Number.POSITIVE_INFINITY);
                    const dedent = Number.isFinite(indentation) ? indentation : 0;
                    const content = lines
                        .map((line) => line.slice(Math.min(dedent, line.length)))
                        .join('\n')
                        .trimEnd();
                    const title = match[1].trim();

                    return {
                        type: 'expandableBlock',
                        raw: match[0],
                        title,
                        titleTokens: this.lexer.inlineTokens(title),
                        text: content,
                        tokens: this.lexer.blockTokens(content)
                    };
                },
                renderer(token) {
                    const title = this.parser.parseInline(token.titleTokens);
                    const content = this.parser.parse(token.tokens);
                    return `<details class="expandable-block">
                        <summary class="expandable-block-title">${title}</summary>
                        <div class="expandable-block-content">${content}</div>
                    </details>`;
                },
                childTokens: ['titleTokens', 'tokens']
            };

            const markedExtensions = [expandableBlock, hiddenText];

            if (typeof katex !== 'undefined') {
                const mathBlock = {
                    name: 'mathBlock',
                    level: 'block',
                    start(src) { return src.indexOf('$$'); },
                    tokenizer(src) {
                        const m = /^\$\$([\s\S]+?)\$\$(?:\n+|$)/.exec(src);
                        if (m) return { type: 'mathBlock', raw: m[0], text: m[1].trim() };
                    },
                    renderer(tok) {
                        return katex.renderToString(tok.text, {
                        displayMode: true,
                        throwOnError: false,
                        output: 'html' // 避免 MathML 在后续被清洗
                        });
                    }
                };

                const mathInline = {
                    name: 'mathInline',
                    level: 'inline',
                    start(src) { return src.indexOf('$'); },
                    tokenizer(src) {
                        // 简单版：不支持嵌套 $，但够用且稳定
                        const m = /^\$([^$\n]+?)\$(?!\d)/.exec(src);
                        if (m) return { type: 'mathInline', raw: m[0], text: m[1] };
                    },
                    renderer(tok) {
                        return katex.renderToString(tok.text, {
                        displayMode: false,
                        throwOnError: false,
                        output: 'html'
                        });
                    }
                };

                markedExtensions.push(mathBlock, mathInline);
            }

            marked.use({ extensions: markedExtensions });

            marked.setOptions({
                renderer: renderer,
                breaks: false, // 改为false，避免不必要的换行影响数学公式
                gfm: true,
                // 启用更多扩展
                headerIds: true,
                mangle: false,
                tables: true
            });
        }
    }

    /**
     * 显示博客首页 - 供组件路由器调用
     */
    async showHome({ readyToRender = Promise.resolve() } = {}) {        
        this.cleanupArticleUI({ clearMarkup: true });

        // 后台预加载 Markdown / Prism 依赖，不阻塞文章列表
        this.ensureRenderDependencies().catch((error) => {
            console.warn('[Blog] Prefetching blog dependencies failed:', error);
        });

        // 拉取数据与组件淡出/滚回顶部并行执行，避免滚动位置跳动或闪烁
        const loadTask = (!this.posts || this.posts.length === 0)
            ? this.loadPosts()
            : Promise.resolve();

        await Promise.all([loadTask, readyToRender]);
        
        // 加载完成后让 loading 猫猫淡出（若未出现则跳过），再渲染文章列表
        await this.fadeOutLoading();
        this.showBlogList();
    }

    /**
     * 加载博客文章列表
     */
    async loadPosts() {
        try {
            const response = await fetch('blogs/posts.json');
            const data = await response.json();
            this.posts = data.posts || [];
            this.postsById = new Map(this.posts.map((post) => [post.id, post]));
            this.tags = data.tags || {};
            return this.posts;  
        } catch (error) {
            console.error('Failed to load blog posts:', error);
            return [];
        }
    }

    /**
     * 渲染博客列表
     */
    renderBlogList() {
        const blogContainer = document.querySelector('#blog .blog-list');
        if (!blogContainer) return;

        if (this.posts.length === 0) {
            blogContainer.innerHTML = `
                <div class="blog-list-card blog-post-item home-surface surface-blog-card">
                    <div class="blog-list-title">No posts yet :(</div>
                    <div class="blog-list-desc">
                        Blog posts are coming soon! Stay tuned for exciting content about algorithms, research, and more.
                    </div>
                </div>
            `;
            this.announceVisualUpdate(document.getElementById('blog'));
            return;
        }

        // 排序文章：置顶的在前，然后按日期排序
        const sortedPosts = [...this.posts].sort((a, b) => {
            // 首先按置顶排序
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            // 然后按日期排序
            return new Date(b.date) - new Date(a.date);
        });

        blogContainer.innerHTML = sortedPosts.map(post => {
            const tags = post.tags ? post.tags.map(tag => 
                `<span class="pixel-badge" style="background: ${this.tags[tag]?.color || 'var(--secondary)'}">${this.tags[tag]?.name || tag}</span>`
            ).join('') : '';

            // 处理 featured 标签 - 可以是字符串或布尔值
            let featuredBadge = '';
            if (post.featured) {
                const featuredText = typeof post.featured === 'string' ? post.featured : 'Featured';
                featuredBadge = `<span class="pixel-badge featured-badge">${featuredText}</span>`;
            }

            // 处理置顶标签
            const pinnedBadge = post.pinned ? '<span class="pixel-badge pinned-badge">📌 Pinned</span>' : '';

            return `
                <div class="blog-list-card blog-post-item home-surface surface-blog-card ${post.pinned ? 'pinned-post' : ''}" data-post-id="${post.id}">
                    <div class="blog-list-title">${post.title} ${pinnedBadge} ${featuredBadge}</div>
                    <div class="blog-list-desc">${post.description}</div>
                    <div class="blog-list-meta">
                        ${this.formatDate(post.date)} 
                        ${tags}
                        <a href="#post/${post.id}" data-post-id="${post.id}">Read more</a>
                    </div>
                </div>
            `;
        }).join('');
        
        // 渲染博客目录导航
        this.renderBlogNavigation();
        this.announceVisualUpdate(document.getElementById('blog'));
    }

    /**
     * 显示单篇博客文章
     */
    async showPost(postId, { readyToRender = Promise.resolve() } = {}) {
        if (!this.posts || this.posts.length === 0) {
            await this.loadPosts();
        }

        const post = this.postsById.get(postId);
        if (!post) {
            console.error('Post not found:', postId);
            this.redirectToNotFound();
            return false;
        }

        this.isLoading = true;

        try {
            const [response] = await Promise.all([
                fetch(`blogs/posts/${post.file}`),
                this.ensureRenderDependencies()
            ]);
            if (response.status === 404) {
                this.redirectToNotFound();
                return false;
            }

            if (!response.ok) {
                throw new Error(`Failed to load post: ${response.status}`);
            }

            let markdown = await response.text();

            markdown = this.preprocessExtensions(markdown, postId);

            const html = typeof marked !== 'undefined' ? marked.parse(markdown) : markdown;
            const result = this.generateTableOfContents(html);

            await readyToRender;
            await this.fadeOutLoading();
            this.renderPostView(post, result.html);
            this.currentPost = post;

            setTimeout(() => {
                this.highlightCode();
            }, 10);

            this.renderArticleTOC(result.toc);
            return true;

        } catch (error) {
            console.error('Failed to load post:', error);
            await readyToRender;
            await this.fadeOutLoading();
            this.showError('Failed to load the blog post. Please try again.');
            return true;
        } finally {
            this.isLoading = false;
        }
    }

    captureViewState() {
        const blogContainer = document.getElementById('blog');
        const tocCard = document.getElementById('article-toc-card');
        const toc = Array.from(document.querySelectorAll('#article-toc-card .toc-link')).map((link) => ({
            level: Number(link.closest('.toc-item')?.className.match(/toc-level-(\d+)/)?.[1]) || 2,
            text: link.textContent || '',
            id: link.dataset.target || ''
        }));

        return {
            blogMarkup: blogContainer?.innerHTML ?? '',
            tocMarkup: tocCard?.innerHTML ?? '',
            currentPost: this.currentPost,
            toc
        };
    }

    restoreViewState(snapshot) {
        if (!snapshot) return;

        this.cleanupArticleUI();
        const blogContainer = document.getElementById('blog');
        const tocCard = document.getElementById('article-toc-card');
        if (blogContainer) blogContainer.innerHTML = snapshot.blogMarkup;
        if (tocCard) tocCard.innerHTML = snapshot.tocMarkup;
        this.currentPost = snapshot.currentPost;
        this.announceVisualUpdate(blogContainer, tocCard);

        if (!snapshot.currentPost) return;

        document.getElementById('back-to-blog-list')?.addEventListener('click', () => {
            Router.navigate('blog');
        });
        if (snapshot.toc.length > 0) {
            this.addTOCEventListeners();
            this.initTOCScrollSpy(snapshot.toc);
            this.initTOCPositionAdjustment();
        }
    }

    /**
     * 渲染文章视图
     */
    renderPostView(post, content) {
        this.cancelLoading();
        this.loadingVisible = false;
        if (post?.title) {
            document.title = `${post.title} · Cirno Nya`;
        }
        const blogContainer = document.querySelector('#blog');
        if (!blogContainer) {
            console.error('[Blog] Blog container not found!');
            return;
        }
        
        const tags = post.tags ? post.tags.map(tag => 
            `<span class="pixel-badge" style="background: ${this.tags[tag]?.color || 'var(--secondary)'}">${this.tags[tag]?.name || tag}</span>`
        ).join('') : '';

        // 先创建框架结构
        blogContainer.innerHTML = `
            <section class="section home-surface surface-blog-article">
                <div class="blog-nav">
                    <button class="nav-btn back-to-list" id="back-to-blog-list">
                        <svg class="icon small" aria-hidden="true" style="margin-right: 8px;"><use href="#px-triangle"/></svg>
                        Back to Blog
                    </button>
                </div>
                <div class="blog-post-header">
                    <h1 class="blog-post-title">${post.title}</h1>
                    <div class="blog-post-meta">
                        <span class="blog-date">${this.formatDate(post.date)}</span>
                        ${tags}
                    </div>
                </div>
                <div class="pixel-divider"></div>
                <article class="blog-post-content" id="blog-post-content">
                </article>
            </section>
        `;

        this.cleanupArticleUI();

        const contentElement = document.getElementById('blog-post-content');
        if (contentElement) {
            contentElement.innerHTML = content;
            contentElement.querySelectorAll('table').forEach(table => {
                const scrollContainer = document.createElement('div');
                scrollContainer.className = 'blog-table-scroll';
                table.before(scrollContainer);
                scrollContainer.appendChild(table);
            });
        }

        // 添加返回按钮事件
        const backButton = document.getElementById('back-to-blog-list');
        if (backButton) {
            backButton.addEventListener('click', () => {
                Router.navigate('blog');
            });
        }

        this.announceVisualUpdate(blogContainer);
    }

    /**
     * 显示博客列表
     */
    showBlogList() {
        this.cancelLoading();
        this.loadingVisible = false;
        const blogContainer = document.querySelector('#blog');
        if (!blogContainer) return;

        blogContainer.innerHTML = `
            <section class="section home-surface surface-blog-list">
                <h2 class="section-title">
                    <svg class="icon small deco" aria-hidden="true"><use href="#px-sparkle"/></svg> 
                    Blog Posts 
                    <svg class="icon small deco" aria-hidden="true"><use href="#px-sparkle"/></svg>
                </h2>
                <div class="pixel-divider"></div>
                <div class="blog-list"></div>
            </section>
        `;

        this.renderBlogList();
        this.currentPost = null;
    }

    /**
     * 延迟显示加载状态猫猫，避免快速加载时闪烁或卡顿
     */
    scheduleLoading(message = 'Loading post...', delayMs = 100, readyToRender = Promise.resolve()) {
        this.cancelLoading();
        this.loadingVisible = false;
        const token = Symbol('loading');
        this.loadingToken = token;

        Promise.resolve(readyToRender).then(() => {
            if (this.loadingToken !== token) return;
            this.loadingTimer = setTimeout(() => {
                if (this.loadingToken !== token) return;
                this.loadingTimer = null;
                this.showLoading(message);
            }, delayMs);
        });
    }

    cancelLoading() {
        this.loadingToken = null;
        if (this.loadingTimer !== null) {
            clearTimeout(this.loadingTimer);
            this.loadingTimer = null;
        }
    }

    /**
     * 显示加载状态
     */
    showLoading(message = 'Loading post...') {
        this.cancelLoading();
        this.cleanupArticleUI({ clearMarkup: true });

        const blogContainer = document.querySelector('#blog');
        if (!blogContainer) return;

        this.loadingVisible = true;
        blogContainer.innerHTML = `
            <section class="section home-surface surface-blog-state">
                <div class="loading-container blog-state-message">
                    <svg class="icon large" aria-hidden="true"><use href="#px-cat"/></svg>
                    <p class="blog-state-title">${message}</p>
                </div>
            </section>
        `;
        this.announceVisualUpdate(blogContainer);
    }

    /**
     * 淡出加载状态猫猫
     */
    async fadeOutLoading() {
        this.cancelLoading();
        if (!this.loadingVisible) {
            return;
        }
        this.loadingVisible = false;

        const loadingCard = document.querySelector('#blog > .surface-blog-state');
        if (!loadingCard || !loadingCard.querySelector('.loading-container')) {
            return;
        }

        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        loadingCard.classList.add('is-fading-out');
        await new Promise((resolve) => setTimeout(resolve, 100));
    }

    /**
     * 显示错误信息
     */
    showError(message) {
        this.cancelLoading();
        this.loadingVisible = false;
        this.cleanupArticleUI({ clearMarkup: true });

        const blogContainer = document.querySelector('#blog');
        if (!blogContainer) return;

        blogContainer.innerHTML = `
            <section class="section home-surface surface-blog-state">
                <div class="error-container blog-state-message">
                    <p class="blog-state-title">Error!</p>
                    <p>${message}</p>
                    <button class="nav-btn" id="back-to-blog-home" style="margin-top: 20px;">Back to Blog List</button>
                </div>
            </section>
        `;

        const backButton = document.getElementById('back-to-blog-home');
        if (backButton) {
            backButton.addEventListener('click', () => {
                Router.navigate('blog');
            });
        }
        this.announceVisualUpdate(blogContainer);
    }

    /**
     * 重新高亮代码
     */
    highlightCode() {
        if (typeof Prism !== 'undefined') {
            const blogContent = document.querySelector('.blog-post-content');
            if (blogContent) {
                // 手动高亮所有代码块
                Prism.highlightAllUnder(blogContent);
            }
        }
    }

    /**
     * 单击行内代码时全选；双击继续使用浏览器原生的单词选择。
     */
    initInlineCodeSelection() {
        const blogContainer = document.getElementById('blog');
        if (!blogContainer || blogContainer.dataset.inlineCodeSelection === 'true') {
            return;
        }

        blogContainer.dataset.inlineCodeSelection = 'true';

        const getInlineCode = (target) => {
            if (!(target instanceof Element)) {
                return null;
            }

            const code = target.closest('.blog-post-content code');
            return code && !code.closest('pre') ? code : null;
        };

        blogContainer.addEventListener('mousedown', (event) => {
            if (event.detail < 2 || !getInlineCode(event.target)) {
                return;
            }

            // 在第二次按下时撤销单击产生的全选，让浏览器继续执行原生选词。
            window.getSelection()?.removeAllRanges();
        });

        blogContainer.addEventListener('click', (event) => {
            const code = getInlineCode(event.target);
            if (!code || event.detail !== 1) {
                return;
            }

            const selection = window.getSelection();
            if (!selection) {
                return;
            }

            const range = document.createRange();
            range.selectNodeContents(code);
            selection.removeAllRanges();
            selection.addRange(range);
        });
    }

    /**
     * 预处理扩展的Markdown语法
     */
    preprocessExtensions(markdown, postId) {
        // 处理脚注
        markdown = this.processFootnotes(markdown, postId);
        
        return markdown;
    }

    /**
     * 处理脚注语法
     */
    processFootnotes(markdown, postId) {
        // 收集所有脚注定义
        const footnotes = {};
        const footnotePattern = /^\[(\^[^\]]+)\]:\s*(.+)$/gm;
        let match;
        
        // 提取脚注定义
        while ((match = footnotePattern.exec(markdown)) !== null) {
            footnotes[match[1]] = match[2];
        }
        
        // 移除原始的脚注定义
        markdown = markdown.replace(footnotePattern, '');
        
        // 替换脚注引用
        markdown = markdown.replace(/\[(\^[^\]]+)\]/g, (match, id) => {
            if (footnotes[id]) {
                const numId = id.substring(1);
                return `<sup><a href="#post/${postId}#footnote:${numId}" id="footnote-ref:${numId}">${numId}</a></sup>`;
            }
            return match;
        });
        
        // 在文档末尾添加脚注列表
        if (Object.keys(footnotes).length > 0) {
            markdown += "\n---\n";
            for (const [id, content] of Object.entries(footnotes)) {
                const numId = id.substring(1);
                markdown += `<div id="footnote:${numId}"><sup>${numId}</sup> ${content} <a href="#post/${postId}#footnote-ref:${numId}" aria-label="Back to footnote ${numId}">↩</a></div>\n\n`;
            }
        }
        
        return markdown;
    }

    /**
     * 渲染博客导航栏
     */
    renderBlogNavigation() {
        const navComponent = document.getElementById('blog-navigation');
        if (!navComponent) {
            console.warn('[Blog] Blog navigation component not found');
            return;
        }

        // 获取所有标签和统计信息
        const allTags = new Set();
        const tagCounts = {};
        this.posts.forEach(post => {
            if (post.tags) {
                post.tags.forEach(tag => {
                    allTags.add(tag);
                    tagCounts[tag] = (tagCounts[tag] || 0) + 1;
                });
            }
        });

        // 统计信息
        const totalPosts = this.posts.length;
        const pinnedPosts = this.posts.filter(post => post.pinned).length;
        const featuredPosts = this.posts.filter(post => post.featured).length;

        // 直接在组件容器内渲染内容
        navComponent.innerHTML = `
            <section class="card blog-navigation-card home-surface surface-blog-navigation">
                <div class="blog-nav-title">
                    <svg class="icon small" aria-hidden="true"><use href="#px-sparkle"/></svg>
                    Blog Navigation
                </div>
                
                <div class="blog-stats">
                    <div class="stat-item">
                        <span class="stat-number">${totalPosts}</span>
                        <span class="stat-label">Total</span>
                    </div>
                    ${pinnedPosts > 0 ? `
                    <div class="stat-item">
                        <span class="stat-number">${pinnedPosts}</span>
                        <span class="stat-label">Pinned</span>
                    </div>
                    ` : ''}
                    ${featuredPosts > 0 ? `
                    <div class="stat-item">
                        <span class="stat-number">${featuredPosts}</span>
                        <span class="stat-label">Featured</span>
                    </div>
                    ` : ''}
                </div>

                <div class="blog-filter-section">
                    <div class="filter-title">Filter by Tags</div>
                    <div class="tag-filters">
                        <button class="tag-filter active" data-tag="all">
                            All (${totalPosts})
                        </button>
                        ${Array.from(allTags).map(tag => {
                            const tagInfo = this.tags[tag] || { name: tag, color: 'var(--secondary)' };
                            return `
                                <button class="tag-filter" data-tag="${tag}" style="--tag-color: ${tagInfo.color}">
                                    ${tagInfo.name} (${tagCounts[tag]})
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            </section>
        `;

        // 添加过滤事件监听器
        this.addNavigationEventListeners();
        this.announceVisualUpdate(navComponent);
    }

    /**
     * 添加导航事件监听器
     */
    addNavigationEventListeners() {
        // 标签过滤器
        const tagFilters = document.querySelectorAll('.tag-filter');
        tagFilters.forEach(filter => {
            filter.addEventListener('click', (e) => {
                const tag = e.target.getAttribute('data-tag');
                this.filterPostsByTag(tag);
                
                // 更新激活状态
                tagFilters.forEach(f => f.classList.remove('active'));
                e.target.classList.add('active');
            });
        });
    }

    /**
     * 按标签过滤文章
     */
    filterPostsByTag(tag) {
        const postItems = document.querySelectorAll('.blog-post-item');
        
        postItems.forEach(item => {
            const postId = item.getAttribute('data-post-id');
            const post = this.postsById.get(postId);
            
            if (tag === 'all' || (post && post.tags && post.tags.includes(tag))) {
                item.classList.remove('is-filtered-out');
            } else {
                item.classList.add('is-filtered-out');
            }
        });
        this.announceVisualUpdate(document.getElementById('blog'));
    }

    /**
     * 生成文章目录
     */
    generateTableOfContents(html) {
        // 创建临时DOM来解析HTML
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        
        const headings = tempDiv.querySelectorAll('h2, h3, h4, h5, h6');
        const toc = [];
        
        headings.forEach((heading, index) => {
            const level = parseInt(heading.tagName.substring(1));
            const text = heading.textContent.trim();
            const id = `toc-${index}-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
            
            // 为标题添加ID，用于锚点跳转
            heading.id = id;
            
            toc.push({
                level,
                text,
                id
            });
        });
                
        // 返回更新后的HTML和目录数据
        return {
            html: tempDiv.innerHTML,
            toc: toc
        };
    }

    /**
     * 渲染文章目录导航
     */
    renderArticleTOC(toc) {
        if (!toc || toc.length === 0) {
            this.cleanupArticleUI({ clearMarkup: true });
            return;
        }
        
        // 查找文章TOC组件容器
        const tocComponent = document.getElementById('article-toc-card');
        if (!tocComponent) {
            console.warn('[Blog] Article TOC component not found');
            return;
        }

        // 生成目录HTML
        const tocHTML = this.buildTOCHTML(toc);
        
        // 直接在组件容器内渲染内容
        tocComponent.innerHTML = `
            <section class="card article-toc-card home-surface surface-blog-toc">
                <div class="toc-title">
                    <svg class="icon small" aria-hidden="true"><use href="#px-sparkle"/></svg>
                    Contents
                </div>
                <div class="toc-content">
                    ${tocHTML}
                </div>
            </section>
        `;

        // 添加目录点击事件
        this.addTOCEventListeners();
        
        // 添加滚动监听来高亮当前章节
        this.initTOCScrollSpy(toc);
        
        // 初始化目录位置调整
        this.initTOCPositionAdjustment();
        this.announceVisualUpdate(tocComponent);
    }

    /**
     * 构建目录HTML
     */
    buildTOCHTML(toc) {
        if (toc.length === 0) return '<p class="no-toc">No headings found</p>';

        const { list } = this.buildTOCList(toc, 0, toc[0].level, true);
        return list.outerHTML;
    }

    buildTOCList(items, startIndex, level, isRoot = false) {
        const list = document.createElement('ul');
        list.className = isRoot ? 'toc-list' : 'toc-nested';

        let index = startIndex;
        let lastItem = null;

        while (index < items.length) {
            const item = items[index];

            if (item.level < level) {
                break;
            }

            if (item.level > level) {
                if (!lastItem) {
                    index += 1;
                    continue;
                }

                const nested = this.buildTOCList(items, index, item.level);
                lastItem.appendChild(nested.list);
                index = nested.nextIndex;
                continue;
            }

            const listItem = document.createElement('li');
            listItem.className = `toc-item toc-level-${item.level}`;

            const link = document.createElement('a');
            link.href = `#post/${this.currentPost.id}#${item.id}`;
            link.className = 'toc-link';
            link.dataset.target = item.id;
            link.textContent = item.text;

            listItem.appendChild(link);
            list.appendChild(listItem);

            lastItem = listItem;
            index += 1;
        }

        return { list, nextIndex: index };
    }

    /**
     * 添加目录事件监听器
     */
    addTOCEventListeners() {
        const tocLinks = document.querySelectorAll('.toc-link');
        
        tocLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const targetId = link.getAttribute('data-target');
                if (targetId && this.currentPost) {
                    Router.navigate(`post/${this.currentPost.id}#${targetId}`);

                    // 更新激活状态
                    tocLinks.forEach(l => l.classList.remove('active'));
                    link.classList.add('active');
                }
            });
        });
    }

    /**
     * 初始化目录滚动监听
     */
    initTOCScrollSpy(toc) {
        if (toc.length === 0) return;

        this.cleanupTOCObservers();
        
        const tocLinks = document.querySelectorAll('.toc-link');
        const headings = toc.map(item => document.getElementById(item.id)).filter(Boolean);
        
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                const tocLink = document.querySelector(`[data-target="${entry.target.id}"]`);
                if (entry.isIntersecting) {
                    // 移除所有激活状态
                    tocLinks.forEach(link => link.classList.remove('active'));
                    // 激活当前项
                    if (tocLink) {
                        tocLink.classList.add('active');
                    }
                }
            });
        }, {
            rootMargin: '-20% 0px -70% 0px',
            threshold: 0
        });
        
        // 观察所有标题
        headings.forEach(heading => {
            if (heading) observer.observe(heading);
        });
        
        // 存储observer以便后续清理
        this.tocObserver = observer;
    }

    /**
     * 初始化目录位置调整
     */
    initTOCPositionAdjustment() {
        // 直接使用组件容器，因为它本身就是TOC卡片
        const tocCard = document.getElementById('article-toc-card');
        if (!tocCard) return;

        this.cleanupTOCPositionHandler();

        this.tocPositionHandler = () => {
            const header = document.querySelector('.topbar');
            const tocContent = tocCard.querySelector('.toc-content');
            if (!header || window.innerWidth <= 980) {
                tocCard.style.top = '';
                tocCard.style.maxHeight = '';
                if (tocContent) {
                    tocContent.style.maxHeight = '';
                }
                return;
            }

            if (header.classList.contains('is-collapsed')) {
                tocCard.style.top = '10px';
                tocCard.style.maxHeight = 'calc(100vh - 40px)';
                if (tocContent) {
                    tocContent.style.maxHeight = 'calc(100vh - 100px)';
                }
                return;
            }

            if (header.classList.contains('is-compact')) {
                tocCard.style.top = '52px';
                tocCard.style.maxHeight = 'calc(100vh - 116px)';
                if (tocContent) {
                    tocContent.style.maxHeight = 'calc(100vh - 176px)';
                }
                return;
            }

            tocCard.style.top = '80px';
            tocCard.style.maxHeight = 'calc(100vh - 160px)';
            if (tocContent) {
                tocContent.style.maxHeight = 'calc(100vh - 240px)';
            }
        };

        // 添加滚动和尺寸变化监听器
        window.addEventListener('scroll', this.tocPositionHandler);
        window.addEventListener('resize', this.tocPositionHandler);
        
        // 触发一次初始计算
        this.tocPositionHandler();
    }

    cleanupArticleUI({ clearMarkup = false } = {}) {
        this.cleanupTOCObservers();
        this.cleanupTOCPositionHandler();

        if (!clearMarkup) {
            return;
        }

        const tocCard = document.getElementById('article-toc-card');
        if (tocCard) {
            tocCard.innerHTML = '';
            tocCard.style.top = '';
            tocCard.style.maxHeight = '';
        }
    }

    cleanupTOCObservers() {
        if (this.tocObserver) {
            this.tocObserver.disconnect();
            this.tocObserver = null;
        }
    }

    cleanupTOCPositionHandler() {
        if (this.tocPositionHandler) {
            window.removeEventListener('scroll', this.tocPositionHandler);
            window.removeEventListener('resize', this.tocPositionHandler);
            this.tocPositionHandler = null;
        }
    }

    redirectToNotFound() {
        window.location.replace('404.html');
    }

    /**
     * 格式化日期
     */
    formatDate(dateString) {
        const date = new Date(dateString);
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return date.toLocaleDateString('en-US', options);
    }

    /**
     * 初始化博客系统
     */
    async init() {
        // 进入博客时后台预加载 Markdown / Prism 依赖，不阻塞文章列表首屏
        this.ensureRenderDependencies().catch((error) => {
            console.warn('[Blog] Prefetching blog dependencies failed:', error);
        });
        await this.loadPosts();
    }
}

// 全局博客系统实例
let blogSystem = null;
let blogSystemInitPromise = null;

// 同步获取或创建博客系统实例（不阻塞 loading 视图显示）
function ensureBlogSystemInstance() {
    if (!blogSystem) {
        blogSystem = new BlogSystem();
        window.blogSystem = blogSystem;
    }
    return blogSystem;
}

// 初始化函数
async function tryInitBlogSystem() {
    if (blogSystem && blogSystem.posts.length > 0) return blogSystem;
    
    if (!blogSystemInitPromise) {
        blogSystemInitPromise = (async () => {
            try {
                const system = ensureBlogSystemInstance();
                await system.init();
            } catch (error) {
                console.error('[Blog] Failed to initialize blog system:', error);
                blogSystem = null;
            }

            window.blogSystem = blogSystem;
            return blogSystem;
        })().finally(() => {
            blogSystemInitPromise = null;
        });
    }

    return blogSystemInitPromise;
}
