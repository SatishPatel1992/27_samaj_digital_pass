const express=require("express");
const path=require("path");
const helmet=require("helmet");
const cors=require("cors");
const rateLimit=require("express-rate-limit");
const pass=require("./controllers/passport");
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

      frameSrc: [
        "https://api.razorpay.com",
        "https://checkout.razorpay.com"
      ]
    }
  }
}));
app.use(cors({origin:process.env.CORS_ORIGIN?process.env.CORS_ORIGIN.split(","):false}));
app.use(express.json({limit:"1mb"}));
app.use(express.urlencoded({extended:true,limit:"1mb"}));
app.use(express.static(path.join(__dirname,"../public")));
app.get("/health",(_req,res)=>res.json({ok:true}));
app.post("/api/registrations",rateLimit({windowMs:60000,limit:15}),pass.register);
app.post("/api/payments/create-order",rateLimit({windowMs:60000,limit:15}),pass.createOrder);
app.post("/api/payments/verify",rateLimit({windowMs:60000,limit:15}),pass.verify);
app.post("/api/payments/callback",pass.callback);
app.get("/api/payments/callback",pass.callback);
app.get("/api/payments/status",rateLimit({windowMs:60000,limit:40}),pass.status);
app.get("/api/passes/:id/pdf",pass.download);
app.post("/api/meals/redeem",rateLimit({windowMs:60000,limit:30}),pass.redeem);
app.use((req,res)=>res.status(404).json({success:false,message:"Not found"}));
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||500).json({success:false,message:err.status?err.message:"Server error"});});
module.exports=app;
