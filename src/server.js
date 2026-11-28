require("dotenv").config();
const app = require("./app");
const { pool } = require("./config/db");
const port = Number(process.env.PORT || 3000);
(async () => {
  try {
    await pool.query("SELECT 1");
    app.listen(port, () => console.log(`API listening on ${port}`));
  } catch (e) { console.error("MySQL connection failed:", e.message); process.exit(1); }
})();
