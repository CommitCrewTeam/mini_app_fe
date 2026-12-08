import { useEffect, useRef, useState } from "react";
import { orderImportApi } from "../api/orderImports";
import OrderImportDetail from "../components/OrderImportDetail";

const running = new Set(["UPLOAD_IN_PROGRESS", "APPROVE_IN_PROGRESS"]);
const statusColors = {
  PENDING: "warning", UPLOAD_IN_PROGRESS: "warning", APPROVE_IN_PROGRESS: "warning",
  APPROVE_SUCCEEDED: "success",
  UPLOAD_FAILED: "danger", APPROVE_FAILED: "danger",
};

export default function OrderImports() {
  const [file, setFile] = useState(null);
  const [lookup, setLookup] = useState("");
  const [importId, setImportId] = useState("");
  const [viewId, setViewId] = useState(null);
  const [stat, setStat] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!importId || busy) return;
    let disposed = false;
    let timer;
    let controller;
    async function refresh() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      setLoading(true);
      try {
        const data = await orderImportApi.detail(importId, 0, 1, controller.signal);
        if (disposed) return;
        setStat(data?.header || null);
        setUpdatedAt(new Date());
        if (running.has(data?.header?.status)) timer = setTimeout(refresh, 3000);
      } catch (err) {
        if (!disposed) setError(err.name === "AbortError" ? "Tra cứu quá thời gian. Hãy tải lại." : err.message);
      } finally {
        clearTimeout(timeout);
        if (!disposed) setLoading(false);
      }
    }
    refresh();
    return () => { disposed = true; clearTimeout(timer); controller?.abort(); };
  }, [importId, reload, busy]);

  async function upload(event) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!file || !file.name.toLowerCase().endsWith(".csv") || file.size === 0) {
      setError("Vui lòng chọn file .csv có dữ liệu.");
      return;
    }
    inFlight.current = true;
    setBusy("upload");
    setError("");
    setNotice("");
    try {
      const id = await orderImportApi.upload(file);
      setImportId(String(id));
      setLookup(String(id));
      setStat(null);
      setUpdatedAt(null);
      setNotice(`Đã nhận import #${id}. File đang được xử lý.`);
    } catch (err) {
      setError(err.message);
    } finally {
      inFlight.current = false;
      setBusy("");
    }
  }

  async function approve() {
    if (inFlight.current || !importId) return;
    inFlight.current = true;
    setBusy("approve");
    setError("");
    setNotice("");
    try {
      await orderImportApi.approve(importId);
      setStat(current => ({ ...current, status: "APPROVE_IN_PROGRESS" }));
      setNotice("Đã gửi yêu cầu approve batch đơn hàng.");
    } catch (err) {
      setError(err.message);
    } finally {
      inFlight.current = false;
      setBusy("");
    }
  }

  function findImport(event) {
    event.preventDefault();
    const id = lookup.trim();
    if (!/^[1-9]\d*$/.test(id)) {
      setError("Import ID phải là số nguyên dương.");
      return;
    }
    setImportId(id);
    setStat(null);
    setUpdatedAt(null);
    setError("");
    setNotice("");
    setReload(value => value + 1);
  }

  const canApprove = stat?.status === "PENDING" || stat?.status === "APPROVE_FAILED";

  return <div className="space-y-6">
    <section className="panel">
      <p className="mt-1 mb-6 text-[var(--color-text-secondary)]">Tải file CSV để tạo batch đơn hàng. Mỗi dòng là 1 đơn hàng (1 sản phẩm). Sau khi upload xong, approve để tạo đơn và chạy luồng đặt hàng bất đồng bộ.</p>
      <form onSubmit={upload} className="space-y-4">
        <label className="flex flex-col gap-2">File CSV
          <input className="table-input w-full" type="file" accept=".csv,text/csv" required disabled={!!busy}
            onChange={event => setFile(event.target.files?.[0] || null)} />
        </label>
        <button className="action-button" type="submit" disabled={!!busy || !file}>{busy === "upload" ? "Đang tải lên…" : "Tải lên và import"}</button>
      </form>
    </section>

    {error && <p role="alert" className="text-red-600">{error}</p>}
    {notice && <p role="status" className="text-[var(--color-success-text)]">{notice}</p>}

    <section className="panel" aria-labelledby="order-import-stat-title">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h2 id="order-import-stat-title" className="text-lg font-semibold">Trạng thái import</h2>
          <p className="text-[var(--color-text-secondary)]">Tra cứu batch đã có hoặc theo dõi batch vừa tải lên.</p>
        </div>
        <form onSubmit={findImport} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">Import ID
            <input className="table-input w-44" inputMode="numeric" required value={lookup} disabled={!!busy}
              onChange={event => setLookup(event.target.value)} placeholder="VD: 123" />
          </label>
          <button className="action-button" disabled={!!busy}>Tra cứu</button>
          <button type="button" className="action-button" disabled={!!busy || loading || !importId} onClick={() => { setError(""); setReload(value => value + 1); }}>Tải lại</button>
        </form>
      </div>

      {importId && <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="text-sm">Import #{importId}</p>
        <button type="button" className="action-button" disabled={!stat} onClick={() => setViewId(importId)}>Xem chi tiết</button>
      </div>}

      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Import ID</th><th>Tên file</th><th>Trạng thái</th><th>Lỗi</th><th>Cập nhật</th></tr></thead>
          <tbody>{stat ? <tr>
            <td>{importId}</td>
            <td className="max-w-64 truncate" title={stat.name || ""}>{stat.name || ""}</td>
            <td><span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ background: `var(--color-${statusColors[stat.status] || "user"}-bg)`, color: `var(--color-${statusColors[stat.status] || "user"}-text)` }}>{stat.status}</span></td>
            <td className="max-w-72 truncate" title={stat.error || ""}>{stat.error || ""}</td>
            <td>{stat.updatedAt ? new Date(stat.updatedAt).toLocaleString("vi-VN") : ""}</td>
          </tr> : <tr><td colSpan={5} className="text-center text-[var(--color-text-secondary)]">{loading ? "Đang tải trạng thái…" : "Chưa có dữ liệu. Tải file hoặc nhập Import ID để tra cứu."}</td></tr>}</tbody>
        </table>
      </div>

      {stat && <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-[var(--color-text-secondary)]" role="status">
          {loading ? "Đang cập nhật…" : updatedAt ? `Cập nhật lúc ${updatedAt.toLocaleTimeString("vi-VN")}. ` : ""}
          {running.has(stat.status) && !error && "Tự cập nhật mỗi 3 giây khi job đang chạy."}
        </p>
        <button className="action-button" disabled={!!busy || loading || !canApprove} onClick={approve}>{busy === "approve" ? "Đang gửi…" : "Approve"}</button>
      </div>}

      {viewId !== null && <OrderImportDetail key={viewId} importId={viewId} onClose={() => { setViewId(null); setReload(value => value + 1); }} />}
    </section>

    <section className="panel" aria-labelledby="order-import-format-title">
      <h2 id="order-import-format-title" className="text-lg font-semibold">Định dạng file CSV</h2>
      <p className="mt-1 mb-4 text-[var(--color-text-secondary)]">Mỗi dòng là một đơn hàng 1 sản phẩm. <code>accountId</code> là ID tài khoản auth (số nguyên dương), <code>productId</code> là ID phone (số nguyên dương). Thay ID trong mẫu bằng ID thực tế của bạn.</p>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>accountId</th><th>productId</th><th>quantity</th><th>unitPrice</th><th>shippingFee</th><th>saga_step_fail</th></tr></thead>
          <tbody>
            <tr><td>1</td><td>2</td><td>2</td><td>1000</td><td>20000</td><td aria-label="Không giả lập lỗi"></td></tr>
            <tr><td>1</td><td>4</td><td>1</td><td>10000</td><td>15000</td><td>PAYMENT</td></tr>
            <tr><td>2</td><td>2</td><td>1</td><td>1000</td><td>20000</td><td>SHIPPING</td></tr>
            <tr><td>2</td><td>4</td><td>1</td><td>10000</td><td>15000</td><td>PAYMENT|SHIPPING</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-[var(--color-text-secondary)]">
        Cột thứ 6 <code>saga_step_fail</code> không bắt buộc. Để trống nếu không giả lập lỗi;
        dùng <code>PAYMENT</code>, <code>SHIPPING</code> hoặc <code>PAYMENT|SHIPPING</code> (viết hoa)
        để chọn bước cần giả lập lỗi. File cũ 5 cột vẫn được hỗ trợ. Giữ đúng thứ tự cột và dòng tiêu đề như mẫu.
      </p>
      <a className="action-button inline-flex mt-4" href={`${import.meta.env.BASE_URL}templates/order-import.csv`} download="order-import.csv">Tải CSV mẫu</a>
      <p className="mt-4 text-xs text-[var(--color-text-secondary)]">Sau khi approve, hệ thống tạo order PENDING và chạy tiếp luồng giữ kho/thanh toán bất đồng bộ như đặt hàng thường.</p>
    </section>
  </div>;
}
