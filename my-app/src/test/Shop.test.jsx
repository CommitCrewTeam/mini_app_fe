// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Shop from "../pages/Shop";
import { request } from "../api/client";

vi.mock("../api/client", () => ({ request: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const phone = { id: 7, key: "Pixel", active: true, stock: 5, detail: { price: 12000000 } };
const accounts = [{ id: "acc-1", username: "alice", active: true, roles: ["ROLE_USER"] }];
const show = () => render(<MemoryRouter><Shop /></MemoryRouter>);

function mockApi({ phones = [phone], users = accounts, orderResponse, orderError } = {}) {
  request.mockImplementation((url, options = {}) => {
    if (url === "/inventory_service/api/v1/phones") return Promise.resolve({ success: true, data: phones });
    if (url === "/auth_service/api/v1/users") return Promise.resolve({ success: true, data: users });
    if (url === "/order_service/api/v1/orders") {
      if (orderError) return Promise.reject(orderError);
      if (typeof orderResponse === "function") return orderResponse(options);
      return Promise.resolve({ success: true, data: orderResponse ?? { id: "order-123", status: "PENDING" } });
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  });
}

test("loads inventory/accounts and posts order with selected account_id", async () => {
  mockApi();
  show();
  await screen.findByRole("option", { name: "alice" });
  fireEvent.click(await screen.findByRole("button", { name: "Đặt hàng Pixel" }));
  await screen.findByText("Đã tiếp nhận đơn #order-123");

  expect(request).toHaveBeenCalledWith("/inventory_service/api/v1/phones", { signal: expect.any(AbortSignal), token: null });
  expect(request).toHaveBeenCalledWith("/auth_service/api/v1/users", { signal: expect.any(AbortSignal), token: null });
  expect(request).toHaveBeenCalledWith("/order_service/api/v1/orders", {
    method: "POST",
    token: null,
    body: { accountId: "acc-1", shippingFee: 0, items: [{ productId: "7", quantity: 1, unitPrice: 12000000 }] },
  });
  expect(screen.getByText("Tồn kho: 5 sản phẩm")).toBeTruthy();
});

test("disables ordering for inactive or sold out phones", async () => {
  mockApi({ phones: [{ ...phone, stock: 0 }, { ...phone, id: 8, key: "Inactive", active: false }] });
  show();
  await screen.findByRole("option", { name: "alice" });
  expect((await screen.findByRole("button", { name: "Đặt hàng Pixel" })).disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Đặt hàng Inactive" }).disabled).toBe(true);
});

test("sends selected quantity and blocks invalid quantities", async () => {
  mockApi({ orderResponse: { id: "multi", status: "PENDING" } });
  show();
  await screen.findByRole("option", { name: "alice" });
  const button = await screen.findByRole("button", { name: "Đặt hàng Pixel" });
  const input = screen.getByRole("spinbutton", { name: "Số lượng mua Pixel" });
  for (const value of ["0", "6", "1.5", ""]) {
    fireEvent.change(input, { target: { value } });
    expect(button.disabled).toBe(true);
  }
  fireEvent.change(input, { target: { value: "3" } });
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await screen.findByText("Đã tiếp nhận đơn #multi");
  const orderCall = request.mock.calls.find(([url]) => url === "/order_service/api/v1/orders");
  expect(orderCall[1].body.items[0].quantity).toBe(3);
});

test.each([undefined, 0, -1, "invalid"])("invalid price %s uses a positive demo price and prevents duplicate orders", async (price) => {
  let finish;
  mockApi({
    phones: [{ ...phone, detail: { price } }],
    orderResponse: () => new Promise(resolve => { finish = resolve; }),
  });
  show();
  await screen.findByRole("option", { name: "alice" });
  const button = await screen.findByRole("button", { name: "Đặt hàng Pixel" });
  expect(screen.getByText("Giá đặt thử · sản phẩm chưa có giá hợp lệ")).toBeTruthy();
  fireEvent.click(button);
  fireEvent.click(button);
  const orderCalls = request.mock.calls.filter(([url]) => url === "/order_service/api/v1/orders");
  expect(orderCalls).toHaveLength(1);
  expect(orderCalls[0][1].body.items[0].unitPrice).toBe(1000);
  expect(orderCalls[0][1].body.accountId).toBe("acc-1");
  finish({ success: true, data: { id: "demo", status: "PENDING" } });
  await screen.findByText("Đã tiếp nhận đơn #demo");
});

test("shows load errors and supports manual refresh", async () => {
  let phoneCalls = 0;
  request.mockImplementation((url) => {
    if (url === "/inventory_service/api/v1/phones") {
      phoneCalls += 1;
      if (phoneCalls === 1) return Promise.reject(new Error("Gateway unavailable"));
      return Promise.resolve({ data: [] });
    }
    if (url === "/auth_service/api/v1/users") return Promise.resolve({ data: accounts });
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  });
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Gateway unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Làm mới kho" }));
  await screen.findByText("Kho chưa có sản phẩm.");
});

test("failed POST shows error without automatically retrying", async () => {
  mockApi({ orderError: new Error("Request timeout") });
  show();
  await screen.findByRole("option", { name: "alice" });
  fireEvent.click(await screen.findByRole("button", { name: "Đặt hàng Pixel" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Request timeout");
  await waitFor(() => expect(screen.getByRole("button", { name: "Đặt hàng Pixel" }).disabled).toBe(false));
  const orderCalls = request.mock.calls.filter(([url]) => url === "/order_service/api/v1/orders");
  expect(orderCalls).toHaveLength(1);
});

test("validation errors do not show a connection warning", async () => {
  mockApi({ orderError: Object.assign(new Error("Payment amount must be positive"), { status: 400 }) });
  show();
  await screen.findByRole("option", { name: "alice" });
  fireEvent.click(await screen.findByRole("button", { name: "Đặt hàng Pixel" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Payment amount must be positive");
});
