// Port of generals/core/mapgen.py and cities.py. Use the Arena kernels directly
// for 1v1 placement, integer sampling, and the final reachability checks.
#include "core/mapgen_native.cpp"
#include <numeric>

namespace {
// NumPy SeedSequence for one uint32 seed, a four-word pool and four uint64
// outputs. The two halves of each PCG64 seed are ordered high word first.
using U128 = unsigned __int128;
std::array<U128, 2> seed_sequence(uint32_t seed) {
    uint32_t key = 0x43b0d7e5;
    auto mix_key = [&](uint32_t value, uint32_t multiplier) {
        value ^= key;
        key *= multiplier;
        value *= key;
        return value ^ (value >> 16);
    };
    uint32_t pool[4];
    for (int i = 0; i < 4; ++i)
        pool[i] = mix_key(i == 0 ? seed : 0, 0x931e8875);
    for (int i = 0; i < 4; ++i) {
        for (int j = 0; j < 4; ++j) {
            if (i == j) continue;
            uint32_t other = mix_key(pool[i], 0x931e8875);
            uint32_t value = 0xca01f9dd * pool[j] - 0x4973f715 * other;
            pool[j] = value ^ (value >> 16);
        }
    }
    key = 0x8b51f9dd;
    std::array<U128, 2> result{};
    for (auto &value : result) {
        for (int i = 0; i < 4; ++i)
            value |= U128(mix_key(pool[i], 0x58f38ded)) << ((i ^ 2) * 32);
    }
    return result;
}

class MapRandom {
    U128 state, increment;
    uint32_t cached = 0;
    bool has_cached = false;

    uint64_t next64() {
        constexpr U128 multiplier = U128(0x2360ed051fc65da4ULL) << 64 | 0x4385df649fccf645ULL;
        state = state * multiplier + increment;
        uint64_t value = uint64_t(state >> 64) ^ uint64_t(state);
        unsigned shift = unsigned(state >> 122);
        return (value >> shift) | (value << ((64 - shift) & 63));
    }
    uint32_t next32() {
        if (has_cached) {
            has_cached = false;
            return cached;
        }
        uint64_t value = next64();
        cached = uint32_t(value >> 32);
        has_cached = true;
        return uint32_t(value);
    }

public:
    bitgen_t bits = {
        this,
        [](void *self) { return static_cast<MapRandom *>(self)->next32(); },
        [](void *self) { return static_cast<MapRandom *>(self)->random(); }
    };
    explicit MapRandom(uint32_t seed) {
        auto [initial, stream] = seed_sequence(seed);
        increment = (stream << 1) | 1;
        state = increment + initial;
        next64();
    }
    double random() { return double(next64() >> 11) * 0x1.0p-53; }
    int index(int limit) { return integer(&bits, limit); }
    // Generator.shuffle and permutation use masked rejection, unlike integers.
    void shuffle(std::vector<int> &items) {
        for (int i = int(items.size()) - 1; i > 0; --i) {
            uint32_t mask = 1;
            while (mask < unsigned(i)) mask = 2 * mask + 1;
            uint32_t j;
            do j = next32() & mask; while (j > unsigned(i));
            std::swap(items[i], items[j]);
        }
    }
};

bool ffa_spawns(const Graph &graph, const std::vector<uint8_t> &mountains,
                int players, int32_t *generals, double spacing, MapRandom &rng) {
    std::vector<int> candidates, seats(players);
    for (int c = 0; c < graph.n; ++c)
        if (!mountains[c]) candidates.push_back(c);
    if (candidates.empty()) return false;
    std::iota(seats.begin(), seats.end(), 0);
    rng.shuffle(seats);
    std::fill_n(generals, players, -1);
    for (int seat : seats) {
        for (int attempt = 0; attempt < 1000; ++attempt) {
            int cell = candidates[rng.index(int(candidates.size()))];
            if (std::all_of(generals, generals + players, [&](int other) {
                return other < 0 || graph.manhattan(cell, other) > spacing;
            })) {
                generals[seat] = cell;
                break;
            }
        }
        if (generals[seat] < 0) return false;
    }
    return true;
}

struct Cities {
    std::vector<int32_t> cells, armies;
    explicit Cities(int n) : cells(n), armies(n) {}
};

int ffa_cities(const Graph &graph, const std::vector<uint8_t> &mountains,
               int players, const int32_t *generals, MapRandom &rng, int count,
               Cities &cities) {
    int available = std::count(mountains.begin(), mountains.end(), 1);
    if (!available) return -1;
    auto strength = [&]() { return int(40 + 10 * rng.random() + .5); };
    std::vector<int> strengths(count);
    std::generate(strengths.begin(), strengths.end(), strength);
    double radius = std::max(6., std::max(graph.h, graph.w) / (2 + std::log(players)));
    int target = count - players / 2;
    double probability = double(count) / available;
    double immediate = probability * .1;
    double own = 10 * players * immediate * std::sqrt(.5);
    double other = own / (players - 1);
    std::vector<double> threshold(players, 1 - immediate);
    std::vector<int> near(players);
    std::vector<uint8_t> placed(graph.n), visited(graph.n);
    int size = 0;
    auto put = [&](int cell, int army) {
        placed[cell] = 1;
        cities.cells[size] = cell;
        cities.armies[size++] = army;
    };
    struct Step { int cell, distance, seat; };
    std::vector<Step> queue;
    queue.reserve(graph.n);
    for (int attempt = 1; attempt <= 51; ++attempt) {
        if (size >= target) {
            auto [least, most] = std::minmax_element(near.begin(), near.end());
            if (*least == *most) {
                if (*most) return size;
                break;
            }
            for (int i = 0; i < players; ++i)
                if (near[i] == *most) threshold[i] = 10;
        }
        if (attempt > 50 || (attempt > 25 && size < target && players <= 4)) break;
        std::fill(visited.begin(), visited.end(), 0);
        queue.clear();
        for (int i = 0; i < players; ++i) {
            visited[generals[i]] = 1;
            queue.push_back({generals[i], 0, i});
        }
        for (size_t head = 0; head < queue.size(); ++head) {
            auto [cell, distance, seat] = queue[head];
            if (attempt > 1 && distance >= radius) continue;
            if (mountains[cell] && !placed[cell]) {
                bool close = distance > 0 && distance < radius;
                double chance = close ? threshold[seat] : 1 - probability;
                if (((close && chance < 1) || (distance >= radius && attempt == 1)) &&
                    rng.random() >= chance) {
                    if (close) {
                        if (near[seat] >= count) return -1;
                        put(cell, strengths[near[seat]++]);
                        for (int i = 0; i < players; ++i)
                            threshold[i] += i == seat ? own : -other;
                    } else {
                        put(cell, strength());
                    }
                    if (size >= target) break;
                }
            } else {
                for (int adjacent : graph.neighbors[cell]) {
                    if (visited[adjacent]) continue;
                    visited[adjacent] = 1;
                    queue.push_back({adjacent, distance + 1, seat});
                }
            }
        }
    }

    // Match the FFA fallback: keep earlier placements, then prioritize a
    // nearby candidate for each general before filling the shuffled remainder.
    std::vector<int> remaining;
    for (int c = 0; c < graph.n; ++c)
        if (mountains[c] && !placed[c]) remaining.push_back(c);
    rng.shuffle(remaining);
    int slots = std::min(count, int(remaining.size()));
    if (slots >= players) {
        for (int i = 0; i < players; ++i) {
            for (int c : remaining) {
                if (!placed[c] && graph.manhattan(c, generals[i]) <= 6) {
                    put(c, strength());
                    --slots;
                    break;
                }
            }
        }
    }
    for (int c : remaining) {
        if (!slots) break;
        if (!placed[c]) {
            put(c, strength());
            --slots;
        }
    }
    return size ? size : -1;
}
} // namespace

int generate_map(int players, int width, int height, double mountain, double city,
                 uint32_t seed, uint8_t *terrain, uint8_t *structure, int16_t *owner,
                 int64_t *army, int32_t *generals) {
    if (players < 2 || players > 8 || width < 0 || width > 35 || height < 0 || height > 35 ||
        !(mountain >= 0 && mountain <= 1 && city >= 0 && city <= 1)) return 0;
    MapRandom rng(seed);
    const double spacing = std::max(9., 9 * (1.8 - .1 * players));
    auto dimension = [&]() {
        double base = 16 + players + std::max(0, players - 6) * .5;
        double u = rng.random();
        return int(base + u * u * (4 + players / 2.) + .5);
    };
    for (int attempt = 0; attempt < 1000; ++attempt) {
        // Even fixed-size maps consume both shape draws in the Arena stream.
        int w = dimension(), h = dimension();
        if (width) w = width;
        if (height) h = height;
        if (w + h - 2 <= spacing) return 0;
        Graph graph(w, h);
        if (players > 2)
            for (auto &neighbors : graph.neighbors) rng.shuffle(neighbors);
        double desired = (5 + players * (2 + rng.random())) * 2 * city;
        double density = mountain < .5 ? 2 * mountain : mountain + .5;
        double draws = std::min(graph.n * (.2 + .08 * rng.random()) * density, .5 * graph.n);
        std::vector<uint8_t> mountains(graph.n);
        for (int i = 0; i < std::ceil(draws + desired); ++i)
            mountains[rng.index(graph.n)] = 1;

        if (players == 2) {
            if (!generals_map_spawns(mountains.data(), w, h, &rng.bits, generals)) continue;
        } else if (!ffa_spawns(graph, mountains, players, generals, spacing, rng)) continue;

        int count = std::max(1, int(desired + .5));
        Cities cities(graph.n);
        for (int trial = 0; trial < 8; ++trial) {
            int size = 0;
            if (desired && players == 2) {
                std::vector<int32_t> groups(graph.n);
                size = generals_map_cities(mountains.data(), generals, w, h, &rng.bits, count,
                                           cities.cells.data(), cities.armies.data(), groups.data());
            } else if (desired) {
                size = ffa_cities(graph, mountains, players, generals, rng, count, cities);
            }
            if (size < 0) continue;
            std::copy(mountains.begin(), mountains.end(), terrain);
            for (int i = 0; i < size; ++i) terrain[cities.cells[i]] = 0;
            if (!generals_map_valid(terrain, generals, players, cities.cells.data(), size, w, h))
                continue;
            std::fill_n(structure, graph.n, 0);
            std::fill_n(owner, graph.n, -1);
            std::fill_n(army, graph.n, 0);
            for (int i = 0; i < size; ++i) {
                int cell = cities.cells[i];
                structure[cell] = 1;
                owner[cell] = -2;
                army[cell] = cities.armies[i];
            }
            for (int seat = 0; seat < players; ++seat) {
                int cell = generals[seat];
                structure[cell] = 2;
                owner[cell] = seat;
                army[cell] = 1;
            }
            return 100 * w + h;
        }
    }
    return 0;
}
