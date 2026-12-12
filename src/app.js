const crypto=require("crypto");
const express=require("express");
const path=require("path");
const helmet=require("helmet");
const cors=require("cors");
const rateLimit=require("express-rate-limit");
const pass=require("./controllers/passport");
const directory=require("./controllers/directory");
const app=express();

app.set('trust proxy', 1);


app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],

      scriptSrc: [
        "'self'",
        "https://checkout.razorpay.com"
      ],

      styleSrc: [
        "'self'",
        "'unsafe-inline'",
        "https://fonts.googleapis.com"
      ],

      fontSrc: [
        "'self'",
        "https://fonts.gstatic.com",
        "data:"
      ],

      imgSrc: [
        "'self'",
        "data:",
        "https:"
      ],

      connectSrc: [
        "'self'",
        "https://api.razorpay.com",
        "https://lumberjack.razorpay.com"
      ],

      workerSrc: ["'self'", "blob:"],
      mediaSrc: ["'self'", "blob:"],

      frameSrc: [
        "https://api.razorpay.com",
        "https://checkout.razorpay.com"
      ]
    }
  }
}));
app.use((_req,res,next)=>{
  res.setHeader("Permissions-Policy","camera=(self)");
  next();
});
app.use(cors({origin:process.env.CORS_ORIGIN?process.env.CORS_ORIGIN.split(","):false}));
app.use(express.json({limit:"1mb"}));
app.use(express.urlencoded({extended:true,limit:"1mb"}));
app.use(express.static(path.join(__dirname,"../public")));
app.get("/test-db", async (req, res) => {
  try {
    const response = await fetch(
      `${process.env.SAMAJ_API_URL}/api/health.php`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${process.env.SAMAJ_API_TOKEN}`
        }
      }
    );

    const result = await response.json();

    res.status(response.status).json(result);

  } catch (error) {
    console.error("PHP API connection error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to communicate with PHP database API"
    });
  }
});
app.get("/health",(_req,res)=>res.json({ok:true}));
app.get("/api/directory",rateLimit({windowMs:60000,limit:30}),directory.list);
app.post("/api/registrations",rateLimit({windowMs:60000,limit:15}),pass.register);
app.post("/api/payments/create-order",rateLimit({windowMs:60000,limit:15}),pass.createOrder);
app.post("/api/payments/verify",rateLimit({windowMs:60000,limit:15}),pass.verify);
app.post("/api/payments/callback",pass.callback);
app.get("/api/payments/callback",pass.callback);
app.get("/api/payments/status",rateLimit({windowMs:60000,limit:40}),pass.status);
app.get("/api/passes/:id/pdf",pass.download);
app.get("/scan",(_req,res)=>res.sendFile(path.join(__dirname,"../public/scan.html")));
app.get("/api/meals/scanner-config",rateLimit({windowMs:60000,limit:60}),(_req,res)=>{
  res.json({success:true,pinRequired:Boolean(process.env.SCANNER_PIN)});
});
function scannerPin(req,res,next){
  const expected=process.env.SCANNER_PIN||"";
  if(!expected)return next();
  const provided=req.get("x-scanner-pin")||"";
  const left=Buffer.from(provided);
  const right=Buffer.from(expected);
  if(left.length!==right.length||!crypto.timingSafeEqual(left,right)){
    return res.status(401).json({success:false,code:"INVALID_PIN",message:"Scanner PIN is incorrect"});
  }
  next();
}
app.post("/api/meals/lookup",rateLimit({windowMs:60000,limit:60}),scannerPin,pass.lookup);
app.post("/api/meals/redeem",rateLimit({windowMs:60000,limit:30}),scannerPin,pass.redeem);
app.use((req,res)=>res.status(404).json({success:false,message:"Not found"}));
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||500).json({success:false,message:err.status?err.message:"Server error"});});
module.exports=app;
