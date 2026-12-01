import type { Address, Hex } from "viem";
import { describe, expect, it } from "vitest";
import {
  MAX_PAGE,
  MONTRA,
  NATIVE_HYPE,
  assessOpen,
  buildPoolKey,
  checkPoolKey,
  getAllPoolIds,
  getPoolId,
  getPoolState,
  getPools,
  hookErrorName,
  infrastructure,
  listPools,
  memesPool,
  priceToSqrtPriceX96,
  type ReadClient,
} from "../src/index.js";

interface Call {
  address: Address;
  functionName: string;
  args?: readonly unknown[];
}

function mockClient(handler: (c: Call) => unknown): { client: ReadClient; calls: Call[] } {
  const calls: Call[] = [];
  const client = {
    readContract: async (c: Call) => {
      calls.push(c);
      return handler(c);
    },
  } as unknown as ReadClient;
  return { client, calls };
}

const id = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

describe("registry reads", () => {
  it("pages through all pool ids in chunks of at most 500", async () => {
    const total = 1203;
    const { client, calls } = mockClient((c) => {
      if (c.functionName === "poolCount") return BigInt(total);
      if (c.functionName === "getPoolIds") {
        const [offset, limit] = c.args as [bigint, bigint];
        const out: Hex[] = [];
        for (let i = Number(offset); i < Math.min(total, Number(offset + limit)); i++) out.push(id(i));
        return out;
      }
      throw new Error(c.functionName);
    });
    const ids = await getAllPoolIds(client);
    expect(ids).toHaveLength(total);
    expect(ids[0]).toBe(id(0));
    expect(ids[total - 1]).toBe(id(total - 1));
    const pages = calls.filter((c) => c.functionName === "getPoolIds");
    expect(pages).toHaveLength(3);
    for (const p of pages) expect((p.args as bigint[])[1]).toBeLessThanOrEqual(BigInt(MAX_PAGE));
    expect(calls.every((c) => c.address === memesPool.feeTierHook)).toBe(true);
  });

  it("lists pools with a rebuilt key", async () => {
    const { client } = mockClient((c) => {
      if (c.functionName === "getPoolIds") return [id(1)];
      if (c.functionName === "poolRecord") {
        return { token: MONTRA, openedAt: 1_800_000_000, fee: 10000, tickSpacing: 200, exists: true, pair: NATIVE_HYPE, initializer: infrastructure.positionManager };
      }
      throw new Error(c.functionName);
    });
    const pools = await listPools(client, { limit: 10 });
    expect(pools).toHaveLength(1);
    expect(pools[0]!.key).toEqual(buildPoolKey(MONTRA, NATIVE_HYPE, 10000));
    expect(pools[0]!.record.openedAt).toBe(1_800_000_000);
    expect(await getPools(client, [])).toEqual([]);
  });
});

describe("state and preflight", () => {
  const key = buildPoolKey(MONTRA, NATIVE_HYPE, 10000);
  const poolId = getPoolId(key);
  const fair = priceToSqrtPriceX96("0.001");

  function client(slot0Price: bigint, check: readonly [boolean, Hex, Address, Address]) {
    return mockClient((c) => {
      if (c.functionName === "getSlot0") return [slot0Price, 0, 0, 10000];
      if (c.functionName === "getLiquidity") return 5n;
      if (c.functionName === "checkKey") return check;
      throw new Error(c.functionName);
    }).client;
  }

  const okCheck = [true, "0x00000000", MONTRA, NATIVE_HYPE] as const;

  it("reads slot0 and liquidity from StateView", async () => {
    const { client: c, calls } = mockClient((x) => (x.functionName === "getSlot0" ? [fair, 12, 0, 10000] : 77n));
    const s = await getPoolState(c, poolId);
    expect(s).toEqual({ initialized: true, sqrtPriceX96: fair, tick: 12, protocolFee: 0, lpFee: 10000, liquidity: 77n });
    expect(calls.every((x) => x.address === infrastructure.stateView)).toBe(true);
  });

  it("is ready when the pool does not exist and the hook accepts the key", async () => {
    const a = await assessOpen(client(0n, okCheck), { token: MONTRA, pair: NATIVE_HYPE, fee: 10000, intendedSqrtPriceX96: fair });
    expect(a.status).toBe("ready");
    expect(a.poolId).toBe(poolId);
  });

  it("is rejected with the hook's reason when the key is invalid", async () => {
    const selector = "0x" + "00".repeat(4);
    const c = client(0n, [false, selector as Hex, "0x0000000000000000000000000000000000000000", "0x0000000000000000000000000000000000000000"]);
    const a = await assessOpen(c, { token: MONTRA, pair: NATIVE_HYPE, fee: 10000 });
    expect(a.status).toBe("rejected");
  });

  it("calls an existing pool at the intended price healthy and a far one squatted", async () => {
    const healthy = await assessOpen(client(fair, okCheck), { token: MONTRA, pair: NATIVE_HYPE, fee: 10000, intendedSqrtPriceX96: fair });
    expect(healthy.status).toBe("exists");
    const squatted = await assessOpen(client(fair * 3n, okCheck), { token: MONTRA, pair: NATIVE_HYPE, fee: 10000, intendedSqrtPriceX96: fair });
    expect(squatted.status).toBe("squatted");
    const near = await assessOpen(client((fair * 1004n) / 1000n, okCheck), { token: MONTRA, pair: NATIVE_HYPE, fee: 10000, intendedSqrtPriceX96: fair });
    expect(near.status).toBe("exists"); // about 0.8% price deviation, inside the default 1%
    const tight = await assessOpen(client((fair * 1004n) / 1000n, okCheck), { token: MONTRA, pair: NATIVE_HYPE, fee: 10000, intendedSqrtPriceX96: fair, toleranceBps: 10 });
    expect(tight.status).toBe("squatted");
  });

  it("names hook errors from their selectors", async () => {
    expect(hookErrorName("0x00000000")).toBeUndefined();
    const { client: c } = mockClient(() => [false, "0x" + "00".repeat(4), NATIVE_HYPE, NATIVE_HYPE]);
    const r = await checkPoolKey(c, key);
    expect(r.ok).toBe(false);
    expect(r.reasonSelector).toBe("0x00000000");
  });
});
