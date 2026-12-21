---
name: telemetry-constant
description: Distinguish constant values from missing samples in synthetic telemetry.
---
# telemetryconstant / RULE-CONSTANT
When sequence numbers and timestamps advance correctly and every recorded sample value is identical, label the interval recorded-constant. Do not infer a frozen sensor or a stable physical quantity from equality alone. Independent freshness checks would be needed for sensor-level conclusions.
