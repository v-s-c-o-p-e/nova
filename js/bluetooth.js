import {
    SERVICE_UUID, UUID_S, UUID_N, UUID_W, SALT, MSG_DONE, KEYS,
    OMNI_FRAME_HEADER, OMNI_CHUNK_SIZE, OMNI_HEARTBEAT_MS,
    DEVICE_MODELS, DEFAULT_DEVICE_MODEL,
    RPM_MIN, RPM_MAX, ROLL_MIN, ROLL_MAX, RAIL_MIN, RAIL_MAX
} from './constants.js';
import { log, showToast, MD5, clamp } from './utils.js';
import { handleDone, stopRun, isRunActive } from './runner.js';
import { startSession } from './state.js';

// --- Active Device Model (nova | omni | halo) ---
function loadSavedModel() {
    try {
        const saved = localStorage.getItem(KEYS.deviceModel);
        if (saved && DEVICE_MODELS[saved]) return saved;
    } catch (_) {}
    return DEFAULT_DEVICE_MODEL;
}

let activeDeviceModel = loadSavedModel();

export function getDeviceModel() {
    return activeDeviceModel;
}

export function getDeviceProfile(modelId = activeDeviceModel) {
    return DEVICE_MODELS[modelId] || DEVICE_MODELS[DEFAULT_DEVICE_MODEL];
}

export function setDeviceModel(modelId, { silent = false } = {}) {
    if (!DEVICE_MODELS[modelId]) return;
    if (activeDeviceModel === modelId) return;
    activeDeviceModel = modelId;
    try { localStorage.setItem(KEYS.deviceModel, modelId); } catch (_) {}
    if (!silent) log(`Device model set to: ${DEVICE_MODELS[modelId].label}`);
    document.dispatchEvent(new CustomEvent('device-model-changed', { detail: { model: modelId } }));
}

export function detectModelFromBleName(name) {
    if (!name) return null;
    const upper = String(name).toUpperCase();
    if (upper.startsWith('HALO') || upper.includes('O07')) return 'halo';
    if (upper.startsWith('OMNI') || upper.startsWith('ME_')) return 'omni';
    if (upper.startsWith('NOVA') || upper.startsWith('MT_')) return 'nova';
    return null;
}

export const bleState = {
    isConnected: false,
    device: null,
    writeChar: null,
    handshakeState: "disconnected",
    connecting: false
};

const HANDSHAKE_TIMEOUT_MS = 10000;
let handshakeTimer = null;
let heartbeatTimer = null;
let failReason = null;
let rxBuffer = [];

// --- CRC-16/MODBUS (poly 0xA001, init 0xFFFF) ---
export function crc16Modbus(bytes) {
    let crc = 0xFFFF;
    for (let i = 0; i < bytes.length; i++) {
        crc ^= (bytes[i] & 0xFF);
        for (let bit = 0; bit < 8; bit++) {
            if (crc & 0x0001) {
                crc = (crc >>> 1) ^ 0xA001;
            } else {
                crc = crc >>> 1;
            }
        }
    }
    return crc & 0xFFFF;
}

// --- Omni / Halo Frame Wrapper: [0x41, 0x14, len_lo, len_hi, ...payload, crc_lo, crc_hi] ---
export function frameOmniPacket(payload) {
    const p = payload instanceof Uint8Array ? payload : new Uint8Array(payload);
    const lenWithCrc = p.length + 2;
    const body = new Uint8Array(2 + p.length);
    body[0] = lenWithCrc & 0xFF;
    body[1] = (lenWithCrc >> 8) & 0xFF;
    body.set(p, 2);

    const crc = crc16Modbus(body);
    const frame = new Uint8Array(2 + body.length + 2);
    frame[0] = OMNI_FRAME_HEADER[0]; // 0x41
    frame[1] = OMNI_FRAME_HEADER[1]; // 0x14
    frame.set(body, 2);
    frame[frame.length - 2] = crc & 0xFF;
    frame[frame.length - 1] = (crc >> 8) & 0xFF;
    return frame;
}

// --- Unframe incoming Omni / Halo packet (returns payload Uint8Array or null if incomplete) ---
export function unframeOmniPacket(rawBytes) {
    const b = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
    if (b.length >= 2 && b[0] === OMNI_FRAME_HEADER[0] && b[1] === OMNI_FRAME_HEADER[1]) {
        if (b.length < 6) return null;
        const lenWithCrc = b[2] | (b[3] << 8);
        const totalLen = 4 + lenWithCrc;
        if (b.length < totalLen) return null;
        const body = b.slice(2, totalLen - 2);
        const expectedCrc = b[totalLen - 2] | (b[totalLen - 1] << 8);
        const actualCrc = crc16Modbus(body);
        if (actualCrc !== expectedCrc) {
            log(`RX CRC mismatch (got 0x${actualCrc.toString(16)}, exp 0x${expectedCrc.toString(16)})`);
        }
        return b.slice(4, totalLen - 2);
    }
    return b;
}

function setConnecting(on) {
    bleState.connecting = on;
    if (!on) { clearTimeout(handshakeTimer); handshakeTimer = null; }
    document.dispatchEvent(new CustomEvent('connection-changed'));
}

function startHeartbeat() {
    stopHeartbeat();
    if (!getDeviceProfile().framed) return; // Nova does not require framed 0x83 heartbeat
    heartbeatTimer = setInterval(() => {
        if (bleState.isConnected && bleState.handshakeState === "ready") {
            sendPacket([0x83, 0x06, 0x00]).catch(() => {});
        }
    }, OMNI_HEARTBEAT_MS);
}

function stopHeartbeat() {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
}

let writeLock = Promise.resolve();

function describeProps(c) {
    const names = ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'];
    return names.filter(n => c.properties && c.properties[n]).join(',') || 'none';
}

export async function connectDevice() {
    if (bleState.connecting || bleState.isConnected) return;
    if (!navigator.bluetooth) {
        showToast("Bluetooth is not available in this browser (on iPhone use Bluefy)");
        return;
    }
    setConnecting(true);
    try {
        log("Scanning for Pongbot robot...");
        const device = await navigator.bluetooth.requestDevice({
            filters: [
                { services: [SERVICE_UUID] },
                { services: [UUID_S] },
                { namePrefix: "NOVA" },
                { namePrefix: "OMNI" },
                { namePrefix: "HALO" },
                { namePrefix: "PONGBOT" },
                { namePrefix: "ME_" }
            ],
            optionalServices: [UUID_S, SERVICE_UUID]
        });

        // Auto-detect robot model from BLE advertising name
        const detected = detectModelFromBleName(device.name);
        if (detected) {
            setDeviceModel(detected);
            log(`Auto-detected ${DEVICE_MODELS[detected].label} (${device.name})`);
        } else {
            log(`Device selected: ${device.name || 'Unknown'} (using ${getDeviceProfile().label})`);
        }

        bleState.device = device;
        device.addEventListener('gattserverdisconnected', onDisconnect);

        const server = await device.gatt.connect();
        log("GATT connected");
        const service = await server.getPrimaryService(UUID_S);
        log("Service found");

        const notifyChar = await service.getCharacteristic(UUID_N);
        log("Notify char: " + describeProps(notifyChar));
        notifyChar.addEventListener('characteristicvaluechanged', onNotify);
        await notifyChar.startNotifications();
        log("Notifications on");

        bleState.writeChar = await service.getCharacteristic(UUID_W);
        log("Write char: " + describeProps(bleState.writeChar));

        rxBuffer = [];
        await new Promise(r => setTimeout(r, 300));
        bleState.handshakeState = "handshake";
        const profile = getDeviceProfile();
        // Nova uses [0x07,0,0,0] unframed; Omni/Halo use [0x07,0,0] framed
        sendPacket(profile.framed ? [0x07, 0x00, 0x00] : [0x07, 0x00, 0x00, 0x00]);
        log(`${profile.shortLabel} handshake started`);

        handshakeTimer = setTimeout(() => {
            if (bleState.isConnected) return;
            log("Handshake timeout");
            failReason = "The robot did not answer - please try again";
            if (bleState.device && bleState.device.gatt.connected) bleState.device.gatt.disconnect();
            else { showToast(failReason); failReason = null; resetState(); setConnecting(false); }
        }, HANDSHAKE_TIMEOUT_MS);
    } catch (e) {
        log("Connect Error: " + e.message);
        if (e.name !== 'NotFoundError') showToast("Connection failed: " + e.message);
        if (bleState.device && bleState.device.gatt.connected) {
            failReason = "Connection failed";
            bleState.device.gatt.disconnect();
        } else {
            resetState();
            setConnecting(false);
        }
    }
}

function resetState() {
    stopHeartbeat();
    rxBuffer = [];
    bleState.isConnected = false;
    bleState.device = null;
    bleState.writeChar = null;
    bleState.handshakeState = "disconnected";
}

export function disconnectDevice() {
    if (bleState.device && bleState.device.gatt.connected) {
        bleState.device.gatt.disconnect();
    }
}

function onDisconnect() {
    resetState();
    bleState.connecting = false;
    clearTimeout(handshakeTimer); handshakeTimer = null;

    log("Disconnected");
    showToast(failReason || "Disconnected");
    failReason = null;
    if (isRunActive()) stopRun();
    document.dispatchEvent(new CustomEvent('connection-changed'));
}

async function writeChunk(arr) {
    const char = bleState.writeChar;
    if (!char) throw new Error("No Write Char");
    let via, p;
    if (char.properties.write && char.writeValueWithResponse) {
        via = "withResponse"; p = char.writeValueWithResponse(arr);
    } else if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
        via = "withoutResponse"; p = char.writeValueWithoutResponse(arr);
    } else {
        via = "writeValue"; p = char.writeValue(arr);
    }
    if (bleState.handshakeState !== "ready") log(`TX ${arr.length}B ${via}`);
    return p;
}

// Sends raw payload for Nova, or framed + 252B-chunked packet for Omni / Halo
export function sendPacket(data) {
    if (!bleState.writeChar) return Promise.reject("No Write Char");
    const profile = getDeviceProfile();
    const wireBytes = profile.framed
        ? frameOmniPacket(data)
        : (data instanceof Uint8Array ? data : new Uint8Array(data));

    writeLock = writeLock.then(async () => {
        if (!profile.framed || wireBytes.length <= OMNI_CHUNK_SIZE) {
            await writeChunk(wireBytes).catch(e => log("TX Error: " + e));
            return;
        }
        for (let offset = 0; offset < wireBytes.length; offset += OMNI_CHUNK_SIZE) {
            const chunk = wireBytes.slice(offset, offset + OMNI_CHUNK_SIZE);
            await writeChunk(chunk).catch(e => log("TX Error: " + e));
            if (offset + OMNI_CHUNK_SIZE < wireBytes.length) {
                await new Promise(r => setTimeout(r, 20));
            }
        }
    });
    return writeLock;
}

function onNotify(e) {
    const dv = e.target.value;
    const incoming = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);

    if (rxBuffer.length > 0 || (incoming.length >= 2 && incoming[0] === OMNI_FRAME_HEADER[0] && incoming[1] === OMNI_FRAME_HEADER[1])) {
        rxBuffer.push(...incoming);
        const assembled = new Uint8Array(rxBuffer);
        const payload = unframeOmniPacket(assembled);
        if (payload === null) return;
        rxBuffer = [];
        handlePayload(payload);
    } else {
        handlePayload(incoming);
    }
}

function handlePayload(payload) {
    const hex = [...payload].map(b => b.toString(16).padStart(2, '0')).join('');
    if (bleState.handshakeState !== "ready") {
        log(`RX ${payload.length}B (${bleState.handshakeState}) ${hex.slice(0, 20)}`);
    }

    const profile = getDeviceProfile();

    if (bleState.handshakeState === "handshake") {
        const str = new TextDecoder().decode(payload);
        let serial = null, code = null;
        if (payload.length >= 4 && payload[0] === 0x00 && payload[1] === 0x07) {
            const text = new TextDecoder().decode(payload.slice(4));
            if (text.length > 12) {
                serial = text.slice(0, 12);
                code = text.slice(12);
            }
        } else if (str.length > 18) {
            serial = str.slice(6, 18);
            code = str.slice(18);
        }

        if (serial && code) {
            let hashme = serial;
            for (let i = 0; i < serial.length; i++) hashme += SALT[serial.charCodeAt(i) % 0x24];
            hashme += code;
            const hash = MD5(hashme);
            const hashBytes = new TextEncoder().encode(hash);
            const resp = new Uint8Array(3 + hashBytes.length);
            resp[0] = 0x08;
            resp[1] = hashBytes.length & 0xFF;
            resp[2] = (hashBytes.length >> 8) & 0xFF;
            resp.set(hashBytes, 3);
            sendPacket(resp);
            bleState.handshakeState = "auth_1";
        }
    }
    else if (bleState.handshakeState === "auth_1") {
        sendPacket([0x01, 0x00, 0x00]); // getDeviceInfo
        bleState.handshakeState = "auth_2";
    }
    else if (bleState.handshakeState === "auth_2") {
        sendPacket([0x02, 0x00, 0x00]); // getDeviceStatus
        bleState.handshakeState = "auth_3";
    }
    else if (bleState.handshakeState === "auth_3") {
        sendPacket([0x80, 0x01, 0x00, 0x00]); // initDeviceControl
        bleState.handshakeState = "ready";
        bleState.isConnected = true;
        bleState.connecting = false;
        clearTimeout(handshakeTimer); handshakeTimer = null;
        startHeartbeat();
        startSession();
        log(`${profile.label} Ready`);
        showToast(`Connected to ${profile.label}`);
        document.dispatchEvent(new CustomEvent('connection-changed'));
    }

    if (new RegExp('^(?:..)*?' + MSG_DONE).test(hex)) {
        handleDone();
    }
}

// --- Multi-Device Ball Packing ---
// Nova (24B): us(u32), ls(u32), bh(f32 -20..30), dp(f32 -22..22), fr(f32 0.5..1.5), reps(u32)
// Omni (32B): us(u32), ds(u32), ra(f32 -180..180), pa(f32 -20..40), ya(f32 -22..22), fr(f32 0.5..1.5), cs(u32), sp(f32 0)
// Halo (64B): Omni 32B (with sp = rail) + 8 x uint32 LED fields (led1..4 rgb & flicker)
export function packBall(us, ds, bh, dp, freq, reps, _active, _speed, _spin, _type, _scatter, roll = 0, rail = 0, modelId = activeDeviceModel) {
    const profile = getDeviceProfile(modelId);
    const b = new ArrayBuffer(profile.ballBytes);
    const v = new DataView(b);

    const usClamped = clamp(Math.round(us), RPM_MIN, RPM_MAX);
    const dsClamped = clamp(Math.round(ds), RPM_MIN, RPM_MAX);
    const pa_f = ((clamp(bh, -50, 100) + 50) / 150) * (profile.pitchMax - profile.pitchMin) + profile.pitchMin;
    const ya_f = ((clamp(dp, -10, 10) + 10) / 20) * (profile.yawMax - profile.yawMin) + profile.yawMin;
    const fr_f = (clamp(freq, 0, 100) / 100) + 0.5;
    const csClamped = clamp(Math.round(reps || 1), 1, 200);

    if (profile.id === 'nova') {
        v.setUint32(0, usClamped, true);
        v.setUint32(4, dsClamped, true);
        v.setFloat32(8, pa_f, true);
        v.setFloat32(12, ya_f, true);
        v.setFloat32(16, fr_f, true);
        v.setUint32(20, csClamped, true);
        return new Uint8Array(b);
    }

    // Omni (32B) and Halo (64B; bytes 32..63 default to 0 for LEDs)
    const ra_f = clamp(Number(roll) || 0, ROLL_MIN, ROLL_MAX);
    const sp_f = profile.hasRail ? clamp(Number(rail) || 0, RAIL_MIN, RAIL_MAX) : 0;

    v.setUint32(0, usClamped, true);
    v.setUint32(4, dsClamped, true);
    v.setFloat32(8, ra_f, true);
    v.setFloat32(12, pa_f, true);
    v.setFloat32(16, ya_f, true);
    v.setFloat32(20, fr_f, true);
    v.setUint32(24, csClamped, true);
    v.setFloat32(28, sp_f, true);
    return new Uint8Array(b);
}

// --- Build startServe (0x81) command payload for the active robot model ---
export function buildStartServePacket(balls, modelId = activeDeviceModel) {
    const profile = getDeviceProfile(modelId);
    const ballSize = profile.ballBytes;
    const bodyLen = 4 + balls.length * ballSize;
    const b = new ArrayBuffer(3 + bodyLen);
    const v = new DataView(b);
    v.setUint8(0, 0x81);
    v.setUint16(1, bodyLen, true);
    v.setUint8(3, 1);
    v.setUint16(4, 1, true);
    v.setUint8(6, 0);
    const u = new Uint8Array(b);
    let off = 7;
    balls.forEach(ba => { u.set(ba, off); off += ballSize; });
    return u;
}
