import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

export const config = {
  api: {
    bodyParser: false, // Signature check karne ke liye raw body chahiye
  },
};

// Helper function to read raw body
async function getRawBody(req) {
  const buffers = [];
  for await (const chunk of req) {
    buffers.push(chunk);
  }
  return Buffer.concat(buffers);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

  try {
    const rawBody = await getRawBody(req);
    const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
    const hmac = crypto.createHmac('sha256', secret);
    const digest = Buffer.from(hmac.update(rawBody).digest('hex'), 'utf8');
    const signature = Buffer.from(req.headers['x-signature'] || '', 'utf8');

    // 1. Security Check: Kya ye request asli Lemon Squeezy se hai?
    if (!crypto.timingSafeEqual(digest, signature)) {
      return res.status(401).send('Invalid signature');
    }

    const data = JSON.parse(rawBody.toString());
    const eventName = data.meta.event_name;

    // 2. Sirf tab kaam karo jab 'order_created' ho
    if (eventName === 'order_created') {
      const attributes = data.data.attributes;
      const licenseKey = attributes.first_order_item.license_key;
      
      // 3. Supabase mein Key daal do
      const { error } = await supabase
        .from('vip_keys')
        .insert({
          code: licenseKey,
          plan_type: 'subscription',
          credits: 0,
          expires_at: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) // +60 Days logic
        });

      if (error) console.error('Supabase Error:', error);
    }

    res.status(200).send('Webhook Received');
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).send(`Webhook Error: ${err.message}`);
  }
}
