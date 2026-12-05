import { useEffect, useState } from "react";

type HealthState = "checking" | "ok" | "unreachable";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

export default function App() {
  const [state, setState] = useState<HealthState>("checking");
  const [detail, setDetail] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch(`${API_BASE}/health`);
        const body = await res.json();
        if (cancelled) return;
        if (res.ok && body?.status === "ok") {
          setState("ok");
          setDetail("Backend responded with status: ok");
        } else {
          setState("unreachable");
          setDetail(`Unexpected response: ${res.status}`);
        }
      } catch (err) {
        if (cancelled) return;
        setState("unreachable");
        setDetail(err instanceof Error ? err.message : "Network error");
      }
    }

    check();
    return () => {
      cancelled = true;
    };
  }, []);

  const badge =
    state === "checking"
      ? "bg-slate-200 text-slate-800"
      : state === "ok"
      ? "bg-brand-500 text-white"
      : "bg-red-500 text-white";

  const label =
    state === "checking"
      ? "Checking backend..."
      : state === "ok"
      ? "Backend: ok"
      : "Backend: unreachable";

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-xl bg-white shadow p-8 space-y-4 text-center">
        <h1 className="text-2xl font-bold text-slate-900">EthioConnect</h1>
        <p className="text-slate-600 text-sm">
          Frontend scaffold &mdash; connectivity check
        </p>
        <span
          className={`inline-block rounded-full px-4 py-1 text-sm font-medium ${badge}`}
          aria-live="polite"
        >
          {label}
        </span>
        {detail && <p className="text-xs text-slate-500 break-words">{detail}</p>}
      </div>
    </main>
  );
}