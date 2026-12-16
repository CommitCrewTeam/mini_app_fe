import { useEffect, useRef, useState } from "react";
import { balanceUpdateApi } from "../api/balanceUpdates";

const colors = {
  VALID: "success", APPLIED: "success", VALIDATE_SUCCEEDED: "success", APPROVE_SUCCEEDED: "success", QUEUED: "success",
  WARNING: "warning", PENDING: "warning", UPLOAD_IN_PROGRESS: "warning", VALIDATE_IN_PROGRESS: "warning", APPROVE_IN_PROGRESS: "warning", PROCESSING: "warning",
  INVALID: "danger", UPLOAD_FAILED: "danger", VALIDATE_FAILED: "danger", APPROVE_FAILED: "danger", APPROVE_VALIDATION_FAILED: "danger", FAILED: "danger", REJECTED: "danger",
};

function Status({ value }) {
  const color = colors[value] || "user";
  return <span className="rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap"
    style={{ background: `var(--color-${color}-bg)`, color: `var(--color-${color}-text)` }}>{value ?? "-"}</span>;
}

const fmtDate = v => (v ? new Date(v).toLocaleString("vi-VN") : "-");
const fmtMoney = (amount, currency) => {
  if (amount == null) return "-";
  return `${Number(amount).toLocaleString("vi-VN")}${currency ? ` ${currency}` : ""}`;
};

export default function BalanceUpdateImportDetail({ importId, onClose }) {
  const dialog = useRef(null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [stat, setStat] = useState(null);
  const [attempts, setAttempts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);

  useEffect(() => {
    const el = dialog.current;
    const prev = document.activeElement;
    el.showModal();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { el.close(); document.body.style.overflow = prevOverflow; prev?.focus?.(); };
  }, []);

  useEffect(() => {
    let disposed = false;
    let poll;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setError("");
    Promise.all([
      balanceUpdateApi.detail(importId, page, size, controller.signal),
      balanceUpdateApi.stat(importId, controller.signal),
      balanceUpdateApi.attempts(importId, 0, 100, controller.signal).catch(() => null),
    ]).then(([detail, statRes, attemptsRes]) => {
      if (disposed) return;
      setData(detail);
      setStat(statRes);
      setAttempts(attemptsRes);
      const status = detail?.header?.status;
      if (typeof status === "string" && status.endsWith("_IN_PROGRESS")) {
        poll = setTimeout(() => setReload(v => v + 1), 3000);
      }
    }).catch(err => {
      if (!disposed) setError(err.name === "AbortError" ? "Tải chi tiết quá thời gian. Vui lòng thử lại." : err.message);
    }).finally(() => { clearTimeout(timeout); if (!disposed) setLoading(false); });
    return () => { disposed = true; controller.abort(); clearTimeout(timeout); clearTimeout(poll); };
  }, [importId, page, size, reload]);

  const header = data?.header;
  const canApprove = ["VALIDATE_SUCCEEDED", "VALIDATE_FAILED"].includes(header?.status);

  async function approve(warningSkip) {
    if (inFlight.current || !canApprove) return;
    inFlight.current = true;
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      const result = await balanceUpdateApi.approve(importId, warningSkip);
      if (result?.applied) setNotice(`Đã queue ${result.queuedCount ?? 0} dòng.`);
      else setNotice(result?.message || "Chưa approve được.");
      setReload(v => v + 1);
    } catch (err) {
      setActionError(err.message);
      // Some batches may have succeeded even when approval returns a conflict.
      setReload(v => v + 1);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="balance-import-detail-title"
    onCancel={e => { if (busy) e.preventDefault(); else onClose(); }}
    className="rounded-xl border border-[var(--color-border)] p-6 shadow-xl backdrop:bg-black/50"
    style={{ margin: "auto", width: "min(1400px, 95vw)", maxHeight: "90vh", overflow: "auto", background: "var(--color-bg)", color: "var(--color-text-primary)" }}>
    <div className="flex items-center justify-between gap-4 mb-4">
      <h2 id="balance-import-detail-title" className="text-xl font-semibold">Chi tiết balance update #{importId}</h2>
      <button type="button" className="action-button" disabled={busy} onClick={onClose} autoFocus>Đóng</button>
    </div>

    {header && <>
      <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div><dt>Import ID</dt><dd>{header.id}</dd></div>
        <div className="col-span-2 break-words"><dt>File</dt><dd>{header.uploadFileName || "-"}</dd></div>
        <div><dt>Trạng thái</dt><dd><Status value={header.status} /></dd></div>
        <div><dt>Tạo lúc</dt><dd>{fmtDate(header.createdAt)}</dd></div>
        <div><dt>Cập nhật</dt><dd>{fmtDate(header.updatedAt)}</dd></div>
        <div><dt>Version</dt><dd>{header.version ?? "-"}</dd></div>
        <div><dt>Lỗi</dt><dd className="break-words">{header.error || "-"}</dd></div>
      </dl>
    </>}

    {stat && <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
      <div className="panel"><div className="text-xs text-[var(--color-text-secondary)]">Total</div><div className="text-lg font-semibold">{stat.total_count ?? 0}</div></div>
      <div className="panel"><div className="text-xs text-[var(--color-text-secondary)]">Valid</div><div className="text-lg font-semibold">{stat.valid_count ?? 0}</div></div>
      <div className="panel"><div className="text-xs text-[var(--color-text-secondary)]">Warning</div><div className="text-lg font-semibold">{stat.warning_count ?? 0}</div></div>
      <div className="panel"><div className="text-xs text-[var(--color-text-secondary)]">Invalid</div><div className="text-lg font-semibold">{stat.fail_count ?? 0}</div></div>
      <div className="panel"><div className="text-xs text-[var(--color-text-secondary)]">Queued</div><div className="text-lg font-semibold">{stat.queued_count ?? 0}</div></div>
    </div>}

    <div className="flex flex-wrap items-center gap-3 mb-3">
      <button type="button" className="action-button" disabled={loading || busy} onClick={() => setReload(v => v + 1)}>Tải lại</button>
      <button type="button" className="action-button" disabled={loading || busy || !canApprove} onClick={() => approve(false)}>Approve</button>
      <button type="button" className="action-button" disabled={loading || busy || !canApprove} onClick={() => approve(true)}>Approve (bỏ qua warning)</button>
      {data && <span className="text-sm text-[var(--color-text-secondary)]">{data.totalElements} dòng</span>}
      {loading && <span role="status">Đang tải...</span>}
    </div>

    {error && <p role="alert" className="mb-3 text-red-600">{error}</p>}
    {actionError && <p role="alert" className="mb-3 text-red-600">{actionError}</p>}
    {notice && <p role="status" className="mb-3">{notice}</p>}

    {data && <>
      <h3 className="font-semibold mb-2">Entries</h3>
      <div className="overflow-x-auto" aria-busy={loading}>
        <table className="data-table">
          <thead><tr>
            <th>Row</th><th>Entry ID</th><th>Account</th><th>Direction</th><th>Amount</th><th>Currency</th>
            <th>Match version</th><th>Status</th><th>Lỗi / cảnh báo</th>
          </tr></thead>
          <tbody>{data.content.map(row => <tr key={row.id}>
            <td>{row.rowNumber}</td>
            <td>{row.id}</td>
            <td>{row.accountId ?? "-"}</td>
            <td>{row.direction ?? "-"}</td>
            <td>{fmtMoney(row.amount, row.currency)}</td>
            <td>{row.currency ?? "-"}</td>
            <td>{row.matchVersion ?? "-"}</td>
            <td><Status value={row.status} /></td>
            <td className="min-w-48 whitespace-pre-wrap break-words">{row.errorMessage || "-"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {data.content.length === 0 && <p className="my-4">Không có dòng dữ liệu.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
        <label>Số dòng / trang <select className="table-input" value={size} disabled={loading || busy}
          onChange={e => { setData(null); setSize(Number(e.target.value)); setPage(0); }}>
          {[20, 50, 100].map(v => <option key={v} value={v}>{v}</option>)}
        </select></label>
        <div className="flex items-center gap-3">
          <button type="button" className="action-button" disabled={loading || busy || page === 0} onClick={() => { setData(null); setPage(page - 1); }}>Trang trước</button>
          <span>Trang {page + 1} / {Math.max(1, data?.totalPages || 0)}</span>
          <button type="button" className="action-button" disabled={loading || busy || !data || page + 1 >= data.totalPages} onClick={() => { setData(null); setPage(page + 1); }}>Trang sau</button>
        </div>
      </div>
    </>}

    <div className="mt-6">
      <h3 className="font-semibold mb-2">Kết quả xử lý worker (attempts)</h3>
      <p className="text-xs text-[var(--color-text-secondary)] mb-2">
        Hiển thị cho cả 2 case (poll/kafka) vì worker ghi attempt vào DB chung. Nguồn: <code>deb_cred_worker_service /api/v1/balance-updates/attempts?importId=...</code>
      </p>
      {!attempts && <p className="text-sm text-[var(--color-text-secondary)]">Không có dữ liệu attempt (worker chưa xử lý, hoặc worker service chưa truy cập được).</p>}
      {attempts && <>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr>
              <th>Entry ID</th><th>Account</th><th>Direction</th><th>Amount</th><th>Status</th><th>Failure</th><th>Balance after</th><th>Cập nhật</th>
            </tr></thead>
            <tbody>{(attempts.content || []).map(a => <tr key={`${a.entry_id}-${a.updated_at || ""}`}>
              <td>{a.entry_id}</td>
              <td>{a.accountId}</td>
              <td>{a.direction}</td>
              <td>{fmtMoney(a.amount, a.currency)}</td>
              <td><Status value={a.status} /></td>
              <td className="break-words">{a.failure_code || "-"}</td>
              <td>{a.balance_after ?? "-"}</td>
              <td>{fmtDate(a.updated_at)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {(attempts.content || []).length === 0 && <p className="my-2 text-sm text-[var(--color-text-secondary)]">Chưa có attempt nào cho import này.</p>}
      </>}
    </div>
  </dialog>;
}
