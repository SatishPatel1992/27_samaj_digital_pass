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

    if (tokenValue) {
      const qr = QRCode.toDataURL
        ? null
        : null;
    }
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

  // Footer
  doc.font("Gujarati")
    .fontSize(9)
    .fillColor(darkGreen)
    .text(
      "કૃપા કરીને ભોજન લેતી વખતે સંબંધિત QR કોડ સ્કેન કરાવવો.",
      30, 390,
      { width: pageWidth - 60, align: "center" }
    );

  doc.end();

  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
    doc.on("error", reject);
  });

  return file;
}

exports.verify = asyncRoute(async (req,res) => {
  const {familyId,razorpay_order_id,razorpay_payment_id,razorpay_signature}=req.body;
  if(!familyId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
    return res.status(400).json({success:false,message:"Missing payment fields"});
  if(!pay.verifySignature(razorpay_order_id,razorpay_payment_id,razorpay_signature))
    return res.status(400).json({success:false,message:"Invalid payment signature"});
  const payment=await pay.fetchPayment(razorpay_payment_id);
  if(payment.order_id!==razorpay_order_id || payment.status!=="captured")
    return res.status(400).json({success:false,message:"Payment is not captured"});
  const conn=await pool.getConnection();
  let pdfReady=false;
  try {
    await conn.beginTransaction();
    const [families]=await conn.execute("SELECT * FROM families WHERE id=? FOR UPDATE",[Number(familyId)]);
    if(!families.length) throw Object.assign(new Error("Registration not found"),{status:404});
    const family=families[0];
    const [orders]=await conn.execute("SELECT * FROM payments WHERE family_id=? AND razorpay_order_id=? FOR UPDATE",[family.id,razorpay_order_id]);
    if(!orders.length || Number(orders[0].amount_paise)!==Number(payment.amount))
      throw Object.assign(new Error("Payment amount/order mismatch"),{status:400});
    if(family.payment_status!=="PAID"){
      const lunch=family.lunch_qty?token():null, dinner=family.dinner_qty?token():null;
      await conn.execute("UPDATE payments SET razorpay_payment_id=?,status='CAPTURED',signature_verified=1 WHERE id=?",[razorpay_payment_id,orders[0].id]);
      await conn.execute("UPDATE families SET payment_status='PAID' WHERE id=?",[family.id]);
      await conn.execute("INSERT INTO passes(family_id,pass_number,lunch_token_hash,dinner_token_hash) VALUES(?,?,?,?)",
        [family.id,`27S-${String(family.id).padStart(6,"0")}`,lunch?hash(lunch):null,dinner?hash(dinner):null]);
      await conn.commit();
      await makePdf(family,family.id,lunch,dinner);
      pdfReady=true;
    } else {
      await conn.commit();
      pdfReady=fs.existsSync(path.join(process.cwd(),"storage","passes",`family-${family.id}.pdf`));
    }
    res.json({success:true,message:"Payment verified",passReady:pdfReady,downloadUrl:`/api/passes/${family.id}/pdf`});
  } catch(e) { try{await conn.rollback();}catch(_){} throw e; }
  finally {conn.release();}
});

exports.download = asyncRoute(async (req,res) => {
  const id=Number(req.params.id);
  const [rows]=await pool.execute("SELECT id FROM passes WHERE family_id=? AND status='ISSUED'",[id]);
  if(!rows.length) return res.status(404).json({success:false,message:"Pass not found"});
  const file=path.join(process.cwd(),"storage","passes",`family-${id}.pdf`);
  if(!fs.existsSync(file)) return res.status(404).json({success:false,message:"PDF is being prepared; contact support"});
  // TODO: replace public family ID access with an expiring signed download token before live launch.
  res.download(file,`27-samaj-pass-${id}.pdf`);
});

exports.redeem = asyncRoute(async (req,res) => {
  const schema=Joi.object({token:Joi.string().hex().length(64).required(),mealType:Joi.string().valid("LUNCH","DINNER").required(),quantity:Joi.number().integer().min(1).max(100).default(1),volunteerName:Joi.string().max(120).allow("",null)});
  const {error,value}=schema.validate(req.body);
  if(error)return res.status(400).json({success:false,message:error.message});
  const column=value.mealType==="LUNCH"?"lunch_token_hash":"dinner_token_hash";
  const conn=await pool.getConnection();
  try{
    await conn.beginTransaction();
    const [rows]=await conn.execute(`SELECT p.id pass_id,p.family_id,f.payment_status,f.lunch_qty,f.dinner_qty FROM passes p JOIN families f ON f.id=p.family_id WHERE p.${column}=? AND p.status='ISSUED' FOR UPDATE`,[hash(value.token)]);
    if(!rows.length){await conn.rollback();return res.status(404).json({success:false,message:"Invalid QR code"});}
    const row=rows[0];
    if(row.payment_status!=="PAID"){await conn.rollback();return res.status(403).json({success:false,message:"Payment not verified"});}
    const [used]=await conn.execute("SELECT COALESCE(SUM(quantity),0) total FROM meal_transactions WHERE pass_id=? AND meal_type=?",[row.pass_id,value.mealType]);
    const allocated=value.mealType==="LUNCH"?row.lunch_qty:row.dinner_qty;
    const remaining=allocated-Number(used[0].total);
    if(value.quantity>remaining){await conn.rollback();return res.status(409).json({success:false,message:"Exceeds remaining quantity",remaining});}
    await conn.execute("INSERT INTO meal_transactions(pass_id,family_id,meal_type,quantity,volunteer_name) VALUES(?,?,?,?,?)",[row.pass_id,row.family_id,value.mealType,value.quantity,value.volunteerName||null]);
    await conn.commit();res.json({success:true,redeemed:value.quantity,remaining:remaining-value.quantity});
  }catch(e){await conn.rollback();throw e;}finally{conn.release();}
});
