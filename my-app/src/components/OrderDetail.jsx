import { useEffect, useRef } from "react";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const statusColors = {
  PENDING: "warning",
  AWAITING_PAYMENT: "warning",
  PAYMENT_PROCESSING: "warning",
  CONFIRMED: "success",
  CANCELLED: "danger",
};
const date = value => value ? new Date(value).toLocaleString("vi-VN") : "—";

export default function OrderDetail({ order, onClose }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    element.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  const items = order.items || [];
  const color = statusColors[order.status] || "user";

  return <dialog ref={dialog} aria-labelledby="order-detail-title" onCancel={onClose}
    className="rounded-xl border border-[var(--color-border)] p-6 shadow-xl backdrop:bg-black/50"
    style={{ margin: "auto", width: "min(900px, 95vw)", maxHeight: "90vh", overflow: "auto", background: "var(--color-bg)", color: "var(--color-text-primary)" }}>
    <div className="flex items-center justify-between gap-4 mb-4">
      <h2 id="order-detail-title" className="text-xl font-semibold">Chi tiết đơn hàng #{order.id}</h2>
      <button type="button" className="action-button" onClick={onClose} autoFocus>Đóng</button>
    </div>

    <dl className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
      <div><dt>Order ID</dt><dd>{order.id}</dd></div>
      <div><dt>Khách hàng</dt><dd>{order.customerId}</dd></div>
      <div><dt>Trạng thái</dt><dd>
        <span className="rounded-full px-3 py-1 text-xs font-semibold"
          style={{ background: `var(--color-${color}-bg)`, color: `var(--color-${color}-text)` }}>{order.status}</span>
      </dd></div>
      <div><dt>Batch</dt><dd>{order.batchId ?? "—"}</dd></div>
      <div><dt>Tổng tiền</dt><dd className="tabular-nums">{currency.format(order.totalAmount)}</dd></div>
      <div><dt>Phí ship</dt><dd className="tabular-nums">{currency.format(order.shippingFee)}</dd></div>
      <div><dt>Ngày tạo</dt><dd>{date(order.createdAt)}</dd></div>
      <div><dt>Cập nhật</dt><dd>{date(order.updatedAt)}</dd></div>
    </dl>

    <p className="mb-4 whitespace-pre-wrap break-words">Lỗi: {order.error || "Không có"}</p>

    <h3 className="text-lg font-semibold mb-2">Sản phẩm</h3>
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead><tr>
          <th>Product ID</th><th className="text-right">Số lượng</th>
          <th className="text-right">Đơn giá</th><th className="text-right">Thành tiền</th>
        </tr></thead>
        <tbody>{items.map((item, index) => <tr key={`${item.productId}-${index}`}>
          <td>{item.productId}</td>
          <td className="text-right tabular-nums">{item.quantity}</td>
          <td className="text-right tabular-nums">{currency.format(item.unitPrice)}</td>
          <td className="text-right tabular-nums">{currency.format(item.unitPrice * item.quantity)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {items.length === 0 && <p className="mt-2 text-sm text-[var(--color-text-secondary)]">Đơn hàng không có sản phẩm.</p>}
  </dialog>;
}
