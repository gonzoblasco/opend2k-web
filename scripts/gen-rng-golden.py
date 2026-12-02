#!/usr/bin/env python3
"""Independently derive the MSVC rand() sequence for seed=1.

Replicates OpenD2K src/game/random.hpp:14-22 exactly:
    seed = seed * 0x343FD + 0x269EC3   (mod 2**32)
    value = (seed >> 16) & 0x7FFF
This script is the source of truth for test/rng.golden.json; it does NOT import
any TypeScript, so the test catches a bug in the TS implementation.
"""
import json
import os

N = 20
seed = 1
values = []
state_after_5 = None
for i in range(N):
    seed = (seed * 0x343FD + 0x269EC3) & 0xFFFFFFFF
    values.append((seed >> 16) & 0x7FFF)
    if i == 4:  # after the 5th value
        state_after_5 = seed

golden = {
    "seed": 1,
    "count": N,
    "values": values,
    "stateAfter5": state_after_5,
    "stateAfter5Hex": f"0x{state_after_5:08X}",
    "finalState": seed,
    "finalStateHex": f"0x{seed:08X}",
}
out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "test", "rng.golden.json"))
with open(out, "w") as f:
    json.dump(golden, f, indent=2)
    f.write("\n")
print(f"wrote {out}")
print("first5:", values[:5])
print("stateAfter5:", golden["stateAfter5Hex"], "finalState:", golden["finalStateHex"])
