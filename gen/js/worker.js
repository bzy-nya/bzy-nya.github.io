import { Match, loadModule } from './game.js';

let match;
function sendBoard() {
    const state = match.snapshot();
    self.postMessage({ type: 'board', state }, [state.board.buffer, state.players.buffer]);
}

// One worker per match. Reset terminates it, including pending fetches and all
// policy instances. No map generation or AI decision blocks the canvas.
self.onmessage = async ({ data }) => {
    try {
        if (data.type === 'init') {
            match = new Match(await loadModule('engine'), data.settings);
            sendBoard();
            await match.prepare(data.roster);
            self.postMessage({ type: 'ready' });
        } else if (data.type === 'step') {
            match.step();
            sendBoard();
        }
    } catch (error) {
        self.postMessage({ type: 'error', message: error.message });
    }
};
