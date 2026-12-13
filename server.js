const express = require('express');
const path = require('path');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Serve index.html automatically on your main URL
app.use(express.static(__dirname));

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const PLAN_PRICES_INR = {
  student: { monthly: 99, yearly: 990 },
  lawyer:  { monthly: 499, yearly: 4990 },
  firm:    { monthly: 1499, yearly: 14990 },
  premium: { monthly: 2999, yearly: 29990 },
};

app.post('/api/create-order', async (req, res) => {
  try {
    const { planId, billingCycle, userId } = req.body;
    const plan = PLAN_PRICES_INR[planId];
    if (!plan || !plan[billingCycle]) {
      return res.status(400).json({ error: 'Invalid subscription plan.' });
    }
    const baseAmount = plan[billingCycle];
    const gstAmount = Math.round(baseAmount * 0.18);
    const totalAmountInPaise = (baseAmount + gstAmount) * 100;

    const order = await razorpay.orders.create({
      amount: totalAmountInPaise,
      currency: 'INR',
      receipt: `rcpt_${userId}_${Date.now()}`,
      notes: { userId, planId, billingCycle },
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    res.status(500).json({ error: 'Unable to create Razorpay order.' });
  }
});

app.post('/api/verify-payment', (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planId } = req.body;
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ verified: false, error: 'Invalid signature' });
    }
    res.json({ verified: true, paymentId: razorpay_payment_id, planId });
  } catch (error) {
    res.status(500).json({ verified: false, error: 'Verification error' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`NyayaAI Full-Stack Live on port ${PORT}`));
