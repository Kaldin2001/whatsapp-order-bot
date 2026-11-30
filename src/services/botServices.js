const catalog = require('../data/catalog');
const Order = require('../models/Order');
const Session = require('../models/Session');

function formatCatalog() {
  const lines = catalog.map(
    (item) => `*${item.code}* - ${item.name} ($${item.price.toFixed(2)})`
  );
  return [
    '¡Hola! Este es nuestro catálogo disponible:',
    ...lines,
    '',
    'Envía *código y cantidad* (ej: *P1 2*) para agregar al carrito.',
    'Comandos útiles: *carrito*, *vaciar*, *listo* (para cerrar pedido) o *menu*.'
  ].join('\n');
}

function calculateTotal(cart) {
  return Number(
    cart.reduce((acc, item) => acc + item.price * item.quantity, 0).toFixed(2)
  );
}

function formatCart(cart) {
  if (!cart.length) {
    return 'Tu carrito está vacío. Envía algo como *P1 2* para agregar un producto.';
  }
  const lines = cart.map(
    (item) =>
      `• ${item.quantity}x ${item.name} (${item.code}) - $${(item.price * item.quantity).toFixed(2)}`
  );
  const total = calculateTotal(cart);
  return [
    '🛒 *Tu carrito actual:*',
    ...lines,
    `Subtotal: *$${total.toFixed(2)}*`,
    '',
    'Agrega más productos (ej: *P3 1*) o escribe *LISTO* para continuar.'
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

function addItemToCart(cart, { product, quantity }) {
  const existing = cart.find((item) => item.code === product.code);
  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.push({
      code: product.code,
      name: product.name,
      price: product.price,
      quantity
    });
  }
}

async function resetSession(session, step = 'CART') {
  session.step = step;
  session.cart = [];
  session.customerName = '';
  session.deliveryAddress = '';
  await session.save();
}

async function handleIncomingMessage({ from, text }) {
  const cleanText = (text || '').trim();
  const lower = cleanText.toLowerCase();

  let session = await Session.findOne({ phone: from });
  if (!session) {
    session = await Session.create({ phone: from, step: 'CART', cart: [] });
  }

  if (['hola', 'menu', 'menú', 'catalogo', 'catálogo', 'inicio'].includes(lower)) {
    session.step = 'CART';
    await session.save();
    return formatCatalog();
  }

  if (['cancelar', 'vaciar'].includes(lower)) {
    await resetSession(session, 'CART');
    return 'Listo, reinicié tu carrito y proceso. Escribe *menu* cuando quieras ver el catálogo.';
  }

  if (lower === 'carrito') {
    return formatCart(session.cart);
  }

  if (session.step === 'AWAITING_NAME') {
    if (cleanText.length < 2) {
      return 'Por favor indícame tu *nombre* para registrar el pedido.';
    }
    session.customerName = cleanText;
    session.step = 'AWAITING_ADDRESS';
    await session.save();
    return `Gracias, *${session.customerName}*. ¿Cuál es tu *dirección o zona de entrega*?`;
  }

  if (session.step === 'AWAITING_ADDRESS') {
    if (cleanText.length < 4) {
      return 'Por favor escribe una *dirección o zona de entrega* válida.';
    }
    session.deliveryAddress = cleanText;
    session.step = 'AWAITING_CONFIRMATION';
    await session.save();

    const total = calculateTotal(session.cart);
    const itemsSummary = session.cart
      .map((i) => `${i.quantity}x ${i.name}`)
      .join(', ');

    return [
      '📋 *Resumen final del pedido:*',
      `Cliente: ${session.customerName}`,
      `Teléfono: ${from}`,
      `Entrega: ${session.deliveryAddress}`,
      `Productos: ${itemsSummary}`,
      `Total a pagar: *$${total.toFixed(2)}*`,
      '',
      '¿Confirmas el pedido? Responde *SI* o *NO*.'
    ].join('\n');
  }

  if (session.step === 'AWAITING_CONFIRMATION') {
    if (['si', 'sí', 'confirmar', 'ok'].includes(lower)) {
      const total = calculateTotal(session.cart);

      const savedOrder = await Order.create({
        customerPhone: from,
        customerName: session.customerName,
        deliveryAddress: session.deliveryAddress,
        items: session.cart,
        total,
        status: 'confirmado'
      });

      await resetSession(session, 'CART');

      return [
        '✅ *¡Pedido confirmado y guardado!*',
        `ID: *${savedOrder._id}*`,
        `Cliente: ${savedOrder.customerName}`,
        `Total: *$${total.toFixed(2)}*`,
        'Escribe *menu* si deseas hacer otro pedido.'
      ].join('\n');
    }

    if (['no'].includes(lower)) {
      await resetSession(session, 'CART');
      return 'Pedido cancelado. Escribe *menu* para empezar de nuevo.';
    }

    return 'Por favor responde *SI* para confirmar o *NO* para cancelar.';
  }

  if (['listo', 'pedir', 'finalizar', 'comprar'].includes(lower)) {
    if (!session.cart.length) {
      return 'Aún no tienes productos en tu carrito. Envía algo como *P1 2* y luego escribe *LISTO*.';
    }
    session.step = 'AWAITING_NAME';
    await session.save();
    return '¡Perfecto! ¿A qué *nombre* ponemos el pedido?';
  }

  const parsed = parseOrderInput(cleanText);
  if (parsed) {
    addItemToCart(session.cart, parsed);
    session.step = 'CART';
    await session.save();

    const total = calculateTotal(session.cart);
    return [
      `Agregado: *${parsed.quantity}x ${parsed.product.name}*.`,
      `Subtotal acumulado: *$${total.toFixed(2)}*.`,
      'Agrega otro producto (ej: *P2 1*) o escribe *LISTO* para ingresar tus datos de entrega.'
    ].join('\n');
  }

  return 'No entendí tu mensaje. Envía *código y cantidad* (ej: *P1 2*), *carrito*, *listo* o *menu*.';
}

module.exports = { handleIncomingMessage };