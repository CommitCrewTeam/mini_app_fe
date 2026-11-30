import { useRef, useState } from "react";
import { accountImportApi } from "../api/accountImports";

const ALLOWED = [".csv", ".xlsx"];

export default function AccountImport() {
  const [file, setFile] = useState(null);
  const [jobId, setJobId] = useState(null);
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
      setError("Vui lòng chọn file .csv hoặc .xlsx có dữ liệu.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setJobId(null);
    try {
      const id = await accountImportApi.import(file);
      setJobId(id);
      setNotice(`Đã nhận file. Job execution #${id} đang chạy.`);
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
      <h1 className="text-xl font-semibold">Account Import</h1>
      <p className="mt-1 mb-6 text-[var(--color-text-secondary)]">
        Tải file CSV hoặc XLSX để tạo account trực tiếp. Không cần validate/approve.
        Username đã tồn tại sẽ bị bỏ qua.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <label className="flex flex-col gap-2">File CSV / XLSX
          <input className="table-input w-full" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required disabled={busy} onChange={event => setFile(event.target.files?.[0] || null)} />
        </label>
        <button className="action-button" type="submit" disabled={busy || !file}>
          {busy ? "Đang tải lên…" : "Tải lên và import"}
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-red-600">{error}</p>}
      {notice && <p role="status" className="mt-4 text-[var(--color-success-text)]">{notice}
        {jobId != null && <span className="block text-sm text-[var(--color-text-secondary)]">
          Job chạy nền. Theo dõi kết quả ở bảng BATCH_JOB_EXECUTION với ID #{jobId}.
        </span>}
      </p>}
    </section>

    <section className="panel" aria-labelledby="account-import-format-title">
      <h2 id="account-import-format-title" className="text-lg font-semibold">Định dạng file</h2>
      <p className="mt-1 mb-4 text-[var(--color-text-secondary)]">
        Dòng đầu là header. Cột theo thứ tự: username, password, balance, active.
        balance trống = 0, active trống = true.
      </p>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>username</th><th>password</th><th>balance</th><th>active</th></tr></thead>
          <tbody>
            <tr><td>alice</td><td>Password123</td><td>100000</td><td>true</td></tr>
            <tr><td>bob</td><td>Password123</td><td>0</td><td>true</td></tr>
            <tr><td>carol</td><td>Password123</td><td>50000</td><td>false</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-[var(--color-text-secondary)]">
        File mẫu: auth_service/samples/accounts.csv
      </p>
    </section>
  </div>;
}
