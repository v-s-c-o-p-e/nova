# Open Drill Control – Unofficial Web Client (Nova S Pro / Omni S Pro / Halo S Pro)

A serverless, unofficial Progressive Web App (PWA) to control compatible table tennis robots (**Nova S Pro**, **Omni S Pro**, and **Halo S Pro**) directly over Bluetooth LE (Web Bluetooth) — forked and extended from [olanga/nova](https://github.com/olanga/nova).

> **⚠️ OMNI S PRO & HALO S PRO ARE UNTESTED ON REAL HARDWARE – FEEDBACK WELCOME!**  
> While **Nova S Pro** support is based on the proven `olanga/nova` BLE client, **Omni S Pro** and **Halo S Pro** support is experimental and **has not yet been tested on physical Omni or Halo hardware**.  
> **If you own an Omni S Pro or Halo S Pro and try this app, please share your feedback!** Open a GitHub Issue with whether connecting, starting a drill, and the 360° sidespin (`Roll`), height (`Pitch`), drop point (`Yaw`), or Halo rail (`Rail`) directions work as expected. If anything fails, please include the **Debug Log** from the app's Settings screen (`⚙`) so it can be fixed quickly.

---

## Live App

Open directly in a supported browser (no installation required):  
**https://v-s-c-o-p-e.github.io/nova/**

*(Can also be installed to your home screen as an offline-capable PWA.)*

---

## Supported Robots & Auto-Detection

The app supports all three Pongbot models and adapts both the **BLE wire protocol** and the **editor UI** automatically:

- **Automatic Detection on Connect:** When you pick your robot in the browser's Bluetooth dialog, the app inspects the BLE advertising name (`NOVA...`, `OMNI_...`, `HALO_...`) and automatically switches to the matching protocol and feature set.
- **Manual Model Switcher (Offline Planning):** You can also switch between **Nova S Pro**, **Omni S Pro**, and **Halo S Pro** directly on the Home screen to create or edit drills offline before connecting. The editor automatically shows only the features supported by the selected robot.

| Model | BLE Name Prefix | Wire Protocol | Ball Struct | Editor Features | Hardware Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Nova S Pro** | `NOVA` | Raw BLE | 24 bytes/ball | Speed, Spin (Top/Back), Height (`-20°..30°`), Drop, BPM, Reps, Scatter | Proven (via `olanga/nova`) |
| **Omni S Pro** | `OMNI_` / `ME_` | Framed `0x41 0x14` + CRC-16/MODBUS + 10s Heartbeat | 32 bytes/ball | All Nova features + **360° Sidespin (`Roll`, `-180°..+180°`)** + Pitch `-20°..40°` | **Untested – feedback requested** |
| **Halo S Pro** | `HALO_` / `O07` | Framed `0x41 0x14` + CRC-16/MODBUS + 10s Heartbeat | 64 bytes/ball (incl. 8 × `uint32` LED fields) | All Omni features + **Halo Rail Position (`sp`, `-10..+10`)** | **Untested – feedback requested** |

---

## Voice Control & Audio Feedback (English)

Hands-free control using the browser's built-in **Web Speech API** (Chrome & Edge on Android, Windows, macOS — no server or API key required). Tap the **microphone icon** in the top header or enable **Voice control (English)** in Settings (`⚙`):

| Voice Command | Action | Spoken Feedback |
| :--- | :--- | :--- |
| **"Start basic"** / **"Start combined"** / **"Start complex"** | Opens the collection & starts its first drill | *"OK, starting drill Basic, Push Backhand"* |
| **"Start push forehand"** / **"Start drive"** / **"Start sidespin mix"** | Fuzzy-matches & starts the drill | *"OK, starting drill Push Forehand"* |
| **"Pause"** | Pauses the active drill | *"Paused"* |
| **"Resume"** / **"Continue"** / **"Go"** | Resumes a paused drill or skips the countdown | *"Resuming"* / *"Go"* |
| **"Stop"** | Stops the robot immediately | *"Drill stopped"* |
| **"Next"** | Starts the next drill in the active collection | *"OK, starting …"* |
| **"Level 1"** / **"Level 2"** / **"Level 3"** | Switches difficulty level | *"Level 2"* |

### Voice Mode: Device Support, Limitations & Tips

- **Where it works best:** **Windows / macOS (Chrome or Edge)** and **Android tablets/phones (Chrome or Edge)**. For the best experience at the table, wear a **single Bluetooth earbud / headset** — it picks up commands cleanly over robot motor and ball noise and plays spoken confirmations right in your ear.
- **Browser & OS limitations:**
  - **Windows / macOS (Chrome, Edge):** Full support (most reliable continuous listening, no restart beeps).
  - **Android (Chrome, Edge):** Full support. Note that Android Chrome may play a short system beep when speech recognition restarts after longer silence.
  - **iOS / iPadOS (Bluefy / Safari):** Voice recognition is generally **not supported** in iOS WebViews like Bluefy (only spoken TTS feedback works). Use touch or a Bluetooth remote button on iOS instead.
  - **Firefox / open-source Chromium on Linux:** Not supported (no built-in Web Speech Recognition service).
- **Important things to watch out for:**
  - **Internet required for voice commands:** Chrome/Edge process speech recognition online (spoken audio feedback works offline).
  - **Background noise:** Robot motors and ball bounces are loud — keep the tablet mic away from the robot head or use a Bluetooth headset/earbud, and speak short, clear commands (*"Stop"*, *"Pause"*, *"Resume"*).
  - **Foreground only:** Listening pauses automatically when the browser tab is hidden or the screen locks.
  - **Manual start per session:** For browser privacy reasons, the microphone does not auto-start on page load — tap the microphone icon once when you're ready to train.
  - **English only:** Voice commands and spoken feedback are currently English-only (`en-US`).

---

## OS & Browser Requirements

This app uses the **Web Bluetooth API**, which requires **HTTPS** (automatically provided by GitHub Pages) and a Web Bluetooth-capable browser:

| Operating System | Supported Browsers & Minimum Versions | Notes |
| :--- | :--- | :--- |
| **Android** (6.0+) | **Chrome 56+**, **Edge 79+**, **Opera 43+**, **Samsung Internet 6.4+** | Recommended for tablets/phones. Location / Nearby Devices permission must be granted for Bluetooth scanning. |
| **Windows** (10 / 11) | **Chrome 70+**, **Edge 79+**, **Opera 57+** | Built-in Bluetooth 4.0+ (BLE) adapter required. |
| **macOS** (10.10+) | **Chrome 56+**, **Edge 79+**, **Opera 43+** | Grant Bluetooth permission to the browser in *System Settings → Privacy & Security → Bluetooth*. |
| **Linux** | **Chrome 56+**, **Chromium** (BlueZ 5.41+) | May require enabling `chrome://flags/#enable-experimental-web-platform-features` and `chrome://flags/#enable-web-bluetooth`. |
| **iOS / iPadOS** (13+) | **Bluefy – Web BLE Browser** (App Store) | **Safari and Chrome on iOS do NOT support Web Bluetooth.** Open `https://v-s-c-o-p-e.github.io/nova/` inside the free **Bluefy** browser app instead. |
| **Firefox** (all platforms) | *Not supported* | Firefox does not implement the Web Bluetooth API. |

---

## Technical Protocol Details

- **BLE GATT UUIDs (shared by Nova, Omni, Halo):**
  - Service: `02f00000-0000-0000-0000-00000000fe00` (and advertising UUID `0xfeff`)
  - Write Characteristic: `02f00000-0000-0000-0000-00000000ff01`
  - Notify Characteristic: `02f00000-0000-0000-0000-00000000ff02`
- **Omni / Halo Packet Framing (`js/bluetooth.js`):** `[0x41, 0x14, len_lo, len_hi, ...payload, crc16_lo, crc16_hi]` with **CRC-16/MODBUS**, chunked to max 252 bytes (`0xFC`), plus 10-second keepalive heartbeat (`[0x83, 0x06, 0x00]`).
- **Handshake:** Local MD5 challenge-response (`0x07` → `0x08` → `0x01` → `0x02` → `0x80`).
- **CSV Backwards Compatibility (`js/csv.js`):** Exports/imports optional `Roll` and `Rail` columns while remaining 100% compatible with existing `olanga/nova` CSV files.

---

## Running Locally

Web Bluetooth requires `https://` or `http://localhost`:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in Chrome or Edge.

---

## Disclaimer, Safety & Privacy

- **Unofficial Community Project:** This is a private, non-commercial hobby project. It is **not affiliated with, endorsed by, or connected to Shanghai Future Mind Co., Ltd. or PONGBOT**. All product names and trademarks are the property of their respective owners and are used solely to identify hardware compatibility.
- **Safety & No Warranty:** This software is provided **"AS IS"**, without warranty of any kind. Table tennis robots use high-speed motors (up to 7,500 RPM) and moving mechanical axes. **Use at your own risk.** Always check the robot's position, ball path, and drill parameters before starting a drill — especially with untested Omni S Pro and Halo S Pro profiles. The contributors accept no liability for hardware damage, property damage, or personal injury.
- **Privacy:** All drills, collections, and statistics are stored locally in your browser (`localStorage`). The app contains no analytics, ads, or tracking. The optional *Share / Import by Code* feature only contacts the upstream community share server (`nova.varandal.de`) when you explicitly trigger it.

---

## Credits

Forked from the open-source [olanga/nova](https://github.com/olanga/nova) project. All credit for the original Nova S Pro Web Bluetooth client, UI, and icons belongs to `@olanga`.
