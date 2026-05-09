import type { VercelRequest, VercelResponse } from "@vercel/node";

/**
 * Vercel Serverless：轉發 Finnhub 財報日曆，金鑰只存在伺服器端。
 * 設定：Vercel Project → Environment Variables → FINNHUB_API_KEY
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "GET") {
    res.status(405).setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  const from = typeof req.query.from === "string" ? req.query.from : undefined;
  const to = typeof req.query.to === "string" ? req.query.to : undefined;
  if (!from || !to) {
    res.status(400).setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        error: 'Query "from" and "to" (YYYY-MM-DD) are required',
      })
    );
    return;
  }

  const token = process.env.FINNHUB_API_KEY;
  if (!token) {
    res.status(500).setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        error: "FINNHUB_API_KEY is not set on Vercel",
      })
    );
    return;
  }

  const qs = new URLSearchParams({ from, to, token });
  const target = `https://finnhub.io/api/v1/calendar/earnings?${qs}`;

  try {
    const r = await fetch(target, {
      headers: {
        accept: "application/json",
        "user-agent": "us-earnings-calendar/vercel",
      },
    });
    const body = Buffer.from(await r.arrayBuffer());
    const ct = r.headers.get("content-type");
    res.status(r.status);
    if (ct) {
      res.setHeader("content-type", ct);
    }
    res.end(body);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api/earnings-calendar] fetch failed:", msg);
    res.status(502).setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "Upstream fetch failed", detail: msg }));
  }
}
