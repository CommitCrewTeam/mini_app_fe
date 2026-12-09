import { useEffect, useState } from "react";
import { orderApi } from "../api/orders";
import OrderDetail from "../components/OrderDetail";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const statusColors = {
  PENDING: "warning",
  AWAITING_PAYMENT: "warning",
  PAYMENT_PROCESSING: "warning",
  CONFIRMED: "success",
  CANCELLED: "danger",
};
const pendingStatuses = ["PENDING"];
const processedStatuses = ["AWAITING_PAYMENT", "PAYMENT_PROCESSING", "CONFIRMED", "CANCELLED"];
const pageSizes = [10, 20, 50];
const emptyFilters = { id: "", customerId: "", batchId: "", status: "" };

function buildFilters(values, tab) {
  const filters = [];
  if (/^\d+$/.test(values.id.trim())) {
    filters.push({ field: "id", operator: "EQ", value: values.id.trim() });
  }
  if (/^\d+$/.test(values.customerId.trim())) {
    filters.push({ field: "customerId", operator: "EQ", value: values.customerId.trim() });
  }
  if (/^\d+$/.test(values.batchId.trim())) {
    filters.push({ field: "batchId", operator: "EQ", value: values.batchId.trim() });
  }
  if (tab === "pending") {
    filters.push({ field: "status", operator: "EQ", value: "PENDING" });
  } else if (values.status) {
    filters.push({ field: "status", operator: "EQ", value: values.status });
  } else {
    filters.push({ field: "status", operator: "NE", value: "PENDING" });
  }
  return filters;
}

function itemsText(items) {
  if (!items?.length) return "—";
  return items.map(item => `${item.productId} × ${item.quantity}`).join(", ");
}

function itemsTitle(items) {
  if (!items?.length) return "";
  return items
    .map(item => `${item.productId}: ${item.quantity} × ${currency.format(item.unitPrice)}`)
    .join("\n");
}

export default function Orders() {
  const [tab, setTab] = useState("pending");
  const [orders, setOrders] = useState([]);
  const [totalElements, setTotalElements] = useState(0);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [draft, setDraft] = useState({ ...emptyFilters, status: "PENDING" });
  const [filters, setFilters] = useState(buildFilters({ ...emptyFilters, status: "PENDING" }, "pending"));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [executing, setExecuting] = useState(new Set());
  const [viewOrder, setViewOrder] = useState(null);

  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setError("");
    orderApi.search({ page, size, filters, signal: controller.signal }).then(data => {
      if (disposed) return;
      setOrders(data?.content || []);
      setTotalElements(Number(data?.totalElements || 0));
    }).catch(err => {
      if (!disposed && err.name !== "AbortError") setError(err.message);
    }).finally(() => {
      clearTimeout(timeout);
      if (!disposed) setLoading(false);
    });
    return () => { disposed = true; controller.abort(); clearTimeout(timeout); };
  }, [page, size, filters, reload]);

  const totalPages = totalElements > 0 ? Math.ceil(totalElements / size) : 0;
  const statusOptions = tab === "pending" ? pendingStatuses : processedStatuses;

  function applyFilters(event) {
    event.preventDefault();
    setFilters(buildFilters(draft, tab));
    setPage(0);
  }

  function clearFilters() {
    const nextDraft = tab === "pending"
      ? { ...emptyFilters, status: "PENDING" }
      : { ...emptyFilters };
    setDraft(nextDraft);
    setFilters(buildFilters(nextDraft, tab));
    setPage(0);
  }

  function changeTab(next) {
    const nextDraft = tab === next ? draft : (next === "pending"
      ? { ...emptyFilters, id: draft.id, customerId: draft.customerId, batchId: draft.batchId, status: "PENDING" }
      : { ...emptyFilters, id: draft.id, customerId: draft.customerId, batchId: draft.batchId, status: "" });
    setTab(next);
    setDraft(nextDraft);
    setFilters(buildFilters(nextDraft, next));
    setPage(0);
  }

  function change(field, value) {
    setDraft(current => ({ ...current, [field]: value }));
  }

  async function executeOrder(orderId) {
    setExecuting(prev => new Set(prev).add(orderId));
    try {
      await orderApi.executeSingleAfterCreation(orderId);
      setReload(value => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setExecuting(prev => {
        const next = new Set(prev);
        next.delete(orderId);
        return next;
      });
    }
  }

  return <section className="panel">
    <p className="mt-1 mb-4 text-[var(--color-text-secondary)]">Tra cứu đơn hàng với bộ lọc theo mã đơn, khách hàng, batch và trạng thái.</p>

    <div className="flex gap-2 mb-4">
      <button type="button" className={`action-button ${tab === "pending" ? "font-semibold" : ""}`}
        onClick={() => changeTab("pending")} disabled={loading}>Chưa xử lý</button>
      <button type="button" className={`action-button ${tab === "processed" ? "font-semibold" : ""}`}
        onClick={() => changeTab("processed")} disabled={loading}>Đã xử lý</button>
    </div>

    <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3 mb-4">
      <label className="flex flex-col gap-1">Mã đơn
        <input className="table-input w-32" aria-label="Mã đơn" inputMode="numeric" value={draft.id}
          onChange={event => change("id", event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">Khách hàng
        <input className="table-input w-32" aria-label="Khách hàng" inputMode="numeric" value={draft.customerId}
          onChange={event => change("customerId", event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">Batch
        <input className="table-input w-32" aria-label="Batch" inputMode="numeric" value={draft.batchId}
          onChange={event => change("batchId", event.target.value)} />
      </label>
      {tab === "processed" && <label className="flex flex-col gap-1">Trạng thái
        <select className="table-input w-48" aria-label="Trạng thái" value={draft.status}
          onChange={event => change("status", event.target.value)}>
          <option value="">— Tất cả đã xử lý —</option>
          {statusOptions.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>}
      {tab === "pending" && <input type="hidden" value="PENDING" />}
      <button type="submit" className="action-button" disabled={loading}>Lọc</button>
      <button type="button" className="action-button" disabled={loading} onClick={clearFilters}>Xoá lọc</button>
      <button type="button" className="action-button" disabled={loading} onClick={() => setReload(value => value + 1)}>Tải lại</button>
      <span className="text-sm text-[var(--color-text-secondary)]">{totalElements} kết quả</span>
    </form>

    {error && <p role="alert" className="text-red-600 mb-3">{error}</p>}
    {loading && <p role="status" className="mb-3 text-sm text-[var(--color-text-secondary)]">Đang tải đơn hàng...</p>}

    <div className="overflow-x-auto">
      <table className="data-table">
        <thead><tr>
          <th>Order ID</th><th>Khách hàng</th><th>Trạng thái</th><th>Sản phẩm</th>
          <th className="text-right">Tổng tiền</th><th className="text-right">Phí ship</th>
          <th>Batch</th><th>Lỗi</th><th>Ngày tạo</th><th>Cập nhật</th>
          <th>Thao tác</th>
        </tr></thead>
        <tbody>{orders.map(order => <tr key={order.id}>
          <td>{order.id}</td>
          <td>{order.customerId}</td>
          <td><span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ background: `var(--color-${statusColors[order.status] || "user"}-bg)`, color: `var(--color-${statusColors[order.status] || "user"}-text)` }}>{order.status}</span></td>
          <td className="max-w-64 truncate" title={itemsTitle(order.items)}>{itemsText(order.items)}</td>
          <td className="text-right tabular-nums">{currency.format(order.totalAmount)}</td>
          <td className="text-right tabular-nums">{currency.format(order.shippingFee)}</td>
          <td>{order.batchId ?? "—"}</td>
          <td className="max-w-72 truncate" title={order.error || ""}>{order.error || ""}</td>
          <td>{order.createdAt ? new Date(order.createdAt).toLocaleString("vi-VN") : ""}</td>
          <td>{order.updatedAt ? new Date(order.updatedAt).toLocaleString("vi-VN") : ""}</td>
          <td className="whitespace-nowrap">
            <button type="button" className="action-button mr-2" aria-label={`Xem đơn hàng #${order.id}`}
              onClick={() => setViewOrder(order)}>Xem</button>
            {tab === "pending" && <button type="button" className="action-button" disabled={executing.has(order.id)}
              onClick={() => executeOrder(order.id)}>
              {executing.has(order.id) ? "Đang chạy..." : "Thực thi"}
            </button>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>

    {!loading && orders.length === 0 && <p className="mt-4 text-sm text-[var(--color-text-secondary)]">Không có đơn hàng nào phù hợp với bộ lọc hiện tại.</p>}

    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm text-[var(--color-text-secondary)]">Mỗi trang</span>
        <select className="table-input w-20" aria-label="Mỗi trang" value={size}
          onChange={event => { setSize(Number(event.target.value)); setPage(0); }}>
          {pageSizes.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>
      <div className="flex gap-2">
        <button className="action-button" disabled={loading || page === 0} onClick={() => setPage(value => value - 1)}>Trước</button>
        <span className="text-sm">Trang {page + 1} / {Math.max(1, totalPages)}</span>
        <button className="action-button" disabled={loading || page >= totalPages - 1} onClick={() => setPage(value => value + 1)}>Sau</button>
      </div>
    </div>

    {viewOrder && <OrderDetail key={viewOrder.id} order={viewOrder} onClose={() => setViewOrder(null)} />}
  </section>;
}