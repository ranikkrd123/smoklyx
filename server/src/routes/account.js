import { Router } from 'express';
import { one, query, update } from '../db.js';
import { sqlDateTime } from '../time.js';
import { wrap, validate, ValidationError } from '../http.js';
import { publicUser, clearSession } from '../auth.js';
import { checkPassword, assertEmailFree } from '../users.js';

const router = Router();

// ---- Profile ----------------------------------------------------------------

router.get('/profile', (req, res) => res.json({ user: publicUser(req.user) }));

router.patch(
    '/profile',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            name: { required: true, string: true, max: 255 },
            email: { required: true, email: true, max: 255 },
        });
        await assertEmailFree(data.email, req.user.id);
        const updates = { name: data.name, email: data.email, updated_at: sqlDateTime() };
        // A new address has not been confirmed yet.
        if (data.email !== req.user.email) updates.email_verified_at = null;
        await update('users', updates, 'id = ?', [req.user.id]);
        res.json({ status: 'profile-updated', user: publicUser(await one('SELECT * FROM users WHERE id = ?', [req.user.id])) });
    }),
);

router.delete(
    '/profile',
    wrap(async (req, res) => {
        const data = validate(req.body, { password: { required: true, string: true, trim: false } });
        if (!(await checkPassword(data.password, req.user.password))) throw new ValidationError({ password: 'The password is incorrect.' });
        await query('DELETE FROM users WHERE id = ?', [req.user.id]);
        clearSession(res);
        res.json({ ok: true });
    }),
);

export default router;
