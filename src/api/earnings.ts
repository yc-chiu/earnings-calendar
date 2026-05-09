import type { EarningsByDate, EarningsRow } from "../types";

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

interface FinnhubCalendarResponse {
  earningsCalendar?: EarningsRow[];
}

function earningsUrl(from: string, to: string): string {
  const qs = new URLSearchParams({ from, to });
  if (import.meta.env.DEV) {
    return `/finnhub-api/api/v1/calendar/earnings?${qs}`;
  }
  /** Vercel（及其它 Node 宿主）上以 Serverless 代理，金鑰在伺服器環境變數 FINNHUB_API_KEY */
  return `/api/earnings-calendar?${qs}`;
}

export async function fetchEarningsForMonth(
  anchor: Date,
  signal?: AbortSignal
): Promise<EarningsByDate> {
  const start = startOfMonth(anchor);
  const end = endOfMonth(anchor);
  const from = formatYmd(start);
  const to = formatYmd(end);

  const url = earningsUrl(from, to);
  const res = await fetch(url, { signal });

  if (import.meta.env.DEV) {
    const keyPresent = res.headers.get("x-earnings-dev-api-key-present");
    const upstream = res.headers.get("x-earnings-dev-upstream-http-status");
    console.info(
      `[earnings] ${from}…${to} HTTP ${res.status}` +
        (upstream ? `（閘道記錄上游 ${upstream}）` : "") +
        (keyPresent ? `，金鑰：${keyPresent === "yes" ? "有" : "無"}` : "")
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (import.meta.env.DEV) {
      console.error("[earnings] 請求失敗", url, "\n正文開頭:", text.slice(0, 300));
    } else {
      console.error(
        "[earnings] API 請求失敗 HTTP",
        res.status,
        "正文開頭:",
        text.slice(0, 240)
      );
    }
    throw new Error(
      `Finnhub 回應 ${res.status}${text ? `: ${text.slice(0, 200)}` : ""}`
    );
  }

  const data = (await res.json()) as FinnhubCalendarResponse;
  const rows = data.earningsCalendar ?? [];

  if (
    import.meta.env.DEV &&
    res.headers.get("x-earnings-dev-api-key-present") === "no" &&
    rows.length === 0
  ) {
    console.warn(
      "[earnings] Finnhub 回傳 0 筆財報，且閘道顯示未設定 API key。若預期有資料，請在 .env 設定 FINNHUB_API_KEY 並重開 dev。"
    );
  }
  const map: EarningsByDate = new Map();

  for (const row of rows) {
    if (!row?.date || !row?.symbol) continue;
    const list = map.get(row.date) ?? [];
    list.push(row);
    map.set(row.date, list);
  }

  for (const [, list] of map) {
    list.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  if (import.meta.env.DEV) {
    let totalSlots = 0;
    map.forEach((arr) => {
      totalSlots += arr.length;
    });
    console.info(
      `[earnings] 解析完成：API 原始列 ${rows.length}，對應至 ${map.size} 個日期，共 ${totalSlots} 筆（同一天可能多間公司）。`
    );
  }

  return map;
}

/** 無 API 金鑰時的示範資料，方便預覽版面 */
export function mockEarningsForMonth(anchor: Date): EarningsByDate {
  const start = startOfMonth(anchor);
  const d0 = new Date(start);
  d0.setDate(3);
  const d1 = new Date(start);
  d1.setDate(12);
  const d2 = new Date(start);
  d2.setDate(22);

  const map: EarningsByDate = new Map();
  const put = (d: Date, rows: EarningsRow[]) => {
    map.set(formatYmd(d), rows);
  };

  put(d0, [
    { date: formatYmd(d0), symbol: "AAPL", name: "Apple Inc.", time: "amc" },
    { date: formatYmd(d0), symbol: "MSFT", name: "Microsoft", time: "amc" },
  ]);
  put(d1, [
    { date: formatYmd(d1), symbol: "NVDA", name: "NVIDIA", time: "bmo" },
  ]);
  put(d2, [
    { date: formatYmd(d2), symbol: "GOOGL", name: "Alphabet", time: "amc" },
    { date: formatYmd(d2), symbol: "META", name: "Meta", time: "bmo" },
    { date: formatYmd(d2), symbol: "AMZN", name: "Amazon", time: "amc" },
  ]);

  return map;
}
