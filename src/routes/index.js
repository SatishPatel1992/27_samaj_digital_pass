const r=require("express").Router();
const c=require("../controllers");
r.post("/registrations",c.createRegistration);
r.get("/registrations/:id",c.getRegistration);
r.post("/payments/create-order",c.createOrder);
r.post("/payments/verify",c.verifyPayment);
r.get("/passes/:familyId/pdf",c.downloadPass);
r.post("/meals/redeem",c.redeemMeal);
module.exports=r;
