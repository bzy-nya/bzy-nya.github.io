#pragma once
#include "protocol/arena_policy.h"

// Pointer-free ABI 2 observation shared by the engine and isolated policy modules.
struct Packet {
    static constexpr int N = 35 * 35, P = 8;
    int width, height, players, player;
    int64_t tick;
    int general_pos;
    uint8_t terrain[N], structure[N];
    int16_t owner[N];
    int64_t army[N];
    uint8_t visible[N], alive[P];
    int64_t total_army[P], total_land[P], total_cities[P];
    uint8_t fog_obstacles[N], has_kill[P], warn_afk[P];
    double neutralize_in[P];
    ArenaMoveResult previous;

    ArenaObservation view() const {
        return {width, height, players, player, tick, general_pos, terrain, structure,
                owner, army, visible, alive, total_army, total_land, total_cities,
                fog_obstacles, has_kill, warn_afk, neutralize_in, tick ? &previous : nullptr};
    }
};
