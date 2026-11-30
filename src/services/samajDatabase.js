const API_URL = process.env.SAMAJ_API_URL;
const API_TOKEN = process.env.SAMAJ_API_TOKEN;

if (!API_URL || !API_TOKEN) {
  throw new Error("SAMAJ_API_URL and SAMAJ_API_TOKEN must be configured");
}

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const result = await response.json().catch(() => ({
    success: false,
    message: "The PHP API returned an invalid response"
  }));

  if (!response.ok) {
    const error = new Error(result.message || "Samaj API request failed");
    error.status = response.status;
    throw error;
  }
  return result;
}

async function createFamily(data) {
  return apiRequest("/api/families/create.php", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

async function getFamily(id) {
  const familyId = Number(id);
  if (!Number.isSafeInteger(familyId) || familyId <= 0) {
    throw new Error("Invalid family ID");
  }
  return apiRequest(`/api/families/get.php?id=${encodeURIComponent(familyId)}`);
}

module.exports = { createFamily, getFamily };
