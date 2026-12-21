---
name: telemetry-gap
description: Interpret missing sequence numbers in the synthetic telemetry exercise.
---
# telemetrygap / RULE-GAP
When adjacent valid records have strictly increasing timestamps and sequence numbers jump by more than one, the synthetic stream has missing recorded sequence positions. Report the missing count as the sum of jumps minus one. Do not interpolate values or claim a vehicle fault. Missing positions in a file are an observation about the log, not a diagnosis.
