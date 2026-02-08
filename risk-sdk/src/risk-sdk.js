const RiskSDK = {};
const TASK_DURATION_MS = 35 * 1000;

let USER_ID = null;
let USER_NAME = null;
let API_KEY = null;
let BASE_URL = null;

/* 🔒 INTERNAL ENDPOINT MAP (HIDDEN) */
const ENDPOINTS = {
  fingerprintSave: "/device-fingerprint/save",
  fingerprintCompare: "/device-fingerprint/compare",

  locationSave: "/api/location/save-location",
  locationCompare: "/api/location/compare",

  behaviorSave: "/api/mouse-keyboard/base",
  behaviorCompare: "/api/mouse-keyboard/compare",

  riskEvaluate: "/api/mouse-keyboard/risk-evaluate"
};

let behavior = {
  keyData: [],
  mouseData: [],
  startTimeMs: null,
  endTimeMs: null,
  lastKeyDown: null,
  lastMouse: null
};

/* =========================
   INIT (PUBLIC)
========================= */
RiskSDK.init = function (options) {
  if (!options?.userId || !options?.username || !options?.baseUrl) {
    throw new Error(
      "RiskSDK.init requires { userId, username, baseUrl }"
    );
  }

  USER_ID = options.userId;
  USER_NAME = options.username;
  API_KEY = options.apiKey || null;
  BASE_URL = options.baseUrl.replace(/\/$/, "");

  startTask();
};

/* =========================
   INTERNAL FETCH WRAPPER
========================= */
function sdkFetch(path, options = {}) {
  return fetch(BASE_URL + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(API_KEY ? { "x-risk-api-key": API_KEY } : {}),
      ...(options.headers || {})
    }
  });
}


// Generic popup renderer (one popup, 3 states)

function showRiskPopup({ title, message, level, score }) {
  const popup = document.createElement("div");

  popup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 320px;
    padding: 16px;
    background: #fff;
    border-radius: 10px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.15);
    z-index: 999999;
    font-family: system-ui, sans-serif;
    border-left: 6px solid ${getRiskColor(level)};
  `;

  popup.innerHTML = `
    <h3 style="margin:0 0 8px">${title}</h3>
    <p style="margin:0 0 10px">${message}</p>
    <small>
      Risk level: <b>${level}</b><br/>
      Risk score: <b>${score}</b>
    </small>
  `;

  document.body.appendChild(popup);

  // setTimeout(() => popup.remove(), 6000);
}



// Risk color helper

function getRiskColor(level) {
  switch (level) {
    case "HIGH": return "#e53935";   // red
    case "MEDIUM": return "#fb8c00"; // orange
    default: return "#43a047";       // green
  }
}


/* =========================
   FRAUD RESPONSE HANDLER ✅

========================= */
function handleRiskResponse(data) {
  if (!data || typeof data !== "object") return;

  const result = data.final_result;
  const level  = data.risk_level || "LOW";
  const score  = data.risk_score;

  switch (result) {
    case "fraud":
      showRiskPopup({
        title: "🚨 Suspicious Activity Detected",
        message: "We detected unusual activity on your account.",
        level: "HIGH",
        score
      });
      break;

    case "review":
      showRiskPopup({
        title: "⚠️ Verification Recommended",
        message: "Some activity looks unusual. Please verify to continue.",
        level: "MEDIUM",
        score
      });
      break;

    case "genuine":
      showRiskPopup({
        title: "✅ Activity Verified",
        message: "Everything looks normal. You’re good to go.",
        level: "LOW",
        score
      });
      break;

    default:
      console.warn("Unknown risk result:", result);
  }
}



/* =========================
   TASK FLOW
========================= */
function startTask() {
  behavior.startTimeMs = Date.now();

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);

  setTimeout(stopTaskAndSend, TASK_DURATION_MS);
}

function stopTaskAndSend() {
  behavior.endTimeMs = Date.now();

  document.removeEventListener("keydown", onKeyDown);
  document.removeEventListener("keyup", onKeyUp);
  document.removeEventListener("mousemove", onMouseMove);

  collectAndSendAll();
}

/* =========================
   EVENTS
========================= */
function onKeyDown() {
  const now = Date.now();
  if (behavior.lastKeyDown) {
    behavior.keyData.push({
      flightTime: now - behavior.lastKeyDown,
      holdTime: null
    });
  }
  behavior.lastKeyDown = now;
}

function onKeyUp() {
  const last = behavior.keyData[behavior.keyData.length - 1];
  if (last && last.holdTime === null) {
    last.holdTime = Date.now() - behavior.lastKeyDown;
  }
}

function onMouseMove(e) {
  const now = Date.now();
  if (behavior.lastMouse) {
    const dx = e.pageX - behavior.lastMouse.x;
    const dy = e.pageY - behavior.lastMouse.y;
    const dist = Math.hypot(dx, dy);
    const dt = now - behavior.lastMouse.t;
    behavior.mouseData.push({ dx, dy, dist, dt });
  }
  behavior.lastMouse = { x: e.pageX, y: e.pageY, t: now };
}

/* =========================
   METRICS
========================= */
function avg(arr) {
  const valid = arr.filter(v => typeof v === "number" && !isNaN(v));
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
}

function coefficientOfVariation(arr) {
  const mean = avg(arr);
  if (!mean) return 0;
  const variance = avg(arr.map(v => Math.pow(v - mean, 2)));
  return Math.sqrt(variance) / mean;
}

function calculateStraightness() {
  if (behavior.mouseData.length < 2) return 0;
  let straight = 0, total = 0;

  for (let i = 1; i < behavior.mouseData.length; i++) {
    const p = behavior.mouseData[i - 1];
    const c = behavior.mouseData[i];
    const dot = p.dx * c.dx + p.dy * c.dy;
    const mag = Math.hypot(p.dx, p.dy) * Math.hypot(c.dx, c.dy);
    if (mag > 0) {
      straight += dot / mag;
      total++;
    }
  }
  return total ? Math.abs(straight / total) : 0;
}

function calculateDirectionChangeRate() {
  let changes = 0;
  for (let i = 1; i < behavior.mouseData.length; i++) {
    const p = behavior.mouseData[i - 1];
    const c = behavior.mouseData[i];
    if (p.dx * c.dx < 0 || p.dy * c.dy < 0) changes++;
  }
  return changes / (behavior.mouseData.length || 1);
}

function summarizeBehavior() {
  const durationMs = behavior.endTimeMs - behavior.startTimeMs;
  const durationSec = durationMs / 1000;

  const speeds = behavior.mouseData
    .filter(m => m.dt > 0)
    .map(m => m.dist / m.dt);

  return {
    totalTypingDuration: durationSec,
    typingSpeed: behavior.keyData.length / durationSec,
    avgKeyHoldTime: avg(behavior.keyData.map(k => k.holdTime)),
    avgFlightTime: avg(behavior.keyData.map(k => k.flightTime)),
    straightness: calculateStraightness(),
    speedCv: coefficientOfVariation(speeds),
    idleRatio:
      behavior.mouseData.filter(m => m.dt > 200).length /
      (behavior.mouseData.length || 1),
    directionChangeRate: calculateDirectionChangeRate()
  };
}

/* =========================
   SEND & CHECK
========================= */
async function collectAndSendAll() {
  const fingerprint = await collectFingerprint();
  const location = await collectLocation();
  const behaviorSummary = summarizeBehavior();

  await sdkFetch(ENDPOINTS.fingerprintSave, {
    method: "POST",
    body: JSON.stringify({
      userID: USER_ID,
      userName: USER_NAME,
      deviceData: JSON.stringify(fingerprint)
    })
  });

  await sdkFetch(ENDPOINTS.behaviorSave, {
    method: "POST",
    body: JSON.stringify({
      userID: USER_ID,
      userName: USER_NAME,
      ...behaviorSummary
    })
  });

  await sdkFetch(ENDPOINTS.locationSave, {
    method: "POST",
    body: JSON.stringify({
      userID: USER_ID,
      userName: USER_NAME,
      ...location
    })
  });

  await checkAllRisks();
}

async function checkAllRisks() {
  try {
    const res = await sdkFetch(
      `${ENDPOINTS.riskEvaluate}/${USER_ID}`,
      { method: "GET" }
    );

    const data = await res.json();

    if (!data || !data.final_result) {
      console.warn("RiskSDK: Invalid risk response", data);
      return;
    }

    handleRiskResponse(data);

  } catch (err) {
    console.error("❌ Risk evaluation failed:", err);
  }
}


/* =========================
   HELPERS
========================= */
async function collectFingerprint() {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    screenResolution: `${screen.width}x${screen.height}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
  };
}

async function collectLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) {
      return resolve({ time: new Date().toISOString() });
    }
    navigator.geolocation.getCurrentPosition(
      pos =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          time: new Date().toISOString()
        }),
      () => resolve({ time: new Date().toISOString() })
    );
  });
}

/* =========================
   EXPORT
========================= */
export default RiskSDK;
