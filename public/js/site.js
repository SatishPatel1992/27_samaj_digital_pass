const menuToggle=document.getElementById("menuToggle");
const mainNav=document.getElementById("mainNav");
menuToggle?.addEventListener("click",()=>mainNav.classList.toggle("open"));
mainNav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>mainNav.classList.remove("open")));
document.getElementById("year").textContent=new Date().getFullYear();

const lunch=document.getElementById("lunchQty");
const dinner=document.getElementById("dinnerQty");
const total=document.getElementById("totalAmount");
const errorBox=document.getElementById("formError");
const payButton=document.getElementById("payButton");
function amount(){return Math.max(0,Number(lunch.value)||0)*30+Math.max(0,Number(dinner.value)||0)*70;}
function updateTotal(){total.textContent=new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(amount());}
document.querySelectorAll("[data-step]").forEach(button=>button.addEventListener("click",()=>{
 const input=button.dataset.step==="lunch"?lunch:dinner;
 input.value=Math.min(100,Math.max(0,(Number(input.value)||0)+Number(button.dataset.delta)));
 updateTotal();
}));
[lunch,dinner].forEach(input=>input.addEventListener("input",()=>{input.value=Math.min(100,Math.max(0,Number(input.value)||0));updateTotal();}));
updateTotal();

async function post(url,data){
 const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const body=await response.json().catch(()=>({message:"Unexpected server response"}));
 if(!response.ok)throw new Error(body.message||"Request failed");
 return body;
}
document.getElementById("registrationForm").addEventListener("submit",async e=>{
 e.preventDefault();errorBox.textContent="";
 const form=new FormData(e.currentTarget);
 const payload={
  familyName:String(form.get("familyName")||"").trim(),
  village:String(form.get("village")||"").trim(),
  whatsapp:String(form.get("whatsapp")||"").trim(),
  email:String(form.get("email")||"").trim(),
  lunchQty:Number(form.get("lunchQty")||0),
  dinnerQty:Number(form.get("dinnerQty")||0)
 };
 if(payload.lunchQty+payload.dinnerQty===0){errorBox.textContent="Please select at least one meal.";return;}
 if(!window.Razorpay){errorBox.textContent="Payment service did not load. Please refresh and try again.";return;}
 payButton.disabled=true;payButton.textContent="Please wait…";
 try{
  const registration=await post("/api/registrations",payload);
  const order=await post("/api/payments/create-order",{familyId:registration.familyId});
  const checkout=new Razorpay({
   key:order.keyId,amount:order.amount,currency:order.currency,name:"27 Samaj Ahmedabad",
   description:"વડીલ વંદના · Digital Pass",order_id:order.orderId,
   prefill:{name:payload.familyName,email:payload.email,contact:payload.whatsapp},
   theme:{color:"#174b38"},
   handler:async function(response){
    try{
     const verified=await post("/api/payments/verify",{
      familyId:registration.familyId,
      razorpay_order_id:response.razorpay_order_id,
      razorpay_payment_id:response.razorpay_payment_id,
      razorpay_signature:response.razorpay_signature
     });
     if(verified.success){
      document.querySelector(".form-card").innerHTML=`<div class="success-panel"><div class="success-icon">✓</div><span class="form-step">PAYMENT VERIFIED</span><h3>Your registration is confirmed!</h3><p>Your digital pass has been generated.</p><a class="btn btn-gold" href="${verified.downloadUrl}" target="_blank" rel="noopener">Download Digital Pass →</a><p class="form-terms">Keep your pass ready for lunch and dinner entry.</p></div>`;
     }
    }catch(err){errorBox.textContent="Payment received, but verification needs attention: "+err.message;payButton.disabled=false;payButton.textContent="Try verification again";}
   },
   modal:{ondismiss:function(){payButton.disabled=false;payButton.textContent="Continue to Payment →";}}
  });
  checkout.on("payment.failed",function(r){errorBox.textContent=r.error?.description||"Payment failed. Please try again.";payButton.disabled=false;payButton.textContent="Continue to Payment →";});
  checkout.open();
 }catch(err){errorBox.textContent=err.message;payButton.disabled=false;payButton.textContent="Continue to Payment →";}
});
