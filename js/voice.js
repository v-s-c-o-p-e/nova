// English Voice Control (Web Speech API) + Audio Feedback (Speech Synthesis).
// Works in Chrome & Edge on Android, Windows, and macOS (no server or API key needed).
import { KEYS } from './constants.js';
import {
    collections, currentCollectionId, collectionDrills, getCollection,
    formatNameForKey, lastPlayedDrill
} from './state.js';
import { bleState } from './bluetooth.js';
import { startDrillSequence, stopRun, togglePause, skipCountdown, getRunState } from './runner.js';
import { openCollection, chooseLevel } from './screens.js';
import { log, showToast } from './utils.js';

let voiceEnabled = false;
let recognition = null;
let restartTimer = null;
let isSpeaking = false;
let speakCooldownUntil = 0;

function getSpeechRecognitionCtor() {
    return (typeof window !== 'undefined')
        ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
        : null;
}

export function voiceSupported() {
    return !!getSpeechRecognitionCtor();
}

export function voiceIsOn() {
    return voiceEnabled;
}

// --- Text-to-Speech (English Audio Feedback) ---
export function speak(text) {
    if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 1.05;
        utter.onstart = () => { isSpeaking = true; };
        utter.onend = () => {
            isSpeaking = false;
            speakCooldownUntil = Date.now() + 350;
        };
        utter.onerror = () => {
            isSpeaking = false;
            speakCooldownUntil = Date.now() + 200;
        };
        isSpeaking = true;
        window.speechSynthesis.speak(utter);
    } catch (e) {
        isSpeaking = false;
        log("TTS error: " + e.message);
    }
}

// --- Friendly spoken name for drill keys like "push(f)" -> "Push Forehand" ---
export function spokenDrillName(key, customName = null) {
    const raw = customName || formatNameForKey(key);
    return String(raw)
        .replace(/\(f\)/gi, ' Forehand')
        .replace(/\(b\)/gi, ' Backhand')
        .replace(/[-_]+/g, ' ')
        .replace(/\bL\b/g, 'Left')
        .replace(/\bR\b/g, 'Right')
        .replace(/\s+/g, ' ')
        .trim();
}

// --- Normalization for fuzzy English voice matching ---
function normalizeText(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/\(f\)/g, ' forehand ')
        .replace(/\(b\)/g, ' backhand ')
        .replace(/\bside\s+spin\b/g, ' sidespin ')
        .replace(/\bfore\s+hand\b/g, ' forehand ')
        .replace(/\bback\s+hand\b/g, ' backhand ')
        .replace(/\bcustom\s+hey\b/g, ' custom a ')
        .replace(/\bcustom\s+be\b/g, ' custom b ')
        .replace(/\bcustom\s+see\b/g, ' custom c ')
        .replace(/\bone\b/g, '1')
        .replace(/\btwo\b/g, '2')
        .replace(/\bthree\b/g, '3')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function scoreMatch(queryNorm, candidateNorm) {
    if (!queryNorm || !candidateNorm) return 0;
    if (queryNorm === candidateNorm) return 100;
    if (candidateNorm.startsWith(queryNorm)) return 85;
    if (candidateNorm.includes(queryNorm)) return 75;
    const qWords = queryNorm.split(' ').filter(Boolean);
    const cWords = candidateNorm.split(' ').filter(Boolean);
    if (qWords.length === 0) return 0;
    let matched = 0;
    for (const qw of qWords) {
        if (cWords.some(cw => cw === qw || cw.startsWith(qw))) matched++;
    }
    if (matched === 0) return 0;
    return Math.round((matched / qWords.length) * 60) + (matched === cWords.length ? 10 : 0);
}

// --- Pure Command Parser (exported for unit testing) ---
// Returns one of:
//   { action: 'stop' }
//   { action: 'pause' }
//   { action: 'resume' }
//   { action: 'next' }
//   { action: 'level', level: 1|2|3 }
//   { action: 'open_collection', collection }
//   { action: 'start_collection', collection, drill }
//   { action: 'start_drill', collection, drill }
//   { action: 'start_default' }
//   null (not recognized)
export function parseVoiceCommand(transcript, ctx) {
    const norm = normalizeText(transcript);
    if (!norm) return null;

    // 1. Immediate safety / playback commands
    if (/^(stop|stop drill|abort|cancel|halt)\b/.test(norm) || norm === 'stop') {
        return { action: 'stop' };
    }
    if (/^(pause|pause drill|hold|wait)\b/.test(norm)) {
        return { action: 'pause' };
    }
    if (/^(resume|continue|go|unpause|resume drill)\b/.test(norm)) {
        return { action: 'resume' };
    }
    if (/^(next|next drill|skip)\b/.test(norm)) {
        return { action: 'next' };
    }

    // 2. Difficulty level: "level 1", "set level 2", "difficulty 3"
    const lvlMatch = norm.match(/\b(?:level|difficulty)\s*([123])\b/);
    if (lvlMatch) {
        return { action: 'level', level: parseInt(lvlMatch[1], 10) };
    }

    const cols = ctx?.collections || [];
    const getDrills = ctx?.getDrills || (() => []);
    const activeColId = ctx?.currentCollectionId || null;

    // Helper: find best matching collection
    const findCollection = (targetNorm) => {
        let best = null, bestScore = 0;
        for (const col of cols) {
            const s = Math.max(
                scoreMatch(targetNorm, normalizeText(col.name)),
                scoreMatch(targetNorm, normalizeText(col.id))
            );
            if (s > bestScore) { bestScore = s; best = col; }
        }
        return bestScore >= 70 ? best : null;
    };

    // Helper: find best matching drill across collections (prefers currently open collection)
    const findDrill = (targetNorm) => {
        let best = null, bestScore = 0;
        for (const col of cols) {
            const list = getDrills(col.id) || [];
            for (const item of list) {
                const display = spokenDrillName(item.key, item.name);
                const s1 = scoreMatch(targetNorm, normalizeText(display));
                const s2 = scoreMatch(targetNorm, normalizeText(item.key));
                let score = Math.max(s1, s2);
                if (score > 0 && col.id === activeColId) score += 8;
                if (score > bestScore) {
                    bestScore = score;
                    best = { collection: col, drill: item };
                }
            }
        }
        return bestScore >= 55 ? best : null;
    };

    // 3. "open <collection>"
    const openMatch = norm.match(/^(?:open|show|select)\s+(?:collection\s+)?(.+)$/);
    if (openMatch) {
        const col = findCollection(openMatch[1].trim());
        if (col) return { action: 'open_collection', collection: col };
    }

    // 4. "start [drill] [target]" or "play [drill] [target]"
    if (/^(?:start|play|run)(?:\s+drill)?$/.test(norm)) {
        return { action: 'start_default' };
    }
    const startMatch = norm.match(/^(?:start|play|run)\s+(?:drill\s+)?(.+)$/);
    if (startMatch) {
        const target = startMatch[1].trim();
        // Check collection first (e.g. "start drill basic", "start combined", "start complex")
        const col = findCollection(target);
        if (col) {
            const list = getDrills(col.id) || [];
            return { action: 'start_collection', collection: col, drill: list[0] || null };
        }
        // Otherwise match a specific drill (e.g. "start push forehand", "start sidespin mix")
        const hit = findDrill(target);
        if (hit) {
            return { action: 'start_drill', collection: hit.collection, drill: hit.drill };
        }
        return { action: 'unknown_target', target };
    }

    return null;
}

// --- Execute a parsed command against the live app ---
function executeVoiceCommand(cmd) {
    if (!cmd) return;
    const state = getRunState();

    switch (cmd.action) {
        case 'stop':
            if (state.isActive) {
                stopRun();
                speak("Drill stopped");
                showToast("Voice: Stop");
            } else {
                speak("No drill running");
            }
            return;

        case 'pause':
            if (state.isRunning && !state.isPaused) {
                togglePause();
                speak("Paused");
                showToast("Voice: Pause");
            } else if (state.isPaused) {
                speak("Already paused");
            } else {
                speak("No drill running");
            }
            return;

        case 'resume':
            if (state.isPaused) {
                togglePause();
                speak("Resuming");
                showToast("Voice: Resume");
            } else if (state.isActive && !state.isRunning) {
                skipCountdown();
                speak("Go");
                showToast("Voice: Go");
            } else {
                speak("Nothing to resume");
            }
            return;

        case 'level':
            if (currentCollectionId) {
                chooseLevel(cmd.level);
                speak(`Level ${cmd.level}`);
                showToast(`Voice: Level ${cmd.level}`);
            } else {
                speak("Open a collection first to change level");
            }
            return;

        case 'open_collection':
            openCollection(cmd.collection.id);
            speak(`Opened ${cmd.collection.name}`);
            showToast(`Voice: ${cmd.collection.name}`);
            return;

        case 'next': {
            const colId = currentCollectionId || (collections[0] && collections[0].id);
            if (!colId) return;
            const list = collectionDrills(colId);
            if (!list.length) { speak("This collection is empty"); return; }
            const idx = list.findIndex(d => d.key === lastPlayedDrill);
            const nextItem = list[(idx + 1) % list.length];
            if (!bleState.isConnected) {
                openCollection(colId);
                speak("Please connect to the robot first");
                showToast("Connect to robot first");
                return;
            }
            if (state.isActive) stopRun();
            openCollection(colId);
            const spoken = spokenDrillName(nextItem.key, nextItem.name);
            speak(`OK, starting ${spoken}`);
            showToast(`Voice: Starting ${spoken}`);
            startDrillSequence(nextItem.key);
            return;
        }

        case 'start_default': {
            const colId = currentCollectionId || (collections[0] && collections[0].id);
            if (!colId) return;
            const list = collectionDrills(colId);
            if (!list.length) { speak("No drills available"); return; }
            const item = list.find(d => d.key === lastPlayedDrill) || list[0];
            if (!bleState.isConnected) {
                openCollection(colId);
                speak("Please connect to the robot first");
                showToast("Connect to robot first");
                return;
            }
            if (state.isActive) stopRun();
            openCollection(colId);
            const spoken = spokenDrillName(item.key, item.name);
            speak(`OK, starting drill ${spoken}`);
            showToast(`Voice: Starting ${spoken}`);
            startDrillSequence(item.key);
            return;
        }

        case 'start_collection': {
            openCollection(cmd.collection.id);
            if (!cmd.drill) {
                speak(`${cmd.collection.name} collection is empty`);
                return;
            }
            if (!bleState.isConnected) {
                speak(`Opened ${cmd.collection.name}. Please connect to the robot first`);
                showToast(`Opened ${cmd.collection.name} (not connected)`);
                return;
            }
            if (state.isActive) stopRun();
            const spoken = spokenDrillName(cmd.drill.key, cmd.drill.name);
            speak(`OK, starting drill ${cmd.collection.name}, ${spoken}`);
            showToast(`Voice: ${cmd.collection.name} – ${spoken}`);
            startDrillSequence(cmd.drill.key);
            return;
        }

        case 'start_drill': {
            openCollection(cmd.collection.id);
            const spoken = spokenDrillName(cmd.drill.key, cmd.drill.name);
            if (!bleState.isConnected) {
                speak(`Found ${spoken}. Please connect to the robot first`);
                showToast(`Connect to robot first`);
                return;
            }
            if (state.isActive) stopRun();
            speak(`OK, starting drill ${spoken}`);
            showToast(`Voice: Starting ${spoken}`);
            startDrillSequence(cmd.drill.key);
            return;
        }

        case 'unknown_target':
            speak(`Sorry, I could not find drill ${cmd.target}`);
            showToast(`Voice: Unknown drill "${cmd.target}"`);
            return;
    }
}

// --- SpeechRecognition Lifecycle ---
function startListening() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;
    stopListening();

    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
        if (isSpeaking || Date.now() < speakCooldownUntil) return;
        for (let i = event.resultIndex; i < event.results.length; i++) {
            if (!event.results[i].isFinal) continue;
            const transcript = event.results[i][0]?.transcript?.trim();
            if (!transcript) continue;
            log(`Voice RX: "${transcript}"`);
            const cmd = parseVoiceCommand(transcript, {
                collections,
                currentCollectionId,
                getDrills: collectionDrills
            });
            if (cmd) executeVoiceCommand(cmd);
        }
    };

    rec.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        log(`Voice error: ${event.error}`);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            showToast("Microphone permission denied");
            setVoiceOn(false, { silent: true });
        }
    };

    rec.onend = () => {
        if (voiceEnabled && document.visibilityState === 'visible') {
            clearTimeout(restartTimer);
            restartTimer = setTimeout(() => {
                if (voiceEnabled) {
                    try { rec.start(); } catch (_) {}
                }
            }, 300);
        }
    };

    recognition = rec;
    try {
        rec.start();
        return true;
    } catch (e) {
        log("Voice start error: " + e.message);
        return false;
    }
}

function stopListening() {
    clearTimeout(restartTimer);
    restartTimer = null;
    if (recognition) {
        try { recognition.onend = null; recognition.stop(); } catch (_) {}
        recognition = null;
    }
}

export function setVoiceOn(on, { silent = false } = {}) {
    if (on && !voiceSupported()) {
        showToast("Voice control requires Chrome or Edge");
        updateVoiceUI();
        return;
    }
    voiceEnabled = !!on;
    try { localStorage.setItem(KEYS.voice, voiceEnabled ? '1' : '0'); } catch (_) {}

    if (voiceEnabled) {
        const ok = startListening();
        if (ok && !silent) {
            speak("Voice control on");
            showToast("Voice control ON (English)");
        }
    } else {
        stopListening();
        if (!silent) {
            speak("Voice control off");
            showToast("Voice control OFF");
        }
    }
    updateVoiceUI();
}

export function updateVoiceUI() {
    const sw = document.getElementById('switch-voice');
    if (sw) sw.classList.toggle('on', voiceEnabled);
    const card = document.getElementById('voice-card');
    if (card) card.hidden = !voiceEnabled;
    const btn = document.getElementById('btn-voice-header');
    if (btn) {
        btn.classList.toggle('listening', voiceEnabled);
        btn.setAttribute('aria-pressed', voiceEnabled ? 'true' : 'false');
        btn.title = voiceEnabled ? 'Voice control ON (click to stop)' : 'Voice control OFF (click to start)';
    }
}

export function initVoice() {
    // Do not auto-start microphone on cold page load without user gesture; restore only UI state
    // and let the user tap the mic button or Settings switch to activate.
    voiceEnabled = false;
    updateVoiceUI();
    document.addEventListener('visibilitychange', () => {
        if (!voiceEnabled) return;
        if (document.visibilityState === 'hidden') stopListening();
        else startListening();
    });
}
