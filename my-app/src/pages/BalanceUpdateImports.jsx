import { useEffect, useRef, useState } from "react";
import { balanceUpdateApi } from "../api/balanceUpdates";
import BalanceUpdateImportDetail from "../components/BalanceUpdateImportDetail";

const statusColors = {
  VALIDATE_SUCCEEDED: "success",
  APPROVE_SUCCEEDED: "success",
  UPLOAD_FAILED: "danger",
  VALIDATE_FAILED: "danger",
  APPROVE_FAILED: "danger",
  APPROVE_VALIDATION_FAILED: "danger",
  UPLOAD_IN_PROGRESS: "warning",
  VALIDATE_IN_PROGRESS: "warning",
  APPROVE_IN_PROGRESS: "warning",
};
const statusOptions = Object.keys(statusColors);
const validatableStatuses = new Set(["VALIDATE_SUCCEEDED", "VALIDATE_FAILED", "APPROVE_VALIDATION_FAILED"]);
const pageSizes = [10, 20, 50];

export default function BalanceUpdateImports() {
  const [imports, setImports] = useState([]);
  const [viewId, setViewId] = useState(null);
  const [totalElements, setTotalElements] = useState(0);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [approvingId, setApprovingId] = useState(null);
  const [validatingId, setValidatingId] = useState(null);
  const [acceptedWarnings, setAcceptedWarnings] = useState({});
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    let disposed = false;
    let refreshTimer;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setError("");
    const filters = [];
    if (statusFilter) filters.push({ field: "status", operator: "EQ", value: statusFilter });
    balanceUpdateApi.list(page, size, filters, controller.signal).then(data => {
      if (disposed) return;
      setImports(data?.content || []);
      setTotalElements(Number(data?.totalElements || 0));
      if (data?.content?.some(item => String(item.status).endsWith("_IN_PROGRESS"))) {
        refreshTimer = setTimeout(() => setReload(v => v + 1), 3000);
      }
    }).catch(err => {
      if (!disposed && err.name !== "AbortError") setError(err.message);
    }).finally(() => {
      clearTimeout(timeout);
      if (!disposed) setLoading(false);
    });
    return () => { disposed = true; controller.abort(); clearTimeout(timeout); clearTimeout(refreshTimer); };
  }, [page, size, statusFilter, reload]);

  const totalPages = totalElements > 0 ? Math.ceil(totalElements / size) : 0;

  async function revalidate(item) {
    if (submitting.current || !validatableStatuses.has(item.status) || !/^\d+$/.test(String(item.id))) return;
    submitting.current = true;
    setValidatingId(item.id);
    setActionError("");
    setNotice("");
    try {
      await balanceUpdateApi.validate(item.id);
      setNotice(`Đã gửi validate lại cho import #${item.id}.`);
      setReload(v => v + 1);
    } catch (err) {
      setActionError(err.message);
    } finally {
      submitting.current = false;
      setValidatingId(null);
    }
  }

  async function approve(item) {
    if (submitting.current || !["VALIDATE_SUCCEEDED", "VALIDATE_FAILED"].includes(item.status) || !/^\d+$/.test(String(item.id))) return;
    submitting.current = true;
    setApprovingId(item.id);
    setActionError("");
    setNotice("");
    try {
      const result = await balanceUpdateApi.approve(item.id, acceptedWarnings[item.id] === true);
      if (result?.applied) {
        setNotice(`Đã queue ${result.queuedCount ?? 0} dòng cho import #${item.id}.`);
      } else {
        setNotice(result?.message || `Import #${item.id} chưa được approve.`);
      }
      setAcceptedWarnings(current => ({ ...current, [item.id]: false }));
      setReload(v => v + 1);
    } catch (err) {
      setActionError(err.message);
      // Some batches may have succeeded even when approval returns a conflict.
      setReload(v => v + 1);
    } finally {
      submitting.current = false;
      setApprovingId(null);
    }
  }

  return <section className="panel">
    <p className="mt-1 mb-4 text-[var(--color-text-secondary)]">
      Danh sách file import debit/credit (balance update). Lọc theo trạng thái và approve khi đã <code>VALIDATE_SUCCEEDED</code> / <code>VALIDATE_FAILED</code>. Batch lỗi được bỏ qua, batch hợp lệ vẫn được gửi.
      Dùng chung cho cả 2 mode: <code>poll</code> (approve = mark QUEUED) và <code>kafka</code> (approve = publish command).
    </p>
    {error && <p role="alert" className="text-red-600 mb-3">{error}</p>}
    {actionError && <p role="alert" className="text-red-600 mb-3">{actionError}</p>}
    {notice && <p role="status" className="mb-3">{notice}</p>}

    <div className="flex flex-wrap items-end gap-3 mb-4">
      <label className="flex flex-col gap-1">Trạng thái
        <select className="table-input w-52" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
          <option value="">- Tất cả -</option>
          {statusOptions.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
      </label>
      <button className="action-button" onClick={() => setReload(v => v + 1)} disabled={loading}>Tải lại</button>
      <span className="text-sm text-[var(--color-text-secondary)]">{totalElements} kết quả</span>
    </div>

    <div className="overflow-x-auto">
      <table className="data-table">
        <thead><tr>
          <th>ID</th><th>File</th><th>Trạng thái</th><th>Total</th><th>Valid</th><th>Warning</th><th>Invalid</th>
          <th>Error</th><th>Tạo lúc</th><th>Thao tác</th>
        </tr></thead>
        <tbody>{imports.map(item => <tr key={item.id}>
          <td>{item.id}</td>
          <td className="max-w-64 truncate" title={item.uploadFileName || ""}>{item.uploadFileName || "-"}</td>
          <td>
            <span className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ background: `var(--color-${statusColors[item.status] || "user"}-bg)`, color: `var(--color-${statusColors[item.status] || "user"}-text)` }}>
              {item.status}
            </span>
          </td>
          <td>{item.totalCount ?? 0}</td>
          <td>{item.validCount ?? 0}</td>
          <td>{item.warningCount ?? 0}</td>
          <td>{item.invalidCount ?? 0}</td>
          <td className="max-w-72 truncate" title={item.error || ""}>{item.error || ""}</td>
          <td>{item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : ""}</td>
          <td>
            <button type="button" className="action-button mr-2" onClick={() => setViewId(item.id)}>Xem</button>
            <button type="button" className="action-button mr-2"
              disabled={loading || approvingId !== null || validatingId !== null || !validatableStatuses.has(item.status)}
              onClick={() => revalidate(item)}>
              {validatingId === item.id ? "Đang gửi..." : "Validate"}
            </button>
            <button type="button" className="action-button"
              disabled={loading || approvingId !== null || validatingId !== null || !["VALIDATE_SUCCEEDED", "VALIDATE_FAILED"].includes(item.status) || !/^\d+$/.test(String(item.id))}
              onClick={() => approve(item)}>
              {approvingId === item.id ? "Đang gửi..." : "Approve"}
            </button>
            {["VALIDATE_SUCCEEDED", "VALIDATE_FAILED"].includes(item.status) && Number(item.warningCount) > 0 && (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={acceptedWarnings[item.id] === true} disabled={approvingId !== null}
                  onChange={e => setAcceptedWarnings(c => ({ ...c, [item.id]: e.target.checked }))} />
                Chấp nhận áp dụng cả dòng WARNING
              </label>
            )}
          </td>
        </tr>)}</tbody>
      </table>
    </div>

    {!loading && imports.length === 0 && <p className="mt-4 text-sm text-[var(--color-text-secondary)]">Không có import nào.</p>}

    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm text-[var(--color-text-secondary)]">Mỗi trang</span>
        <select className="table-input w-20" value={size} onChange={e => { setSize(Number(e.target.value)); setPage(0); }}>
          {pageSizes.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
      </div>
      <div className="flex gap-2">
        <button className="action-button" disabled={loading || page === 0} onClick={() => setPage(v => v - 1)}>Trước</button>
        <span className="text-sm">Trang {page + 1} / {Math.max(1, totalPages)}</span>
        <button className="action-button" disabled={loading || page >= totalPages - 1} onClick={() => setPage(v => v + 1)}>Sau</button>
      </div>
    </div>

    {viewId !== null && <BalanceUpdateImportDetail key={viewId} importId={viewId} onClose={() => { setViewId(null); setReload(v => v + 1); }} />}
  </section>;
}
