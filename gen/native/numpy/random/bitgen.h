#pragma once
#include <cstdint>

// Callbacks used by core/mapgen_native.cpp. Both the state and this adapter
// live inside the module. No Python runtime or NumPy headers are needed.
struct bitgen_t {
    void *state;
    uint32_t (*next_uint32)(void *);
    double (*next_double)(void *);
};
