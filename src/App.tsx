import { useEffect, useMemo, useState } from "react";
import {
  fetchEarningsForMonth,
  formatYmd,
  mockEarningsForMonth,
} from "./api/earnings";
import type { EarningsByDate, EarningsRow } from "./types";
import "./index.css";

const weekdayLabels = ["一", "二", "三", "四", "五", "六", "日"];

function monthTitle(d: Date): string {
  return new Intl.DateTimeFormat("zh-TW", {
    year: "numeric",
    month: "long",
  }).format(d);
}

function shiftMonth(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + delta, 1);
}

function timeLabel(t: EarningsRow["time"]): string {
  if (t === "bmo") return "盤前";
  if (t === "amc") return "盤後";
  if (t) return t;
  return "";
}

function buildCalendarCells(anchor: Date): { date: Date; inMonth: boolean }[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  // Monday = 0 ... in JS Sunday=0, we want Monday-first: adjust
  const firstDow = (first.getDay() + 6) % 7; // Mon=0
  const padStart = firstDow;
  const totalDays = last.getDate();
  const cells: { date: Date; inMonth: boolean }[] = [];

  for (let i = 0; i < padStart; i++) {
    const d = new Date(first);
    d.setDate(d.getDate() - (padStart - i));
    cells.push({ date: d, inMonth: false });
  }

  for (let day = 1; day <= totalDays; day++) {
    cells.push({
      date: new Date(anchor.getFullYear(), anchor.getMonth(), day),
      inMonth: true,
    });
  }

  while (cells.length % 7 !== 0) {
    const lastCell = cells[cells.length - 1].date;
    const d = new Date(lastCell);
    d.setDate(d.getDate() + 1);
    cells.push({ date: d, inMonth: false });
  }

  while (cells.length < 42) {
    const lastCell = cells[cells.length - 1].date;
    const d = new Date(lastCell);
    d.setDate(d.getDate() + 1);
    cells.push({ date: d, inMonth: false });
  }

  return cells.slice(0, 42);
}

export default function App() {
  const [anchor, setAnchor] = useState(() => shiftMonth(new Date(), 0));
  const [byDate, setByDate] = useState<EarningsByDate>(() => new Map());
  const [selectedYmd, setSelectedYmd] = useState<string | null>(() =>
    formatYmd(new Date())
  );
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const isViewingCurrentMonth =
      anchor.getFullYear() === now.getFullYear() &&
      anchor.getMonth() === now.getMonth();
    setSelectedYmd(
      formatYmd(
        isViewingCurrentMonth
          ? now
          : new Date(anchor.getFullYear(), anchor.getMonth(), 1)
      )
    );
  }, [anchor]);

  useEffect(() => {
    const ac = new AbortController();
    let cancelled = false;

    async function run() {
      setLoading(true);
      setErrorMessage(null);
      setDemoMode(false);

      try {
        const live = await fetchEarningsForMonth(anchor, ac.signal);
        if (cancelled) return;
        setByDate(live);
      } catch (e) {
        if (cancelled || ac.signal.aborted) return;
        if (import.meta.env.DEV) {
          console.warn(
            "[earnings] 載入失敗，已改為示範資料（原因請見下行）:",
            e
          );
          setByDate(mockEarningsForMonth(anchor));
          setDemoMode(true);
          setErrorMessage(null);
          return;
        }
        setByDate(new Map());
        setErrorMessage(
          e instanceof Error ? e.message : "載入失敗，請稍後再試。"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [anchor]);

  const cells = useMemo(() => buildCalendarCells(anchor), [anchor]);

  const selectedRows = selectedYmd ? (byDate.get(selectedYmd) ?? []) : [];
  const todayYmd = formatYmd(new Date());

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden>
            ⧉
          </span>
          <div>
            <h1>美股財報日曆</h1>
            <p className="sub">
              以月為單位顯示 Nasdaq / NYSE 等公司預計公布財報的日期（資料來源：Finnhub）
            </p>
          </div>
        </div>
        <nav className="monthNav" aria-label="月份選擇">
          <button
            type="button"
            className="btn"
            onClick={() => setAnchor((d) => shiftMonth(d, -1))}
          >
            ← 上月
          </button>
          <button
            type="button"
            className="btn accent"
            onClick={() => setAnchor(shiftMonth(new Date(), 0))}
          >
            本月
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setAnchor((d) => shiftMonth(d, 1))}
          >
            下月 →
          </button>
        </nav>
      </header>

      {import.meta.env.DEV && (
        <div className="banner info" role="note">
          開發診斷：請開啟<strong>開發者工具 → Console（F12）</strong>查找{" "}
          <code>[earnings]</code>；執行 <code>npm run dev</code> 的
          <strong>終端機</strong>
          可查 <code>[finnhub-gateway]</code>（含 Finnhub HTTP 狀態與是否有金鑰）。
        </div>
      )}

      {demoMode && (
        <div className="banner warn" role="status">
          開發模式：<strong>即時資料載入失敗</strong>
          ，已改用示範資料。請依上方「開發診斷」到 Console /
          終端機查看原因；確認專案根目錄有 <code>.env</code> 且設定{" "}
          <code>FINNHUB_API_KEY</code> 後請重開 <code>npm run dev</code>。
        </div>
      )}

      {errorMessage && !demoMode && (
        <div className="banner err" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="layout">
        <section className="panel calPanel" aria-busy={loading}>
          <div className="panelHead">
            <h2>{monthTitle(anchor)}</h2>
            {loading && <span className="badge">載入中…</span>}
          </div>
          <div className="weekdayRow" role="row">
            {weekdayLabels.map((w) => (
              <div key={w} className="weekday" role="columnheader">
                {w}
              </div>
            ))}
          </div>
          <div className="grid" role="grid">
            {cells.map(({ date, inMonth }) => {
              const ymd = formatYmd(date);
              const list = byDate.get(ymd);
              const count = list?.length ?? 0;
              const isSelected = selectedYmd === ymd;
              const isToday = ymd === todayYmd;

              return (
                <button
                  key={`${ymd}-${inMonth}`}
                  type="button"
                  className={[
                    "cell",
                    inMonth ? "inMonth" : "outMonth",
                    isSelected ? "selected" : "",
                    isToday ? "today" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setSelectedYmd(ymd)}
                  aria-pressed={isSelected}
                  aria-label={`${ymd}，${count} 筆財報`}
                >
                  <span className="cellNum">{date.getDate()}</span>
                  {count > 0 && inMonth && (
                    <span className="cellDots" aria-hidden>
                      {list!.slice(0, 4).map((r) => (
                        <span key={r.symbol} className="tickerPill">
                          {r.symbol}
                        </span>
                      ))}
                      {count > 4 && (
                        <span className="more">+{count - 4}</span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <aside className="panel detailPanel">
          <h2>當日明細</h2>
          <p className="muted">
            {selectedYmd
              ? selectedYmd
              : "點選左側日期以查看當日公布財報的公司。"}
          </p>
          {selectedRows.length === 0 && selectedYmd && (
            <p className="empty">此日暫無財報資料（或該月尚未載入）。</p>
          )}
          <ul className="detailList">
            {selectedRows.map((row) => (
              <li key={row.symbol} className="detailCard">
                <div className="symRow">
                  <span className="sym">{row.symbol}</span>
                  {timeLabel(row.time) && (
                    <span className="chip">{timeLabel(row.time)}</span>
                  )}
                </div>
                {row.name && <div className="co">{row.name}</div>}
                {(row.epsEstimated != null || row.eps != null) && (
                  <div className="meta mono">
                    EPS 預估 / 實際：
                    {row.epsEstimated ?? "—"} / {row.eps ?? "—"}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <footer className="foot">
        <p>
          API 由{" "}
          <a
            href="https://finnhub.io/docs/api/earnings-calendar"
            target="_blank"
            rel="noreferrer"
          >
            Finnhub
          </a>{" "}
          提供。免費額度需{" "}
          <a href="https://finnhub.io/register" target="_blank" rel="noreferrer">
            註冊金鑰
          </a>
          。本地開發在 <code>.env</code> 設 <code>FINNHUB_API_KEY</code>；部署到{" "}
          <a href="https://vercel.com" target="_blank" rel="noreferrer">
            Vercel
          </a>{" "}
          時請在專案 Environment Variables 同樣設定{" "}
          <code>FINNHUB_API_KEY</code>（會由 <code>/api/earnings-calendar</code>{" "}
          代理呼叫 Finnhub）。以 <code>vite preview</code> 試正式版時無此 API
          ，請改用 <code>npx vercel dev</code>。
        </p>
      </footer>
    </div>
  );
}
