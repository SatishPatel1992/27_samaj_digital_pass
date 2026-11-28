const Joi=require("joi"), crypto=require("crypto"), fs=require("fs"), path=require("path");
const Razorpay=require("razorpay"), PDFDocument=require("pdfkit"), QRCode=require("qrcode");
const {pool}=require("../config/db");
const schema=Joi.object({familyName:Joi.string().trim().min(2).max(150).required(),village:Joi.string().max(100).allow("",null),whatsapp:Joi.string().min(8).max(20).required(),email:Joi.string().email().allow("",null),lunchQty:Joi.number().integer().min(0).max(100).required(),dinnerQty:Joi.number().integer().min(0).max(100).required()});
const rp=()=>new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET});
const token=()=>crypto.randomBytes(32).toString("hex");
const hash=t=>crypto.createHash("sha256").update(t).digest("hex");
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);

exports.createRegistration=asyncRoute(async(req,res)=>{
 const {error,value}=schema.validate(req.body); if(error)return res.status(400).json({success:false,message:error.message});
 const amount=value.lunchQty*Number(process.env.LUNCH_PRICE_PAISE||3000)+value.dinnerQty*Number(process.env.DINNER_PRICE_PAISE||7000);
 if(!amount)return res.status(400).json({success:false,message:"Select at least one meal"});
 const [x]=await pool.execute("INSERT INTO families(family_name,village,whatsapp,email,lunch_qty,dinner_qty,amount_paise) VALUES(?,?,?,?,?,?,?)",[value.familyName,value.village||null,value.whatsapp,value.email||null,value.lunchQty,value.dinnerQty,amount]);
 res.status(201).json({success:true,familyId:x.insertId,amountPaise:amount,currency:"INR"});
});
exports.getRegistration=asyncRoute(async(req,res)=>{const [r]=await pool.execute("SELECT id,family_name,village,lunch_qty,dinner_qty,amount_paise,payment_status FROM families WHERE id=?",[req.params.id]);if(!r.length)return res.status(404).json({success:false,message:"Not found"});res.json({success:true,family:r[0]});});
exports.createOrder=asyncRoute(async(req,res)=>{
 const id=Number(req.body.familyId);const [r]=await pool.execute("SELECT * FROM families WHERE id=?",[id]);if(!r.length)return res.status(404).json({success:false,message:"Family not found"});
 if(r[0].payment_status==="PAID")return res.status(409).json({success:false,message:"Already paid"});
 const order=await rp().orders.create({amount:r[0].amount_paise,currency:"INR",receipt:`FAM-${id}`});
 await pool.execute("INSERT INTO payments(family_id,razorpay_order_id,amount_paise,currency) VALUES(?,?,?,'INR')",[id,order.id,r[0].amount_paise]);
 res.json({success:true,keyId:process.env.RAZORPAY_KEY_ID,orderId:order.id,amount:order.amount,currency:order.currency,familyId:id});
});
async function issuePass(familyId,orderId,paymentId,signature){
 const expected=crypto.createHmac("sha256",process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
 const a=Buffer.from(expected),b=Buffer.from(signature||"");if(a.length!==b.length||!crypto.timingSafeEqual(a,b))throw Object.assign(new Error("Invalid signature"),{status:400});
 const p=await rp().payments.fetch(paymentId);if(p.order_id!==orderId||p.status!=="captured")throw Object.assign(new Error("Payment not captured"),{status:400});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [f]=await conn.execute("SELECT * FROM families WHERE id=? FOR UPDATE",[familyId]);if(!f.length)throw Object.assign(new Error("Family not found"),{status:404});
  const [pay]=await conn.execute("SELECT * FROM payments WHERE family_id=? AND razorpay_order_id=? FOR UPDATE",[familyId,orderId]);
  if(!pay.length||Number(pay[0].amount_paise)!==Number(p.amount))throw Object.assign(new Error("Order/amount mismatch"),{status:400});
  if(f[0].payment_status!=="PAID"){
   const lt=f[0].lunch_qty?token():null,dt=f[0].dinner_qty?token():null;
   await conn.execute("UPDATE payments SET razorpay_payment_id=?,status='CAPTURED',signature_verified=1 WHERE id=?",[paymentId,pay[0].id]);
   await conn.execute("UPDATE families SET payment_status='PAID' WHERE id=?",[familyId]);
   await conn.execute("INSERT INTO passes(family_id,pass_number,lunch_token_hash,dinner_token_hash) VALUES(?,?,?,?)",[familyId,`27S-${String(familyId).padStart(6,"0")}`,lt?hash(lt):null,dt?hash(dt):null]);
   await conn.commit();
   await makePdf(f[0],familyId,lt,dt);
  } else await conn.commit();
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
exports.verifyPayment=asyncRoute(async(req,res)=>{const {familyId,razorpay_order_id,razorpay_payment_id,razorpay_signature}=req.body;if(!familyId||!razorpay_order_id||!razorpay_payment_id||!razorpay_signature)return res.status(400).json({success:false,message:"Missing fields"});await issuePass(Number(familyId),razorpay_order_id,razorpay_payment_id,razorpay_signature);res.json({success:true,message:"Payment verified; pass issued"});});
async function makePdf(family,id,lt,dt){
 const dir=path.join(process.cwd(),"storage","passes");fs.mkdirSync(dir,{recursive:true});const doc=new PDFDocument({size:"A5",margin:30}),out=fs.createWriteStream(path.join(dir,`family-${id}.pdf`));doc.pipe(out);
 doc.fontSize(18).text(process.env.EVENT_NAME||"વડીલ વંદના",{align:"center"});doc.moveDown().fontSize(12).text(`Pass: 27S-${String(id).padStart(6,"0")}`).text(`Family: ${family.family_name}`).text(`Village: ${family.village||"-"}`).text(`Lunch: ${family.lunch_qty}`).text(`Dinner: ${family.dinner_qty}`);
 if(lt){doc.moveDown().text("LUNCH QR",{align:"center"});doc.image(await QRCode.toDataURL(lt),{fit:[115,115],align:"center"});}
 if(dt){doc.moveDown().text("DINNER QR",{align:"center"});doc.image(await QRCode.toDataURL(dt),{fit:[115,115],align:"center"});}
 doc.end();await new Promise((ok,fail)=>{out.on("finish",ok);out.on("error",fail);});
}
exports.downloadPass=asyncRoute(async(req,res)=>{const id=Number(req.params.familyId);const file=path.join(process.cwd(),"storage","passes",`family-${id}.pdf`);if(!fs.existsSync(file))return res.status(404).json({success:false,message:"Pass not found"});/* TODO: require authenticated owner/admin or signed expiring URL */res.download(file);});
exports.redeemMeal=asyncRoute(async(req,res)=>{
 const s=Joi.object({token:Joi.string().hex().length(64).required(),mealType:Joi.string().valid("LUNCH","DINNER").required(),quantity:Joi.number().integer().min(1).max(100).default(1),volunteerName:Joi.string().max(120).allow("",null)}).validate(req.body);
 if(s.error)return res.status(400).json({success:false,message:s.error.message});
 const v=s.value,col=v.mealType==="LUNCH"?"lunch_token_hash":"dinner_token_hash",conn=await pool.getConnection();
 try{await conn.beginTransaction();const [r]=await conn.execute(`SELECT p.id pass_id,p.family_id,f.payment_status,f.lunch_qty,f.dinner_qty FROM passes p JOIN families f ON f.id=p.family_id WHERE p.${col}=? AND p.status='ISSUED' FOR UPDATE`,[hash(v.token)]);
 if(!r.length){await conn.rollback();return res.status(404).json({success:false,message:"Invalid QR"});}
 if(r[0].payment_status!=="PAID"){await conn.rollback();return res.status(403).json({success:false,message:"Payment not verified"});}
 const [sum]=await conn.execute("SELECT COALESCE(SUM(quantity),0) served FROM meal_transactions WHERE pass_id=? AND meal_type=?",[r[0].pass_id,v.mealType]);
 const allocated=v.mealType==="LUNCH"?r[0].lunch_qty:r[0].dinner_qty,remaining=allocated-Number(sum[0].served);
 if(v.quantity>remaining){await conn.rollback();return res.status(409).json({success:false,message:"Quantity exceeds remaining entitlement",remaining});}
 await conn.execute("INSERT INTO meal_transactions(pass_id,family_id,meal_type,quantity,volunteer_name) VALUES(?,?,?,?,?)",[r[0].pass_id,r[0].family_id,v.mealType,v.quantity,v.volunteerName||null]);await conn.commit();res.json({success:true,redeemed:v.quantity,remaining:remaining-v.quantity});
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
});
