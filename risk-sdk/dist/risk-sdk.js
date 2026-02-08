const D = {};
let s = null, r = null, f = null, y = null;
const l = {
  fingerprintSave: "/device-fingerprint/save",
  fingerprintCompare: "/device-fingerprint/compare",
  locationSave: "/api/location/save-location",
  locationCompare: "/api/location/compare",
  behaviorSave: "/api/mouse-keyboard/base",
  behaviorCompare: "/api/mouse-keyboard/compare",
  riskEvaluate: "/api/mouse-keyboard/risk-evaluate"
};
let a = {
  keyData: [],
  mouseData: [],
  startTimeMs: null,
  endTimeMs: null,
  lastKeyDown: null,
  lastMouse: null
};
D.init = function(e) {
  if (!(e != null && e.userId) || !(e != null && e.username) || !(e != null && e.baseUrl))
    throw new Error(
      "RiskSDK.init requires { userId, username, baseUrl }"
    );
  s = e.userId, r = e.username, f = e.apiKey || null, y = e.baseUrl.replace(/\/$/, ""), S();
};
function u(e, t = {}) {
  return fetch(y + e, {
    ...t,
    headers: {
      "Content-Type": "application/json",
      ...f ? { "x-risk-api-key": f } : {},
      ...t.headers || {}
    }
  });
}
function m({ title: e, message: t, level: n, score: o }) {
  const i = document.createElement("div");
  i.style.cssText = `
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
    border-left: 6px solid ${k(n)};
  `, i.innerHTML = `
    <h3 style="margin:0 0 8px">${e}</h3>
    <p style="margin:0 0 10px">${t}</p>
    <small>
      Risk level: <b>${n}</b><br/>
      Risk score: <b>${o}</b>
    </small>
  `, document.body.appendChild(i);
}
function k(e) {
  switch (e) {
    case "HIGH":
      return "#e53935";
    case "MEDIUM":
      return "#fb8c00";
    default:
      return "#43a047";
  }
}
function w(e) {
  if (!e || typeof e != "object") return;
  const t = e.final_result;
  e.risk_level;
  const n = e.risk_score;
  switch (t) {
    case "fraud":
      m({
        title: "🚨 Suspicious Activity Detected",
        message: "We detected unusual activity on your account.",
        level: "HIGH",
        score: n
      });
      break;
    case "review":
      m({
        title: "⚠️ Verification Recommended",
        message: "Some activity looks unusual. Please verify to continue.",
        level: "MEDIUM",
        score: n
      });
      break;
    case "genuine":
      m({
        title: "✅ Activity Verified",
        message: "Everything looks normal. You’re good to go.",
        level: "LOW",
        score: n
      });
      break;
    default:
      console.warn("Unknown risk result:", t);
  }
}
function S() {
  a.startTimeMs = Date.now(), document.addEventListener("keydown", h), document.addEventListener("keyup", p), document.addEventListener("mousemove", v), setTimeout(b, 35e3);
}
function b() {
  a.endTimeMs = Date.now(), document.removeEventListener("keydown", h), document.removeEventListener("keyup", p), document.removeEventListener("mousemove", v), E();
}
function h() {
  const e = Date.now();
  a.lastKeyDown && a.keyData.push({
    flightTime: e - a.lastKeyDown,
    holdTime: null
  }), a.lastKeyDown = e;
}
function p() {
  const e = a.keyData[a.keyData.length - 1];
  e && e.holdTime === null && (e.holdTime = Date.now() - a.lastKeyDown);
}
function v(e) {
  const t = Date.now();
  if (a.lastMouse) {
    const n = e.pageX - a.lastMouse.x, o = e.pageY - a.lastMouse.y, i = Math.hypot(n, o), d = t - a.lastMouse.t;
    a.mouseData.push({ dx: n, dy: o, dist: i, dt: d });
  }
  a.lastMouse = { x: e.pageX, y: e.pageY, t };
}
function c(e) {
  const t = e.filter((n) => typeof n == "number" && !isNaN(n));
  return t.length ? t.reduce((n, o) => n + o, 0) / t.length : 0;
}
function T(e) {
  const t = c(e);
  if (!t) return 0;
  const n = c(e.map((o) => Math.pow(o - t, 2)));
  return Math.sqrt(n) / t;
}
function M() {
  if (a.mouseData.length < 2) return 0;
  let e = 0, t = 0;
  for (let n = 1; n < a.mouseData.length; n++) {
    const o = a.mouseData[n - 1], i = a.mouseData[n], d = o.dx * i.dx + o.dy * i.dy, g = Math.hypot(o.dx, o.dy) * Math.hypot(i.dx, i.dy);
    g > 0 && (e += d / g, t++);
  }
  return t ? Math.abs(e / t) : 0;
}
function x() {
  let e = 0;
  for (let t = 1; t < a.mouseData.length; t++) {
    const n = a.mouseData[t - 1], o = a.mouseData[t];
    (n.dx * o.dx < 0 || n.dy * o.dy < 0) && e++;
  }
  return e / (a.mouseData.length || 1);
}
function R() {
  const t = (a.endTimeMs - a.startTimeMs) / 1e3, n = a.mouseData.filter((o) => o.dt > 0).map((o) => o.dist / o.dt);
  return {
    totalTypingDuration: t,
    typingSpeed: a.keyData.length / t,
    avgKeyHoldTime: c(a.keyData.map((o) => o.holdTime)),
    avgFlightTime: c(a.keyData.map((o) => o.flightTime)),
    straightness: M(),
    speedCv: T(n),
    idleRatio: a.mouseData.filter((o) => o.dt > 200).length / (a.mouseData.length || 1),
    directionChangeRate: x()
  };
}
async function E() {
  const e = await O(), t = await A(), n = R();
  await u(l.fingerprintSave, {
    method: "POST",
    body: JSON.stringify({
      userID: s,
      userName: r,
      deviceData: JSON.stringify(e)
    })
  }), await u(l.behaviorSave, {
    method: "POST",
    body: JSON.stringify({
      userID: s,
      userName: r,
      ...n
    })
  }), await u(l.locationSave, {
    method: "POST",
    body: JSON.stringify({
      userID: s,
      userName: r,
      ...t
    })
  }), await I();
}
async function I() {
  try {
    const t = await (await u(
      `${l.riskEvaluate}/${s}`,
      { method: "GET" }
    )).json();
    if (!t || !t.final_result) {
      console.warn("RiskSDK: Invalid risk response", t);
      return;
    }
    w(t);
  } catch (e) {
    console.error("❌ Risk evaluation failed:", e);
  }
}
async function O() {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    screenResolution: `${screen.width}x${screen.height}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
  };
}
async function A() {
  return new Promise((e) => {
    if (!navigator.geolocation)
      return e({ time: (/* @__PURE__ */ new Date()).toISOString() });
    navigator.geolocation.getCurrentPosition(
      (t) => e({
        latitude: t.coords.latitude,
        longitude: t.coords.longitude,
        accuracy: t.coords.accuracy,
        time: (/* @__PURE__ */ new Date()).toISOString()
      }),
      () => e({ time: (/* @__PURE__ */ new Date()).toISOString() })
    );
  });
}
export {
  D as default
};
