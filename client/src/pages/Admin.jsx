import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ChartCanvas from '../components/ChartCanvas.jsx';
import { api } from '../lib/api.js';
import { showFlash } from '../lib/store.js';
import { usePageData, PageState, useEnter, monthDay } from '../lib/page.jsx';
import { useTitle } from '../lib/hooks.js';

const plainScales = { x: { grid: { display: false } }, y: { beginAtZero: true } };
const chartOpt = (duration) => ({
    responsive: true,
    maintainAspectRatio: false,
    ...(duration ? { animation: { duration } } : {}),
    plugins: { legend: { display: false } },
    scales: plainScales,
});

const FieldErr = ({ errors, name }) => (errors?.[name]?.[0] ? <p className="mt-1 text-sm text-red-500" role="alert">{errors[name][0]}</p> : null);
const labelClass = 'text-xs font-medium text-on-glass-muted';
const inputClass = 'sx-input sx-input--sm mt-1 block w-full';

/** Page numbers with gaps, the way long lists are usually shown: 1 2 … 7 8 9 … 20 21 */
function pageWindow(page, last) {
    if (last <= 9) return Array.from({ length: last }, (_, i) => i + 1);
    const keep = new Set([1, 2, last - 1, last, page - 1, page, page + 1].filter((n) => n >= 1 && n <= last));
    const out = [];
    let prev = 0;
    [...keep].sort((a, b) => a - b).forEach((n) => {
        if (n - prev > 1) out.push('…');
        out.push(n);
        prev = n;
    });
    return out;
}

function Pagination({ page, lastPage, total, perPage, onPage }) {
    if (lastPage <= 1) return null;
    const first = (page - 1) * perPage + 1;
    const last = Math.min(total, page * perPage);
    const edge = 'inline-flex min-h-[2.25rem] items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium text-on-glass hover:bg-ink-100';
    const edgeOff = 'inline-flex min-h-[2.25rem] min-w-[2.25rem] cursor-not-allowed items-center justify-center rounded-lg px-2 text-sm text-on-glass-muted opacity-50';
    return (
        <nav aria-label="Pagination Navigation" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-on-glass-muted">
                <span className="text-on-glass font-medium">{first}</span> – <span className="text-on-glass font-medium">{last}</span> of <span className="text-on-glass font-medium">{total}</span>
            </p>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-ink-200 bg-ink-50 p-1">
                {page <= 1 ? <span className={edgeOff}>&laquo; Previous</span> : <button type="button" className={edge} onClick={() => onPage(page - 1)}>&laquo; Previous</button>}
                {pageWindow(page, lastPage).map((n, i) =>
                    n === '…' ? (
                        <span key={`gap-${i}`} className="inline-flex min-h-[2.25rem] items-center justify-center px-2 text-sm text-on-glass-muted">…</span>
                    ) : n === page ? (
                        <span key={n} aria-current="page" className="inline-flex min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-lg bg-indigo-100 px-3 text-sm font-semibold text-on-glass ring-1 ring-indigo-400/40">{n}</span>
                    ) : (
                        <button type="button" key={n} className="inline-flex min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-lg px-3 text-sm text-on-glass-muted hover:bg-ink-100 hover:text-on-glass" onClick={() => onPage(n)}>{n}</button>
                    ),
                )}
                {page >= lastPage ? <span className={edgeOff}>Next &raquo;</span> : <button type="button" className={edge} onClick={() => onPage(page + 1)}>Next &raquo;</button>}
            </div>
        </nav>
    );
}

async function deleteUser(url, after) {
    if (!window.confirm('Delete this user permanently?')) return;
    try {
        const data = await api.delete(url);
        after();
        showFlash(data.status, { path: '/admin/users' });
    } catch (err) {
        showFlash(err.message, { error: true });
    }
}

// ---- Users list ---------------------------------------------------------------

export function AdminUsers() {
    useTitle('Admin');
    const [params, setParams] = useSearchParams();
    const q = params.get('q') || '';
    const role = params.get('role') || '';
    const page = Number(params.get('page')) || 1;
    const query = new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}), ...(page > 1 ? { page } : {}) }).toString();
    const { data, error, reload } = usePageData(`/api/admin/users${query ? `?${query}` : ''}`);
    const [form, setForm] = useState({ q, role });
    const ref = useEnter(!!data, ':scope > *', { y: 18, stagger: 0.05, duration: 0.45 });
    if (!data) return <PageState error={error} />;

    const apply = (next) => {
        const out = {};
        if (next.q) out.q = next.q;
        if (next.role) out.role = next.role;
        if (next.page > 1) out.page = String(next.page);
        setParams(out);
    };
    const ch = data.charts;

    return (
        <div className="space-y-6 admin-enter" ref={ref}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-3xl text-on-glass">Users</h1>
                <Link to="/admin/users/create" className="btn-gradient inline-flex w-fit text-sm py-2 px-4">Add user</Link>
            </div>

            <form className="glass-card flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); apply({ ...form, page: 1 }); }}>
                <div className="w-full sm:w-56">
                    <label htmlFor="admin-q" className="text-xs text-on-glass-muted">Search</label>
                    <input type="text" id="admin-q" name="q" className="sx-input sx-input--sm mt-1 block w-full" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} />
                </div>
                <div className="flex-1 sm:flex-none">
                    <label htmlFor="admin-role" className="text-xs text-on-glass-muted">Role</label>
                    <select id="admin-role" name="role" className="sx-select sx-select--sm mt-1 block w-full" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                        <option value="">Any</option>
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                        <option value="super_admin">super_admin</option>
                    </select>
                </div>
                <button type="submit" className="btn-gradient text-sm py-2 px-4">Filter</button>
                <Link to="/admin/top-smokers" className="ml-auto text-sm text-indigo-600">Top smokers →</Link>
            </form>

            <div className="grid gap-4 lg:grid-cols-2">
                <div className="glass-card card-hover p-4">
                    <h3 className="mb-2 text-sm font-semibold text-on-glass">Daily platform usage (7d)</h3>
                    <div className="h-56">
                        <ChartCanvas id="admLine" type="line" labels={ch.daily_labels} data={ch.daily_usage} dataset={{ borderColor: '#34B28A', backgroundColor: 'rgba(52, 178, 138, 0.15)', fill: true, tension: 0.35 }} options={chartOpt(900)} />
                    </div>
                </div>
                <div className="glass-card card-hover p-4">
                    <h3 className="mb-2 text-sm font-semibold text-on-glass">Total cigarettes vs users</h3>
                    <div className="h-56">
                        <ChartCanvas id="admBar" type="bar" labels={['Cigarettes (7d)', 'End users']} data={[ch.totals.cigarettes_7d, ch.totals.users]} dataset={{ backgroundColor: ['rgba(80, 70, 229, 0.65)', 'rgba(80, 70, 229, 0.55)'], borderRadius: 10 }} options={chartOpt(900)} />
                    </div>
                </div>
            </div>

            <div className="glass-card overflow-hidden rounded-2xl">
                <div className="-mx-0 overflow-x-auto">
                    <table className="min-w-full text-left text-sm text-on-glass">
                        <thead className="border-b border-ink-200 text-xs uppercase text-on-glass-muted">
                            <tr>
                                <th scope="col" className="whitespace-nowrap px-4 py-3">Name</th>
                                <th scope="col" className="whitespace-nowrap px-4 py-3">Email</th>
                                <th scope="col" className="whitespace-nowrap px-4 py-3">Role</th>
                                <th scope="col" className="whitespace-nowrap px-4 py-3">Status</th>
                                <th scope="col" className="whitespace-nowrap px-4 py-3 text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.users.length ? (
                                data.users.map((u) => (
                                    <tr className="border-b border-ink-200 transition-colors hover:bg-ink-100" key={u.id}>
                                        <td className="whitespace-nowrap px-4 py-3 font-medium">{u.name}</td>
                                        <td className="max-w-[14rem] truncate px-4 py-3">{u.email}</td>
                                        <td className="whitespace-nowrap px-4 py-3">{u.role}</td>
                                        <td className="whitespace-nowrap px-4 py-3">{u.is_disabled ? 'Disabled' : 'Active'}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-end">
                                            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                                                <Link to={`/admin/users/${u.id}`} className="text-indigo-600 hover:underline">View</Link>
                                                {u.can_edit ? <Link to={`/admin/users/${u.id}/edit`} className="text-amber-600 hover:underline">Edit</Link> : null}
                                                {u.can_delete ? <button type="button" className="text-red-500 hover:underline" onClick={() => deleteUser(`/api/admin/users/${u.id}`, reload)}>Delete</button> : null}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan={5} className="px-4 py-8 text-center text-on-glass-muted">No users found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {data.last_page > 1 ? (
                    <div className="border-t border-ink-200 px-4 py-3">
                        <Pagination page={data.page} lastPage={data.last_page} total={data.total} perPage={10} onPage={(n) => apply({ q, role, page: n })} />
                    </div>
                ) : data.total > 0 ? (
                    <div className="border-t border-ink-200 px-4 py-2 text-xs text-on-glass-muted">Showing {data.total} user(s)</div>
                ) : null}
            </div>
        </div>
    );
}

// ---- Top smokers ----------------------------------------------------------------

export function AdminTop() {
    useTitle('Top smokers');
    const { data, error } = usePageData('/api/admin/top-smokers');
    if (!data) return <PageState error={error} />;
    return (
        <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3">
                <h1 className="text-3xl text-on-glass">Top smokers (7 days)</h1>
                <Link to="/admin/users" className="text-sm text-indigo-600">All users</Link>
            </div>
            <div className="glass-card overflow-hidden rounded-2xl">
                <ol className="divide-y divide-ink-100">
                    {data.users.map((u, i) => (
                        <li className="px-4 py-3 flex justify-between items-center gap-3 text-on-glass hover:bg-ink-50" key={u.id}>
                            <span><span className="text-on-glass-muted w-8 inline-block">#{i + 1}</span> {u.name}</span>
                            <span className="font-semibold">{u.cigs} cigs</span>
                        </li>
                    ))}
                </ol>
            </div>
        </div>
    );
}

// ---- One user -------------------------------------------------------------------

export function AdminUser() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { data, error, setData } = usePageData(`/api/admin/users/${id}`);
    const [limit, setLimit] = useState(null);
    useTitle(data ? `${data.user.name} — Admin` : 'Admin');
    const ref = useEnter(!!data, ':scope > *', { y: 16, stagger: 0.06, duration: 0.45 });
    if (!data) return <PageState error={error} />;
    const u = data.user;

    const saveLimit = async () => {
        try {
            await api.patch(`/api/admin/users/${id}/limit`, { daily_limit: parseInt(limit ?? data.daily_limit, 10) });
            window.alert('Saved');
        } catch (err) {
            window.alert(err.message);
        }
    };
    const toggle = async () => {
        try {
            const res = await api.post(`/api/admin/users/${id}/toggle-disabled`);
            setData((d) => ({ ...d, user: { ...d.user, is_disabled: res.is_disabled } }));
        } catch (err) {
            window.alert(err.message);
        }
    };

    return (
        <div className="space-y-6 user-admin-enter" ref={ref}>
            <Link to="/admin/users" className="text-sm text-indigo-600">← Back</Link>
            <h1 className="text-3xl text-on-glass">{u.name}</h1>
            <p className="text-on-glass-muted">{u.email} · {u.role}</p>

            <div className="grid sm:grid-cols-3 gap-4">
                {[['Today', data.today], ['Week', data.weekTotal], ['Month', data.monthTotal]].map(([label, n]) => (
                    <div className="glass-card p-4 card-hover" key={label}>
                        <p className="text-xs text-on-glass-muted">{label}</p>
                        <p className="text-2xl font-bold text-on-glass">{n}</p>
                    </div>
                ))}
            </div>

            <div className="glass-card p-5 card-hover space-y-4">
                <h3 className="font-semibold text-on-glass">Actions</h3>
                <div className="flex flex-wrap gap-3 items-end">
                    <div>
                        <label className="text-xs text-on-glass-muted" htmlFor="adm-limit">Daily limit</label>
                        <input type="number" id="adm-limit" min="0" max="500" className="sx-input sx-input--sm block mt-1 w-28" value={limit ?? data.daily_limit} onChange={(e) => setLimit(e.target.value)} />
                    </div>
                    <button type="button" id="adm-save-limit" className="btn-gradient text-sm py-2 px-4" onClick={saveLimit}>Update limit</button>
                    {!data.is_super_admin ? (
                        <button type="button" id="adm-toggle" className="rounded-full border border-ink-200 px-4 py-2 text-sm text-on-glass hover:bg-ink-100" onClick={toggle}>
                            {u.is_disabled ? 'Enable user' : 'Disable user'}
                        </button>
                    ) : null}
                </div>
                {data.can_delete ? (
                    <button type="button" className="text-sm text-red-500 hover:underline" onClick={() => deleteUser(`/api/admin/users/${id}`, () => navigate('/admin/users'))}>Delete user</button>
                ) : null}
            </div>

            <div className="glass-card p-4 card-hover">
                <h3 className="text-sm font-semibold text-on-glass mb-2">7-day trend</h3>
                <div className="h-56">
                    <ChartCanvas id="uChart" type="line" labels={data.lineChart.map((r) => monthDay(r.date))} data={data.lineChart.map((r) => r.count)} dataset={{ borderColor: '#7C7BF5', fill: true, backgroundColor: 'rgba(124, 123, 245, 0.15)', tension: 0.4 }} options={chartOpt()} />
                </div>
            </div>
        </div>
    );
}

// ---- Add / edit a user ------------------------------------------------------------

function useUserForm(initial, send) {
    const [form, setForm] = useState(initial);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const navigate = useNavigate();
    const bind = (name) => ({ name, value: form[name], onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })) });
    const onSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
            const data = await send(form);
            showFlash(data.status, { path: '/admin/users' });
            navigate('/admin/users');
        } catch (err) {
            setErrors(Object.keys(err.errors || {}).length ? err.errors : { name: [err.message] });
            setBusy(false);
        }
    };
    return { form, setForm, errors, busy, bind, onSubmit };
}

function FormFrame({ title, children }) {
    const ref = useEnter(true, ':scope > *', { y: 14, stagger: 0.06, duration: 0.4 });
    return (
        <div className="mx-auto max-w-lg space-y-6 admin-user-form-enter" ref={ref}>
            <Link to="/admin/users" className="text-sm text-indigo-600">← Back to users</Link>
            <h1 className="text-2xl text-on-glass">{title}</h1>
            {children}
        </div>
    );
}

const FormButtons = ({ label, busy }) => (
    <div className="flex flex-wrap gap-3 pt-2">
        <button type="submit" className="btn-gradient text-sm py-2 px-5" disabled={busy}>{label}</button>
        <Link to="/admin/users" className="rounded-full border border-ink-200 px-4 py-2 text-sm text-on-glass hover:bg-ink-100">Cancel</Link>
    </div>
);

function CreateForm({ roles }) {
    const f = useUserForm({ name: '', email: '', password: '', password_confirmation: '', role: Object.keys(roles)[0] || 'user' }, (form) => api.post('/api/admin/users', form));
    return (
        <form className="glass-card space-y-4 p-6" onSubmit={f.onSubmit}>
            <div>
                <label className={labelClass} htmlFor="au-name">Name</label>
                <input id="au-name" type="text" required className={inputClass} {...f.bind('name')} />
                <FieldErr errors={f.errors} name="name" />
            </div>
            <div>
                <label className={labelClass} htmlFor="au-email">Email</label>
                <input id="au-email" type="email" required autoComplete="username" className={inputClass} {...f.bind('email')} />
                <FieldErr errors={f.errors} name="email" />
            </div>
            <div>
                <label className={labelClass} htmlFor="au-password">Password</label>
                <input id="au-password" type="password" required autoComplete="new-password" className={inputClass} {...f.bind('password')} />
                <FieldErr errors={f.errors} name="password" />
            </div>
            <div>
                <label className={labelClass} htmlFor="au-password2">Confirm password</label>
                <input id="au-password2" type="password" required autoComplete="new-password" className={inputClass} {...f.bind('password_confirmation')} />
            </div>
            <div>
                <label className={labelClass} htmlFor="au-role">Role</label>
                <select id="au-role" required className="sx-select sx-select--sm mt-1 block w-full" {...f.bind('role')}>
                    {Object.entries(roles).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
                <FieldErr errors={f.errors} name="role" />
            </div>
            <FormButtons label="Create" busy={f.busy} />
        </form>
    );
}

export function AdminUserCreate() {
    useTitle('Add user');
    const { data, error } = usePageData('/api/admin/users/create');
    if (!data) return <PageState error={error} />;
    return <FormFrame title="Add user"><CreateForm roles={data.roles} /></FormFrame>;
}

function EditForm({ id, user, roles, canDisable }) {
    const hasRoles = Object.keys(roles).length > 0;
    const f = useUserForm(
        { name: user.name, email: user.email, role: user.role, is_disabled: user.is_disabled, password: '', password_confirmation: '' },
        (form) => api.patch(`/api/admin/users/${id}`, form),
    );
    const plain = 'mt-1 block w-full rounded-xl border border-ink-200 bg-ink-50 px-3 py-2 text-on-glass';
    return (
        <form className="glass-card space-y-4 p-6" onSubmit={f.onSubmit}>
            <div>
                <label className={labelClass} htmlFor="au-name">Name</label>
                <input id="au-name" type="text" required className={plain} {...f.bind('name')} />
                <FieldErr errors={f.errors} name="name" />
            </div>
            <div>
                <label className={labelClass} htmlFor="au-email">Email</label>
                <input id="au-email" type="email" required autoComplete="username" className={plain} {...f.bind('email')} />
                <FieldErr errors={f.errors} name="email" />
            </div>
            {hasRoles ? (
                <div>
                    <label className={labelClass} htmlFor="au-role">Role</label>
                    <select id="au-role" required className="sx-select sx-select--sm mt-1 block w-full" {...f.bind('role')}>
                        {Object.entries(roles).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                    <FieldErr errors={f.errors} name="role" />
                </div>
            ) : null}
            {canDisable ? (
                <div className="flex items-center gap-2 pt-1">
                    <input type="checkbox" name="is_disabled" id="is_disabled" className="rounded border-ink-200 text-indigo-600 focus:ring-indigo-500" checked={!!f.form.is_disabled} onChange={(e) => f.setForm((s) => ({ ...s, is_disabled: e.target.checked }))} />
                    <label htmlFor="is_disabled" className="text-sm text-on-glass">Account disabled</label>
                </div>
            ) : null}
            <div>
                <label className={labelClass} htmlFor="au-password">New password <span className="font-normal opacity-70">(leave blank to keep)</span></label>
                <input id="au-password" type="password" autoComplete="new-password" className={inputClass} {...f.bind('password')} />
                <FieldErr errors={f.errors} name="password" />
            </div>
            <div>
                <label className={labelClass} htmlFor="au-password2">Confirm new password</label>
                <input id="au-password2" type="password" autoComplete="new-password" className={inputClass} {...f.bind('password_confirmation')} />
            </div>
            <FormButtons label="Save" busy={f.busy} />
        </form>
    );
}

export function AdminUserEdit() {
    useTitle('Edit user');
    const { id } = useParams();
    const { data, error } = usePageData(`/api/admin/users/${id}/edit`);
    if (!data) return <PageState error={error} />;
    return (
        <FormFrame title={`Edit user: ${data.user.name}`}>
            <EditForm id={id} user={data.user} roles={data.roles} canDisable={data.can_disable} />
        </FormFrame>
    );
}

// ---- Super admin ------------------------------------------------------------------

export function SuperDashboard() {
    useTitle('Super admin');
    const { data, error } = usePageData('/api/super');
    const ref = useEnter(!!data, ':scope > *', { stagger: 0.06 });
    if (!data) return <PageState error={error} />;
    const tiles = [['Users', data.totalUsers], ['Admins', data.totalAdmins], ['All-time cigs', data.totalCigs], ['Today platform', data.todayCigs]];
    return (
        <div className="space-y-6 super-enter" ref={ref}>
            <h1 className="text-3xl text-on-glass">Global overview</h1>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {tiles.map(([label, n]) => (
                    <div className="glass-card p-5 card-hover" key={label}>
                        <p className="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{label}</p>
                        <p className="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{n}</p>
                    </div>
                ))}
            </div>
            <div className="glass-card p-4 card-hover">
                <h3 className="text-sm font-semibold text-on-glass mb-2">Platform usage (7d)</h3>
                <div className="h-64">
                    <ChartCanvas id="superChart" type="line" labels={data.labels} data={data.usage} dataset={{ label: 'Cigarettes', borderColor: '#7C7BF5', backgroundColor: 'rgba(124, 123, 245, 0.2)', fill: true, tension: 0.4 }} options={chartOpt(1000)} />
                </div>
            </div>
            <div>
                <Link to="/super/admins" className="btn-gradient inline-block text-center">Manage admins</Link>
                <Link to="/admin/users" className="ml-3 text-sm text-indigo-600">User admin</Link>
            </div>
        </div>
    );
}

const EMPTY_ADMIN = { name: '', email: '', password: '', password_confirmation: '' };

export function SuperAdmins() {
    useTitle('Admins');
    const [page, setPage] = useState(1);
    const { data, error, reload } = usePageData(`/api/super/admins${page > 1 ? `?page=${page}` : ''}`);
    const [form, setForm] = useState(EMPTY_ADMIN);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    if (!data) return <PageState error={error} />;
    const bind = (name) => ({ name, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

    const onSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
            const res = await api.post('/api/super/admins', form);
            showFlash(res.status);
            setForm(EMPTY_ADMIN);
            reload();
        } catch (err) {
            setErrors(Object.keys(err.errors || {}).length ? err.errors : { name: [err.message] });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-8 max-w-2xl">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl text-on-glass">Administrators</h1>
                <Link to="/super" className="text-sm text-indigo-600">Overview</Link>
            </div>

            <div className="glass-card p-6 card-hover">
                <h2 className="text-lg font-semibold text-on-glass mb-4">Create admin</h2>
                <form className="space-y-4" onSubmit={onSubmit}>
                    <div>
                        <label className="text-xs text-on-glass-muted" htmlFor="sa-name">Name</label>
                        <input id="sa-name" type="text" required className="sx-input sx-input--sm mt-1 w-full" {...bind('name')} />
                        <FieldErr errors={errors} name="name" />
                    </div>
                    <div>
                        <label className="text-xs text-on-glass-muted" htmlFor="sa-email">Email</label>
                        <input id="sa-email" type="email" required className="sx-input sx-input--sm mt-1 w-full" {...bind('email')} />
                        <FieldErr errors={errors} name="email" />
                    </div>
                    <div>
                        <label className="text-xs text-on-glass-muted" htmlFor="sa-password">Password</label>
                        <input id="sa-password" type="password" required autoComplete="new-password" className="sx-input sx-input--sm mt-1 w-full" {...bind('password')} />
                        <FieldErr errors={errors} name="password" />
                    </div>
                    <div>
                        <label className="text-xs text-on-glass-muted" htmlFor="sa-password2">Confirm</label>
                        <input id="sa-password2" type="password" required autoComplete="new-password" className="sx-input sx-input--sm mt-1 w-full" {...bind('password_confirmation')} />
                    </div>
                    <button type="submit" className="btn-gradient" disabled={busy}>Create</button>
                </form>
            </div>

            <div className="glass-card overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm text-on-glass">
                        <thead className="text-xs text-on-glass-muted border-b border-ink-200">
                            <tr>
                                <th className="px-4 py-3 text-left">Name</th>
                                <th className="px-4 py-3 text-left">Email</th>
                                <th className="px-4 py-3 text-left">Role</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.admins.map((a) => (
                                <tr className="border-b border-ink-200" key={a.id}>
                                    <td className="px-4 py-3">{a.name}</td>
                                    <td className="px-4 py-3">{a.email}</td>
                                    <td className="px-4 py-3">{a.role}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {data.last_page > 1 ? (
                    <div className="border-t border-ink-200 px-4 py-3">
                        <Pagination page={data.page} lastPage={data.last_page} total={data.total} perPage={20} onPage={setPage} />
                    </div>
                ) : null}
            </div>
        </div>
    );
}
