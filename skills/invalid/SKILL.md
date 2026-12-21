---
name: telemetry-invalid
description: Reject malformed synthetic telemetry records before classification.
---
# telemetryinvalid / RULE-INVALID
Reject any record with missing fields, non-finite values, invalid integer sequence or invalid timestamp. At least two records are required to assess continuity. Never coerce missing or null values to zero or manufacture valid-looking samples. Return invalid-input rather than a physical diagnosis.
