import { useRef, useState } from "react";
import { balanceUpdateApi } from "../api/balanceUpdates";

const ALLOWED = [".csv"];

export default function BalanceUpdateImport() {
  const [file, setFile] = useState(null);
  const [importId, setImportId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const name = file?.name?.toLowerCase() ?? "";
    if (!file || file.size === 0 || !ALLOWED.some(ext => name.endsWith(ext))) {
      setError("Vui lòng chọn file .csv.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setImportId(null);
    try {
      const id = await balanceUpdateApi.upload(file);
      setImportId(id);
      setNotice(`Đã nhận file. Import #${id} đã được validate.`);
      setFile(null);
      form.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-6">
    <section className="panel">
      <h1 className="text-xl font-semibold">Debit/Credit Balance Update Import</h1>
      <p className="mt-1 mb-6 text-[var(--color-text-secondary)]">
        Tải file CSV cập nhật số dư (DEBIT/CREDIT). Hệ thống sẽ validate ngay khi upload; sau đó vào danh sách để xem chi tiết và approve.
      </p>
      <div className="mb-4 rounded-lg border border-[var(--color-border)] p-3 text-sm text-[var(--color-text-secondary)]">
        <div className="font-medium text-[var(--color-text-primary)] mb-1">2 mode xử lý (cấu hình backend <code>WORKER_MODE</code>) — FE dùng chung API cho cả 2 case</div>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Case 1 — <code>poll</code> (mặc định):</b> Approve chỉ mark entry <code>QUEUED</code> trong DB chung; worker poll DB và xử lý.</li>
          <li><b>Case 2 — <code>kafka</code>:</b> Approve publish command Kafka; worker consume và xử lý (không outbox).</li>
        </ul>
        <div className="mt-2">
          <div className="font-medium text-[var(--color-text-primary)]">API dùng (cả case 1 & case 2)</div>
          <ul className="list-disc pl-5 mt-1 space-y-1">
            <li><code>POST /deb_cred_service/api/v1/balance-updates/imports</code> (upload + validate CSV)</li>
            <li><code>POST /deb_cred_service/api/v1/balance-updates/imports/list</code> (danh sách import)</li>
            <li><code>GET /deb_cred_service/api/v1/balance-updates/imports/{'{importId}'}</code> (chi tiết entries)</li>
            <li><code>GET /deb_cred_service/api/v1/balance-updates/imports/{'{importId}'}/stat</code> (thống kê)</li>
            <li><code>POST /deb_cred_service/api/v1/balance-updates/imports/{'{importId}'}/validate</code> (validate lại entries)</li>
            <li><code>POST /deb_cred_service/api/v1/balance-updates/imports/{'{importId}'}/approve</code> (approve; body <code>{'{warningSkip}'}</code>)</li>
            <li><code>GET /deb_cred_worker_service/api/v1/balance-updates/attempts?importId=...</code> (xem kết quả worker xử lý)</li>
          </ul>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <label className="flex flex-col gap-2">File CSV
          <input className="table-input w-full" type="file" accept=".csv,text/csv"
            required disabled={busy} onChange={e => setFile(e.target.files?.[0] || null)} />
        </label>
        <button className="action-button" type="submit" disabled={busy || !file}>
          {busy ? "Đang tải lên..." : "Tải lên & validate"}
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-red-600">{error}</p>}
      {notice && <p role="status" className="mt-4 text-[var(--color-success-text)]">{notice}
        {importId != null && <span className="block text-sm text-[var(--color-text-secondary)]">
          Mở tab "Danh sách import" để xem chi tiết / approve import #{importId}.
        </span>}
      </p>}
    </section>

    <section className="panel" aria-labelledby="balance-import-format-title">
      <h2 id="balance-import-format-title" className="text-lg font-semibold">Định dạng file</h2>
      <p className="mt-1 mb-4 text-[var(--color-text-secondary)]">
        Header (tùy chọn). Đúng 4 cột: <code>account_id,direction,amount,currency</code>. <code>direction</code> là <code>DEBIT</code> hoặc <code>CREDIT</code>.
      </p>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>account_id</th><th>direction</th><th>amount</th><th>currency</th></tr></thead>
          <tbody>
            <tr><td>1</td><td>CREDIT</td><td>100000</td><td>VND</td></tr>
            <tr><td>2</td><td>DEBIT</td><td>50000</td><td>VND</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-[var(--color-text-secondary)]">
        Ghi chú: dòng trùng <code>account_id</code> trong cùng file, tài khoản không tồn tại, sai currency, hoặc amount không hợp lệ sẽ bị đánh INVALID khi upload.
      </p>
    </section>
  </div>;
}
