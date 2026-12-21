// Calm background music for the craving tools, with a quiet hum when the files cannot be played.
import { getAudioContext } from './shared.jsx';

const MIND_TRACKS = [
    '/music/emand_edroff-cosmic-connection-471909.mp3',
    '/music/metriko-cosmic-exploration-soundscape-364796.mp3',
    '/music/metriko-cosmic-tranquility-364767.mp3',
];
export const MIND_SOUND_KEY = 'smoklyx-mind-reset-sound';
export const MIND_OPTIONS = [['random', 'Random (each time)'], ['0', 'Cosmic connection'], ['1', 'Cosmic exploration'], ['2', 'Cosmic tranquility']];

let mindAudio = null;
let mindOsc = null;
let mindGain = null;

function stopMindHum() {
    const osc = mindOsc;
    const gain = mindGain;
    mindOsc = null;
    mindGain = null;
    if (!osc && !gain) return;
    try {
        const ctx = gain?.context;
        if (gain && ctx && ctx.state !== 'closed') {
            const now = ctx.currentTime;
            gain.gain.cancelScheduledValues(now);
            gain.gain.setValueAtTime(Math.max(0.001, Math.min(gain.gain.value, 0.12)), now);
            gain.gain.linearRampToValueAtTime(0, now + 0.22);
        }
    } catch {
        /* ignore */
    }
    setTimeout(() => {
        try {
            osc?.stop();
            osc?.disconnect();
            gain?.disconnect();
        } catch {
            /* ignore */
        }
    }, 280);
}

/** A quiet hum for when the music files cannot be played. */
function startMindHum() {
    stopMindHum();
    const ctx = getAudioContext();
    if (!ctx) return;
    const arm = () => {
        try {
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = 196;
            const gain = ctx.createGain();
            gain.gain.value = 0;
            osc.connect(gain);
            gain.connect(ctx.destination);
            gain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.45);
            osc.start();
            mindOsc = osc;
            mindGain = gain;
        } catch {
            /* ignore */
        }
    };
    try {
        if (ctx.state === 'suspended') ctx.resume().then(arm).catch(() => {});
        else arm();
    } catch {
        /* ignore */
    }
}

export function stopMindSound() {
    stopMindHum();
    const audio = mindAudio;
    mindAudio = null;
    if (!audio) return;
    try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
    } catch {
        /* ignore */
    }
}

/** Loop the chosen track until the person leaves. */
export function startMindSound(pick) {
    stopMindSound();
    const index = pick === 'random' ? Math.floor(Math.random() * MIND_TRACKS.length) : Math.min(MIND_TRACKS.length - 1, Math.max(0, parseInt(pick, 10) || 0));
    const audio = new Audio(MIND_TRACKS[index]);
    audio.loop = true;
    audio.volume = 0.45;
    mindAudio = audio;
    const fallBack = () => {
        if (mindAudio !== audio) return;
        mindAudio = null;
        try {
            audio.pause();
        } catch {
            /* ignore */
        }
        startMindHum();
    };
    audio.addEventListener('error', fallBack, { once: true });
    audio.play().catch(fallBack);
}

export const savedMindPick = () => {
    try {
        const saved = localStorage.getItem(MIND_SOUND_KEY);
        return MIND_OPTIONS.some(([value]) => value === saved) ? saved : 'random';
    } catch {
        return 'random';
    }
};
