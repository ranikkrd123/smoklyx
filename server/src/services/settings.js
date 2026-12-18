import { one, insert, update } from '../db.js';
import { sqlDateTime } from '../time.js';

/** A user's settings row, created with the defaults the first time it is needed. */
export async function getSettings(userId) {
    let row = await one('SELECT * FROM user_settings WHERE user_id = ? LIMIT 1', [userId]);
    if (!row) {
        const ts = sqlDateTime();
        await insert('user_settings', {
            user_id: userId,
            daily_limit: 20,
            price_per_cigarette: 15,
            quit_mode: 0,
            created_at: ts,
            updated_at: ts,
        });
        row = await one('SELECT * FROM user_settings WHERE user_id = ? LIMIT 1', [userId]);
    }
    return row;
}

/** Save changes and return the fresh row. */
export async function saveSettings(userId, data) {
    await getSettings(userId);
    await update('user_settings', { ...data, updated_at: sqlDateTime() }, 'user_id = ?', [userId]);
    return getSettings(userId);
}
