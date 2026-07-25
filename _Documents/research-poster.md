# DriveGuard: Real-Time Drowsy-Driving Detection and Alert System

**A Web-Based Computer Vision Prototype for Fleet Driver Safety**

DT-508 Final Project · Mr. Pasu Nimsuwan · M.Sc. in Strategic Digital Technology, College of Creative Design and Entertainment Technology · 2026

---

## Problem Statement (English poster panel — ≤ 800 words)

Drowsy driving is one of the leading causes of road accidents worldwide, and the risk is amplified for professional drivers — public transport operators, freight truckers, and long-haul drivers — who spend extended hours behind the wheel, often during the night when the body's circadian rhythm naturally dips into a low-alertness state.

Today, most fleet operators rely on three weak mechanisms to manage this risk. **Self-reporting** rarely happens, because drivers fear being reprimanded or pulled off a route. **Random supervisor checks** cannot cover every hour of every shift and cannot intervene the moment drowsiness actually occurs. **Passive dash-cams** only provide a recording to review after the fact — they offer no real-time warning at all. The critical gap is the absence of an **early-warning mechanism** that detects drowsiness signals as they emerge and immediately notifies both the driver and a central control center, so that intervention can happen before an accident, not after.

**DriveGuard** closes this gap using computer vision and browser-based machine learning to continuously monitor a driver's face through an ordinary webcam, with a two-tier alerting design:

1. **In-cab alert** — an immediate audio warning (beep) played on the driver's own device to snap attention back to the road.
2. **Control-center alert** — a real-time signal pushed to a fleet monitoring dashboard when a critical event is detected, so an operator can intervene (call the driver, order a rest stop) while there is still time.

This two-layer signal creates a genuine "second line of defense": if the driver does not respond to the in-cab alert, a human operator is already aware and can act.

The system detects three independent drowsiness signals from facial landmarks, computed entirely client-side in the browser: **Eye Aspect Ratio (EAR)** for prolonged eye closure, **Mouth Aspect Ratio (MAR)** for yawning, and a **head-pose pitch ratio** for head-nodding/dozing. Signals are combined by taking the *highest* severity across all three, so a driver need not fail all three checks to be flagged — any single strong signal, or several weaker signals together, triggers escalation through four levels: `normal → watch → warn → critical`. An automatic escalation rule also raises `warn` to `critical` if the driver does not respond within 8 seconds, guarding against the case where a driver is too drowsy to react at all.

Before detection begins, each driver goes through a **3-second calibration** step that establishes a personal baseline EAR and head pitch (accounting for natural variation in eye shape and camera angle across individuals) and simultaneously performs a **liveness check** — the system requires at least one genuine eye blink during calibration, rejecting the session if none is detected, which prevents someone from holding up a photo to spoof the camera.

Driver identity is verified before every trip using a lightweight **face-recognition second factor**: a 128-dimensional face descriptor is extracted in-browser (`face-api.js`) and compared against a previously enrolled embedding stored as a `pgvector` column in PostgreSQL, using Euclidean distance against a fixed threshold. This runs alongside — not instead of — standard email/password login, and only applies to drivers the admin has enrolled.

Beyond detection, DriveGuard closes the loop operationally: every event (severity, EAR/MAR/head-pose values, timestamp, trip) is logged to PostgreSQL and broadcast over WebSocket to the control-center dashboard the instant it is recorded, updating every connected operator's screen without a page refresh. Operators can also message a specific driver back through the same real-time channel. The architecture additionally supports pluggable **rule models** — behavior-detection models trained externally in Google's Teachable Machine and exported to TensorFlow.js — which an admin can upload and activate without touching the core codebase, letting the system's detection vocabulary grow over time.

As an academic prototype, DriveGuard is deliberately scoped: it is validated in a simulated classroom/lab environment with a webcam rather than an in-vehicle IR camera, targets a fleet of 10–20 concurrent drivers rather than production scale, and does not carry any medical or regulatory safety certification. Within that scope, it demonstrates that a fully browser-based, GPU-free architecture can deliver low-latency drowsiness detection and control-center alerting using only commodity hardware — a meaningful proof of concept for low-cost fleet safety tooling.

---

## Methodology

```mermaid
flowchart LR
    A[Driver logs in<br/>email + password → JWT] --> B{Face enrolled?}
    B -- yes --> C[Face verification<br/>128-d descriptor, face-api.js]
    B -- no --> D[Skip to trip start]
    C --> D[Start trip<br/>POST /trips/start]
    D --> E[3s Calibration<br/>baseline EAR/pitch + liveness blink check]
    E --> F[Real-time detection loop<br/>mediapipe FaceLandmarker · WASM]
    F --> G[Compute EAR · MAR · Head-pose pitch<br/>+ optional TFJS rule model]
    G --> H{Max severity<br/>across signals}
    H -- normal --> F
    H -- watch/warn/critical --> I[Beep alert on driver device<br/>Web Audio API]
    I --> J[POST /api/events → PostgreSQL]
    J --> K[WebSocket broadcast<br/>/api/ws/control-center]
    K --> L[Control-center dashboard<br/>updates live, color-coded grid]
    L --> M[Operator sends message<br/>back to driver via WS]
    M --> F
```

**Design principles**

- **Client-side inference first.** All facial-landmark math (EAR/MAR/head-pose) runs in the browser via WebAssembly (mediapipe `FaceLandmarker`), avoiding video round-trips to the server and keeping detection latency low on ordinary CPUs.
- **Multi-signal fusion, not single-cue triggers.** Severity is the *maximum* across EAR, MAR, and head-pose simultaneously — a driver yawning while also nodding is flagged faster than either signal alone would allow.
- **Personalized baselines.** A short per-driver calibration compensates for natural anatomical variation, reducing false positives that a fixed global threshold would produce.
- **Two-tier alerting with escalation.** In-cab audio plus control-center broadcast, with automatic severity escalation if the driver fails to respond — modeled directly on the "second line of defense" safety pattern used in industrial alarm design.
- **Modular rule models.** Teachable Machine → TensorFlow.js models can be uploaded and hot-swapped by an admin, so new drowsiness behaviors can be added without a code deployment.

**Tech stack:** Next.js 16 (driver client + control-center dashboard) · FastAPI backend · PostgreSQL + `pgvector` · WebSocket real-time channel (optional Redis pub/sub for multi-instance scale) · mediapipe tasks-vision · face-api.js · TensorFlow.js.

---

## Results & Testing

### Automated test coverage

| Level | Tool | Tests | Coverage |
|---|---|---|---|
| Backend (unit/integration) | pytest | 52 | Auth, authorization/IDOR regressions, face-embedding matching, trip lifecycle, rule-model upload, report export |
| Frontend (unit) | Vitest | 26 | EAR/MAR/head-pose severity classification logic, offline event retry queue |
| End-to-end | Playwright | 16 | Login flows, operator dashboard, driver management, CSV/PDF report export |
| **Total** | | **94** | |

### Performance

| Metric | Target | Measured |
|---|---|---|
| Critical-event alert latency (driver → control-center dashboard) | ≤ 2 s | ~1.06 s (single-run measurement; repeat ≥10 runs for a stable average) |
| Face-verification accuracy | 0 false-accepts across test set | Verified case-by-case: same face → distance 0.12 (accepted); different face → distance 14.4 (rejected). Full 10–20 person test set still pending |
| Frame processing rate | ≥ 10 FPS on consumer CPU | To be measured on target test hardware |
| Concurrent DB connections | Support ~20 concurrent users | 40 concurrent requests tested successfully against a single backend worker |

### Usability testing — System Usability Scale (SUS)

*Planned validation, to be run with 10–20 test participants (students/lab volunteers acting as drivers and operators) after a short guided session with the driver-client and control-center apps.*

| SUS item (1 = strongly disagree, 5 = strongly agree) | Purpose |
|---|---|
| I would like to use this system frequently | Adoption intent |
| The system was unnecessarily complex | Complexity perception |
| The system was easy to use | Core usability |
| I would need support from a technical person to use it | Learnability/support need |
| The functions were well integrated | Workflow coherence |
| There was too much inconsistency | Consistency |
| Most people would learn this quickly | **Learning effect** |
| The system felt cumbersome to use | Friction |
| I felt confident using the system | Confidence |
| I needed to learn a lot before I could use it | Onboarding cost |

**Reporting plan:** compute the standard SUS score (0–100 scale) per role (driver vs. operator), and report a learning-effect delta by re-timing task completion (e.g., "start a trip and pass verification," "acknowledge and respond to a critical alert") between a participant's first and second attempt.

> Fill in actual SUS score, task-completion-time delta, and FPS/latency measurements here once the participant study is run — this section is currently a validated instrument and protocol, not yet completed data.

---

## Suggested Figures (2–3 images for the poster)

1. **System architecture diagram** — the three-tier flow (driver-client → FastAPI backend → control-center), reused/simplified from the Methodology flowchart above, rendered in the poster's accent color rather than black-and-white.
2. **Screenshot: driver-client severity states** — a small strip of 3–4 UI states (normal/watch/warn/critical) showing the color-coded full-width banner, to visually demonstrate the "glanceable while driving" design.
3. **Screenshot or chart: control-center live grid + a results chart** — the operator dashboard grid mid-alert (red card highlighted) alongside a simple bar/gauge chart of the SUS score once measured, or the 94-test automated coverage breakdown as a stacked bar.

**Poster visual guidance:** use the project's existing severity color palette (normal = green, watch/warn = amber/orange, critical = red) as the accent system throughout the poster — headers, the architecture diagram's WebSocket path, and chart bars — rather than defaulting to grayscale/black-and-white blocks.

---

*Source: [`_Documents/BRD.md`](./BRD.md), [`_Documents/SRS.md`](./SRS.md), [`README.md`](../README.md) — all figures above reflect the actual implemented system as of 2026-07-19, not the original plan (see each document's "ความแตกต่างจากแผนเดิม" / deviation notes for details).*
