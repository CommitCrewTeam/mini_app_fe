import { request } from "./client";

export const DEMO_UNIT_PRICE = 1000;

export function phonePrice(phone) {
  const value = phone.detail?.price;
  if (value === undefined || value === null || value === "") return null;
  const price = Number(value);
  return Number.isSafeInteger(price) && price > 0 ? price : null;
}

export const shopApi = {
  async list(signal) {
    const result = await request("/inventory_service/api/v1/phones", { signal, token: null });
    if (result?.success === false || !Array.isArray(result?.data)) {
      throw new Error(result?.message || "Không thể tải sản phẩm.");
    }
    return result.data;
  },
  async listAccounts(signal) {
    // Demo shop is public: never attach a token or try a refresh for the customer picker.
    const result = await request("/auth_service/api/v1/users", { signal, token: null });
    if (result?.success === false || !Array.isArray(result?.data)) {
      throw new Error(result?.message || "Không thể tải danh sách khách hàng.");
    }
    return result.data;
  },
  async order(phone, quantity = 1, accountId) {
    if (!accountId) {
      throw new Error("Vui lòng chọn khách hàng.");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > phone.stock) {
      throw new Error("Số lượng mua phải từ 1 đến số lượng tồn kho.");
    }
    const result = await request("/order_service/api/v1/orders", {
      method: "POST",
      token: null,
      body: {
        accountId,
        shippingFee: 0,
        items: [{ productId: String(phone.id), quantity, unitPrice: phonePrice(phone) ?? DEMO_UNIT_PRICE }],
      },
    });
    if (result?.success === false || !result?.data?.id) {
      throw new Error(result?.message || "Chưa nhận được mã đơn hàng.");
    }
    return result.data;
  },
};
