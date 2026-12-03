import { admin, session } from '@/lib/server';
import { createHmac } from 'node:crypto';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(value: unknown): string {
  const amount = Number(value ?? 0);
  return `${new Intl.NumberFormat('uz-UZ').format(amount)} so'm`;
}

async function sendDirectTelegramOrder(order: any, customer: any) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID || '@LVision_Orders';

  if (!token || !chatId) {
    return false;
  }

  const items = Array.isArray(customer.items) ? customer.items : [];
  const itemsText = items
    .map((item: any, idx: number) => {
      const name = escapeHtml(item.name || 'Mahsulot');
      const qty = Number(item.qty ?? item.quantity ?? 1);
      const price = Number(item.price ?? 0);
      const sizeText = item.size && item.size !== 'ONE' ? ` (${escapeHtml(item.size)})` : '';
      return `${idx + 1}. <b>${name}</b>${sizeText} × ${qty} — ${money(price * qty)}`;
    })
    .join('\n');

  const message = [
    `✨ <b>L VISION — YANGI ZAKAZ!</b>`,
    ``,
    `🆔 <b>Buyurtma №:</b> <code>${escapeHtml(order.no)}</code>`,
    `👤 <b>Mijoz:</b> ${escapeHtml(customer.name)}`,
    `📞 <b>Telefon:</b> ${escapeHtml(customer.phone)}`,
    `📍 <b>Manzil:</b> ${escapeHtml(customer.address)}`,
    `🚚 <b>Yetkazish:</b> ${customer.delivery === 'exp' ? 'Ekspress' : 'Standart'}`,
    ``,
    `🛍 <b>Mahsulotlar:</b>`,
    itemsText || '• Mahsulot ko\'rsatilmagan',
    ``,
    `💰 <b>JAMI:</b> <b>${escapeHtml(money(order.total))}</b>`,
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      console.error('TELEGRAM DIRECT SEND ERROR:', data.description || res.status);
      return false;
    }

    console.log('TELEGRAM DIRECT ORDER SENT:', order.no);
    return true;
  } catch (err) {
    console.error('TELEGRAM DIRECT REQUEST FAILED:', err);
    return false;
  }
}

async function sendLvNewsOrder(order: any, customer: any) {
  const secret = process.env.LV_NEWS_WEBHOOK_SECRET;
  const baseUrl = process.env.LV_NEWS_WEBHOOK_URL;

  if (!secret || !baseUrl) {
    return;
  }

  const payload = {
    orderId: String(order.no),
    customer: {
      name: String(customer.name),
      phone: String(customer.phone),
    },
    items: (Array.isArray(customer.items) ? customer.items : []).map((item: any) => ({
      name: String(item.name || 'Mahsulot'),
      quantity: Number(item.qty ?? item.quantity),
      price: Number(item.price),
      productId: item.productId ? String(item.productId) : undefined,
    })),
    total: Number(order.total),
    currency: 'UZS',
    address: String(customer.address || ''),
  };

  const body = JSON.stringify(payload);
  const signature = createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/+$/, '')}/webhooks/lvision/orders`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lvision-signature': `sha256=${signature}`,
        },
        body,
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success) {
      console.error('LV NEWS WEBHOOK ERROR:', result.message || response.status);
      return;
    }

    console.log('LV NEWS ORDER WEBHOOK SUCCESS:', result.orderId);
  } catch (error) {
    console.error('LV NEWS WEBHOOK REQUEST FAILED:', error);
  }
}

export async function POST(req: Request) {
  try {
    const s = await session();

    if (!s) {
      return Response.json(
        { error: 'login' },
        { status: 401 }
      );
    }

    let b: any;

    try {
      b = await req.json();
    } catch {
      return Response.json(
        { error: 'invalid_json' },
        { status: 400 }
      );
    }

    const name = String(b.name || '').trim();
    const address = String(b.address || '').trim();

    if (
      name.length < 3 ||
      address.length < 6 ||
      !Array.isArray(b.items) ||
      b.items.length === 0
    ) {
      return Response.json(
        { error: 'bad_input' },
        { status: 400 }
      );
    }

    const db = admin();

    const r = await db.rpc('place_order', {
      p: {
        name,
        phone: s.phone,
        address,
        delivery: b.delivery === 'exp' ? 'exp' : 'std',
        payment: 'cod',
        promo: String(b.promo || ''),
        items: b.items,
      },
    });

    if (r.error) {
      console.error('PLACE ORDER ERROR:', r.error.message);

      return Response.json(
        { error: r.error.message },
        { status: 400 }
      );
    }

    const order = r.data;

    if (!order?.no) {
      return Response.json(
        { error: 'order_creation_failed' },
        { status: 500 }
      );
    }

    const { error: orderError } = await db
      .from('orders')
      .update({ customer_phone: s.phone })
      .eq('no', order.no);

    if (orderError) {
      console.error('ORDER UPDATE ERROR:', orderError.message);
    }

    const { error: customerError } = await db
      .from('customers')
      .update({ name })
      .eq('phone', s.phone);

    if (customerError) {
      console.error('CUSTOMER UPDATE ERROR:', customerError.message);
    }

    const { data: savedOrder, error: readError } = await db
      .from('orders')
      .select('items')
      .eq('no', order.no)
      .maybeSingle();

    if (readError) {
      console.error('ORDER ITEMS READ ERROR:', readError.message);
    }

    const customerPayload = {
      name,
      phone: s.phone,
      address,
      delivery: b.delivery === 'exp' ? 'exp' : 'std',
      items: savedOrder?.items || [],
    };

    const sentDirect = await sendDirectTelegramOrder(order, customerPayload);
    if (!sentDirect) {
      await sendLvNewsOrder(order, customerPayload);
    }

    return Response.json(order, { status: 200 });
  } catch (error) {
    console.error('ORDER API ERROR:', error);

    return Response.json(
      { error: 'internal_server_error' },
      { status: 500 }
    );
  }
}