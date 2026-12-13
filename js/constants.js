export const SERVICE_UUID = 0xfeff;
export const UUID_S = "02f00000-0000-0000-0000-00000000fe00";
export const UUID_N = "02f00000-0000-0000-0000-00000000ff02";
export const UUID_W = "02f00000-0000-0000-0000-00000000ff01";
export const SALT = "Mjgx1jAwXDBaMFcxCz3JBgNVBAYT4kJF7Rkw";
export const MSG_DONE = "00020300050100";

// Multi-Device BLE Protocol Profiles (Nova S Pro, Omni S Pro, Halo S Pro)
export const OMNI_FRAME_HEADER = [0x41, 0x14];
export const OMNI_CHUNK_SIZE = 252;
export const OMNI_HEARTBEAT_MS = 10000;
export const ROLL_MIN = -180;
export const ROLL_MAX = 180;
export const RAIL_MIN = -10;
export const RAIL_MAX = 10;
export const YAW_MIN = -22;
export const YAW_MAX = 22;

export const DEVICE_MODELS = {
    nova: {
        id: 'nova',
        label: 'Nova S Pro',
        shortLabel: 'Nova',
        framed: false,
        ballBytes: 24,
        hasRoll: false,
        hasRail: false,
        hasLeds: false,
        pitchMin: -20,
        pitchMax: 30,
        yawMin: -22,
        yawMax: 22
    },
    omni: {
        id: 'omni',
        label: 'Omni S Pro',
        shortLabel: 'Omni',
        framed: true,
        ballBytes: 32,
        hasRoll: true,
        hasRail: false,
        hasLeds: false,
        pitchMin: -20,
        pitchMax: 40,
        yawMin: -22,
        yawMax: 22
    },
    halo: {
        id: 'halo',
        label: 'Halo S Pro',
        shortLabel: 'Halo',
        framed: true,
        ballBytes: 64,
        hasRoll: true,
        hasRail: true,
        hasLeds: true,
        pitchMin: -20,
        pitchMax: 40,
        yawMin: -22,
        yawMax: 22
    }
};
export const DEFAULT_DEVICE_MODEL = 'omni';

export const CATEGORIES = {
    basic: ["push(b)", "push(f)", "drive(b)", "drive(f)", "loop(b)", "loop(f)", "sidespin-l(f)", "sidespin-r(b)"],
    combined: ["loop(b)-drive(b)", "loop(f)-drive(f)", "drive(f)-drive(b)", "push(f)-drive(f)", "push(b)-loop(b)", "loop(f)-drive(b)", "push(f)-loop(b)", "drive(f)-drive(f)", "push(b)-loop(f)", "push(f)-loop(f)", "loop(f)-loop(f)", "loop(b)-drive(f)", "sidespin-mix"],
    complex: ["push(b)-loop(f)-drive(b)", "push(f)-loop(b)-drive(f)", "loop(f)-drive(f)-drive(b)", "loop(b)-drive(f)-drive(b)", "drive(f)-drive(f)-drive(f)", "push(f)-loop(f)-drive(f)", "push(b)-loop(b)-drive(b)", "push(f)-loop(b)-drive(b)", "loop(f)-drive(b)-drive(f)", "loop(b)-drive(b)-drive(f)", "push(b)-loop(f)-drive(f)", "push(b)-loop(b)-drive(f)", "drive(b)-drive(f)-drive(f)", "pendulum-serve-attack", "random-drive", "23-random-drive", "all-random"],
    "custom-a": [], "custom-b": [], "custom-c": [] 
};

// Physics Constants
export const RPM_MIN = 400;
export const RPM_MAX = 7500;

// Constraints: Speed (Key) -> Max Spin (Value)
export const SPIN_LIMITS = {
    "0": 2, "0.5": 3, 
    "1": 4, "1.5": 5, 
    "2": 6, "2.5": 7, 
    "3": 8, "3.5": 9, 
    "4": 10, "4.5": 10, 
    "5": 9, "5.5": 8, 
    "6": 8, "6.5": 7, 
    "7": 6, "7.5": 5, 
    "8": 4, "8.5": 3, 
    "9": 2, "9.5": 1, 
    "10": 0
};

// Helper to create standard drill steps (supports optional 360° roll angle)
const mkStep = (t, b, h, d, f, r, roll = 0) => [[t, b, h, d, f, r, 1, undefined, undefined, undefined, 0, roll]];

// Standard Physics Presets (last value = 360° head roll in degrees)
const PUSH_B = [1547, 2915, 50, -5, 10, 1, 1, undefined, undefined, undefined, 0, 0];
const PUSH_F = [1547, 2915, 50, 5, 10, 1, 1, undefined, undefined, undefined, 0, 0];
const DRIVE_B = [3545, 2177, 50, -5, 40, 1, 1, undefined, undefined, undefined, 0, 0];
const DRIVE_F = [3545, 2177, 50, 5, 40, 1, 1, undefined, undefined, undefined, 0, 0];
const LOOP_B = [1520, 3572, 50, -5, 10, 1, 1, undefined, undefined, undefined, 0, 0];
const LOOP_F = [1520, 3572, 50, 5, 10, 1, 1, undefined, undefined, undefined, 0, 0];
// Omni S Pro 360° Sidespin Presets
const SIDESPIN_L_F = [3200, 1800, 45, 5, 25, 1, 1, undefined, undefined, undefined, 0, -60];
const SIDESPIN_R_B = [3200, 1800, 45, -5, 25, 1, 1, undefined, undefined, undefined, 0, 60];
const PENDULUM_SERVE = [1400, 3100, 35, 3, 10, 1, 1, undefined, undefined, undefined, 0, -75];

// Helper to wrap preset arrays into the correct drill structure
// Example: [A, B] -> [ [[...A]], [[...B]] ]
const combine = (arr) => arr.map(d => [d]);

export const DEFAULT_DRILLS = {
    // --- BASIC ---
    "push(b)": { 1: [mkStep(...PUSH_B)], 2: [mkStep(1205, 3257, 50, -5, 20, 1)], 3: [mkStep(863, 3599, 50, -5, 30, 1)] },
    "push(f)": { 1: [mkStep(...PUSH_F)], 2: [mkStep(1205, 3257, 50, 5, 20, 1)], 3: [mkStep(863, 3599, 50, 5, 30, 1)] },
    "drive(b)": { 1: [mkStep(...DRIVE_B)], 2: [mkStep(3545, 2177, 50, -5, 50, 1)], 3: [mkStep(3545, 2177, 50, -5, 70, 1)] },
    "drive(f)": { 1: [mkStep(...DRIVE_F)], 2: [mkStep(3545, 2177, 50, 5, 50, 1)], 3: [mkStep(3545, 2177, 50, 5, 70, 1)] },
    "loop(f)": { 1: [mkStep(...LOOP_F)], 2: [mkStep(1178, 3914, 50, 5, 20, 1)], 3: [mkStep(836, 4256, 50, 5, 30, 1)] },
    "loop(b)": { 1: [mkStep(...LOOP_B)], 2: [mkStep(1178, 3914, 50, -5, 20, 1)], 3: [mkStep(836, 4256, 50, -5, 30, 1)] },
    "sidespin-l(f)": { 1: [mkStep(3000, 1800, 45, 5, 20, 1, -45)], 2: [mkStep(3200, 1600, 45, 5, 30, 1, -60)], 3: [mkStep(3500, 1400, 45, 5, 40, 1, -90)] },
    "sidespin-r(b)": { 1: [mkStep(3000, 1800, 45, -5, 20, 1, 45)], 2: [mkStep(3200, 1600, 45, -5, 30, 1, 60)], 3: [mkStep(3500, 1400, 45, -5, 40, 1, 90)] },

    // --- COMBINED ---
    // Fixed: Removed inner brackets [LOOP_B] -> LOOP_B
    "loop(b)-drive(b)": { 1: combine([LOOP_B, DRIVE_B]), 2: combine([LOOP_B, DRIVE_B]), 3: combine([LOOP_B, DRIVE_B]) },
    "loop(f)-drive(f)": { 1: combine([LOOP_F, DRIVE_F]), 2: combine([LOOP_F, DRIVE_F]), 3: combine([LOOP_F, DRIVE_F]) },
    "drive(f)-drive(b)": { 1: combine([DRIVE_F, DRIVE_B]), 2: combine([DRIVE_F, DRIVE_B]), 3: combine([DRIVE_F, DRIVE_B]) },
    "push(f)-drive(f)": { 1: combine([PUSH_F, DRIVE_F]), 2: combine([PUSH_F, DRIVE_F]), 3: combine([PUSH_F, DRIVE_F]) },
    "push(b)-loop(b)": { 1: combine([PUSH_B, LOOP_B]), 2: combine([PUSH_B, LOOP_B]), 3: combine([PUSH_B, LOOP_B]) },
    "loop(f)-drive(b)": { 1: combine([LOOP_F, DRIVE_B]), 2: combine([LOOP_F, DRIVE_B]), 3: combine([LOOP_F, DRIVE_B]) },
    "push(f)-loop(b)": { 1: combine([PUSH_F, LOOP_B]), 2: combine([PUSH_F, LOOP_B]), 3: combine([PUSH_F, LOOP_B]) },
    "drive(f)-drive(f)": { 1: combine([DRIVE_F, DRIVE_F]), 2: combine([DRIVE_F, DRIVE_F]), 3: combine([DRIVE_F, DRIVE_F]) },
    "push(b)-loop(f)": { 1: combine([PUSH_B, LOOP_F]), 2: combine([PUSH_B, LOOP_F]), 3: combine([PUSH_B, LOOP_F]) },
    "push(f)-loop(f)": { 1: combine([PUSH_F, LOOP_F]), 2: combine([PUSH_F, LOOP_F]), 3: combine([PUSH_F, LOOP_F]) },
    "loop(f)-loop(f)": { 1: combine([LOOP_F, LOOP_F]), 2: combine([LOOP_F, LOOP_F]), 3: combine([LOOP_F, LOOP_F]) },
    "loop(b)-drive(f)": { 1: combine([LOOP_B, DRIVE_F]), 2: combine([LOOP_B, DRIVE_F]), 3: combine([LOOP_B, DRIVE_F]) },
    "sidespin-mix": { 1: combine([SIDESPIN_L_F, SIDESPIN_R_B]), 2: combine([SIDESPIN_L_F, SIDESPIN_R_B]), 3: combine([SIDESPIN_L_F, SIDESPIN_R_B]) },

    // --- COMPLEX ---
    "push(b)-loop(f)-drive(b)": { 1: combine([PUSH_B, LOOP_F, DRIVE_B]), 2: combine([PUSH_B, LOOP_F, DRIVE_B]), 3: combine([PUSH_B, LOOP_F, DRIVE_B]) },
    "push(f)-loop(b)-drive(f)": { 1: combine([PUSH_F, LOOP_B, DRIVE_F]), 2: combine([PUSH_F, LOOP_B, DRIVE_F]), 3: combine([PUSH_F, LOOP_B, DRIVE_F]) },
    "loop(f)-drive(f)-drive(b)": { 1: combine([LOOP_F, DRIVE_F, DRIVE_B]), 2: combine([LOOP_F, DRIVE_F, DRIVE_B]), 3: combine([LOOP_F, DRIVE_F, DRIVE_B]) },
    "loop(b)-drive(f)-drive(b)": { 1: combine([LOOP_B, DRIVE_F, DRIVE_B]), 2: combine([LOOP_B, DRIVE_F, DRIVE_B]), 3: combine([LOOP_B, DRIVE_F, DRIVE_B]) },
    "drive(f)-drive(f)-drive(f)": { 1: combine([DRIVE_F, DRIVE_F, DRIVE_F]), 2: combine([DRIVE_F, DRIVE_F, DRIVE_F]), 3: combine([DRIVE_F, DRIVE_F, DRIVE_F]) },
    "push(f)-loop(f)-drive(f)": { 1: combine([PUSH_F, LOOP_F, DRIVE_F]), 2: combine([PUSH_F, LOOP_F, DRIVE_F]), 3: combine([PUSH_F, LOOP_F, DRIVE_F]) },
    "push(b)-loop(b)-drive(b)": { 1: combine([PUSH_B, LOOP_B, DRIVE_B]), 2: combine([PUSH_B, LOOP_B, DRIVE_B]), 3: combine([PUSH_B, LOOP_B, DRIVE_B]) },
    "push(f)-loop(b)-drive(b)": { 1: combine([PUSH_F, LOOP_B, DRIVE_B]), 2: combine([PUSH_F, LOOP_B, DRIVE_B]), 3: combine([PUSH_F, LOOP_B, DRIVE_B]) },
    "loop(f)-drive(b)-drive(f)": { 1: combine([LOOP_F, DRIVE_B, DRIVE_F]), 2: combine([LOOP_F, DRIVE_B, DRIVE_F]), 3: combine([LOOP_F, DRIVE_B, DRIVE_F]) },
    "loop(b)-drive(b)-drive(f)": { 1: combine([LOOP_B, DRIVE_B, DRIVE_F]), 2: combine([LOOP_B, DRIVE_B, DRIVE_F]), 3: combine([LOOP_B, DRIVE_B, DRIVE_F]) },
    "push(b)-loop(f)-drive(f)": { 1: combine([PUSH_B, LOOP_F, DRIVE_F]), 2: combine([PUSH_B, LOOP_F, DRIVE_F]), 3: combine([PUSH_B, LOOP_F, DRIVE_F]) },
    "push(b)-loop(b)-drive(f)": { 1: combine([PUSH_B, LOOP_B, DRIVE_F]), 2: combine([PUSH_B, LOOP_B, DRIVE_F]), 3: combine([PUSH_B, LOOP_B, DRIVE_F]) },
    "drive(b)-drive(f)-drive(f)": { 1: combine([DRIVE_B, DRIVE_F, DRIVE_F]), 2: combine([DRIVE_B, DRIVE_F, DRIVE_F]), 3: combine([DRIVE_B, DRIVE_F, DRIVE_F]) },
    "pendulum-serve-attack": { 1: combine([PENDULUM_SERVE, DRIVE_F, DRIVE_B]), 2: combine([PENDULUM_SERVE, LOOP_F, DRIVE_B]), 3: combine([PENDULUM_SERVE, SIDESPIN_L_F, DRIVE_B]) },

    // --- RANDOM ---
    "random-drive": { 
        1: combine([DRIVE_F, DRIVE_B]), 
        2: combine([DRIVE_F, DRIVE_B]), 
        3: combine([DRIVE_F, DRIVE_B]), 
        random: true 
    },
    "23-random-drive": { 
        1: combine([DRIVE_F, DRIVE_B, DRIVE_F]), 
        2: combine([DRIVE_F, DRIVE_B, DRIVE_F]), 
        3: combine([DRIVE_F, DRIVE_B, DRIVE_F]), 
        random: true 
    },
    "all-random": { 
        1: combine([PUSH_F, PUSH_B, DRIVE_F, DRIVE_B]), 
        2: combine([PUSH_F, PUSH_B, DRIVE_F, DRIVE_B]), 
        3: combine([PUSH_F, PUSH_B, DRIVE_F, DRIVE_B]), 
        random: true 
    }
};
// --- v3 storage keys (omni3_ namespace) ---
export const KEYS = {
    collections: 'omni3_collections',
    drills: 'omni3_drills',
    defaults: 'omni3_defaults',
    stats: 'omni3_stats',
    theme: 'omni3_theme',
    countdown: 'omni3_countdown',
    goal: 'omni3_goal',
    remote: 'omni3_remote',
    history: 'omni3_history',
    lastPlayed: 'omni3_last_played',
    migrated: 'omni3_migrated',
    deviceModel: 'omni3_device_model',
    voice: 'omni3_voice'
};

export const MAX_COLLECTIONS = 50;
export const MAX_DRILLS_PER_COLLECTION = 100;
