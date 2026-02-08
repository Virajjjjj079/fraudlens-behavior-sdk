(function (window) {

  const RiskSDK = {};
  const TASK_DURATION_MS = 35 * 1000;

  let USER_ID = null;
  let USER_NAME = null;

  let behavior = {
    keyData: [],
    mouseData: [],
    startTimeMs: null,
    endTimeMs: null,
    lastKeyDown: null,
    lastMouse: null
  };

  /* =========================
     INIT
  ========================= */
  RiskSDK.init = function (options) {
    if (!options || !options.userId || !options.username) {
      throw new Error("RiskSDK: userId and username are required");
    }

    USER_ID = options.userId;
    USER_NAME = options.username;
    RiskSDK.endpoints = options.endpoints;

    startTask();
  };

 //show fraud message
  function showFraudWarning(message, severity) {
  const banner = document.createElement("div");

  banner.style.position = "fixed";
  banner.style.top = "0";
  banner.style.left = "0";
  banner.style.width = "100%";
  banner.style.padding = "14px";
  banner.style.zIndex = "99999";
  banner.style.fontFamily = "Arial, sans-serif";
  banner.style.textAlign = "center";
  banner.style.color = "#fff";
  banner.style.background =
    severity === "HIGH" ? "#d32f2f" : "#f57c00";

  banner.innerText = message || "Suspicious activity detected";

  document.body.appendChild(banner);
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
     BEHAVIOR METRICS (UNCHANGED)
  ========================= */
  function avg(arr) {
    const valid = arr.filter(v => typeof v === "number" && !isNaN(v));
    return valid.length ? valid.reduce((a,b)=>a+b,0)/valid.length : 0;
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
      durationMs,
      totalTypingDuration: durationSec,
      typingSpeed: behavior.keyData.length / durationSec,
      avgKeyHoldTime: avg(behavior.keyData.map(k => k.holdTime)),
      avgFlightTime: avg(behavior.keyData.map(k => k.flightTime)),
      straightness: calculateStraightness(),
      speedCv: coefficientOfVariation(speeds),
      idleRatio: behavior.mouseData.filter(m => m.dt > 200).length / (behavior.mouseData.length || 1),
      directionChangeRate: calculateDirectionChangeRate()
    };
  }

  async function checkMouseKeyboardRisk(userId) {
  try {
    const res = await fetch(
      RiskSDK.endpoints.behaviorCompare + "/" + userId
    );
    const data = await res.json();

    if (data.result === "fraud") {
      showFraudWarning(
        "Suspicious mouse or keyboard behavior detected",
        "HIGH"
      );
    }
  } catch (e) {
    console.error("Mouse-keyboard risk check failed", e);
  }
}


  /* =========================
     DEVICE FINGERPRINT
  ========================= */
  async function collectFingerprint() {
    const plugins = Array.from(navigator.plugins || [])
      .map(p => p.name)
      .join(", ");

    const fonts = [
      "Helvetica", "Arial", "Times New Roman",
      "Courier New", "Georgia"
    ].filter(f => document.fonts.check(`12px ${f}`))
     .join(", ");

    return {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      language: navigator.language,
      screenResolution: `${screen.width}x${screen.height}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      timezoneOffset: new Date().getTimezoneOffset() * -1,
      colorDepth: screen.colorDepth,
      plugins,
      fonts
    };
  }

  
async function checkDeviceFingerprintRisk(userId) {
  try {
    const res = await fetch(
      RiskSDK.endpoints.deviceCompare + "/" + userId
    );

    const data = await res.json();

    if (data.result === "fraud") {
      showFraudWarning(
        data.message || "Suspicious device detected",
        data.severity || "HIGH"
      );
    }
  } catch (e) {
    console.error("Device fingerprint risk check failed", e);
  }
}


  /* =========================
     LOCATION
  ========================= */
  async function collectLocation() {
    return new Promise(resolve => {
      if (!navigator.geolocation) {
        return resolve({
          latitude: null,
          longitude: null,
          accuracy: null,
          time: new Date().toISOString()
        });
      }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          time: new Date().toISOString()
        }),
        () => resolve({
          latitude: null,
          longitude: null,
          accuracy: null,
          time: new Date().toISOString()
        })
      );
    });
  }

  async function checkLocationRisk(userId) {
  try {
    const res = await fetch(
      RiskSDK.endpoints.locationCompare + "/" + userId
    );
    const data = await res.json();

    if (data.result === "fraud") {
      showFraudWarning(data.message, data.severity);
    }
  } catch (e) {
    console.error("Location risk check failed", e);
  }
}


  /* =========================
     SEND ALL
  ========================= */
  async function collectAndSendAll() {
    const fingerprint = await collectFingerprint();
    const location = await collectLocation();
    const behaviorSummary = summarizeBehavior();

    fetch(RiskSDK.endpoints.fingerprint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userID: USER_ID,
        userName: USER_NAME,
        deviceData: JSON.stringify(fingerprint)
      })
    });  
    await new Promise(r => setTimeout(r, 300));

// ✅ fetch compare result
    await checkDeviceFingerprintRisk(USER_ID);
    

    fetch(RiskSDK.endpoints.behavior, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userID: USER_ID,
        userName: USER_NAME,
        startTime: new Date(behavior.startTimeMs).toISOString(),
        endTime: new Date(behavior.endTimeMs).toISOString(),
        ...behaviorSummary
      })
    });
    await checkMouseKeyboardRisk(USER_ID);

    fetch(RiskSDK.endpoints.location, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userID: USER_ID,
        userName: USER_NAME,
        ...location
      })
    });
    await checkLocationRisk(USER_ID);
  }

  

  window.RiskSDK = RiskSDK;

})(window);
