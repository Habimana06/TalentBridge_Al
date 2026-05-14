import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Pagination from "../components/ui/Pagination";
import { Input, Select } from "../components/ui/Field";
import AdminPageFrame from "../components/admin/AdminPageFrame";

export default function AdminOpportunitiesPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });

  const load = async () => {
    const { data: res } = await api.get("/admin/opportunities", { params: { page, limit: 12, q, status } });
    setData(res);
  };

  useEffect(() => {
    load();
  }, [page, q, status]);

  const approve = async (id, nextStatus) => {
    await api.put(`/admin/opportunities/${id}/approve`, { status: nextStatus });
    await load();
  };

  const removeOpportunity = async (id) => {
    await api.delete(`/catalog/opportunities/${id}`);
    await load();
  };

  return (
    <AdminPageFrame
      title="Opportunities Approvals"
      description="Review employer opportunities, control publication status, and monitor candidate flow."
      badge="Hiring Governance"
      stats={[
        { label: "Listed opportunities", value: data.items?.length || 0 },
        { label: "Current page", value: data.pagination?.page || 1 },
        { label: "Total pages", value: data.pagination?.totalPages || 1 },
        { label: "Status filter", value: status || "All" }
      ]}
    >
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_200px]">
          <Input value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} placeholder="Search title/company/employer..." />
          <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </Select>
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {(data.items || []).map((o) => (
          <Card key={o.id} className="p-4">
            <div className="text-sm font-semibold">{o.title}</div>
            <div className="mt-1 text-xs text-slate-500">{o.company} · {o.location} · {o.type}</div>
            <div className="mt-2 text-xs text-slate-700">Employer: {o.employerName || "-"}</div>
            <div className="text-xs text-slate-700">Candidates: {o.candidates || 0}</div>
            <div className="text-xs text-slate-700">Mode: {o.postMode || "manual"} · Status: {o.status || "pending"}</div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => approve(o.id, "approved")}>Approve</Button>
              <Button size="sm" variant="secondary" onClick={() => approve(o.id, "rejected")}>Reject</Button>
              <Button size="sm" variant="secondary" onClick={() => removeOpportunity(o.id)}>Delete</Button>
            </div>
          </Card>
        ))}
      </div>
      <Card className="p-4">
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          hasPrev={data.pagination.hasPrev}
          hasNext={data.pagination.hasNext}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => p + 1)}
        />
      </Card>
    </AdminPageFrame>
  );
}
