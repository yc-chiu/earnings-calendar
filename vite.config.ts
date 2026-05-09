import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

type Next = (err?: unknown) => void;

function finnhubDevGatewayPlugin(mode: string) {
  async function gateway(
    req: IncomingMessage,
    res: ServerResponse,
    next: Next
  ): Promise<void> {
    if ((req.method ?? "GET").toUpperCase() !== "GET") {
      next();
      return;
    }

    const rawUrl = req.url ?? "";
    if (!rawUrl.startsWith("/finnhub-api")) {
      next();
      return;
    }

    const env = loadEnv(mode, process.cwd(), "");
    const token = env.FINNHUB_API_KEY ?? env.VITE_FINNHUB_API_KEY ?? "";
    const hasToken = Boolean(token);

    try {
      const local = new URL(rawUrl, "http://vite.local");
      const pathOnly = local.pathname.replace(/^\/finnhub-api/, "") || "/";
      const qs = new URLSearchParams(local.searchParams);
      if (token) {
        qs.set("token", token);
      }

      const logQs = new URLSearchParams(local.searchParams);
      logQs.set("token", hasToken ? "***已設定***" : "(未設定)");

      if (!hasToken) {
        console.warn(
          "[finnhub-gateway] 未讀取到 FINNHUB_API_KEY / VITE_FINNHUB_API_KEY，Finnhub 通常會回 401/403；請在專案根目錄建立 .env"
        );
      }

      console.info(
        `[finnhub-gateway] ${pathOnly}?${logQs} → 連線 Finnhub…`
      );

      const target = `https://finnhub.io${pathOnly}?${qs.toString()}`;
      const r = await fetch(target, {
        headers: {
          accept: "application/json",
          "accept-encoding": "identity",
          "user-agent": "us-earnings-calendar-dev/1",
        },
        signal: AbortSignal.timeout(45_000),
      });

      const body = Buffer.from(await r.arrayBuffer());

      res.statusCode = r.status;
      res.setHeader("x-earnings-dev-api-key-present", hasToken ? "yes" : "no");
      res.setHeader(
        "x-earnings-dev-upstream-http-status",
        String(r.status)
      );
      const ct = r.headers.get("content-type");
      if (ct) {
        res.setHeader("content-type", ct);
      }

      console.info(
        `[finnhub-gateway] Finnhub 回應 HTTP ${r.status}，body ${body.length} bytes，金鑰：${hasToken ? "有" : "無"}`
      );

      if (!r.ok) {
        const peek = body.toString("utf8").slice(0, 180);
        console.warn(
          `[finnhub-gateway] 非成功狀態，內容開頭：${peek.replace(/\s+/g, " ")}`
        );
      }

      res.end(body);
    } catch (e) {
      console.error(
        "[finnhub-gateway] 轉發失敗：",
        e instanceof Error ? e.message : e
      );
      if (res.headersSent) {
        next(e);
        return;
      }
      res.statusCode = 502;
      res.setHeader("content-type", "application/json; charset=utf-8");
      const msg =
        e instanceof Error ? `${e.name}: ${e.message}` : JSON.stringify(String(e));
      res.end(
        JSON.stringify({
          proxyError: true,
          message: msg,
        })
      );
    }
  }

  return {
    name: "finnhub-dev-gateway",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void gateway(req, res, next).catch(next);
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), finnhubDevGatewayPlugin(mode)],
}));
