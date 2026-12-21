import { useCallback, useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import Icon from './Icon.jsx';
import { api } from '../lib/api.js';
import '../styles/extras.css';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A stored moment in the reader's own time: ['Dec 21', '1:34 PM'] */
function localWhen(isoString) {
    const d = new Date(isoString);
    const h = d.getHours();
    return [`${MONTHS[d.getMonth()]} ${d.getDate()}`, `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`];
}

function EditModal({ entry, moods, onClose, onSaved }) {
    const [mood, setMood] = useState(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        if (!entry) return;
        setMood(entry.mood);
        setNote(entry.note || '');
        setError('');
    }, [entry]);

    const save = async () => {
        setBusy(true);
        setError('');
        try {
            const data = await api.patch(`/api/journal/${entry.id}`, { mood, note: note.trim() || null });
            onSaved(data.entry);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal open={!!entry} onClose={onClose} overlayClass="z-[75] p-4 bg-black/50" id="journal-modal" labelledBy="journal-modal-title">
            <div className="modal-glass max-w-md w-full p-6">
                <p className="text-on-glass font-semibold mb-1" id="journal-modal-title">Mood and note</p>
                <p className="text-sm text-on-glass-muted mb-4">{entry ? `${localWhen(entry.logged_at).join(', ')} · ${entry.trigger_label}` : ''}</p>
                <div className="journal-moods" role="group" aria-label="Mood">
                    {moods.map((m) => (
                        <button type="button" key={m.key} className={`journal-mood${mood === m.key ? ' is-selected' : ''}`} aria-pressed={mood === m.key} onClick={() => setMood(mood === m.key ? null : m.key)}>{m.label}</button>
                    ))}
                </div>
                <label className="text-xs text-on-glass-muted block mb-1" htmlFor="journal-note">Note</label>
                <textarea id="journal-note" rows={3} maxLength={280} className="sx-input sx-input--sm w-full" value={note} onChange={(e) => setNote(e.target.value)} />
                {error ? <p className="sx-error mt-2" role="alert">{error}</p> : null}
                <div className="flex gap-3 mt-4">
                    <button type="button" className="btn-gradient flex-1" onClick={save} disabled={busy}>Save</button>
                    <button type="button" className="text-sm text-on-glass-muted px-3" onClick={onClose}>Cancel</button>
                </div>
            </div>
        </Modal>
    );
}

/** Every logged cigarette with its trigger, mood and note, and what the moods add up to. */
export default function Journal() {
    const [state, setState] = useState({ entries: [], moods: [], insight: null, next: null, options: [], available: true, loaded: false, error: '' });
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async (before) => {
        setBusy(true);
        try {
            const data = await api.get(`/api/journal${before ? `?before=${before}` : ''}`);
            setState((s) => ({
                entries: before ? [...s.entries, ...data.entries] : data.entries,
                moods: data.moods || [],
                insight: data.insight,
                next: data.next_before,
                options: data.mood_options || s.options,
                available: data.available !== false,
                loaded: true,
                error: '',
            }));
        } catch (err) {
            setState((s) => ({ ...s, loaded: true, error: err.message }));
        } finally {
            setBusy(false);
        }
    }, []);
    useEffect(() => {
        load();
    }, [load]);

    if (!state.available) return null;
    const top = Math.max(1, ...state.moods.map((m) => m.count));

    return (
        <section className="glass-card p-4 sm:p-5" id="journal" aria-labelledby="journal-title">
            <h2 className="text-lg font-semibold text-on-glass" id="journal-title">Craving journal</h2>
            <p className="text-sm text-on-glass-muted mt-1 mb-4">Each cigarette with its trigger, and the mood and note if you added them. Times are in your local time.</p>

            {state.insight ? <p className="journal-insight">{state.insight}</p> : null}
            {state.moods.length ? (
                <div className="journal-moodbars" aria-label="Moods in the last 30 days">
                    {state.moods.map((m) => (
                        <div className="journal-moodbar" key={m.key}>
                            <span>{m.label}</span>
                            <span className="journal-moodbar__track"><span className="journal-moodbar__fill block" style={{ width: `${(m.count / top) * 100}%` }} /></span>
                            <span className="journal-moodbar__n sx-num">{m.count}</span>
                        </div>
                    ))}
                </div>
            ) : null}

            {state.error ? <p className="sx-error" role="alert">{state.error}</p> : null}
            {state.loaded && !state.entries.length && !state.error ? <p className="text-sm text-on-glass-muted">Nothing logged yet. When you log a cigarette, tap “Add a mood or note” to start your journal.</p> : null}
            {!state.loaded ? <p className="text-sm text-on-glass-muted" role="status">Loading…</p> : null}

            <ul className="journal-list">
                {state.entries.map((e) => {
                    const [day, time] = localWhen(e.logged_at);
                    return (
                        <li className="journal-item" key={e.id}>
                            <div className="journal-item__when"><strong>{time}</strong>{day}</div>
                            <div className="journal-item__body">
                                <div className="journal-item__tags">
                                    <span className="sx-pill sx-pill--clay">{e.trigger_label}</span>
                                    {e.mood_label ? <span className="sx-pill">{e.mood_label}</span> : null}
                                    {e.gap_label && e.gap_label !== '—' ? <span className="sx-pill sx-pill--sage">{e.gap_label} gap</span> : null}
                                </div>
                                {e.note ? <p className="journal-item__note">{e.note}</p> : null}
                            </div>
                            <button type="button" className="sx-iconbtn journal-item__edit" aria-label={`Edit mood and note for ${time}, ${day}`} title="Edit mood and note" onClick={() => setEditing(e)}><Icon name="pen-line" /></button>
                        </li>
                    );
                })}
            </ul>
            {state.next ? <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm mt-3" onClick={() => load(state.next)} disabled={busy}>Show older</button> : null}

            <EditModal
                entry={editing}
                moods={state.options}
                onClose={() => setEditing(null)}
                onSaved={(entry) => {
                    setEditing(null);
                    setState((s) => ({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? entry : x)) }));
                    // The mood totals above may have changed.
                    api.get('/api/journal').then((data) => setState((s) => ({ ...s, moods: data.moods || [], insight: data.insight }))).catch(() => {});
                }}
            />
        </section>
    );
}
