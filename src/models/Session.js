const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const sessionSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true },
    step: {
      type: String,
      enum: ['BROWSING', 'CART', 'AWAITING_NAME', 'AWAITING_ADDRESS', 'AWAITING_CONFIRMATION'],
      default: 'BROWSING'
    },
    cart: { type: [cartItemSchema], default: [] },
    customerName: { type: String, default: '' },
    deliveryAddress: { type: String, default: '' }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Session', sessionSchema);