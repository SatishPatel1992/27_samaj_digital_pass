
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const routes = require("./routes");
const path = require("path");

app.use(express.static(path.join(__dirname, "../public")));
const app = express();

app.use(helmet());

app.use(cors({
    origin: process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(",")
        : false
}));

app.use(express.json({ limit: "1mb" }));

// Root endpoint - GoDaddy health check
app.get("/", (req, res) => {
    res.sendFile(
        path.join(__dirname, "../public/index.html")
    );
});

// Health endpoint
app.get("/health", (req, res) => {
    res.status(200).json({
        ok: true
    });
});

// API routes
app.use(
    "/api",
    rateLimit({ windowMs: 60000, limit: 120 }),
    routes
);

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Not found"
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({
        success: false,
        message: err.status ? err.message : "Server error"
    });
});

module.exports = app;
