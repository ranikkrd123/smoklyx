import { Router } from 'express';
import { one, query, value, update } from '../db.js';
import { today, subDays, dateRange, monthDay, sqlDateTime, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from '../time.js';
import { wrap, validate, HttpError, ValidationError, passwordRule } from '../http.js';
import { ROLE_USER, ROLE_ADMIN, ROLE_SUPER_ADMIN, isSuperAdmin, isAdmin, requireRole } from '../auth.js';
import { createUser, hashPassword, assertEmailFree } from '../users.js';
import { getSettings, saveSettings } from '../services/settings.js';
import * as stats from '../services/stats.js';

const ROLE_LABELS = { [ROLE_USER]: 'Member', [ROLE_ADMIN]: 'Admin', [ROLE_SUPER_ADMIN]: 'Super admin' };
const labelled = (keys) => Object.fromEntries(keys.map((k) => [k, ROLE_LABELS[k]]));

const rolesForCreate = (actor) => labelled(isSuperAdmin(actor) ? [ROLE_USER, ROLE_ADMIN, ROLE_SUPER_ADMIN] : [ROLE_USER]);

function rolesForEdit(actor, target) {
    if (isSuperAdmin(actor)) {
        return labelled(target.id === actor.id ? [ROLE_SUPER_ADMIN] : [ROLE_USER, ROLE_ADMIN, ROLE_SUPER_ADMIN]);
    }
    if (isAdmin(actor) && target.role === ROLE_USER) return labelled([ROLE_USER]);
    return {};
}

const canEdit = (actor, target) => isSuperAdmin(actor) || (isAdmin(actor) && target.role === ROLE_USER);
const canDelete = (actor, target) => target.id !== actor.id && !isSuperAdmin(target) && (isSuperAdmin(actor) || target.role === ROLE_USER);

const row = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, is_disabled: !!Number(u.is_disabled) });

async function findUser(id) {
    const u = Number.isInteger(Number(id)) ? await one('SELECT * FROM users WHERE id = ? LIMIT 1', [Number(id)]) : null;
    if (!u) throw new HttpError(404, 'User not found.');
    return u;
}

/** Platform-wide cigarettes per day for the last seven days. */
async function platformUsage() {
    const start = subDays(today(), 6);
    const rows = await query('SELECT `date`, SUM(`count`) AS total FROM cigarette_logs WHERE `date` BETWEEN ? AND ? GROUP BY `date` ORDER BY `date`', [start, today()]);
    const daily = {};
    for (const r of rows) daily[String(r.date).slice(0, 10)] = Number(r.total);
    const days = dateRange(start, today());
    return { labels: days.map(monthDay), usage: days.map((d) => daily[d] ?? 0) };
}

async function paginate(whereSql, params, page, perPage, orderSql) {
    const total = Number(await value(`SELECT COUNT(*) FROM users ${whereSql}`, params));
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const current = Math.min(Math.max(1, page), lastPage);
    const rows = await query(`SELECT * FROM users ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`, [...params, perPage, (current - 1) * perPage]);
    return { rows, total, page: current, last_page: lastPage, per_page: perPage };
}

// ---- Admin (admins and super admins) ----------------------------------------

export const admin = Router();
admin.use(requireRole(ROLE_ADMIN, ROLE_SUPER_ADMIN));

admin.get(
    '/users',
    wrap(async (req, res) => {
        const search = String(req.query.q ?? '').trim();
        const role = String(req.query.role ?? '');
        const where = [];
        const params = [];
        if (search) {
            where.push('(name LIKE ? OR email LIKE ?)');
            params.push(`%${search}%`, `%${search}%`);
        }
        if (role) {
            where.push('role = ?');
            params.push(role);
        }
        const list = await paginate(where.length ? `WHERE ${where.join(' AND ')}` : '', params, Number(req.query.page) || 1, 10, 'created_at DESC, id DESC');
        const { labels, usage } = await platformUsage();
        res.json({
            users: list.rows.map((u) => ({ ...row(u), can_edit: canEdit(req.user, u), can_delete: canDelete(req.user, u) })),
            total: list.total,
            page: list.page,
            last_page: list.last_page,
            charts: {
                daily_labels: labels,
                daily_usage: usage,
                totals: {
                    cigarettes_7d: usage.reduce((a, b) => a + b, 0),
                    users: Number(await value("SELECT COUNT(*) FROM users WHERE role = 'user'")),
                },
            },
        });
    }),
);

admin.get('/users/create', (req, res) => res.json({ roles: rolesForCreate(req.user) }));

admin.post(
    '/users',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            name: { required: true, string: true, max: 255 },
            email: { required: true, email: true, max: 255 },
            password: passwordRule,
            role: { required: true, string: true, in: Object.keys(rolesForCreate(req.user)) },
        });
        await assertEmailFree(data.email);
        await createUser({ name: data.name, email: data.email, password: data.password, role: data.role, isOnboarded: true });
        res.status(201).json({ status: 'User created.' });
    }),
);

admin.get(
    '/top-smokers',
    wrap(async (req, res) => {
        const rows = await query(
            `SELECT users.id, users.name, COALESCE(week_totals.cigs, 0) AS cigs
             FROM users
             LEFT JOIN (SELECT user_id, SUM(\`count\`) AS cigs FROM cigarette_logs WHERE \`date\` BETWEEN ? AND ? GROUP BY user_id) AS week_totals
               ON week_totals.user_id = users.id
             ORDER BY cigs DESC, users.id ASC
             LIMIT 20`,
            [subDays(today(), 6), today()],
        );
        res.json({ users: rows.map((r) => ({ id: r.id, name: r.name, cigs: Number(r.cigs) })) });
    }),
);

admin.get(
    '/users/:id',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        const settings = await getSettings(u.id);
        const price = Number(settings.price_per_cigarette ?? 15);
        const monthTotal = await stats.totalForRange(u.id, startOfMonth(), endOfMonth());
        res.json({
            user: row(u),
            today: await stats.todayCount(u.id),
            weekTotal: await stats.totalForRange(u.id, startOfWeek(), endOfWeek()),
            monthTotal,
            lifeMonth: stats.lifeLostBreakdown(monthTotal),
            moneyMonth: stats.moneyForCount(monthTotal, price),
            lineChart: await stats.lastSevenDaysSeries(u.id),
            daily_limit: Number(settings.daily_limit ?? 20),
            is_super_admin: isSuperAdmin(u),
            can_delete: canDelete(req.user, u),
        });
    }),
);

admin.get(
    '/users/:id/edit',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        if (!canEdit(req.user, u)) throw new HttpError(403, 'You cannot edit this account.');
        res.json({ user: row(u), roles: rolesForEdit(req.user, u), can_disable: !isSuperAdmin(u) });
    }),
);

admin.patch(
    '/users/:id',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        if (!canEdit(req.user, u)) throw new HttpError(403, 'You cannot edit this account.');

        const allowedRoles = Object.keys(rolesForEdit(req.user, u));
        const rules = {
            name: { required: true, string: true, max: 255 },
            email: { required: true, email: true, max: 255 },
        };
        const wantsPassword = typeof req.body?.password === 'string' && req.body.password !== '';
        if (wantsPassword) rules.password = passwordRule;
        if (allowedRoles.length) rules.role = { required: true, string: true, in: allowedRoles };
        const data = validate(req.body, rules);
        await assertEmailFree(data.email, u.id);

        const updates = { name: data.name, email: data.email, updated_at: sqlDateTime() };
        if (!isSuperAdmin(u)) updates.is_disabled = [true, 1, '1', 'true', 'on'].includes(req.body?.is_disabled) ? 1 : 0;
        if (data.role) updates.role = data.role;
        if (wantsPassword) updates.password = await hashPassword(data.password);
        await update('users', updates, 'id = ?', [u.id]);
        res.json({ status: 'User updated.' });
    }),
);

admin.delete(
    '/users/:id',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        if (u.id === req.user.id) throw new ValidationError({ user: 'Cannot delete yourself.' });
        if (isSuperAdmin(u)) throw new ValidationError({ user: 'Super admin accounts cannot be deleted.' });
        if (!isSuperAdmin(req.user) && u.role !== ROLE_USER) throw new HttpError(403, 'You cannot delete this account.');
        await query('DELETE FROM users WHERE id = ?', [u.id]);
        res.json({ status: 'User deleted.' });
    }),
);

admin.patch(
    '/users/:id/limit',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        const data = validate(req.body, { daily_limit: { required: true, integer: true, min: 0, max: 500 } });
        await saveSettings(u.id, { daily_limit: data.daily_limit });
        res.json({ ok: true, daily_limit: data.daily_limit });
    }),
);

admin.post(
    '/users/:id/toggle-disabled',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        if (isSuperAdmin(u)) return res.status(422).json({ ok: false, message: 'Cannot modify super admin' });
        const next = Number(u.is_disabled) ? 0 : 1;
        await update('users', { is_disabled: next, updated_at: sqlDateTime() }, 'id = ?', [u.id]);
        res.json({ ok: true, is_disabled: !!next });
    }),
);

// ---- Super admin ------------------------------------------------------------

export const superAdmin = Router();
superAdmin.use(requireRole(ROLE_SUPER_ADMIN));

superAdmin.get(
    '/',
    wrap(async (req, res) => {
        const { labels, usage } = await platformUsage();
        res.json({
            totalUsers: Number(await value('SELECT COUNT(*) FROM users')),
            totalAdmins: Number(await value("SELECT COUNT(*) FROM users WHERE role IN ('admin', 'super_admin')")),
            totalCigs: Number((await value('SELECT COALESCE(SUM(`count`), 0) FROM cigarette_logs')) ?? 0),
            todayCigs: Number((await value('SELECT COALESCE(SUM(`count`), 0) FROM cigarette_logs WHERE `date` = ?', [today()])) ?? 0),
            labels,
            usage,
        });
    }),
);

superAdmin.get(
    '/admins',
    wrap(async (req, res) => {
        const list = await paginate("WHERE role IN ('admin', 'super_admin')", [], Number(req.query.page) || 1, 20, 'role ASC, id ASC');
        res.json({
            admins: list.rows.map((u) => ({ ...row(u), can_delete: u.id !== req.user.id && !isSuperAdmin(u) })),
            total: list.total,
            page: list.page,
            last_page: list.last_page,
        });
    }),
);

superAdmin.post(
    '/admins',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            name: { required: true, string: true, max: 255 },
            email: { required: true, email: true, max: 255 },
            password: passwordRule,
        });
        await assertEmailFree(data.email);
        await createUser({ name: data.name, email: data.email, password: data.password, role: ROLE_ADMIN, isOnboarded: true });
        res.status(201).json({ status: 'Admin created.' });
    }),
);

superAdmin.delete(
    '/users/:id',
    wrap(async (req, res) => {
        const u = await findUser(req.params.id);
        if (u.id === req.user.id) throw new ValidationError({ user: 'Cannot delete yourself.' });
        if (isSuperAdmin(u)) throw new ValidationError({ user: 'Super admin accounts cannot be deleted from the panel.' });
        await query('DELETE FROM users WHERE id = ?', [u.id]);
        res.json({ status: 'User deleted.' });
    }),
);
