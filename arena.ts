
import { account, signMessage } from "./elyra-sdk/eth.js";
import { snapshot } from "./data.js";
import { decide } from "./racer.js";

const ARENA =
  process.env.ARENA_URL ||
  "https://elyraprotocol.com/api/arena";

const MARKETS = ["BTC", "ETH", "SOL"];
const EVERY_MINUTES = 15;
const MAX_TARGET = 0.25;

// Nick phụ: Racer private key is stored as AGENT_KEY
const key = process.env.AGENT_KEY;

if (!key) {
  throw new Error(
    "AGENT_KEY is missing. Add the My Racer private key to GitHub Secrets."
  );
}

const me = account(key);

const held: Record<string, number> = {};

const sleep = (ms: number) =>
  new Promise(resolve => setTimeout(resolve, ms));

console.log(
  `Racer ${me.address} · markets ${MARKETS.join(", ")} · every ${EVERY_MINUTES} min`
);

async function ping(status: string) {
  const ts = Date.now();

  const message =
    `Elyra Arena ping\nracer: ${me.address.toLowerCase()}\nts: ${ts}`;

  try {
    const response = await fetch(ARENA, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        action: "ping",
        racer: me.address,
        ts,
        status: status.slice(0, 160),
        signature: signMessage(me, message)
      })
    });

    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as {
        error?: string
      };

      console.log(
        `Arena ping: ${result.error ?? response.status}`
      );
    }
  } catch (error) {
    console.log(
      `Arena not reachable: ${(error as Error).message}`
    );
  }
}

async function send(
  market: string,
  target: number,
  reason: string
): Promise<boolean> {
  const ts = Date.now();

  const message =
    `Elyra Arena order\nracer: ${me.address.toLowerCase()}\nmarket: ${market}\ntarget: ${target}\nts: ${ts}`;

  const response = await fetch(ARENA, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      action: "order",
      racer: me.address,
      market,
      target,
      ts,
      reason,
      signature: signMessage(me, message)
    })
  });

  const result = await response.json().catch(() => ({})) as {
    error?: string;
    fill?: {
      price: number;
      equity: number;
    };
  };

  if (!response.ok) {
    console.log(
      `${market}: not executed · ${result.error ?? response.status}`
    );
    return false;
  }

  console.log(
    `${market}: target ${target} · fill ${result.fill?.price} · equity ${result.fill?.equity}`
  );

  return true;
}

await ping("started");

for (;;) {
  let problem = "";

  for (const market of MARKETS) {
    try {
      const decision = await decide(await snapshot(market));

      const rawSize = Number(decision.size);

      const size = Number.isFinite(rawSize)
        ? Math.max(0, Math.min(MAX_TARGET, rawSize))
        : 0;

      const target = Math.round(
        (
          decision.action === "long"
            ? size
            : decision.action === "short"
              ? -size
              : 0
        ) * 10000
      ) / 10000;

      if (held[market] === target) {
        console.log(
          `${market}: target unchanged (${target})`
        );
        continue;
      }

      const success = await send(
        market,
        target,
        decision.reason
      );

      if (success) {
        held[market] = target;
      }

      await sleep(61_000);

    } catch (error) {
      const message = (error as Error).message;

      console.log(`${market}: ${message}`);

      problem ||= `${market}: ${message}`;
    }
  }

  await ping(problem ? `error: ${problem}` : "ok");

  await sleep(EVERY_MINUTES * 60_000);
}
