import { Router } from 'express';
import { wrap, validate } from '../http.js';
import { today } from '../time.js';
import { buildDashboardPayload } from '../services/dashboard.js';
import * as extras from '../services/extras.js';
import { schema } from '../migrate.js';
import { saveCraving, cravingSummary } from '../services/sos.js';

const router = Router();
const missing = (res) => res.status(503).json({ message: 'This feature is not set up on the server yet.' });

// ---- Craving SOS ------------------------------------------------------------

router.get(
    '/cravings/summary',
    wrap(async (req, res) => {
        if (!schema.sos) return missing(res);
        res.json(await cravingSummary(req.user.id));
    }),
);

router.post(
    '/cravings',
    wrap(async (req, res) => {
        if (!schema.sos) return missing(res);
        res.status(201).json(await saveCraving(req.user.id, req.body));
    }),
);

// ---- Craving journal --------------------------------------------------------

router.get(
    '/journal',
    wrap(async (req, res) => {
        const before = Number(req.query.before);
        res.json(await extras.journal(req.user.id, { before: Number.isInteger(before) && before > 0 ? before : null }));
    }),
);

router.patch(
    '/journal/:id',
    wrap(async (req, res) => {
        if (!schema.journal) return missing(res);
        const data = validate(req.body, {
            mood: { nullable: true, string: true, in: extras.MOODS },
            note: { nullable: true, string: true, max: 280 },
        });
        const id = Number(req.params.id);
        const entry = Number.isInteger(id) ? await extras.updateJournalEntry(req.user.id, id, data) : null;
        if (!entry) return res.status(404).json({ message: 'That entry could not be found.' });
        res.json({ entry });
    }),
);

// ---- Other nicotine ---------------------------------------------------------

router.post(
    '/nicotine',
    wrap(async (req, res) => {
        if (!schema.nicotine) return missing(res);
        const data = validate(req.body, { kind: { required: true, string: true, in: extras.NICOTINE_KEYS } });
        await extras.logNicotine(req.user.id, data.kind);
        res.json(await buildDashboardPayload(req.user.id));
    }),
);

router.delete(
    '/nicotine/:kind',
    wrap(async (req, res) => {
        if (!schema.nicotine) return missing(res);
        if (!extras.NICOTINE_KEYS.includes(req.params.kind)) return res.status(404).json({ message: 'Not found.' });
        await extras.undoNicotine(req.user.id, req.params.kind);
        res.json(await buildDashboardPayload(req.user.id));
    }),
);

// ---- Buddies ----------------------------------------------------------------

router.get('/pages/buddies', wrap(async (req, res) => res.json(await extras.buddiesPage(req.user))));

router.post(
    '/buddies/invite/reset',
    wrap(async (req, res) => {
        if (!schema.buddies) return missing(res);
        res.json({ code: await extras.inviteCode(req.user.id, true) });
    }),
);

router.post(
    '/buddies/accept',
    wrap(async (req, res) => {
        if (!schema.buddies) return missing(res);
        const data = validate(req.body, { code: { required: true, string: true, max: 32 } });
        const result = await extras.acceptInvite(req.user.id, data.code);
        if (!result.ok) return res.status(422).json(result);
        res.json({ ...result, ...(await extras.buddiesPage(req.user)) });
    }),
);

router.delete(
    '/buddies/:id',
    wrap(async (req, res) => {
        if (!schema.buddies) return missing(res);
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || !(await extras.removeBuddy(req.user.id, id))) return res.status(404).json({ message: 'That buddy could not be found.' });
        res.json(await extras.buddiesPage(req.user));
    }),
);

// ---- Export -----------------------------------------------------------------

router.get(
    '/export.csv',
    wrap(async (req, res) => {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="smokly-x-${today()}.csv"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(await extras.exportCsv(req.user.id));
    }),
);

export default router;
