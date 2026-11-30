// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Shop from "../pages/Shop";
import { request } from "../api/client";

vi.mock("../api/client", () => ({ request: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const phone = { id: 7, key: "Pixel", active: true, stock: 5, detail: { price: 12000000 } };
const show = () => render(<MemoryRouter><Shop /></MemoryRouter>);

test("loads inventory through gateway and posts one order without authentication", async () => {
  request.mockResolvedValueOnce({ success: true, data: [phone] })
    .mockResolvedValueOnce({ success: true, data: { id: "order-123", status: "PENDING" } });
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Đặt hàng Pixel" }));
  await screen.findByText("Đã tiếp nhận đơn #order-123");
  expect(request).toHaveBeenNthCalledWith(1, "/inventory_service/api/v1/phones", { signal: expect.any(AbortSignal), token: null });
  expect(request).toHaveBeenNthCalledWith(2, "/order_service/api/v1/orders", {
    method: "POST", token: null,
    body: { customerId: "demo-customer", shippingFee: 0, items: [{ productId: "7", quantity: 1, unitPrice: 12000000 }] },
  });
  expect(screen.getByText("Tồn kho: 5 sản phẩm")).toBeTruthy();
});

test("disables ordering for inactive or sold out phones", async () => {
  request.mockResolvedValue({ data: [{ ...phone, stock: 0 }, { ...phone, id: 8, key: "Inactive", active: false }] });
  show();
  expect((await screen.findByRole("button", { name: "Đặt hàng Pixel" })).disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Đặt hàng Inactive" }).disabled).toBe(true);
  expect(screen.getByText("Tồn kho: 0 sản phẩm")).toBeTruthy();
  expect(screen.getByText("Tồn kho: 5 sản phẩm")).toBeTruthy();
});

test("sends selected quantity and blocks invalid quantities", async () => {
  request.mockResolvedValueOnce({ data: [phone] })
    .mockResolvedValueOnce({ data: { id: "multi", status: "PENDING" } });
  show();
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
  expect(request.mock.calls[1][1].body.items[0].quantity).toBe(3);
});

test("missing price is explicitly demo zero and repeated clicks do not send while pending", async () => {
  let finish;
  request.mockResolvedValueOnce({ data: [{ ...phone, detail: {} }] })
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  show();
  const button = await screen.findByRole("button", { name: "Đặt hàng Pixel" });
  expect(screen.getByText("Chưa có giá · đặt thử 0đ")).toBeTruthy();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][1].body.items[0].unitPrice).toBe(0);
  finish({ data: { id: "demo", status: "PENDING" } });
  await screen.findByText("Đã tiếp nhận đơn #demo");
});

test("shows load errors and supports manual refresh", async () => {
  request.mockRejectedValueOnce(new Error("Gateway unavailable")).mockResolvedValueOnce({ data: [] });
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Gateway unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Làm mới kho" }));
  await screen.findByText("Kho chưa có sản phẩm.");
});

test("failed POST shows error without automatically retrying", async () => {
  request.mockResolvedValueOnce({ data: [phone] }).mockRejectedValueOnce(new Error("Request timeout"));
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Đặt hàng Pixel" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Request timeout");
  await waitFor(() => expect(screen.getByRole("button", { name: "Đặt hàng Pixel" }).disabled).toBe(false));
  expect(request).toHaveBeenCalledTimes(2);
});
