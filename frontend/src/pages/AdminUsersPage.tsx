import React, { useCallback, useEffect, useState } from 'react';
import { Check, Mail, RefreshCw, Shield, UserPlus, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type AdminUser = {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  status: 'active' | 'inactive' | 'blocked';
  invitedByAdmin: boolean;
  createdAt: string;
};

export const AdminUsersPage: React.FC = () => {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmEmail, setConfirmEmail] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<{ users: AdminUser[] }>('/admin/users');
      setUsers(data.users);
    } catch (err: any) {
      setError(err.message || 'Unable to load users');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    api.get<{ isAdmin: boolean }>('/admin/access')
      .then((data) => { setIsAdmin(data.isAdmin); setAdminCheckDone(true); })
      .catch(() => { setIsAdmin(false); setAdminCheckDone(true); });
  }, []);

  useEffect(() => { if (isAdmin) loadUsers(); }, [isAdmin, loadUsers]);

  if (!adminCheckDone) return <main className="p-8 text-slate-500">Checking administrator access…</main>;

  if (!isAdmin) {
    return <main className="mx-auto max-w-3xl p-8"><div className="rounded-2xl border border-rose-200 bg-white p-8"><Shield className="mb-3 text-rose-600" /><h1 className="text-xl font-semibold">Administrator access only</h1><p className="mt-2 text-slate-600">This area is available only to the designated administrator.</p></div></main>;
  }

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await api.post<{ message: string }>('/admin/users', { fullName, email, phone, confirmEmail });
      setNotice(result.message);
      setFullName(''); setEmail(''); setPhone(''); setConfirmEmail(false);
      await loadUsers();
    } catch (err: any) { setError(err.message || 'Unable to send invitation'); }
    finally { setSaving(false); }
  };

  const toggleAccess = async (person: AdminUser) => {
    setError(''); setNotice('');
    const status = person.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/admin/users/${person.userId}/status`, { status });
      setNotice(`${person.fullName}'s access ${status === 'active' ? 'enabled' : 'disabled'}.`);
      await loadUsers();
    } catch (err: any) { setError(err.message || 'Unable to update access'); }
  };

  return (
    <main className="mx-auto max-w-7xl space-y-7 p-5 md:p-9">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-sm font-semibold uppercase tracking-[.16em] text-indigo-600">Administration</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">User access</h1><p className="mt-2 text-slate-600">Invite members by email and manage their access.</p></div>
        <div className="flex items-center gap-2 rounded-full border bg-white px-4 py-2 text-sm text-slate-600"><Shield size={16} className="text-indigo-600" /> Admin: Sanjeev Sarma</div>
      </header>

      {user?.email.toLowerCase() !== 'sanjeev.sarma@sansnetwork.com' && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">Signed in as {user?.email}; configured administrator is the account set in the backend environment.</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</div>}

      <section className="grid gap-6 lg:grid-cols-[minmax(300px,380px)_1fr]">
        <form onSubmit={invite} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-2 flex items-center gap-3"><div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700"><UserPlus size={20} /></div><div><h2 className="font-semibold text-slate-900">Invite a user</h2><p className="text-sm text-slate-500">They’ll sign in with an email code.</p></div></div>
          <label className="block text-sm font-medium text-slate-700">Full name<input required minLength={2} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="Full name" /></label>
          <label className="block text-sm font-medium text-slate-700">Email address<input required type="email" value={email} onChange={(e) => { setEmail(e.target.value); setConfirmEmail(false); }} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="person@example.com" /></label>
          <label className="block text-sm font-medium text-slate-700">Mobile number <span className="font-normal text-slate-400">(optional)</span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="+1 555 0100" /></label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><input type="checkbox" required checked={confirmEmail} onChange={(e) => setConfirmEmail(e.target.checked)} className="mt-0.5 h-4 w-4 accent-indigo-600" /><span>I confirm <strong>{email || 'this email address'}</strong> is correct and the invitation should be sent there.</span></label>
          <button disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"><Mail size={17} />{saving ? 'Sending invitation…' : 'Send invitation'}</button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div className="flex items-center gap-3"><div className="rounded-xl bg-slate-100 p-2.5 text-slate-700"><Users size={20} /></div><div><h2 className="font-semibold text-slate-900">Users</h2><p className="text-sm text-slate-500">{users.length} accounts</p></div></div><button onClick={loadUsers} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"><RefreshCw size={15} /> Refresh</button></div>
          {loading ? <div className="p-10 text-center text-sm text-slate-500">Loading users…</div> : users.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No user accounts yet.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-medium">User</th><th className="px-5 py-3 font-medium">Mobile</th><th className="px-5 py-3 font-medium">Access</th><th className="px-5 py-3 font-medium">Added</th><th className="px-5 py-3 font-medium">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map((person) => <tr key={person.userId}><td className="px-5 py-4"><p className="font-semibold text-slate-900">{person.fullName}</p><p className="text-slate-500">{person.email}</p></td><td className="px-5 py-4 text-slate-600">{person.phone || '—'}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${person.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{person.status === 'active' ? 'Active' : 'Disabled'}</span>{person.invitedByAdmin && <p className="mt-1 text-xs text-slate-400">Invited</p>}</td><td className="px-5 py-4 text-slate-500">{new Date(person.createdAt).toLocaleDateString()}</td><td className="px-5 py-4">{person.email.toLowerCase() !== 'sanjeev.sarma@sansnetwork.com' && <button onClick={() => toggleAccess(person)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${person.status === 'active' ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`}>{person.status === 'active' ? 'Disable' : 'Enable'}</button>}</td></tr>)}</tbody></table></div>}
        </section>
      </section>
    </main>
  );
};
