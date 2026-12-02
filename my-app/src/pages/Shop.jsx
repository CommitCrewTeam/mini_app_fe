import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Smartphone, ShoppingBag, RefreshCw } from "lucide-react";
import { DEMO_UNIT_PRICE, phonePrice, shopApi } from "../api/shop";
import "./Shop.css";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

export default function Shop() {
  const [phones, setPhones] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [order, setOrder] = useState(null);
  const [buying, setBuying] = useState(null);
  const [reload, setReload] = useState(0);
  const [quantities, setQuantities] = useState({});
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    shopApi.list(controller.signal).then(data => {
      if (!controller.signal.aborted) setPhones(data);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const controller = new AbortController();
    setAccountsLoading(true);
    setAccountsError("");
    shopApi.listAccounts(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setAccounts(data);
      setSelectedAccountId(current => data.some(account => account.id === current) ? current : data[0]?.id || "");
    }).catch(error => {
      if (!controller.signal.aborted) setAccountsError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setAccountsLoading(false);
    });
    return () => controller.abort();
  }, [reload]);

  async function buy(phone) {
    if (submitting.current || !phone.active || phone.stock <= 0) return;
    if (!selectedAccountId) {
      setOrderError("Vui lòng chọn khách hàng trước khi đặt hàng.");
      return;
    }
    const quantity = Number(quantities[phone.id] ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > phone.stock) return;
    submitting.current = true;
    setBuying(phone.id);
    setOrderError("");
    setOrder(null);
    try {
      setOrder(await shopApi.order(phone, quantity, selectedAccountId));
    } catch (error) {
      const uncertain = error instanceof TypeError || error.name === "TimeoutError" || error.status >= 500;
      setOrderError(uncertain ? `${error.message} Hãy kiểm tra đơn trước khi đặt lại.` : error.message);
    } finally {
      submitting.current = false;
      setBuying(null);
    }
  }

  return <div className="shop-page">
    <header className="shop-header">
      <Link className="shop-brand" to="/shop"><ShoppingBag size={24} /> Mini Shop</Link>
      <Link to="/">Quản lý kho</Link>
    </header>
    <main className="shop-content">
      <section className="shop-intro">
        <div><p className="shop-eyebrow">ĐIỆN THOẠI</p><h1>Chọn máy bạn thích.</h1>
          <p>Xem sản phẩm, kiểm tra tồn kho và đặt hàng chỉ với một lần bấm.</p></div>
        <button className="shop-refresh" disabled={loading || accountsLoading} onClick={() => setReload(value => value + 1)}>
          <RefreshCw size={17} /> {loading || accountsLoading ? "Đang tải…" : "Làm mới kho"}
        </button>
      </section>
      <p className="shop-note">Trang đặt thử · Chọn số lượng trước khi đặt · Phí giao hàng 0đ</p>
      <section className="shop-customer" aria-label="Chọn khách hàng">
        <label className="shop-customer-label" htmlFor="shop-customer-select">Khách hàng</label>
        <select
          id="shop-customer-select"
          aria-label="Chọn khách hàng"
          className="shop-customer-select"
          value={selectedAccountId}
          disabled={accountsLoading || accounts.length === 0}
          onChange={event => setSelectedAccountId(event.target.value)}
        >
          {accountsLoading && <option value="">Đang tải khách hàng…</option>}
          {!accountsLoading && accounts.length === 0 && <option value="">{accountsError ? "Chưa tải được khách hàng" : "Không có khách hàng"}</option>}
          {!accountsLoading && accounts.length > 0 && <option value="">-- Chọn khách hàng --</option>}
          {accounts.map(account => (
            <option key={account.id} value={account.id}>
              {account.username}{account.active ? "" : " (không hoạt động)"}
            </option>
          ))}
        </select>
        {accountsError && <p role="alert" className="shop-unavailable">{accountsError}</p>}
      </section>
      {order && <div role="status" className="shop-message shop-success">
        <strong>Đã tiếp nhận đơn #{order.id}</strong>
        <p>Trạng thái: {order.status || "PENDING"}. Đơn đang chờ xử lý, chưa xác nhận giữ hàng. Bấm “Làm mới kho” để xem tồn kho mới nhất.</p>
      </div>}
      {orderError && <div role="alert" className="shop-message shop-error">{orderError}</div>}
      {loadError ? <div role="alert" className="shop-message shop-error">{loadError} Bấm “Làm mới kho” để thử lại.</div>
        : loading ? <p role="status" className="shop-empty">Đang tải sản phẩm…</p>
        : phones.length === 0 ? <p className="shop-empty">Kho chưa có sản phẩm.</p>
        : <section className="shop-grid" aria-label="Sản phẩm">
          {phones.map(phone => {
            const detail = phone.detail || {};
            const name = detail.name || phone.name || phone.key || `Điện thoại #${phone.id}`;
            const price = phonePrice(phone);
            const available = phone.active && phone.stock > 0;
            const quantity = quantities[phone.id] ?? 1;
            const validQuantity = Number.isInteger(Number(quantity)) && Number(quantity) >= 1 && Number(quantity) <= phone.stock;
            return <article className="shop-card" key={phone.id}>
              <div className="shop-product-visual"><Smartphone size={76} strokeWidth={1.2} aria-hidden="true" />
                <span>{detail.brand || "Điện thoại"}</span></div>
              <div className="shop-card-body">
                <h2>{name}</h2>
                <p className="shop-specs">{[detail.storage, detail.color].filter(Boolean).join(" · ") || "Thông tin đang cập nhật"}</p>
                <p className="shop-price">{currency.format(price ?? DEMO_UNIT_PRICE)}</p>
                {price === null && <p className="shop-demo-price">Giá đặt thử · sản phẩm chưa có giá hợp lệ</p>}
                <p className="shop-stock">Tồn kho: {phone.stock} sản phẩm</p>
                {!phone.active && <p className="shop-unavailable">Chưa mở bán — cần bật mở bán trong kho.</p>}
                <label className="shop-quantity" htmlFor={`quantity-${phone.id}`}>Số lượng mua
                  <input id={`quantity-${phone.id}`} aria-label={`Số lượng mua ${name}`} type="number" min="1" max={phone.stock} step="1"
                    value={quantity} disabled={!available || buying !== null}
                    onChange={event => setQuantities(values => ({ ...values, [phone.id]: event.target.value }))} />
                </label>
                {available && !validQuantity && <p className="shop-unavailable">Nhập số nguyên từ 1 đến {phone.stock}.</p>}
                <button className="shop-buy" disabled={!available || !validQuantity || buying !== null || !selectedAccountId} onClick={() => buy(phone)} aria-label={`Đặt hàng ${name}`}>
                  <ShoppingBag size={17} /> {buying === phone.id ? "Đang gửi đơn…" : !phone.active ? "Chưa mở bán" : phone.stock <= 0 ? "Hết hàng" : "Đặt hàng"}
                </button>
              </div>
            </article>;
          })}
        </section>}
    </main>
  </div>;
}
