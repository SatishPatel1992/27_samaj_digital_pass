const GUJARATI_DIGITS = "૦૧૨૩૪૫૬૭૮૯";

const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
menuToggle?.addEventListener("click", () => mainNav.classList.toggle("open"));
mainNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => mainNav.classList.remove("open")));
document.getElementById("year").textContent = new Date().getFullYear();

const villageSelect = document.getElementById("villageSelect");
const familySearch = document.getElementById("familySearch");
const printButton = document.getElementById("printDirectory");
const countLabel = document.getElementById("directoryCount");
const statusLabel = document.getElementById("directoryStatus");
const sheetScroll = document.getElementById("sheetScroll");
const sheet = document.getElementById("directorySheet");

let directory = null;

function gujaratiNumber(value) {
  return String(value).replace(/\d/g, (digit) => GUJARATI_DIGITS[digit]);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function formatDob(member) {
  if (!member.dob) return member.dobText || "—";
  const [year, month, day] = member.dob.split("-").map(Number);
  const born = new Date(year, month - 1, day);
  const today = new Date();
  let age = today.getFullYear() - born.getFullYear();
  const monthDelta = today.getMonth() - born.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < born.getDate())) age -= 1;
  const label = `${String(day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}`;
  if (age >= 0 && age < 120) return { label, age: `${gujaratiNumber(age)} વર્ષ` };
  return { label, age: "" };
}

function initials(name) {
  const parts = name.split(/\s+/).filter(Boolean);
  const useful = parts.filter((part) => part.toLocaleLowerCase() !== "patel");
  const first = (useful[0] || parts[0] || "?").charAt(0);
  const second = (useful[1] || "").charAt(0);
  return (first + second).toLocaleUpperCase();
}

function photoNode(family) {
  const holder = element("div", "photo");
  if (!family.photoId) {
    holder.append(element("div", "photo-fallback", initials(family.head)));
    return holder;
  }
  const image = document.createElement("img");
  image.alt = family.head;
  image.width = 68;
  image.height = 82;
  image.loading = "lazy";
  const sources = [
    `https://drive.google.com/thumbnail?id=${family.photoId}&sz=w400`,
    `https://lh3.googleusercontent.com/d/${family.photoId}=w400`
  ];
  let attempt = 0;
  image.src = sources[0];
  image.addEventListener("error", () => {
    attempt += 1;
    if (attempt < sources.length) {
      image.src = sources[attempt];
      return;
    }
    image.replaceWith(element("div", "photo-fallback", initials(family.head)));
  });
  holder.append(image);
  return holder;
}

function memberLine(person) {
  const line = element("div", "member");
  line.append(element("div", "name", person.name || "—"));
  line.append(element("div", "relation", person.relation || "—"));
  const dob = element("div", "dob");
  dob.dataset.label = "જન્મ";
  const when = formatDob(person);
  if (typeof when === "string") {
    dob.textContent = when || "—";
  } else {
    dob.textContent = when.label;
    if (when.age) dob.append(element("small", "", when.age));
  }
  line.append(dob);
  const marital = element("div", "marital", person.marital || "—");
  marital.dataset.label = "લગ્ન";
  const education = element("div", "education", person.education || "—");
  education.dataset.label = "અભ્યાસ";
  const job = element("div", "job", person.job || "—");
  job.dataset.label = "વ્યવસાય";
  line.append(marital, education, job);
  return line;
}

function renderVillage(name) {
  sheet.replaceChildren();
  const village = directory.villages.find((item) => item.name === name);
  if (!village) {
    sheetScroll.hidden = true;
    statusLabel.hidden = false;
    statusLabel.textContent = "ડિરેક્ટરી જોવા ગામ પસંદ કરો.";
    countLabel.textContent = `${gujaratiNumber(directory.villages.length)} ગામ`;
    familySearch.disabled = true;
    printButton.disabled = true;
    return;
  }

  const banner = element("header", "sheet-banner");
  banner.append(element("strong", "", "શ્રી સત્તાવીસ ગામ કડવા પાટીદાર સમાજ વિકાસ કેળવણી મંડળ"));
  banner.append(element("small", "", "અમદાવાદ"));
  banner.append(element("div", "village-pill", village.name));
  sheet.append(banner);

  const head = element("div", "sheet-head");
  [
    "અ.નં.",
    "ફોટો",
    "પરિવારના સભ્યોના નામ",
    "મુખ્ય વ્યક્તિ સાથે સંબંધ",
    "જન્મ તારીખ / ઉંમર",
    "પરિણિત / અવિવાહિત",
    "અભ્યાસ અને વિશિષ્ટ લાયકાત",
    "વ્યવસાય / નોકરી",
    "મુખ્ય વ્યક્તિનો વ્યવસાય",
    "રહેઠાણનું સરનામું"
  ].forEach((label) => head.append(element("div", "", label)));
  sheet.append(head);

  village.families.forEach((family, index) => {
    const row = element("article", "family");
    row.dataset.search = [family.head, family.occupation, family.address]
      .concat(family.members.flatMap((person) => [person.name, person.job, person.education, person.relation]))
      .join(" ")
      .toLocaleLowerCase();
    row.append(element("div", "sn", gujaratiNumber(index + 1)));
    row.append(photoNode(family));
    const lines = element("div", "member-lines");
    family.members.forEach((person) => lines.append(memberLine(person)));
    row.append(lines);
    row.append(element("div", "head-job", family.occupation || "—"));
    row.append(element("div", "address", family.address || "—"));
    sheet.append(row);
  });

  const foot = element("div", "sheet-foot");
  foot.textContent = `નોંધણી ફોર્મ · ${gujaratiNumber(directory.updated.split("-").reverse().join("-"))}`;
  sheet.append(foot);

  sheetScroll.hidden = false;
  statusLabel.hidden = true;
  familySearch.disabled = false;
  printButton.disabled = false;
  applySearch();
}

function applySearch() {
  const term = familySearch.value.trim().toLocaleLowerCase();
  const rows = [...sheet.querySelectorAll(".family")];
  let visible = 0;
  rows.forEach((row) => {
    const matched = !term || row.dataset.search.includes(term);
    row.hidden = !matched;
    if (matched) visible += 1;
  });
  const selected = villageSelect.selectedOptions[0];
  const total = rows.length;
  countLabel.textContent = term
    ? `${gujaratiNumber(visible)} / ${gujaratiNumber(total)} પરિવાર`
    : `${gujaratiNumber(total)} પરિવાર`;
  let empty = sheet.querySelector(".empty-village");
  if (!visible) {
    if (!empty) {
      empty = element("div", "empty-village", "આ શોધ સાથે કોઈ પરિવાર મળ્યો નથી.");
      sheet.append(empty);
    }
  } else if (empty) {
    empty.remove();
  }
  if (selected) document.title = `${selected.value} સભ્ય ડિરેક્ટરી | 27 Samaj Ahmedabad`;
}

function revealSheet() {
  const banner = sheet.querySelector(".sheet-banner");
  if (!banner) return;
  const header = document.querySelector(".header");
  const toolbar = document.querySelector(".dir-toolbar");
  banner.style.scrollMarginTop = `${(header?.offsetHeight || 0) + (toolbar?.offsetHeight || 0) + 12}px`;
  banner.scrollIntoView({ behavior: "smooth", block: "start" });
}

villageSelect.addEventListener("change", () => {
  familySearch.value = "";
  renderVillage(villageSelect.value);
  if (villageSelect.value) revealSheet();
});
familySearch.addEventListener("input", applySearch);
printButton.addEventListener("click", () => window.print());

async function loadDirectory() {
  try {
    const response = await fetch("/api/directory");
    if (!response.ok) throw new Error("Directory data is unavailable");
    directory = await response.json();
    directory.villages.forEach((village) => {
      const option = document.createElement("option");
      option.value = village.name;
      option.textContent = `${village.name} (${village.families.length})`;
      villageSelect.append(option);
    });
    statusLabel.textContent = "ડિરેક્ટરી જોવા ગામ પસંદ કરો.";
    countLabel.textContent = `${gujaratiNumber(directory.villages.length)} ગામ · ${gujaratiNumber(directory.familyCount)} પરિવાર`;
  } catch (error) {
    statusLabel.textContent = "ડિરેક્ટરી લોડ થઈ શકી નથી. થોડી વાર પછી ફરી પ્રયત્ન કરો.";
    console.error(error);
  }
}

loadDirectory();
