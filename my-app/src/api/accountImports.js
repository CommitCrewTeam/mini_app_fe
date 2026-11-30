import { request } from "./client";

const baseUrl = "/auth_service/api/v1/auth/accounts/import";

export const accountImportApi = {
  async import(file) {
    const body = new FormData();
    body.append("file", file);
    const response = await request(baseUrl, { method: "POST", body });
    if (!response?.success) throw new Error(response?.message || "Không thể import account.");
    return response.data;
  },
};
