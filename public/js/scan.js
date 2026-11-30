const pinPanel = document.getElementById("pinPanel");
const desk = document.getElementById("desk");
const result = document.getElementById("result");
const pinInput = document.getElementById("pinInput");
const pinError = document.getElementById("pinError");
const volunteerName = document.getElementById("volunteerName");
const lunchButton = document.getElementById("lunchButton");
const dinnerButton = document.getElementById("dinnerButton");
const startCamera = document.getElementById("startCamera");
const stopCamera = document.getElementById("stopCamera");
const reader = document.getElementById("reader");
const cameraHint = document.getElementById("cameraHint");
const manualToken = document.getElementById("manualToken");
const banner = document.getElementById("banner");
const resultTitle = document.getElementById("resultTitle");
const resultLead = document.getElementById("resultLead");
const facts = document.getElementById("facts");
const redeemBox = document.getElementById("redeemBox");
const qtyValue = document.getElementById("qtyValue");

let mealType = localStorage.getItem("scannerMeal") || "LUNCH";
let pinRequired = false;
let scanner = null;
let scanning = false;
let busy = false;
let current = null;
let quantity = 1;

volunteerName.value = localStorage.getItem("scannerVolunteer") || "";
paintMeal();

function pin() {
  return sessionStorage.getItem("scannerPin") || "";
}

function headers() {
  const value = { "Content-Type": "application/json" };
  if (pin()) value["x-scanner-pin"] = pin();
  return value;
}

function paintMeal() {
  lunchButton.classList.toggle("on", mealType === "LUNCH");
  dinnerButton.classList.toggle("on", mealType === "DINNER");
  cameraHint.textContent = mealType === "LUNCH"
    ? "બપોરના કાઉન્ટર પર ફક્ત બપોરનો QR કોડ ચાલશે."
    : "રાત્રિના કાઉન્ટર પર ફક્ત રાત્રિનો QR કોડ ચાલશે.";
}

function mealLabel(type) {
  return type === "DINNER" ? "રાત્રિ ભોજન" : "બપોરનું ભોજન";
}

function normalizeToken(raw) {
  const match = String(raw || "").match(/[a-fA-F0-9]{64}/);
  return match ? match[0].toLowerCase() : "";
}

function showDesk() {
  pinPanel.hidden = true;
  desk.hidden = false;
}

async function loadConfig() {
  const response = await fetch("/api/meals/scanner-config");
  const body = await response.json();
  pinRequired = Boolean(body.pinRequired);
  if (pinRequired && !pin()) {
    pinPanel.hidden = false;
    desk.hidden = true;
  }
}

document.getElementById("pinButton").addEventListener("click", () => {
  const value = pinInput.value.trim();
  if (!value) {
    pinError.textContent = "પિન લખો.";
    return;
  }
  sessionStorage.setItem("scannerPin", value);
  pinError.textContent = "";
  showDesk();
});

function chooseMeal(next) {
  mealType = next;
  localStorage.setItem("scannerMeal", mealType);
  paintMeal();
}

lunchButton.addEventListener("click", () => chooseMeal("LUNCH"));
dinnerButton.addEventListener("click", () => chooseMeal("DINNER"));
volunteerName.addEventListener("change", () => {
  localStorage.setItem("scannerVolunteer", volunteerName.value.trim());
});

async function ensureScanner() {
  if (!window.Html5Qrcode) throw new Error("સ્કેનર લાઇબ્રેરી લોડ થઈ નથી.");
  if (!scanner) scanner = new Html5Qrcode("reader");
  return scanner;
}

async function startScan() {
  cameraHint.textContent = "કેમેરા ચાલુ થઈ રહ્યો છે...";
  reader.hidden = false;
  const camera = await ensureScanner();
  await camera.start(
    { facingMode: "environment" },
    { fps: 8, qrbox: { width: 230, height: 230 } },
    onScan,
    () => {}
  );
  scanning = true;
  startCamera.hidden = true;
  stopCamera.hidden = false;
  paintMeal();
}

async function stopScan() {
  if (scanner && scanning) {
    try { await scanner.stop(); } catch (_) {}
  }
  scanning = false;
  reader.hidden = true;
  startCamera.hidden = false;
  stopCamera.hidden = true;
}

startCamera.addEventListener("click", async () => {
  startCamera.disabled = true;
  try {
    await startScan();
  } catch (error) {
    cameraHint.textContent = "કેમેરા ખુલ્યો નથી. બ્રાઉઝરને કેમેરાની પરવાનગી આપો, અથવા નીચે ટોકન લખો.";
    reader.hidden = true;
  } finally {
    startCamera.disabled = false;
  }
});

stopCamera.addEventListener("click", () => stopScan());

async function onScan(text) {
  if (busy) return;
  const token = normalizeToken(text);
  if (!token || (current && current.token === token && result.hidden === false)) return;
  busy = true;
  if (scanner && scanning && typeof scanner.pause === "function") scanner.pause(true);
  try {
    await lookup(token);
  } finally {
    busy = false;
  }
}

document.getElementById("manualCheck").addEventListener("click", async () => {
  if (scanner && scanning && typeof scanner.pause === "function") {
    try { scanner.pause(true); } catch (_) {}
  }
  const token = normalizeToken(manualToken.value);
  if (!token) {
    showResult({
      tone: "bad",
      title: "ટોકન અધૂરો છે",
      lead: "પાસના QRમાં 64 અક્ષરનો કોડ હોય છે. આખો કોડ મૂકો."
    });
    return;
  }
  await lookup(token);
});

async function lookup(token) {
  localStorage.setItem("scannerVolunteer", volunteerName.value.trim());
  let response;
  let body;
  try {
    response = await fetch("/api/meals/lookup", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ token, mealType })
    });
    body = await response.json();
  } catch (_) {
    showResult({ tone: "bad", title: "સર્વર સાથે સંપર્ક થયો નહીં", lead: "ઇન્ટરનેટ તપાસીને ફરી સ્કેન કરો." });
    return;
  }

  if (response.status === 401) {
    sessionStorage.removeItem("scannerPin");
    result.hidden = true;
    desk.hidden = true;
    pinPanel.hidden = false;
    pinError.textContent = "પિન ખોટો છે. ફરી લખો.";
    return;
  }

  current = { token, body, mealType };
  if (body.success) {
    quantity = Math.max(1, Number(body.remaining) || 0);
    if (body.remaining < 1) quantity = 0;
    showResult({
      tone: body.remaining > 0 ? "ok" : "warn",
      title: body.familyName || "પાસ મળ્યો",
      lead: body.remaining > 0
        ? `${mealLabel(mealType)} માટે ${body.remaining} વ્યક્તિ બાકી છે.`
        : "આ ભોજનની બધી સંખ્યા પહેલેથી નોંધાઈ ગઈ છે.",
      body,
      canRedeem: body.remaining > 0
    });
    return;
  }

  const wrong = body.code === "WRONG_MEAL";
  showResult({
    tone: wrong ? "warn" : "bad",
    title: wrong ? "આ બીજા ભોજનનો QR છે" : (body.code === "PAYMENT_PENDING" ? "ચુકવણી બાકી છે" : "QR માન્ય નથી"),
    lead: wrong
      ? `આ કોડ ${mealLabel(body.actualMeal)} માટે છે. ${mealType === "LUNCH" ? "બપોરના" : "રાત્રિના"} કાઉન્ટર પર નોંધાશે નહીં.`
      : (body.code === "INVALID_QR" ? "આ QR આ ડિજિટલ પાસ સાથે મળતો નથી." : (body.message || "ચકાસણી નિષ્ફળ.")),
    body,
    canRedeem: false
  });
  if (navigator.vibrate) navigator.vibrate(wrong ? [40, 40, 40] : 120);
}

function fact(label, value) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

function showResult({ tone, title, lead, body, canRedeem }) {
  result.hidden = false;
  banner.className = `banner ${tone}`;
  banner.textContent = tone === "ok" ? "માન્ય પાસ" : tone === "warn" ? "ધ્યાન આપો" : "નોંધાયું નહીં";
  resultTitle.textContent = title;
  resultLead.textContent = lead;
  const rows = [];
  if (body && body.passNumber) rows.push(fact("પાસ નંબર", body.passNumber));
  if (body && body.familyName) rows.push(fact("પરિવાર", body.familyName));
  if (body && body.village) rows.push(fact("ગામ", body.village));
  if (body && body.mealType) rows.push(fact("ભોજન", mealLabel(body.mealType)));
  if (body && body.allocated != null) rows.push(fact("કુલ", String(body.allocated)));
  if (body && body.used != null) rows.push(fact("પહેલેથી નોંધાયેલ", String(body.used)));
  if (body && body.remaining != null) rows.push(fact("બાકી", String(body.remaining)));
  facts.innerHTML = rows.join("");
  redeemBox.hidden = !canRedeem;
  qtyValue.textContent = String(quantity || 1);
  result.scrollIntoView({ behavior: "smooth", block: "start" });
  if (tone === "ok" && navigator.vibrate) navigator.vibrate(30);
}

document.getElementById("qtyDown").addEventListener("click", () => {
  quantity = Math.max(1, quantity - 1);
  qtyValue.textContent = String(quantity);
});

document.getElementById("qtyUp").addEventListener("click", () => {
  const max = current && current.body ? Number(current.body.remaining) || 1 : 100;
  quantity = Math.min(max, quantity + 1);
  qtyValue.textContent = String(quantity);
});

document.getElementById("redeemButton").addEventListener("click", async () => {
  if (!current) return;
  const button = document.getElementById("redeemButton");
  button.disabled = true;
  try {
    const response = await fetch("/api/meals/redeem", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        token: current.token,
        mealType: current.mealType,
        quantity,
        volunteerName: volunteerName.value.trim()
      })
    });
    const body = await response.json();
    if (response.status === 401) {
      sessionStorage.removeItem("scannerPin");
      result.hidden = true;
      desk.hidden = true;
      pinPanel.hidden = false;
      pinError.textContent = "પિન ખોટો છે. ફરી લખો.";
      return;
    }
    if (!response.ok || !body.success) {
      current.body = body;
      showResult({
        tone: "bad",
        title: body.code === "EXCEEDS_REMAINING" ? "આટલી સંખ્યા બાકી નથી" : "નોંધાયું નહીં",
        lead: body.code === "EXCEEDS_REMAINING"
          ? `બાકી ${body.remaining == null ? 0 : body.remaining} વ્યક્તિ છે.`
          : (body.message || "ફરી પ્રયત્ન કરો."),
        body,
        canRedeem: body.code === "EXCEEDS_REMAINING" && Number(body.remaining) > 0
      });
      if (body.remaining != null) {
        current.body.remaining = body.remaining;
        quantity = Math.max(1, Number(body.remaining));
        qtyValue.textContent = String(Math.min(quantity, Number(body.remaining)));
      }
      return;
    }
    current.body = body;
    quantity = 0;
    showResult({
      tone: "ok",
      title: "ભોજન નોંધાયું",
      lead: `${body.familyName || "પરિવાર"} માટે ${body.redeemed} નોંધાયા. બાકી ${body.remaining}.`,
      body,
      canRedeem: false
    });
    if (navigator.vibrate) navigator.vibrate([20, 30, 20]);
  } catch (_) {
    showResult({ tone: "bad", title: "સર્વર સાથે સંપર્ક થયો નહીં", lead: "નોંધ સેવ થઈ છે કે નહીં તે ફરી સ્કેન કરીને જુઓ." });
  } finally {
    button.disabled = false;
  }
});

document.getElementById("nextScan").addEventListener("click", async () => {
  result.hidden = true;
  current = null;
  if (scanning && scanner && typeof scanner.resume === "function") {
    try { scanner.resume(); } catch (_) {}
  }
});

loadConfig().catch(() => {
  cameraHint.textContent = "સર્વર હાલ ઉપલબ્ધ નથી. થોડી વાર પછી પેજ રિફ્રેશ કરો.";
});
