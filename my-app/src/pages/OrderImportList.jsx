import { useEffect, useRef, useState } from "react";
import { orderImportApi } from "../api/orderImports";
import OrderImportDetail from "../components/OrderImportDetail";

const statusColors = {
  PENDING: "warning", UPLOAD_IN_PROGRESS: "warning", APPROVE_IN_PROGRESS: "warning",
  APPROVE_SUCCEEDED: "success",
  UPLOAD_FAILED: "danger", APPROVE_FAILED: "danger",
};
const pageSizes = [10, 20, 50];

export default function OrderImportList() {
  const [imports, setImports] = useState([]);
  const [viewId, setViewId] = useState(null);
  const [totalElements, setTotalElements] = useState(0);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [approvingId, setApprovingId] = useState(null);
  const [executingId, setExecutingId] = useState(null);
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
    orderImportApi.list(page, size, controller.signal).then(data => {
      if (disposed) return;
      setImports(data?.content || []);
      setTotalElements(Number(data?.totalElements || 0));
      if (data?.content?.some(item => String(item.status).endsWith("_IN_PROGRESS"))) {
        refreshTimer = setTimeout(() => setReload(value => value + 1), 3000);
      }
    }).catch(err => {
      if (!disposed && err.name !== "AbortError") setError(err.message);
    }).finally(() => {
      clearTimeout(timeout);
      if (!disposed) setLoading(false);
    });
    return () => { disposed = true; controller.abort(); clearTimeout(timeout); clearTimeout(refreshTimer); };
  }, [page, size, reload]);

  const totalPages = totalElements > 0 ? Math.ceil(totalElements / size) : 0;
  const canApprove = status => status === "PENDING" || status === "APPROVE_FAILED";
  const canExecute = status => status === "APPROVE_SUCCEEDED" || status === "APPROVE_FAILED";

  async function approve(item) {
    if (submitting.current || !canApprove(item.status) || !/^\d+$/.test(String(item.id))) return;
    submitting.current = true;
    setApprovingId(item.id);
    setActionError("");
    setNotice("");
    try {
      await orderImportApi.approve(item.id);
      setImports(current => current.map(row => row.id === item.id ? { ...row, status: "APPROVE_IN_PROGRESS" } : row));
      setNotice(`Đã gửi yêu cầu approve order import #${item.id}.`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      submitting.current = false;
      setApprovingId(null);
      setReload(value => value + 1);
    }
  }

  async function execute(item) {
    if (submitting.current || !canExecute(item.status) || !/^\d+$/.test(String(item.id))) return;
    submitting.current = true;
    setExecutingId(item.id);
    setActionError("");
    setNotice("");
    try {
      const result = await orderImportApi.execute(item.id);
      const pendingOrders = Number(result?.pendingOrders || 0);
      setNotice(pendingOrders > 0
        ? `Đã gửi execute cho ${pendingOrders} đơn PENDING của import #${item.id}. Hệ thống đang chạy lại giữ kho/thanh toán.`
        : `Import #${item.id} không có đơn PENDING để execute.`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      submitting.current = false;
      setExecutingId(null);
      setReload(value => value + 1);
    }
  }

  return <section className="panel">
    <p className="mt-1 mb-1 text-[var(--color-text-secondary)]">Danh sách các lần import đơn hàng theo batch (CSV).</p>
    <p className="mb-4 text-sm text-[var(--color-text-secondary)]">Execute chạy lại các đơn còn <strong>PENDING</strong> của import: giữ kho, tạo thanh toán hoặc huỷ đơn.</p>
    {error && <p role="alert" className="text-red-600 mb-3">{error}</p>}
    {actionError && <p role="alert" className="text-red-600 mb-3">{actionError}</p>}
    {notice && <p role="status" className="mb-3 text-[var(--color-success-text)]">{notice}</p>}

    <div className="flex flex-wrap items-end gap-3 mb-4">
      <button className="action-button" onClick={() => setReload(value => value + 1)} disabled={loading}>Tải lại</button>
      <span className="text-sm text-[var(--color-text-secondary)]">{totalElements} kết quả</span>
    </div>

    <div className="overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>Import ID</th><th>File</th><th>Trạng thái</th><th>Lỗi</th><th>Ngày tạo</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
        <tbody>{imports.map(item => <tr key={item.id}>
          <td>{item.id}</td>
          <td className="max-w-64 truncate" title={item.name || ""}>{item.name || "—"}</td>
          <td><span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ background: `var(--color-${statusColors[item.status] || "user"}-bg)`, color: `var(--color-${statusColors[item.status] || "user"}-text)` }}>{item.status}</span></td>
          <td className="max-w-72 truncate" title={item.error || ""}>{item.error || ""}</td>
          <td>{item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : ""}</td>
          <td>{item.updatedAt ? new Date(item.updatedAt).toLocaleString("vi-VN") : ""}</td>
          <td>
            <button type="button" className="action-button mr-2" aria-label={`Xem import #${item.id}`} onClick={() => setViewId(item.id)}>Xem</button>
            <button type="button" className="action-button mr-2" aria-label={`Approve import #${item.id}`}
              disabled={loading || approvingId !== null || executingId !== null || !canApprove(item.status) || !/^\d+$/.test(String(item.id))}
              onClick={() => approve(item)}>{approvingId === item.id ? "Đang gửi…" : "Approve"}</button>
            <button type="button" className="action-button" aria-label={`Execute import #${item.id}`}
              disabled={loading || approvingId !== null || executingId !== null || !canExecute(item.status) || !/^\d+$/.test(String(item.id))}
              onClick={() => execute(item)}>{executingId === item.id ? "Đang gửi…" : "Execute"}</button>
          </td>
        </tr>)}</tbody>
      </table>
    </div>

    {!loading && imports.length === 0 && <p className="mt-4 text-sm text-[var(--color-text-secondary)]">Chưa có batch import nào.</p>}

    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm text-[var(--color-text-secondary)]">Mỗi trang</span>
        <select className="table-input w-20" aria-label="Mỗi trang" value={size} onChange={event => { setSize(Number(event.target.value)); setPage(0); }}>
          {pageSizes.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>
      <div className="flex gap-2">
        <button className="action-button" disabled={loading || page === 0} onClick={() => setPage(value => value - 1)}>Trước</button>
        <span className="text-sm">Trang {page + 1} / {Math.max(1, totalPages)}</span>
        <button className="action-button" disabled={loading || page >= totalPages - 1} onClick={() => setPage(value => value + 1)}>Sau</button>
      </div>
    </div>

    {viewId !== null && <OrderImportDetail key={viewId} importId={viewId} onClose={() => { setViewId(null); setReload(value => value + 1); }} />}
  </section>;
}
