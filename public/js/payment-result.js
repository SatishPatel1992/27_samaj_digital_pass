const root = document.getElementById("result");
const params = new URLSearchParams(location.search);
const orderId = params.get("order") || "";
let polls = 0;
let shown = "";
let timer = 0;

const copy = {
  checking: {
    icon: "wait",
    mark: "…",
    title: "ચુકવણી તપાસી રહ્યા છીએ",
    lead: "કૃપા કરીને આ પાનું બંધ કરશો નહીં."
  },
  paid: {
    icon: "ok",
    mark: "✓",
    title: "ચુકવણી સફળ થઈ",
    lead: "તમારી નોંધણી પૂર્ણ થઈ છે અને ડિજિટલ ભોજન પાસ તૈયાર છે. નીચેનું બટન દબાવીને પાસ સાચવી લો."
  },
  pass_pending: {
    icon: "wait",
    mark: "…",
    title: "ચુકવણી મળી ગઈ છે",
    lead: "રકમ પ્રાપ્ત થઈ છે, પરંતુ ભોજન પાસ હજુ તૈયાર થઈ રહ્યો છે. થોડી વાર પછી ફરી તપાસો. પાસ ન મળે તો સમાજ કચેરીનો સંપર્ક કરો."
  },
  failed: {
    icon: "bad",
    mark: "!",
    title: "ચુકવણી પૂર્ણ થઈ નથી",
    lead: "આ પ્રયાસ સફળ થયો નથી, તેથી ભોજન પાસ બન્યો નથી. તમે નોંધણી ફરી કરી શકો છો. જો રકમ કપાઈ હોય તો થોડી વાર પછી ફરી તપાસો."
  },
  pending: {
    icon: "wait",
    mark: "…",
    title: "ચુકવણીની પુષ્ટિ બાકી છે",
    lead: "બેંક તરફથી સફળ ચુકવણીની પુષ્ટિ મળી નથી. જો તમે ચુકવણી પૂર્ણ કરી હોય તો થોડી વાર રાહ જુઓ અને ફરી તપાસો. પુષ્ટિ વગર પાસ અપાતો નથી."
  },
  unknown: {
    icon: "bad",
    mark: "!",
    title: "ચુકવણીની વિગત મળી નથી",
    lead: "આ પાના પર ચુકવણી ઓળખી શકાઈ નથી. કૃપા કરીને નોંધણી પાના પરથી ફરી પ્રયાસ કરો."
  }
};

function money(paise) {
  return new Intl.NumberFormat("gu-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(paise || 0) / 100);
}

function addLine(list, label, value) {
  const row = document.createElement("div");
  const name = document.createElement("span");
  const strong = document.createElement("strong");
  name.textContent = label;
  strong.textContent = value;
  row.append(name, strong);
  list.append(row);
}

function render(data) {
  const state = copy[data.state] ? data.state : "unknown";
  const text = copy[state];
  root.replaceChildren();

  const icon = document.createElement("div");
  icon.className = `result-icon ${text.icon}`;
  icon.textContent = text.mark;

  const title = document.createElement("h1");
  title.textContent = text.title;

  const lead = document.createElement("p");
  lead.className = "result-lead";
  lead.textContent = text.lead;

  root.append(icon, title, lead);

  if (data.familyName) {
    const meta = document.createElement("div");
    meta.className = "result-meta";
    addLine(meta, "પરિવાર", data.familyName);
    if (data.village) addLine(meta, "ગામ", data.village);
    addLine(meta, "બપોરનું ભોજન", String(data.lunchQty ?? 0));
    addLine(meta, "રાત્રિ ભોજન", String(data.dinnerQty ?? 0));
    addLine(meta, "રકમ", money(data.amountPaise));
    if (data.passNumber) addLine(meta, "પાસ નંબર", data.passNumber);
    root.append(meta);
  }

  const actions = document.createElement("div");
  actions.className = "result-actions";

  if (state === "paid" && data.downloadUrl) {
    const download = document.createElement("a");
    download.className = "btn btn-gold";
    download.href = data.downloadUrl;
    download.textContent = "ભોજન પાસ ડાઉનલોડ કરો";
    actions.append(download);
  }

  if (state === "pending" || state === "pass_pending" || state === "failed") {
    const again = document.createElement("button");
    again.className = "btn btn-gold";
    again.type = "button";
    again.textContent = "ફરી તપાસો";
    again.addEventListener("click", () => check(true));
    actions.append(again);
  }

  if (state !== "paid") {
    const back = document.createElement("a");
    back.className = state === "unknown" ? "btn btn-gold" : "btn btn-outline";
    back.href = "/#digital-pass";
    back.textContent = "નોંધણી પાના પર પાછા જાઓ";
    actions.append(back);
  } else {
    const home = document.createElement("a");
    home.className = "btn btn-outline";
    home.href = "/#home";
    home.textContent = "વેબસાઇટ પર પાછા જાઓ";
    actions.append(home);
    const note = document.createElement("p");
    note.className = "result-note";
    note.textContent = "બપોર અને રાત્રિ ભોજન વખતે આ પાસ સાથે રાખશો. આ પાનું પણ સાચવી શકો છો.";
    root.append(actions, note);
    return;
  }

  root.append(actions);
}

async function check(manual) {
  if (manual) {
    polls = 0;
    clearTimeout(timer);
  }
  if (!orderId) {
    shown = params.get("outcome") === "failed" ? "failed" : "unknown";
    render({ state: shown });
    return;
  }

  if (manual || !shown) render({ state: "checking" });
  try {
    const response = await fetch(`/api/payments/status?order=${encodeURIComponent(orderId)}`);
    const data = await response.json();
    const state = response.ok && data.state ? data.state : "unknown";
    if (manual || state !== shown) render(response.ok ? data : { state: "unknown" });
    shown = state;
    if ((state === "pending" || state === "pass_pending" || state === "failed") && polls < 6) {
      polls += 1;
      clearTimeout(timer);
      timer = setTimeout(() => check(false), 3000);
    }
  } catch (_) {
    shown = "unknown";
    render({ state: "unknown" });
  }
}

check(false);
