require("dotenv").config();
const app = require("./app");
const { pool } = require("./config/db");

const port = process.env.PORT || 3000;

async function start() {
  try {
    await pool.query("SELECT 1");
    app.listen(port, "0.0.0.0", () => {
      console.log(`27 Samaj website listening on ${port}`);
    });
  } catch (error) {
    console.error("Startup/database error:", error.message);
    process.exit(1);
  }
}
start();
