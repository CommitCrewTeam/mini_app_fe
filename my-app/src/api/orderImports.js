import { request } from "./client";

const baseUrl = "/order_service/api/v1/orders/imports";

async function call(path, options) {
  const response = await request(`${baseUrl}${path}`, options);
  if (!response?.success) throw new Error(response?.message || "Không thể xử lý yêu cầu import đơn hàng.");
  return response.data;
}

export const orderImportApi = {
  list: (page = 0, size = 20, signal) => call(`?page=${page}&size=${size}`, { signal }),
  detail: (id, page = 0, size = 20, signal) => call(`/${encodeURIComponent(id)}?page=${page}&size=${size}`, { signal }),
  upload(file) {
    const body = new FormData();
    body.append("file", file);
    return call("", { method: "POST", body });
  },
  approve: id => call(`/${encodeURIComponent(id)}/approve`, { method: "POST" }),
  execute: id => call(`/${encodeURIComponent(id)}/execute`, { method: "POST" }),
};
