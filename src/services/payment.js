
const Razorpay = require("razorpay");
const crypto = require("crypto");

function razorpayClient() {
  if (
    !process.env.RAZORPAY_KEY_ID ||
    !process.env.RAZORPAY_KEY_SECRET
  ) {
    throw new Error("Razorpay credentials are not configured");
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
}

// Create Razorpay order
async function createOrder(amountPaise, receipt) {
  const amount = Number(amountPaise);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(`Invalid Razorpay amount: ${amountPaise}`);
  }

  console.log("Creating Razorpay order:", {
    amountPaise: amount,
    amountRupees: amount / 100,
    currency: process.env.PAYMENT_CURRENCY || "INR"
  });

  try {
    const order = await razorpayClient().orders.create({
      amount,
      currency: process.env.PAYMENT_CURRENCY || "INR",
      receipt: String(receipt).slice(0, 40)
    });

    console.log("Razorpay order created:", {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      status: order.status
    });

    return order;

  } catch (error) {
    console.error("Razorpay Order Creation Failed:", {
      message: error.message,
      code: error.error?.code,
      description: error.error?.description,
      reason: error.error?.reason
    });

    throw error;
  }
}

// Verify Razorpay payment signature
function verifySignature(orderId, paymentId, signature) {
  if (!orderId || !paymentId || !signature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);

  return (
    a.length === b.length &&
    crypto.timingSafeEqual(a, b)
  );
}

// Fetch payment details from Razorpay
async function fetchPayment(paymentId) {
  try {
    const payment = await razorpayClient().payments.fetch(paymentId);

    console.log("Razorpay Payment Details:", {
      paymentId: payment.id,
      orderId: payment.order_id,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      method: payment.method,
      errorCode: payment.error_code,
      errorDescription: payment.error_description,
      errorReason: payment.error_reason
    });

    return payment;

  } catch (error) {
    console.error("Razorpay Payment Fetch Failed:", {
      message: error.message,
      code: error.error?.code,
      description: error.error?.description,
      reason: error.error?.reason
    });

    throw error;
  }
}

// Payments attached to an order. Used when the browser returns without a signature.
async function fetchOrderPayments(orderId) {
  try {
    const result = await razorpayClient().orders.fetchPayments(orderId);
    const items = Array.isArray(result?.items) ? result.items : [];

    console.log("Razorpay order payments:", {
      orderId,
      count: items.length,
      statuses: items.map((item) => item.status)
    });

    return items;
  } catch (error) {
    console.error("Razorpay Order Payments Fetch Failed:", {
      orderId,
      message: error.message,
      description: error.error?.description
    });
    throw error;
  }
}

module.exports = {
  createOrder,
  verifySignature,
  fetchPayment,
  fetchOrderPayments
};
