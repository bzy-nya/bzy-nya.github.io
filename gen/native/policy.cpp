#include "packet.h"

static Packet input;
static void *seat;

extern "C" {
int packet_size() { return sizeof(Packet); }

Packet *policy_start(int player, uint32_t seed) {
    seat = arena_create(player, seed, "{}");
    return &input;
}

int policy_move() {
    auto obs = input.view();
    return int(arena_act(seat, &obs));
}

void policy_end() { arena_destroy(seat); }
}
