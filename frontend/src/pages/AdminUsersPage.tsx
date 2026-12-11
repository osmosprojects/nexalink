import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, Mail, Search, Send, Shield, UserCheck, UserPlus, UserX, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type AdminUser = {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  status: 'active' | 'inactive' | 'blocked';
  inviteState: 'accepted' | 'pending';
  createdAt: string;
};

type View = 'active' | 'pending' | 'disabled';
type Filter = 'all' | 'active' | 'invited' | 'disabled';
type Toast = { tone: 'success' | 'error'; message: string };

const badges: Record<View, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  pending: { label: 'Invite sent', className: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  disabled: { label: 'Disabled', className: 'bg-slate-100 text-slate-600 ring-slate-500/20' },
};

const filters: { id: Filter; label: string; icon: typeof Users; views: View[] }[] = [
  { id: 'all', label: 'All users', icon: Users, views: ['active', 'pending', 'disabled'] },
  { id: 'active', label: 'Active', icon: UserCheck, views: ['active'] },
  { id: 'invited', label: 'Not yet joined', icon: Clock, views: ['pending'] },
  { id: 'disabled', label: 'Disabled', icon: UserX, views: ['disabled'] },
];

const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100';
const primaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50';
const secondaryButton = 'inline-flex min-h-[2.25rem] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';

const viewOf = (person: AdminUser): View =>
  person.status !== 'active' ? 'disabled' : person.inviteState === 'accepted' ? 'active' : person.inviteState;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');

function inviteHint(person: AdminUser): string {
  if (viewOf(person) === 'pending') return 'Hasn’t signed in yet';
  return `Added ${new Date(person.createdAt).toLocaleDateString()}`;
}

/** Native dialog: focus trapping and Escape come from the browser. */
const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  // React's autoFocus runs before the dialog opens, so focus is set after showModal.
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} className="!m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/50">
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-m-2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
};

const InviteDialog: React.FC<{ onClose: () => void; onInvited: (email: string) => void }> = ({ onClose, onInvited }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmEmail, setConfirmEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/admin/users', { fullName, email, phone, confirmEmail });
      onInvited(email);
    } catch (err: any) {
      setError(err.message || 'Unable to send invitation');
      setSaving(false);
    }
  };

  return (
    <Modal title="Invite a user" onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-slate-500">They’ll get an email with a link to sign in.</p>
      <form onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="flex gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</p>}
        <label className="block text-sm font-medium text-slate-700">Full name
          <input required data-autofocus minLength={2} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} className={field} placeholder="Priya Sharma" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Email address
          <input required type="email" value={email} onChange={(e) => { setEmail(e.target.value); setConfirmEmail(false); }} className={field} placeholder="priya@company.com" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Mobile number <span className="font-normal text-slate-400">(optional)</span>
          <input type="tel" maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} className={field} placeholder="+91 98765 43210" />
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <input type="checkbox" required checked={confirmEmail} onChange={(e) => setConfirmEmail(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
          <span className="min-w-0 break-words">I’ve checked that <strong>{email || 'the email address'}</strong> is correct.</span>
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button disabled={saving} className={primaryButton}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            {saving ? 'Sending…' : 'Send invitation'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const AdminUsersPage: React.FC = () => {
  const { user } = useAuth();
  const [access, setAccess] = useState<{ isAdmin: boolean; adminEmail: string } | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [inviting, setInviting] = useState(false);
  const [confirming, setConfirming] = useState<AdminUser | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const loadUsers = useCallback(async () => {
    setLoadError('');
    try {
      const data = await api.get<{ users: AdminUser[] }>('/admin/users');
      setUsers(data.users);
    } catch (err: any) {
      setLoadError(err.message || 'Unable to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api.get<{ isAdmin: boolean; adminEmail: string }>('/admin/access')
      .then(setAccess)
      .catch(() => setAccess({ isAdmin: false, adminEmail: '' }));
  }, []);

  useEffect(() => { if (access?.isAdmin) loadUsers(); }, [access, loadUsers]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!access) {
    return <div className="flex justify-center p-16 text-slate-400" role="status" aria-label="Checking administrator access"><Loader2 className="animate-spin" /></div>;
  }

  if (!access.isAdmin) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card">
        <Shield className="mx-auto mb-3 text-slate-400" size={32} />
        <h1 className="text-lg font-bold text-slate-900">Administrator access only</h1>
        <p className="mt-2 text-sm text-slate-600">You’re signed in as {user?.email}. Ask your administrator if you need to manage users.</p>
      </div>
    );
  }

  const runAction = async (person: AdminUser, action: () => Promise<unknown>, success: string) => {
    setBusyId(person.userId);
    try {
      await action();
      setToast({ tone: 'success', message: success });
      await loadUsers();
    } catch (err: any) {
      setToast({ tone: 'error', message: err.message || 'Something went wrong' });
    } finally {
      setBusyId(null);
    }
  };

  const setStatus = (person: AdminUser, status: 'active' | 'inactive') =>
    runAction(person, () => api.patch(`/admin/users/${person.userId}/status`, { status }),
      `${person.fullName} ${status === 'active' ? 'can sign in again' : 'can no longer sign in'}.`);

  const resend = (person: AdminUser) =>
    runAction(person, () => api.post(`/admin/users/${person.userId}/resend-invite`), `New invitation sent to ${person.email}.`);

  const count = (id: Filter) => {
    const { views } = filters.find((item) => item.id === id)!;
    return users.filter((person) => views.includes(viewOf(person))).length;
  };
  const needle = query.trim().toLowerCase();
  const visible = users.filter((person) =>
    filters.find((item) => item.id === filter)!.views.includes(viewOf(person)) &&
    (!needle || [person.fullName, person.email, person.phone || ''].some((value) => value.toLowerCase().includes(needle))));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Members</h1>
          <p className="text-sm text-slate-500">Invite people and control who can sign in.</p>
        </div>
        <button type="button" onClick={() => setInviting(true)} className={primaryButton}><UserPlus size={17} /> Invite user</button>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {filters.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
            className={`rounded-2xl border bg-white p-4 text-left shadow-card transition ${filter === id ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300'}`}>
            <span className={`flex items-center gap-2 text-xs font-semibold ${filter === id ? 'text-brand-700' : 'text-slate-500'}`}><Icon size={15} /> {label}</span>
            <span className="mt-1 block text-2xl font-bold text-slate-900">{loading ? '–' : count(id)}</span>
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-100 p-3">
          <label className="relative block">
            <span className="sr-only">Search users</span>
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, email or mobile" className="w-full rounded-xl bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:ring-4 focus:ring-brand-100" />
          </label>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100" role="status" aria-label="Loading users">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex animate-pulse items-center gap-3 p-4">
                <div className="h-10 w-10 rounded-full bg-slate-100" />
                <div className="flex-1 space-y-2"><div className="h-3 w-40 rounded bg-slate-100" /><div className="h-3 w-56 rounded bg-slate-100" /></div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="p-10 text-center text-sm text-slate-600" role="alert">
            <p className="mb-3">{loadError}</p>
            <button type="button" onClick={() => { setLoading(true); loadUsers(); }} className={secondaryButton}>Try again</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto mb-2 text-slate-300" size={32} />
            <p className="text-sm font-semibold text-slate-700">{needle ? `No one matches “${query}”` : 'No one here yet'}</p>
            {(needle || filter !== 'all') && <button type="button" onClick={() => { setQuery(''); setFilter('all'); }} className="mt-2 text-sm font-semibold text-brand-600 hover:underline">Show all users</button>}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((person) => {
              const view = viewOf(person);
              const isAdminRow = person.email.toLowerCase() === access.adminEmail;
              const busy = busyId === person.userId;
              return (
                <li key={person.userId} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 hover:bg-slate-50/60">
                  <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                    <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${view === 'disabled' ? 'bg-slate-100 text-slate-400' : 'bg-brand-100 text-brand-800'}`}>{initials(person.fullName)}</span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold text-slate-900">
                        <span className="truncate">{person.fullName}</span>
                        {isAdminRow && <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-2xs font-bold uppercase text-brand-700"><Shield size={10} /> Admin</span>}
                      </p>
                      <p className="truncate text-sm text-slate-500" title={person.email}>{person.email}{person.phone && ` · ${person.phone}`}</p>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap items-center justify-between gap-3 pl-[3.25rem] xl:w-auto xl:flex-nowrap xl:pl-0">
                    <div className="xl:w-52">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${badges[view].className}`}>{badges[view].label}</span>
                      <p className="mt-1 text-xs text-slate-400">{inviteHint(person)}</p>
                    </div>
                    <div className="flex gap-2 xl:w-48 xl:justify-end">
                      {view === 'pending' && (
                        <button type="button" disabled={busy} onClick={() => resend(person)} className={secondaryButton}>
                          {busy ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} Resend
                        </button>
                      )}
                      {!isAdminRow && (view === 'disabled'
                        ? <button type="button" disabled={busy} onClick={() => setStatus(person, 'active')} className={secondaryButton}>Enable</button>
                        : <button type="button" disabled={busy} onClick={() => setConfirming(person)} className={`${secondaryButton} !text-rose-700 hover:!bg-rose-50`}>Disable</button>)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {inviting && (
        <InviteDialog
          onClose={() => setInviting(false)}
          onInvited={(email) => { setInviting(false); setToast({ tone: 'success', message: `Invitation sent to ${email}.` }); loadUsers(); }}
        />
      )}

      {confirming && (
        <Modal title={`Disable ${confirming.fullName}?`} onClose={() => setConfirming(null)}>
          <p className="text-sm text-slate-600">They’ll be signed out and won’t be able to sign in until you enable them again. Their data is kept.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" data-autofocus onClick={() => setConfirming(null)} className={secondaryButton}>Cancel</button>
            <button type="button" onClick={() => { const person = confirming; setConfirming(null); setStatus(person, 'inactive'); }} className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700">Disable access</button>
          </div>
        </Modal>
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 lg:bottom-4 z-50 flex justify-center sm:justify-end">
        {toast && (
          <div className={`pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.tone === 'success' ? 'bg-slate-900' : 'bg-rose-700'}`}>
            {toast.tone === 'success' ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-400" /> : <AlertCircle size={17} className="mt-0.5 shrink-0" />}
            <span className="min-w-0 break-words">{toast.message}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="text-white/60 hover:text-white"><X size={15} /></button>
          </div>
        )}
      </div>
    </div>
  );
};
