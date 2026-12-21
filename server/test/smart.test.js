// Smart reminders: reading a pattern out of a log. No database and no network.
// Run with: node --test test/smart.test.js
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ||= 'test-secret';
const { profileFrom, hourLabel } = await import('../src/services/smart.js');

const TZ = 'Asia/Kolkata'; // UTC+5:30, no daylight saving
/** A moment on day `d` of December 2026 at a local Kolkata time. */
const at = (d, hour, minute = 0) => new Date(Date.UTC(2026, 11, d, hour, minute) - 330 * 60000);

/** Ten days: first at 08:40, a cluster around 16:00, one after dinner, last at 22:10. */
const regularDays = () => {
    const out = [];
    for (let d = 1; d <= 10; d += 1) out.push(at(d, 8, 40), at(d, 11, 5), at(d, 16, 5), at(d, 16, 35), at(d, 16, 50), at(d, 21, 15), at(d, 22, 10));
    return out;
};

test('too little logging gives no pattern', () => {
    const p = profileFrom([at(1, 9), at(1, 16), at(2, 9)], TZ);
    assert.equal(p.enough, false);
    assert.equal(p.days, 2);
    assert.deepEqual(p.risk_hours, []);
    assert.equal(p.suggested, null);
});

test('many cigarettes on too few days is still not a pattern', () => {
    const moments = [];
    for (let i = 0; i < 30; i += 1) moments.push(at(1 + (i % 3), 10, i));
    assert.equal(profileFrom(moments, TZ).enough, false);
});

test('the busiest hour is found in the person\u2019s own time zone', () => {
    const p = profileFrom(regularDays(), TZ);
    assert.equal(p.enough, true);
    assert.equal(p.days, 10);
    assert.equal(p.total, 70);
    assert.deepEqual(p.risk_hours.map((h) => h.hour), [16]);
    assert.equal(p.risk_hours[0].label, '4 pm');
    assert.equal(p.risk_hours[0].count, 30);
    assert.equal(p.risk_hours[0].share, 43);
    // The same moments read as UTC would put the peak in the late morning instead.
    assert.deepEqual(profileFrom(regularDays(), 'UTC').risk_hours.map((h) => h.hour), [11]);
});

test('first and last of the day drive the suggested times', () => {
    const p = profileFrom(regularDays(), TZ);
    assert.equal(p.first_time, '08:40');
    assert.equal(p.last_time, '22:10');
    assert.deepEqual(p.suggested, { morning_time: '08:15', evening_time: '23:00' });
});

test('suggested times stay within sensible hours', () => {
    const moments = [];
    // A night worker: first at 02:00, last at 23:50.
    for (let d = 1; d <= 10; d += 1) moments.push(at(d, 2, 0), at(d, 12, 0), at(d, 23, 50));
    const p = profileFrom(moments, TZ);
    assert.equal(p.suggested.morning_time, '05:00');
    assert.equal(p.suggested.evening_time, '23:30');
});

test('an even spread has no risk hour', () => {
    const moments = [];
    for (let d = 1; d <= 10; d += 1) for (let h = 8; h < 22; h += 1) moments.push(at(d, h, 10));
    const p = profileFrom(moments, TZ);
    assert.equal(p.enough, true);
    assert.deepEqual(p.risk_hours, []);
});

test('neighbouring hours count as one stretch, and at most three are named', () => {
    const moments = [];
    for (let d = 1; d <= 10; d += 1) {
        for (const h of [7, 8, 12, 14, 18, 19, 22, 23]) moments.push(at(d, h, 20)); // one here and there
        for (const m of [5, 20, 35, 50]) moments.push(at(d, 10, m)); // the worst hour
        for (const h of [9, 13, 16, 20]) moments.push(at(d, h, 10), at(d, h, 30), at(d, h, 50)); // 9 adjoins 10
    }
    const hours = profileFrom(moments, TZ).risk_hours.map((h) => h.hour);
    assert.deepEqual(hours, [10, 13, 16]);
});

test('hours are written the way people say them', () => {
    assert.equal(hourLabel(0), '12 am');
    assert.equal(hourLabel(12), '12 pm');
    assert.equal(hourLabel(16), '4 pm');
});
