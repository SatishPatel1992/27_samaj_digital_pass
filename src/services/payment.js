const Razorpay = require("razorpay");
const crypto = require("crypto");

function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay credentials are not configured");
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
}

async function createOrder(amountPaise, receipt) {
  const amount = Math.round(Number(amountPaise));

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(`Invalid Razorpay amount: ${amountPaise}`);
  }

  console.log("Creating Razorpay order:", {
    amountPaise: amount,
    amountRupees: amount / 100
  });

  return razorpayClient().orders.create({
    amount,
    currency: process.env.PAYMENT_CURRENCY || "INR",
    receipt: String(receipt).slice(0, 40)
  });
}
function verifySignature(orderId, paymentId, signature) {
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(signature || "");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function fetchPayment(paymentId) {
  return razorpayClient().payments.fetch(paymentId);
}
module.exports = { createOrder, verifySignature, fetchPayment };
