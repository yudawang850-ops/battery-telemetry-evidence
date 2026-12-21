---
name: telemetry-order
description: Detect chronology disagreements in synthetic telemetry.
---
# telemetryorder / RULE-ORDER
For this synthetic single-channel protocol, a decrease in sequence number or a timestamp that is not strictly increasing signals an ordering problem. Do not silently sort and erase evidence. The synthetic protocol has no wraparound, resets or clock corrections; a real collector would need explicit semantics for those.
