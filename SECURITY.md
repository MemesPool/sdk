# Security Policy

## Status

This library is version 0.1.0, not audited and not published to npm. It builds transaction calldata and reads public chain state. It holds no keys and sends nothing on its own. The Memes Pool contracts it talks to have an [internal security review](https://github.com/MemesPool/audits) and no third-party audit yet.

## What to report

- Calldata that this library encodes incorrectly in a way that could lose funds, for example a wrong action order or a wrong maximum.
- Tick, price or liquidity math that differs from Uniswap v4 in a way that matters.
- Address or ABI mistakes.
- A dependency problem that affects users of this library.

## How to report

Please report privately. Send a direct message to [@memespoolHQ](https://x.com/memespoolHQ) on X. Do not open a public issue for a vulnerability, and do not post details before we have had a chance to respond.

Include, as far as you can:

- A description of the problem and the affected function.
- The impact you expect.
- Steps or a test that reproduce it.
- Any suggested fix.

## What to expect

- We will acknowledge the report in the direct message thread.
- We will work with you to understand and confirm the issue.
- We will fix it and credit you if you wish.

## Safe harbor

Good-faith research and responsible disclosure under this policy will not be met with legal action. Please avoid accessing other people's data or disrupting any live service.

## Bounties

There is no bounty program at this stage. Any future program will be announced on the official channels linked from the README.
