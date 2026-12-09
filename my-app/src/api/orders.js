import { request } from "./client";

const baseUrl = "/order_service/api/v1/orders";

async function call(path, options) {
  const response = await request(`${baseUrl}${path}`, options);
  if (!response?.success) throw new Error(response?.message || "Không thể tải danh sách đơn hàng.");
  return response.data;
}

// Filters follow the backend contract: [{ field, operator, value | values }].
// POST body is { filters: JSON.stringify(filters) } with page/size as query params.
function search({ page = 0, size = 20, filters = [], signal } = {}) {
  return call(`/search?page=${page}&size=${size}`, {
    method: "POST",
    body: { filters: JSON.stringify(filters) },
    signal,
  });
}

function executeSingleAfterCreation(orderId) {
  return call(`/executeSingleAfterCreation?orderId=${orderId}`, { method: "POST" });
}

export const orderApi = { search, executeSingleAfterCreation };
