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
function updateTotal(){total.textContent=new Intl.NumberFormat("gu-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(amount());}
document.querySelectorAll("[data-step]").forEach(button=>button.addEventListener("click",()=>{
 const input=button.dataset.step==="lunch"?lunch:dinner;
 input.value=Math.min(100,Math.max(0,(Number(input.value)||0)+Number(button.dataset.delta)));
 updateTotal();
}));
[lunch,dinner].forEach(input=>input.addEventListener("input",()=>{input.value=Math.min(100,Math.max(0,Number(input.value)||0));updateTotal();}));
updateTotal();

async function post(url,data){
 const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const body=await response.json().catch(()=>({message:"સર્વર તરફથી યોગ્ય જવાબ મળ્યો નથી."}));
 if(!response.ok)throw new Error(body.message||"વિનંતી પૂર્ણ થઈ શકી નથી.");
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
 if(payload.lunchQty+payload.dinnerQty===0){errorBox.textContent="કૃપા કરીને ઓછામાં ઓછું એક ભોજન પસંદ કરો.";return;}
 if(!window.Razorpay){errorBox.textContent="ચુકવણી સેવા શરૂ થઈ નથી. કૃપા કરીને પેજ ફરી ખોલો.";return;}
 payButton.disabled=true;payButton.textContent="કૃપા કરીને રાહ જુઓ…";
 try{
  const registration=await post("/api/registrations",payload);
  const order=await post("/api/payments/create-order",{familyId:registration.familyId});
  const checkout=new Razorpay({
   key:order.keyId,amount:order.amount,currency:order.currency,name:"27 Samaj Ahmedabad",
   description:"સ્નેહ સંમેલન – ૨૦૨૬",order_id:order.orderId,
   prefill:{name:payload.familyName,email:payload.email,contact:payload.whatsapp},
   theme:{color:"#174b38"},
   callback_url:location.origin+"/api/payments/callback",
   redirect:true,
   handler:async function(response){
    const resultUrl="/payment-result.html?order="+encodeURIComponent(response.razorpay_order_id||order.orderId);
    try{
     await post("/api/payments/verify",{
      familyId:registration.familyId,
      razorpay_order_id:response.razorpay_order_id,
      razorpay_payment_id:response.razorpay_payment_id,
      razorpay_signature:response.razorpay_signature
     });
    }catch(err){console.error(err);}
    window.location.href=resultUrl;
   },
   modal:{ondismiss:function(){payButton.disabled=false;payButton.textContent="ચુકવણી માટે આગળ વધો →";}}
  });
  checkout.on("payment.failed",function(){
   window.location.href="/payment-result.html?order="+encodeURIComponent(order.orderId);
  });
  checkout.open();
 }catch(err){errorBox.textContent=err.message;payButton.disabled=false;payButton.textContent="ચુકવણી માટે આગળ વધો →";}
});

// Search the public Karobari directory (names and areas only).
const karobariSearch=document.getElementById("karobariSearch");
const karobariGrid=document.getElementById("karobariGrid");
const karobariCount=document.getElementById("karobariCount");
karobariSearch?.addEventListener("input",()=>{
 const term=karobariSearch.value.trim().toLocaleLowerCase();
 let visible=0;
 karobariGrid.querySelectorAll(".karobari-card").forEach(card=>{
  const match=card.dataset.search.toLocaleLowerCase().includes(term);
  card.hidden=!match;
  if(match) visible++;
 });
 karobariCount.textContent=`${visible} સભ્યો`;
});
