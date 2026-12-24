// One Arena CPU lane per browser match. Policies see a local snapshot, while
// the two packed Int32Array views below are for the spectator only.
#include <algorithm>
#include <cstdint>
#include <cstring>
#include "backends/cpu/step_lane.h"
#include "protocol/arena_policy.h"
#include "packet.h"

int generate_map(int players, int width, int height, double mountain, double city,
                 uint32_t seed, uint8_t* terrain, uint8_t* structure, int16_t* owner,
                 int64_t* army, int32_t* generals);

namespace {
Packet view;
constexpr int cells = Packet::N, seats = Packet::P;

struct Match {
    int width, height, players;
    uint8_t terrain[cells], structure[cells], visibility[cells];
    int16_t owner[cells];
    int64_t army[cells];
    bool alive[seats], terminated;
    int32_t general[seats], winner, endReason;
    int64_t tick, idle, afk, leave[seats], damage[seats * seats];
    int32_t deaths[seats], kills[seats], spawn[seats];
    uint8_t known[seats], captures[seats], warnings[seats];

    int64_t stats[3 * seats], moves[9 * seats], counters[9], cached[3 * seats];
    int32_t error, growthCount, structures[seats];
    uint16_t growth[cells];
    bool done[2], cacheValid;
    int32_t actions[seats];
    ArenaMoveResult receipts[seats];

    generals::Batch state() {
        return {terrain, structure, owner, army, alive, general, &tick, &terminated, &winner,
                &idle, &afk, &endReason, leave, deaths, kills, damage, spawn, known, captures, warnings};
    }
    generals::cpu::Outputs outputs() {
        return {stats, moves, counters, &error, done, cached, growth, &growthCount, &cacheValid, structures};
    }

    // One bit per player. Each owned tile reveals its 3x3 neighbourhood.
    void updateVisibility() {
        std::fill_n(visibility, width * height, terminated ? 255 : 0);
        if (terminated) return;
        for (int c = 0; c < width * height; ++c) {
            if (owner[c] < 0) continue;
            const int row = c / width, col = c % width;
            for (int y = std::max(0, row - 1); y <= std::min(height - 1, row + 1); ++y)
                for (int x = std::max(0, col - 1); x <= std::min(width - 1, col + 1); ++x)
                    visibility[y * width + x] |= 1 << owner[c];
        }
    }
};
Match game;
}  // namespace

extern "C" int game_init(int players, int width, int height, double mountain, double city, uint32_t seed) {
    std::memset(&game, 0, sizeof game);
    std::memset(&view, 0, sizeof view);
    const int size = generate_map(players, width, height, mountain, city, seed,
                                  game.terrain, game.structure, game.owner, game.army, game.general);
    if (!size) return 0;
    game.width = size / 100;
    game.height = size % 100;
    game.players = players;
    game.winner = -1;
    for (int p = 0; p < players; ++p) {
        game.alive[p] = true;
        game.spawn[p] = game.general[p];
        game.leave[p] = game.deaths[p] = -1;
    }
    for (int c = 0; c < game.width * game.height; ++c) {
        if (game.owner[c] < 0) continue;
        auto* stats = game.stats + 3 * game.owner[c];
        stats[0] += game.army[c];
        ++stats[1];
        stats[2] += game.structure[c] == 1;
    }
    game.updateVisibility();
    return size;
}

extern "C" int32_t* game_board() {
    static int32_t board[cells * 4];
    for (int c = 0; c < game.width * game.height; ++c) {
        board[4*c] = game.terrain[c];
        board[4*c+1] = game.structure[c];
        board[4*c+2] = game.owner[c];
        board[4*c+3] = int32_t(game.army[c]);
    }
    return board;
}

extern "C" int32_t* game_players() {
    static int32_t players[seats * 5];
    for (int p = 0; p < game.players; ++p) {
        players[5*p] = game.alive[p];
        players[5*p+1] = int32_t(game.stats[3*p]);
        players[5*p+2] = int32_t(game.stats[3*p+1]);
        players[5*p+3] = int32_t(game.stats[3*p+2]);
        players[5*p+4] = game.general[p];
    }
    return players;
}

extern "C" Packet* game_observe(int player) {
    if (player < 0 || player >= game.players) return nullptr;
    view.width = game.width;
    view.height = game.height;
    view.players = game.players;
    view.player = player;
    view.tick = game.tick;
    view.general_pos = game.general[player];
    view.previous = game.receipts[player];
    for (int c = 0; c < game.width * game.height; ++c) {
        const bool seen = game.visibility[c] & (1 << player);
        view.visible[c] = seen;
        view.terrain[c] = seen ? game.terrain[c] : 255;
        view.structure[c] = seen ? game.structure[c] : 255;
        view.owner[c] = seen ? game.owner[c] : -3;
        view.army[c] = seen ? game.army[c] : -1;
        view.fog_obstacles[c] = !seen && (game.terrain[c] == 1 || game.structure[c] == 1);
    }
    for (int p = 0; p < game.players; ++p) {
        // A defeated general's new city remains hidden until discovered.
        if (game.general[p] < 0 && !(game.known[player] & (1 << p)))
            view.fog_obstacles[game.spawn[p]] = 0;
        view.alive[p] = game.alive[p];
        view.total_army[p] = game.stats[3*p];
        view.total_land[p] = game.stats[3*p+1];
        view.total_cities[p] = player == p || game.terminated ? game.stats[3*p+2] : -1;
        view.has_kill[p] = game.kills[p] > 0;
        view.warn_afk[p] = game.warnings[p];
        view.neutralize_in[p] = game.leave[p] >= 0 && game.general[p] >= 0
            ? std::clamp(double(game.tick - game.leave[p]) / 50., 0., 1.) : -1.;
    }
    return &view;
}

extern "C" int32_t* game_actions() { return game.actions; }

extern "C" int game_step() {
    if (!game.players || game.error) return -3;
    if (!game.terminated) {
        int64_t joint[seats];
        std::copy_n(game.actions, game.players, joint);
        generals::cpu::step_lane(game.state(), {}, game.outputs(), joint,
                                 0, game.height, game.width, game.players, false, 0);
        if (game.error) return -3;
        for (int p = 0; p < game.players; ++p) {
            const auto* r = game.moves + 9 * p;
            // Match arena_bound_feedback, including the canonical WAIT source.
            if (r[0]) game.receipts[p] = {p, joint[p], r[1], joint[p] > 0 ? (joint[p]-1)/8 : -1,
                                           r[3], r[4], r[5], r[6], r[7]};
            game.actions[p] = 0;
        }
        game.updateVisibility();
    }
    if (!game.terminated) return -1;
    return game.winner >= 0 ? game.winner : -2;
}
