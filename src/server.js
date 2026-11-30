require('dotenv').config();
const express = require('express');
const connectDB = require('./config/db');
const Order = require('./models/Order');
const { handleIncomingMessage } = require('./services/botServices');

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'whatsapp-order-bot' });
});

app.get('/orders', async (_req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Error al consultar pedidos', details: err.message });
  }
});

app.patch('/orders/:id/status', async (req, res) => {
  try {
    const { status } = req.body || {};
    const validStatuses = ['pendiente', 'confirmado', 'entregado', 'cancelado'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        error: `Estado inválido. Usa uno de: ${validStatuses.join(', ')}`
      });
    }

    const updated = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: 'Error al actualizar estado', details: err.message });
  }
});

// Endpoint webhook listo para pruebas locales y adaptadores de WhatsApp
app.post('/webhook/whatsapp', async (req, res) => {
  try {
    const { from, message, text } = req.body || {};
    const incomingText = message ?? text;

    if (!from || !incomingText) {
      return res.status(400).json({
        error: 'Envía "from" y "message" en el cuerpo JSON'
      });
    }

    const reply = await handleIncomingMessage({ from, text: incomingText });
    return res.json({ to: from, reply });
  } catch (err) {
    return res.status(500).json({ error: 'Error procesando mensaje', details: err.message });
  }
});

const PORT = process.env.PORT || 3000;

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor escuchando en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Error conectando a MongoDB:', err.message);
    process.exit(1);
  });