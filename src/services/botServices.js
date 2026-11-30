const catalog = require('../data/catalog');
const Order = require('../models/Order');

// Estado en memoria por teléfono para la v1.0 (luego se puede mover a MongoDB)
const sessions = new Map();

function formatCatalog() {
  const lines = catalog.map(
    (item) => `*${item.code}* - ${item.name} ($${item.price.toFixed(2)})`
  );
  return [
    '¡Hola! Este es nuestro catálogo disponible:',
    ...lines,
    '',
    'Responde con el *código* y la *cantidad* (ejemplo: *P1 2*) para crear tu pedido, o escribe *menu* para ver esto de nuevo.'
  ].join('\n');
}

function parseOrderInput(text) {
  const parts = text.trim().toUpperCase().split(/\s+/);
  if (parts.length < 2) return null;

  const code = parts[0];
  const quantity = Number.parseInt(parts[1], 10);
  const product = catalog.find((item) => item.code === code);

  if (!product || Number.isNaN(quantity) || quantity <= 0) {
    return null;
  }

  return { product, quantity };
}

async function handleIncomingMessage({ from, text }) {
  const cleanText = (text || '').trim();
  const lower = cleanText.toLowerCase();

  if (!sessions.has(from)) {
    sessions.set(from, { step: 'BROWSING', draft: null });
  }

  const session = sessions.get(from);

  if (['hola', 'menu', 'menú', 'catalogo', 'catálogo', 'inicio'].includes(lower)) {
    session.step = 'SELECTING';
    session.draft = null;
    return formatCatalog();
  }

  if (session.step === 'AWAITING_CONFIRMATION' && session.draft) {
    if (['si', 'sí', 'confirmar', 'ok'].includes(lower)) {
      const { product, quantity } = session.draft;
      const total = Number((product.price * quantity).toFixed(2));

      const savedOrder = await Order.create({
        customerPhone: from,
        items: [
          {
            code: product.code,
            name: product.name,
            price: product.price,
            quantity
          }
        ],
        total,
        status: 'pendiente'
      });

      session.step = 'SELECTING';
      session.draft = null;

      return [
        '¡Pedido registrado con éxito!',
        `ID: *${savedOrder._id}*`,
        `Producto: ${quantity}x ${product.name}`,
        `Total: *$${total.toFixed(2)}*`,
        'Escribe *menu* si deseas hacer otro pedido.'
      ].join('\n');
    }

    if (['no', 'cancelar'].includes(lower)) {
      session.step = 'SELECTING';
      session.draft = null;
      return 'Pedido cancelado. Escribe *menu* para ver el catálogo o envía otro código y cantidad.';
    }

    return 'Por favor responde *SI* para confirmar el pedido o *NO* para cancelarlo.';
  }

  const parsed = parseOrderInput(cleanText);
  if (parsed) {
    const subtotal = Number((parsed.product.price * parsed.quantity).toFixed(2));
    session.draft = parsed;
    session.step = 'AWAITING_CONFIRMATION';

    return [
      'Resumen de tu pedido:',
      `${parsed.quantity}x ${parsed.product.name} = *$${subtotal.toFixed(2)}*`,
      '',
      '¿Confirmas el pedido? Responde *SI* o *NO*.'
    ].join('\n');
  }

  return 'No entendí tu mensaje. Escribe *menu* para ver el catálogo o envía algo como *P1 2*.';
}

module.exports = { handleIncomingMessage };