import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Pagination from "../components/ui/Pagination";
import { Input, Select } from "../components/ui/Field";
import AdminPageFrame from "../components/admin/AdminPageFrame";

function roleBadgeClass(role) {
  if (role === "admin") return "bg-violet-100 text-violet-800";
  if (role === "instructor") return "bg-emerald-100 text-emerald-800";
  if (role === "employer") return "bg-sky-100 text-sky-800";
  return "bg-slate-100 text-slate-700";
}

export default function AdminUsersPage() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1 } });
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "learner",
    isApproved: true
  });

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const { data: res } = await api.get("/admin/users", { params: { page, limit: 12, q, role } });
      setData(res);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, q, role]);

  const setApproval = async (id, approved) => {
    await api.put(`/admin/users/${id}/approve`, { approved });
    await load();
  };

  const createUser = async () => {
    setCreating(true);
    try {
      setError("");
      await api.post("/admin/users", newUser);
      setNewUser({ name: "", email: "", password: "", role: "learner", isApproved: true });
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to create user");
    } finally {
      setCreating(false);
    }
  };

  const saveUser = async (u) => {
    try {
      setError("");
      await api.put(`/admin/users/${u.id}`, {
        name: u.name,
        role: u.role,
        isApproved: Number(u.isApproved) === 1,
        isBlocked: Number(u.isBlocked) === 1
      });
      setEditingId(null);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to update user");
    }
  };

  const deleteUser = async (id) => {
    const ok = window.confirm("Delete this user? If they have related records, deletion may be blocked.");
    if (!ok) return;
    try {
      setError("");
      await api.delete(`/admin/users/${id}`);
      await load();
    } catch (e) {
      const deps = e?.response?.data?.dependencies;
      if (deps && typeof deps === "object") {
        const depText = Object.entries(deps)
          .filter(([, v]) => Number(v) > 0)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ");
        setError(`${e?.response?.data?.message || "Delete blocked"} ${depText ? `Related data -> ${depText}` : ""}`.trim());
      } else {
        setError(e?.response?.data?.message || e.message || "Failed to delete user");
      }
    }
  };

  const setBlocked = async (id, blocked) => {
    try {
      setError("");
      await api.put(`/admin/users/${id}/block`, { blocked });
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to update account status");
    }
  };

  return (
    <AdminPageFrame
      title="Users Management"
      description="Create users, approve onboarding, block/unblock access, and manage role assignments safely."
      badge="Identity"
      stats={[
        { label: "Total visible users", value: data.items?.length || 0 },
        { label: "Blocked users", value: (data.items || []).filter((u) => Number(u.isBlocked) === 1).length },
        { label: "Current page", value: data.pagination?.page || 1 },
        { label: "Active role filter", value: role || "All" }
      ]}
      actions={
        <Button size="sm" variant="secondary" onClick={load} disabled={loading} className="bg-white text-slate-900">
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      }
    >
      <Card className="p-4">
        <div className="mb-4 text-sm font-semibold">Create user</div>
        <div className="grid gap-3 md:grid-cols-5">
          <Input value={newUser.name} onChange={(e) => setNewUser((s) => ({ ...s, name: e.target.value }))} placeholder="Name" />
          <Input value={newUser.email} onChange={(e) => setNewUser((s) => ({ ...s, email: e.target.value }))} placeholder="Email" />
          <Input type="password" value={newUser.password} onChange={(e) => setNewUser((s) => ({ ...s, password: e.target.value }))} placeholder="Password" />
          <Select value={newUser.role} onChange={(e) => setNewUser((s) => ({ ...s, role: e.target.value }))}>
            <option value="learner">Learner</option>
            <option value="instructor">Instructor</option>
            <option value="employer">Employer</option>
            <option value="admin">Admin</option>
          </Select>
          <Button onClick={createUser} disabled={creating || !newUser.name || !newUser.email || !newUser.password}>{creating ? "Creating..." : "Create user"}</Button>
        </div>
      </Card>
      {error ? (
        <Card className="p-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
        </Card>
      ) : null}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_180px]">
          <Input value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} placeholder="Search name/email..." />
          <Select value={role} onChange={(e) => { setPage(1); setRole(e.target.value); }}>
            <option value="">All roles</option>
            <option value="learner">Learner</option>
            <option value="instructor">Instructor</option>
            <option value="employer">Employer</option>
            <option value="admin">Admin</option>
          </Select>
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {loading ? <Card className="p-4 text-sm text-slate-600">Loading users...</Card> : null}
        {(data.items || []).map((u) => (
          <Card key={u.id} className="overflow-hidden p-0">
            <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-slate-900" />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">{u.name} {editingId === u.id ? "(editing)" : ""}</div>
                  <div className="mt-1 text-xs text-slate-500">{u.email}</div>
                </div>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${roleBadgeClass(u.role)}`}>{u.role}</span>
              </div>
            {editingId === u.id ? (
              <div className="mt-2 space-y-2">
                <Input value={u.name} onChange={(e) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? { ...x, name: e.target.value } : x)) }))} />
                <Select value={u.role} onChange={(e) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? { ...x, role: e.target.value } : x)) }))}>
                  <option value="learner">Learner</option>
                  <option value="instructor">Instructor</option>
                  <option value="employer">Employer</option>
                  <option value="admin">Admin</option>
                </Select>
                <Select value={Number(u.isApproved) === 1 ? "approved" : "pending"} onChange={(e) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? { ...x, isApproved: e.target.value === "approved" ? 1 : 0 } : x)) }))}>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                </Select>
                <Select value={Number(u.isBlocked) === 1 ? "blocked" : "active"} onChange={(e) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? { ...x, isBlocked: e.target.value === "blocked" ? 1 : 0 } : x)) }))}>
                  <option value="active">Active</option>
                  <option value="blocked">Blocked</option>
                </Select>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => saveUser(u)}>Save</Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${Number(u.isApproved) === 1 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                    {Number(u.isApproved) === 1 ? "Approved" : "Pending"}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${Number(u.isBlocked) === 1 ? "bg-rose-100 text-rose-700" : "bg-sky-100 text-sky-700"}`}>
                    {Number(u.isBlocked) === 1 ? "Blocked" : "Active"}
                  </span>
                </div>
                <div className="mt-3 flex gap-2 flex-wrap">
                  <Button size="sm" onClick={() => setApproval(u.id, true)}>Approve</Button>
                  <Button size="sm" variant="secondary" onClick={() => setApproval(u.id, false)}>Set pending</Button>
                  {Number(u.isBlocked) === 1 ? (
                    <Button size="sm" onClick={() => setBlocked(u.id, false)}>Unblock</Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => setBlocked(u.id, true)}>Block</Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => setEditingId(u.id)}>Edit</Button>
                  <Button size="sm" variant="secondary" onClick={() => deleteUser(u.id)}>Delete</Button>
                </div>
              </>
            )}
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
