const { pool } = require("../config/db");

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const MARITAL = {
  married: "પરિણિત",
  single: "અવિવાહિત",
  unmarried: "અવિવાહિત",
  widowed: "વિધુર/વિધવા",
  divorced: "છૂટાછેડા"
};

function maritalLabel(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  return MARITAL[text.toLowerCase()] || text;
}

exports.list = asyncRoute(async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT
      f.id,
      f.village,
      f.head_name,
      f.address,
      f.occupation AS head_occupation,
      f.photo_id,
      DATE_FORMAT(COALESCE(f.submitted_at, f.created_at), '%Y-%m-%d') AS submitted_on,
      m.full_name,
      m.relation_gu,
      m.relation_en,
      DATE_FORMAT(m.date_of_birth, '%Y-%m-%d') AS dob,
      m.dob_text,
      m.marital_status,
      m.education,
      m.occupation AS member_occupation
    FROM directory_families f
    INNER JOIN directory_members m ON m.family_id = f.id
    ORDER BY f.village, f.head_name, f.id, m.member_order
  `);

  const villages = [];
  const villageIndex = new Map();
  let updated = "";
  let familyCount = 0;

  for (const row of rows) {
    if (row.submitted_on && row.submitted_on > updated) updated = row.submitted_on;

    let village = villageIndex.get(row.village);
    if (!village) {
      village = { name: row.village, families: [], familyIds: new Set() };
      villageIndex.set(row.village, village);
      villages.push(village);
    }

    let family = village.families[village.families.length - 1];
    if (!family || family.id !== row.id) {
      family = {
        id: row.id,
        head: row.head_name,
        address: row.address || "",
        occupation: row.head_occupation || "",
        photoId: row.photo_id || "",
        members: []
      };
      village.families.push(family);
      if (!village.familyIds.has(row.id)) {
        village.familyIds.add(row.id);
        familyCount += 1;
      }
    }

    family.members.push({
      name: row.full_name,
      relation: row.relation_gu || row.relation_en || "",
      dob: row.dob || "",
      dobText: row.dob_text || "",
      marital: maritalLabel(row.marital_status),
      education: row.education || "",
      job: row.member_occupation || ""
    });
  }

  for (const village of villages) delete village.familyIds;
  for (const village of villages) {
    for (const family of village.families) delete family.id;
  }

  res.json({
    success: true,
    updated: updated || new Date().toISOString().slice(0, 10),
    familyCount,
    villages
  });
});
