# Battery Telemetry Evidence — a synthetic log-integrity pack for Knolo

**Knolo Open-Source Challenge #294, Lane 3.** An agent analyzing a battery telemetry export may confidently cite the wrong evidence rule: for example, identical recorded values do not by themselves indicate a frozen sensor, and a sequence gap is not evidence of a battery fault. This local, redistributable Knowledge Image supplies six small rule notes and proves that the retrieved note matches an independently classified synthetic file.

**Scope:** these invented records have arbitrary dimensionless readings, monotonically increasing non-wrapping sequence numbers and elapsed integer milliseconds. They are not real BMS data, vehicle thresholds, a repair workflow, charging guidance, or a safety decision tool. No personal data, private transcript, actual manufacturer data, secrets or manufacturer-specific material is used.

## Try it

Requires Node.js 20+ and npm. Install once; subsequent tests and queries run offline. No API key, server account, model or GPU is needed.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify
```

The checked-in V5 image, six portable redacted receipts and verification/citation outputs travel with the repository. `verify` rechecks the bytes, Knolo replay result, authorization allowed hits, and the receipt query term against an independently classified case. It also queries the pinned image to check that the recovered chunk contains the expected rule marker. It rejects 30 wrong-case combinations even though all six individual receipts are valid, and exercises two deliberately corrupted in-memory/file copies (the original artifacts are unchanged).

| Synthetic case | Expected evidence rule |
|---|---|
| valid-changing | RULE-MOVING — recorded values differ |
| valid-constant | RULE-CONSTANT — recorded values identical |
| lost-sequence | RULE-GAP — three missing positions |
| duplicate-sequence | RULE-REPLAY — repeated sequence |
| clock-regression | RULE-ORDER — timestamps regress |
| absent-value | RULE-INVALID — malformed, not a zero |

Rules are prioritized as invalid input, replay, order, gap, then constant or moving. The classifier is deliberately independent of the text retrieval result.

## Rebuild the evidence

```sh
npm run demo
npm run verify
```

The demo copies only the six original rules into an isolated temporary home; the publisher's memory, transcripts, and other files are not mounted or exported. It builds and exports the skills-only V5 image with `knolo-box`, creates a separate synthetic reader mount, queries `knolo_search` over stdio MCP, verifies the mounted image and retrieves each matching chunk via `knolo_get`. All six receipts are exported with `--redact`, verified and cited using the published CLI. The result for each case is saved in `evidence/results.json` (including the actual CLI verification and citation objects). Receipt timestamps, IDs, and digests may differ after rebuilding; inspect the new pin and outputs together.

Pinned versions: `@knolo/box@0.1.3`, `@knolo/cli@6.2.12`, `@knolo/mcp@0.2.5`, `@knolo/core@6.2.6`, `@knolo/tools@0.2.4`.

The initially published image pin (also in `evidence/pin.json`):

```text
sha256:    4833f6bb5c6534686a37b8ddd27d076a89e52ad37e12037a41085b95fbe8704e
stateRoot: sha256-3f5fadb9623379a431ae247ea3b9156f757a733b4c8ff8cf021df090ea67d989
```

Run one direct replay and citation:

```sh
npx --no-install knolo receipt verify evidence/lost-sequence.receipt.json --pack evidence/skills.v5
npx --no-install knolo receipt cite evidence/lost-sequence.receipt.json --pack evidence/skills.v5
```

A receipt establishes integrity and replay of the specified query/authorization against the pinned Knowledge Image. It is not proof that the source claim or any physical conclusion is true. The independent checker verifies relevance for these deliberately narrow synthetic cases, not arbitrary real-world telemetry.

## Related project documentation

The implementation follows the project's [pack-share guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md), and the [challenge rules](https://github.com/HiveForensics-AI/knolo-core/issues/294).

License: Apache-2.0. Original code and synthetic text were produced and tested with an AI coding assistant acting on the GitHub account owner's authorized request; no real-world repair claims are made.
