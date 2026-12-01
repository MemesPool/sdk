# Contributing

Thanks for taking a look. This is a small library, so small and careful changes are the most useful.

## Ways to contribute

- **Report a bug** with a failing test case when you can.
- **Improve the docs** and examples.
- **Add a test** for behaviour that is not covered yet.
- **Report a security problem** privately. See [SECURITY.md](SECURITY.md).

## Development

Node 22 or newer.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run check:dashes
```

The contract ABIs in `src/abis/feeTierHook.ts` and `src/abis/launchStageVerifier.ts` are generated. After the contracts change, rebuild them with Foundry and run `npm run gen:abis -- <path to contracts/out>`. Do not edit them by hand.

## Pull request process

1. Fork the repository and create a branch.
2. One topic per pull request.
3. Add or update tests. Encoders need a test that pins the exact bytes, ideally with a vector made by `cast abi-encode`.
4. Run the five commands above. CI runs the same.
5. A maintainer reviews. Substantive changes may need discussion in the pull request first.

## Style

- TypeScript strict mode. No `any` in the public API.
- Use `bigint` for amounts, liquidity and sqrt prices. Never `number`.
- Validation failures throw `SdkError` with a stable code.
- Plain sentences in comments and docs. Do not use em dashes.
- No invented numbers in docs. Say where a value comes from.

## Code of Conduct

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your contribution is released under the [MIT License](LICENSE).
