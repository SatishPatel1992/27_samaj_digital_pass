const Joi = require("joi");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");
const { pool } = require("../config/db");
const pay = require("../services/payment");

const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const token = () => crypto.randomBytes(32).toString("hex");
const hash = value => crypto.createHash("sha256").update(value).digest("hex");

exports.register = asyncRoute(async (req,res) => {
  const schema = Joi.object({
    familyName: Joi.string().trim().min(2).max(150).required(),
    village: Joi.string().trim().max(100).allow("", null),
    whatsapp: Joi.string().trim().min(8).max(20).required(),
    email: Joi.string().email().allow("", null),
    lunchQty: Joi.number().integer().min(0).max(100).required(),
    dinnerQty: Joi.number().integer().min(0).max(100).required()
  });
  const {error,value} = schema.validate(req.body);
  if (error) return res.status(400).json({success:false,message:error.message});
  const amount = value.lunchQty * Number(process.env.LUNCH_PRICE_PAISE || 3000)
    + value.dinnerQty * Number(process.env.DINNER_PRICE_PAISE || 7000);
  if (!amount) return res.status(400).json({success:false,message:"Select at least one meal"});
  const [result] = await pool.execute(
    `INSERT INTO families(family_name,village,whatsapp,email,lunch_qty,dinner_qty,amount_paise)
     VALUES(?,?,?,?,?,?,?)`,
    [value.familyName,value.village || null,value.whatsapp,value.email || null,value.lunchQty,value.dinnerQty,amount]
  );
  res.status(201).json({success:true,familyId:result.insertId,amountPaise:amount,currency:"INR"});
});

exports.createOrder = asyncRoute(async (req,res) => {
  const familyId = Number(req.body.familyId);
  if (!Number.isInteger(familyId) || familyId < 1) return res.status(400).json({success:false,message:"Invalid familyId"});
  const [rows] = await pool.execute("SELECT * FROM families WHERE id=?",[familyId]);
  if (!rows.length) return res.status(404).json({success:false,message:"Registration not found"});
  if (rows[0].payment_status === "PAID") return res.status(409).json({success:false,message:"Already paid"});
  const order = await pay.createOrder(rows[0].amount_paise,`27S-${familyId}`);
  await pool.execute(
    "INSERT INTO payments(family_id,razorpay_order_id,amount_paise,currency) VALUES(?,?,?,?)",
    [familyId,order.id,order.amount,order.currency]
  );
  res.json({success:true,keyId:process.env.RAZORPAY_KEY_ID,orderId:order.id,amount:order.amount,currency:order.currency,familyId});
});


async function makePdf(family, id, lunchToken, dinnerToken) {
  const dir = path.join(process.cwd(), "storage", "passes");
  fs.mkdirSync(dir, { recursive: true });

  const file = path.join(dir, `family-${id}.pdf`);

  // Landscape A5
  const doc = new PDFDocument({
    size: [595.28, 419.53],
    margin: 25,
    bufferPages: false
  });

  const stream = fs.createWriteStream(file);
  doc.pipe(stream);

  // Gujarati Unicode font
  const fontPath = path.join(
    __dirname,
    "../assets/fonts/NotoSansGujarati-Regular.ttf"
  );

  if (!fs.existsSync(fontPath)) {
    throw new Error("Gujarati font file not found: " + fontPath);
  }

  doc.registerFont("Gujarati", fontPath);

  const green = "#176343";
  const darkGreen = "#0E4932";
  const red = "#B43D48";
  const blue = "#293B80";

  const pageWidth = 595.28;
  const pageHeight = 419.53;

  // Background
  doc.rect(0, 0, pageWidth, pageHeight)
    .fill("#FFFFFF");

  // Decorative outer border
  doc.lineWidth(4)
    .strokeColor(green)
    .roundedRect(10, 10, pageWidth - 20, pageHeight - 20, 12)
    .stroke();

  doc.lineWidth(1)
    .strokeColor("#A8CBAE")
    .roundedRect(17, 17, pageWidth - 34, pageHeight - 34, 9)
    .stroke();

  // Header
  doc.font("Gujarati")
    .fontSize(27)
    .fillColor(green)
    .text("સ્નેહ સંમેલન – ૨૦૨૬", 30, 30, {
      width: pageWidth - 60,
      align: "center"
    });

  doc.fontSize(14)
    .fillColor(blue)
    .text(
      "શ્રી સત્તાવીસ ગામ કડવા પાટીદાર સમાજ વિકાસ કેળવણી મંડળ, અમદાવાદ",
      28, 72,
      { width: pageWidth - 56, align: "center" }
    );

  // Optional event details from environment
  const eventDate = process.env.EVENT_DATE || "";
  const eventVenue = process.env.EVENT_VENUE || "";

  if (eventDate || eventVenue) {
    doc.fontSize(10)
      .fillColor(red)
      .text(
        [eventDate, eventVenue].filter(Boolean).join("  |  "),
        30, 99,
        { width: pageWidth - 60, align: "center" }
      );
  }

  // Family details
  const detailsY = 120;

  doc.roundedRect(30, detailsY, 535, 55, 7)
    .fill("#F0F7F1");

  doc.font("Gujarati")
    .fontSize(11)
    .fillColor(darkGreen)
    .text(
      `પાસ નંબર: 27S-${String(id).padStart(6, "0")}`,
      43, detailsY + 9
    );

  doc.text(`પરિવારનું નામ: ${family.family_name || "-"}`, 43, detailsY + 29);

  doc.text(
    `ગામ: ${family.village || "-"}`,
    350, detailsY + 29
  );

  // Meal pass sections
  const sectionY = 190;
  const sectionHeight = 190;
  const sectionWidth = 255;

  const lunchX = 30;
  const dinnerX = 310;

  function drawMealSection({
    x,
    title,
    quantity,
    tokenValue,
    color,
    background
  }) {
    doc.roundedRect(x, sectionY, sectionWidth, sectionHeight, 10)
      .fill(background);

    doc.lineWidth(1.5)
      .strokeColor(color)
      .roundedRect(x, sectionY, sectionWidth, sectionHeight, 10)
      .stroke();

    doc.font("Gujarati")
      .fontSize(22)
      .fillColor(color)
      .text(title, x + 10, sectionY + 12, {
        width: sectionWidth - 20,
        align: "center"
      });

    doc.fontSize(11)
      .fillColor("#333333")
      .text("વ્યક્તિઓની સંખ્યા", x + 10, sectionY + 47, {
        width: sectionWidth - 20,
        align: "center"
      });

    doc.font("Helvetica-Bold")
      .fontSize(28)
      .fillColor(color)
      .text(String(quantity), x + 10, sectionY + 63, {
        width: sectionWidth - 20,
        align: "center"
      });
  }

  drawMealSection({
    x: lunchX,
    title: "બપોરનું ભોજન",
    quantity: family.lunch_qty,
    tokenValue: lunchToken,
    color: green,
    background: "#F0F8F2"
  });

  drawMealSection({
    x: dinnerX,
    title: "રાત્રિ ભોજન",
    quantity: family.dinner_qty,
    tokenValue: dinnerToken,
    color: red,
    background: "#FFF5F3"
  });

  // Generate independent QR codes
  if (lunchToken) {
    const lunchQR = await QRCode.toDataURL(lunchToken, {
      errorCorrectionLevel: "H",
      margin: 1,
      width: 220
    });

    doc.image(lunchQR, lunchX + 82, sectionY + 99, {
      width: 90,
      height: 90
    });
  }

  if (dinnerToken) {
    const dinnerQR = await QRCode.toDataURL(dinnerToken, {
      errorCorrectionLevel: "H",
      margin: 1,
      width: 220
    });

    doc.image(dinnerQR, dinnerX + 82, sectionY + 99, {
      width: 90,
      height: 90
    });
  }

  doc.end();

  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
    doc.on("error", reject);
  });

  return file;
}

function pdfPath(familyId) {
  return path.join(process.cwd(), "storage", "passes", `family-${familyId}.pdf`);
}

function passNumber(familyId) {
  return `27S-${String(familyId).padStart(6, "0")}`;
}

// Record a captured Razorpay payment and issue the meal pass once.
async function settleCapturedPayment(orderId, payment, signatureVerified) {
  if (!payment || payment.order_id !== orderId || payment.status !== "captured") {
    throw Object.assign(new Error("Payment is not captured"), { status: 400 });
  }

  const conn = await pool.getConnection();
  let family;
  let shouldMakePdf = false;
  let lunch = null;
  let dinner = null;

  try {
    await conn.beginTransaction();
    const [orders] = await conn.execute(
      "SELECT * FROM payments WHERE razorpay_order_id=? FOR UPDATE",
      [orderId]
    );
    if (!orders.length || Number(orders[0].amount_paise) !== Number(payment.amount)) {
      throw Object.assign(new Error("Payment amount/order mismatch"), { status: 400 });
    }

    const [families] = await conn.execute(
      "SELECT * FROM families WHERE id=? FOR UPDATE",
      [orders[0].family_id]
    );
    if (!families.length) {
      throw Object.assign(new Error("Registration not found"), { status: 404 });
    }

    family = families[0];
    await conn.execute(
      "UPDATE payments SET razorpay_payment_id=?, status='CAPTURED', signature_verified=? WHERE id=? AND status<>'CAPTURED'",
      [payment.id, signatureVerified ? 1 : 0, orders[0].id]
    );

    if (family.payment_status !== "PAID") {
      lunch = family.lunch_qty ? token() : null;
      dinner = family.dinner_qty ? token() : null;
      await conn.execute("UPDATE families SET payment_status='PAID' WHERE id=?", [family.id]);
      await conn.execute(
        "INSERT INTO passes(family_id,pass_number,lunch_token_hash,dinner_token_hash) VALUES(?,?,?,?)",
        [family.id, passNumber(family.id), lunch ? hash(lunch) : null, dinner ? hash(dinner) : null]
      );
      shouldMakePdf = true;
    }

    await conn.commit();
  } catch (error) {
    try { await conn.rollback(); } catch (_) {}
    throw error;
  } finally {
    conn.release();
  }

  if (shouldMakePdf) {
    try {
      await makePdf(family, family.id, lunch, dinner);
    } catch (error) {
      console.error("Pass PDF failed after payment:", error.message);
    }
  }

  return family.id;
}

async function paymentSnapshot(orderId) {
  const [rows] = await pool.execute(
    `SELECT f.id family_id, f.family_name, f.village, f.lunch_qty, f.dinner_qty,
            f.amount_paise, f.payment_status, p.status payment_row_status, ps.pass_number
     FROM payments p
     JOIN families f ON f.id = p.family_id
     LEFT JOIN passes ps ON ps.family_id = f.id
     WHERE p.razorpay_order_id=?`,
    [orderId]
  );
  if (!rows.length) return null;

  const row = rows[0];
  const ready = row.payment_status === "PAID" && fs.existsSync(pdfPath(row.family_id));
  let state = "pending";
  if (row.payment_status === "PAID" && ready) state = "paid";
  else if (row.payment_status === "PAID") state = "pass_pending";
  else if (row.payment_row_status === "FAILED") state = "failed";

  return {
    success: true,
    state,
    familyName: row.family_name,
    village: row.village || "",
    lunchQty: row.lunch_qty,
    dinnerQty: row.dinner_qty,
    amountPaise: row.amount_paise,
    passNumber: row.pass_number || null,
    downloadUrl: ready ? `/api/passes/${row.family_id}/pdf` : null
  };
}

exports.verify = asyncRoute(async (req, res) => {
  const { familyId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!familyId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ success: false, message: "Missing payment fields" });
  }
  if (!pay.verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    return res.status(400).json({ success: false, message: "Invalid payment signature" });
  }

  const [owned] = await pool.execute(
    "SELECT family_id FROM payments WHERE razorpay_order_id=?",
    [razorpay_order_id]
  );
  if (!owned.length || Number(owned[0].family_id) !== Number(familyId)) {
    return res.status(400).json({ success: false, message: "Registration does not match this payment" });
  }

  const payment = await pay.fetchPayment(razorpay_payment_id);
  await settleCapturedPayment(razorpay_order_id, payment, true);

  const snapshot = await paymentSnapshot(razorpay_order_id);
  res.json({
    success: true,
    message: "Payment verified",
    passReady: snapshot.state === "paid",
    downloadUrl: snapshot.downloadUrl,
    ...snapshot
  });
});

exports.callback = asyncRoute(async (req, res) => {
  const payload = { ...req.query, ...req.body };
  const orderId = payload.razorpay_order_id;
  const paymentId = payload.razorpay_payment_id;
  const signature = payload.razorpay_signature;
  const resultUrl = (id) => `/payment-result.html?order=${encodeURIComponent(id)}`;

  if (orderId && paymentId && signature && pay.verifySignature(orderId, paymentId, signature)) {
    try {
      const payment = await pay.fetchPayment(paymentId);
      await settleCapturedPayment(orderId, payment, true);
    } catch (error) {
      console.error("Payment callback could not settle:", error.message);
    }
    return res.redirect(303, resultUrl(orderId));
  }

  let failedOrder = orderId || "";
  const metadata = payload.error?.metadata;
  if (!failedOrder && metadata) {
    try {
      const parsed = typeof metadata === "string" ? JSON.parse(metadata) : metadata;
      failedOrder = parsed.order_id || "";
    } catch (_) {}
  }

  if (failedOrder) {
    await pool.execute(
      "UPDATE payments SET status='FAILED' WHERE razorpay_order_id=? AND status='CREATED'",
      [failedOrder]
    );
    return res.redirect(303, resultUrl(failedOrder));
  }

  return res.redirect(303, "/payment-result.html?outcome=failed");
});

exports.status = asyncRoute(async (req, res) => {
  const orderId = String(req.query.order || "");
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) {
    return res.status(400).json({ success: false, state: "unknown" });
  }

  let snapshot = await paymentSnapshot(orderId);
  if (!snapshot) return res.status(404).json({ success: false, state: "unknown" });
  if (snapshot.state === "pending" || snapshot.state === "failed") {
    try {
      const items = await pay.fetchOrderPayments(orderId);
      const captured = items.find((item) => item.status === "captured");
      if (captured) {
        await settleCapturedPayment(orderId, captured, false);
        snapshot = await paymentSnapshot(orderId);
      } else if (snapshot.state === "pending" && items.some((item) => item.status === "failed")) {
        await pool.execute(
          "UPDATE payments SET status='FAILED' WHERE razorpay_order_id=? AND status='CREATED'",
          [orderId]
        );
        snapshot = await paymentSnapshot(orderId);
      }
    } catch (error) {
      console.error("Payment status recovery failed:", error.message);
    }
  }

  res.json(snapshot);
});

exports.download = asyncRoute(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid pass ID"
    });
  }

  const [rows] = await pool.execute(
    `SELECT p.id
     FROM passes p
     JOIN families f ON f.id = p.family_id
     WHERE p.family_id = ?
       AND p.status = 'ISSUED'
       AND f.payment_status = 'PAID'`,
    [id]
  );

  if (!rows.length) {
    return res.status(404).json({
      success: false,
      message: "Pass not found"
    });
  }

  const file = path.join(
    process.cwd(),
    "storage",
    "passes",
    `family-${id}.pdf`
  );

  if (!fs.existsSync(file)) {
    return res.status(404).json({
      success: false,
      message: "PDF is being prepared"
    });
  }

  res.download(file, `27-samaj-pass-${id}.pdf`);
});

const mealCheckSchema = Joi.object({
  token: Joi.string().hex().length(64).required(),
  mealType: Joi.string().valid("LUNCH", "DINNER").required()
});

async function loadPassForToken(conn, tokenValue, lock) {
  const tokenHash = hash(tokenValue);
  const [rows] = await conn.execute(
    `SELECT p.id pass_id, p.family_id, p.pass_number,
            p.lunch_token_hash, p.dinner_token_hash,
            f.payment_status, f.family_name, f.village, f.lunch_qty, f.dinner_qty
     FROM passes p
     JOIN families f ON f.id = p.family_id
     WHERE p.status = 'ISSUED'
       AND (p.lunch_token_hash = ? OR p.dinner_token_hash = ?)${lock ? " FOR UPDATE" : ""}`,
    [tokenHash, tokenHash]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const matched = row.lunch_token_hash === tokenHash ? "LUNCH"
    : row.dinner_token_hash === tokenHash ? "DINNER"
    : null;
  return { row, matched };
}

async function usedMeals(conn, passId, mealType) {
  const [used] = await conn.execute(
    "SELECT COALESCE(SUM(quantity),0) total FROM meal_transactions WHERE pass_id=? AND meal_type=?",
    [passId, mealType]
  );
  return Number(used[0].total);
}

function passSummary(row, mealType) {
  return {
    passNumber: row.pass_number,
    familyName: row.family_name,
    village: row.village || "",
    mealType
  };
}

async function inspectPass(conn, tokenValue, requestedMeal) {
  const found = await loadPassForToken(conn, tokenValue, false);
  if (!found || !found.matched) {
    return {
      status: 404,
      body: { success: false, code: "INVALID_QR", message: "Invalid QR code" }
    };
  }

  const summary = passSummary(found.row, found.matched);
  if (found.matched !== requestedMeal) {
    return {
      status: 409,
      body: {
        success: false,
        code: "WRONG_MEAL",
        message: found.matched === "LUNCH"
          ? "This QR code is for lunch"
          : "This QR code is for dinner",
        actualMeal: found.matched,
        ...summary
      }
    };
  }

  if (found.row.payment_status !== "PAID") {
    return {
      status: 403,
      body: {
        success: false,
        code: "PAYMENT_PENDING",
        message: "Payment not verified",
        ...summary
      }
    };
  }

  const allocated = found.matched === "LUNCH" ? found.row.lunch_qty : found.row.dinner_qty;
  const used = await usedMeals(conn, found.row.pass_id, found.matched);
  return {
    status: 200,
    body: {
      success: true,
      ...summary,
      allocated,
      used,
      remaining: allocated - used
    }
  };
}

exports.lookup = asyncRoute(async (req, res) => {
  const { error, value } = mealCheckSchema.validate(req.body);
  if (error) return res.status(400).json({ success: false, message: error.message });

  const conn = await pool.getConnection();
  try {
    const result = await inspectPass(conn, value.token, value.mealType);
    res.status(result.status).json(result.body);
  } finally {
    conn.release();
  }
});

exports.redeem = asyncRoute(async (req, res) => {
  const schema = mealCheckSchema.keys({
    quantity: Joi.number().integer().min(1).max(100).default(1),
    volunteerName: Joi.string().trim().max(120).allow("", null)
  });
  const { error, value } = schema.validate(req.body);
  if (error) return res.status(400).json({ success: false, message: error.message });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const found = await loadPassForToken(conn, value.token, true);
    if (!found || !found.matched) {
      await conn.rollback();
      return res.status(404).json({ success: false, code: "INVALID_QR", message: "Invalid QR code" });
    }

    const summary = passSummary(found.row, found.matched);
    if (found.matched !== value.mealType) {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        code: "WRONG_MEAL",
        message: found.matched === "LUNCH"
          ? "This QR code is for lunch"
          : "This QR code is for dinner",
        actualMeal: found.matched,
        ...summary
      });
    }

    if (found.row.payment_status !== "PAID") {
      await conn.rollback();
      return res.status(403).json({
        success: false,
        code: "PAYMENT_PENDING",
        message: "Payment not verified",
        ...summary
      });
    }

    const allocated = found.matched === "LUNCH" ? found.row.lunch_qty : found.row.dinner_qty;
    const used = await usedMeals(conn, found.row.pass_id, found.matched);
    const remaining = allocated - used;
    if (value.quantity > remaining) {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        code: "EXCEEDS_REMAINING",
        message: "Exceeds remaining quantity",
        remaining,
        allocated,
        used,
        ...summary
      });
    }

    await conn.execute(
      "INSERT INTO meal_transactions(pass_id,family_id,meal_type,quantity,volunteer_name) VALUES(?,?,?,?,?)",
      [found.row.pass_id, found.row.family_id, value.mealType, value.quantity, value.volunteerName || null]
    );
    await conn.commit();
    res.json({
      success: true,
      redeemed: value.quantity,
      remaining: remaining - value.quantity,
      allocated,
      used: used + value.quantity,
      ...summary
    });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});
