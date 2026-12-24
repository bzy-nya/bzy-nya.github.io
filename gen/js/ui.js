import { policies, colors } from './ai.js';

const byId = id => document.getElementById(id);
const sizes = { arena: 0, small: 15, medium: 25, large: 35 };

function strategySelect() {
    const select = document.createElement('select');
    select.add(new Option('随机策略', ''));
    for (const { id, label, style } of policies.values()) {
        select.add(new Option(label + ' · ' + style, id));
    }
    return select;
}

export class UI {
    constructor(simulator) {
        this.statsContainer = byId('aiStats');
        this.turnCounter = byId('turnCounter');
        this.mapSettingsPanel = byId('mapSettingsPanel');
        this.editMapBtn = byId('editMapBtn');
        this.startBtn = byId('startBtn');
        this.pauseBtn = byId('pauseBtn');
        this.resetBtn = byId('resetBtn');
        this.bottomControls = document.querySelector('.bottom-controls');
        this.strategyFields = byId('strategyFields');
        this.choices = [];
        this.updateSeats();
        this.defaults = this.getMapSettings();

        this.startBtn.onclick = () => simulator.start();
        this.pauseBtn.onclick = () => simulator.state === 'paused' ? simulator.start() : simulator.pause();
        this.resetBtn.onclick = () => simulator.reset(this.getMapSettings());
        this.editMapBtn.onclick = () => this.toggleMapSettings();
        for (const button of document.querySelectorAll('.speed-btn')) {
            button.onclick = () => {
                document.querySelector('.speed-btn.active')?.classList.remove('active');
                button.classList.add('active');
                simulator.setSpeed(parseInt(button.textContent, 10));
            };
        }
        for (const slider of this.mapSettingsPanel.querySelectorAll('input[type="range"]')) {
            slider.oninput = () => { byId(slider.id + 'Value').textContent = slider.value + '%'; };
        }
        this.mapSettingsPanel.onchange = event => {
            this.updateSeats();
            const settings = this.getMapSettings();
            if (['preview', 'loading', 'error'].includes(simulator.state)) {
                // A policy change should not reroll the visible terrain.
                const sameMap = this.strategyFields.contains(event.target);
                simulator.reset(settings, sameMap ? simulator.seed : undefined);
            } else {
                // Never throw away a running match when the settings panel is edited.
                this.resetBtn.classList.add('highlight');
                this.resetBtn.title = '重置后应用新设置';
            }
        };

        const counter = document.querySelector('.turn-counter-panel');
        const info = byId('gameInfoPanel');
        const bar = document.querySelector('.game-controls');
        this.resize = new ResizeObserver(() => {
            counter.style.top = (info.getBoundingClientRect().bottom + 10) + 'px';
            document.body.style.setProperty('--bar-height', bar.offsetHeight + 'px');
        });
        this.resize.observe(info);
        this.resize.observe(bar);
    }

    toggleMapSettings() {
        const hidden = this.mapSettingsPanel.classList.toggle('hidden');
        this.mapSettingsPanel.inert = hidden;
        this.editMapBtn.classList.toggle('active', !hidden);
        this.editMapBtn.setAttribute('aria-expanded', !hidden);
    }

    updateSeats() {
        const count = Number(byId('aiCount').value);
        const size = byId('mapSize');
        size.querySelector('[value="small"]').disabled = count > 5;
        if (count > 5 && size.value === 'small') size.value = 'arena';
        while (this.choices.length < count) {
            const i = this.choices.length;
            const label = document.createElement('label');
            const dot = document.createElement('span');
            dot.className = 'color-indicator';
            dot.style.backgroundColor = colors[i];
            const select = strategySelect();
            label.append(dot, '玩家 ' + (i + 1), select);
            this.strategyFields.append(label);
            this.choices.push(select);
        }
        this.choices.forEach((select, i) => { select.parentElement.style.display = i < count ? '' : 'none'; });
    }

    getMapSettings() {
        const playerCount = Number(byId('aiCount').value);
        return {
            playerCount,
            size: sizes[byId('mapSize').value],
            mountainDensity: Number(byId('mountainDensity').value) / 100,
            cityDensity: Number(byId('cityDensity').value) / 100,
            choices: this.choices.slice(0, playerCount).map(select => select.value)
        };
    }

    reset(roster, seed) {
        this.turnCounter.textContent = '0';
        this.editMapBtn.title = '地图种子 ' + seed;
        this.resetBtn.title = '';
        this.resetBtn.classList.remove('highlight');
        this.rows = roster.map(player => {
            const row = document.createElement('div');
            const policy = policies.get(player.strategy);
            row.id = 'player-' + player.id;
            row.className = 'ai-player';
            row.title = policy.label + ' · ' + policy.style;
            row.innerHTML = `
                <div class="player-info">
                    <span class="color-indicator"></span>
                    <span class="name"></span>
                </div>
                <div class="stats">
                    <div class="stats-item territory">1</div>
                    <div class="stats-item units">1</div>
                </div>`;
            row.querySelector('.color-indicator').style.backgroundColor = player.color;
            row.querySelector('.name').textContent = player.aiName;
            return row;
        });
        this.statsContainer.replaceChildren(...this.rows);
    }

    announce(message) {
        const result = document.createElement('div');
        result.className = 'winner-announcement';
        result.setAttribute('role', 'status');
        result.textContent = message;
        this.statsContainer.prepend(result);
        this.statsContainer.scrollTop = 0;
        return result;
    }

    setState(state, message) {
        const running = state === 'running';
        const paused = state === 'paused';
        this.startBtn.disabled = state !== 'preview' && !paused;
        this.pauseBtn.disabled = !running && !paused;
        this.startBtn.classList.toggle('active', running);
        this.pauseBtn.classList.toggle('active', paused);
        this.bottomControls.classList.toggle('game-active', running);
        if (running && !this.mapSettingsPanel.inert) this.toggleMapSettings();
        if (state === 'finished' || state === 'error') this.resetBtn.classList.add('highlight');
        if (state === 'error') this.announce(message);
    }

    update(game) {
        this.turnCounter.textContent = game.tick;
        const ranking = [...game.players].sort((a, b) => b.unitCount - a.unitCount || a.id - b.id);
        ranking.forEach((p, index) => {
            const row = this.rows[p.id];
            row.hidden = !p.isAlive;
            if (!p.isAlive) return;
            row.style.order = index + 1;
            row.querySelector('.territory').textContent = p.territoryCount;
            row.querySelector('.units').textContent = p.unitCount;
        });
        if (game.gameOver) {
            if (!game.winner) {
                this.announce('游戏结束，平局');
                return;
            }
            const result = this.announce('游戏结束! 胜者: ');
            const winner = document.createElement('span');
            winner.textContent = game.winner.aiName;
            winner.style.color = game.winner.color;
            result.append(winner);
        }
    }
}
