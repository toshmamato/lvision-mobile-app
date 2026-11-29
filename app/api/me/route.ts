import { admin, session } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await session();

  if (!s) {
    return Response.json({
      user: null,
      orders: [],
    });
  }

  try {
    const db = admin();

    const [customer, orders] = await Promise.all([
      db
        .from('customers')
        .select('name')
        .eq('phone', s.phone)
        .maybeSingle(),

      db
        .from('orders')
        .select('no,total,status,items,created_at')
        .eq('customer_phone', s.phone)
        .order('created_at', { ascending: false }),
    ]);

    return Response.json({
      user: {
        phone: s.phone,
        name: customer.data?.name || '',
      },
      orders: orders.data ?? [],
    });
  } catch (error) {
    console.error('ME API DATABASE ERROR:', error);

    return Response.json({
      user: {
        phone: s.phone,
        name: '',
      },
      orders: [],
    });
  }
}
