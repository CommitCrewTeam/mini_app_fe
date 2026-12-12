import { request } from "./client";

const baseUrl = "/deb_cred_service/api/v1/balance-updates";
const workerBaseUrl = "/deb_cred_worker_service/api/v1/balance-updates/attempts";

async function call(path, options) {
  const response = await request(`${baseUrl}${path}`, options);
  if (!response?.success) throw new Error(response?.message || "Không thể xử lý yêu cầu balance update.");
  return response.data;
}

async function callWorker(path, options) {
  const response = await request(`${workerBaseUrl}${path}`, options);
  if (!response?.success) throw new Error(response?.message || "Không thể lấy dữ liệu xử lý debit/credit.");
  return response.data;
}

export const balanceUpdateApi = {
  upload(file) {
    const body = new FormData();
    body.append("file", file);
    return call("/imports", { method: "POST", body });
  },
  list(page = 0, size = 20, filters = [], signal) {
    return call(`/imports/list?page=${page}&size=${size}`, {
      method: "POST",
      body: { filters: JSON.stringify(filters) },
      signal,
    });
  },
  detail: (id, page = 0, size = 20, signal) =>
    call(`/imports/${encodeURIComponent(id)}?page=${page}&size=${size}`, { signal }),
  stat: (id, signal) => call(`/imports/${encodeURIComponent(id)}/stat`, { signal }),
  validate: id => call(`/imports/${encodeURIComponent(id)}/validate`, { method: "POST" }),
  approve: (id, warningSkip = false) =>
    call(`/imports/${encodeURIComponent(id)}/approve`, { method: "POST", body: { warningSkip } }),
  attempts: (importId, page = 0, size = 20, signal) =>
    callWorker(`?importId=${encodeURIComponent(importId)}&page=${page}&size=${size}`, { signal }),
};
