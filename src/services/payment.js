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
async function createOrder(amount, receipt) {
  return razorpayClient().orders.create({
    amount, currency: process.env.PAYMENT_CURRENCY || "INR",
    receipt: String(receipt).slice(0, 40), payment_capture: 1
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
