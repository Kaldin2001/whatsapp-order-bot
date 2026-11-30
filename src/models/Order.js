const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customerPhone: { type: String, required: true },
    customerName: { type: String, required: true },
    deliveryAddress: { type: String, required: true },
    items: { type: [orderItemSchema], required: true },
    total: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pendiente', 'confirmado', 'entregado', 'cancelado'],
      default: 'confirmado'
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);