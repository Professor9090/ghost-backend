import { createClient } from '@supabase/supabase-js';
import Replicate from 'replicate';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });

export const config = {
  api: { bodyParser: { sizeLimit: '4mb' } },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { vipCode, videoData, clickPoint } = req.body;

    // 1. User Check
    const { data: keyData, error } = await supabase
      .from('vip_keys')
      .select('*')
      .eq('code', vipCode)
      .single();

    if (error || !keyData || !keyData.is_active) {
      return res.status(403).json({ error: 'Invalid Code!' });
    }

    // --- NEW LOGIC: DATE CHECK ---
    
    // Agar Plan 'subscription' hai, toh Date check karo
    if (keyData.plan_type === 'subscription') {
      const today = new Date();
      const expiry = new Date(keyData.expires_at);

      if (today > expiry) {
        return res.status(403).json({ error: 'Plan Expired! Please Renew.' });
      }
      // Agar date bachi hai, toh aage badho (Unlimited access)
    } 
    // Agar normal plan hai, toh purana Credit check
    else if (keyData.credits <= 0) {
      return res.status(403).json({ error: 'Credits Over!' });
    }

    // 2. Run AI
    const output = await replicate.run(
      "facebook/sam-2-video-segmentation:4295f7448c5957d9d0e2c81d3f972b5368a44d82f7c040d3a5716182c6114d2e",
      {
        input: {
          video: videoData,
          points: clickPoint,
          fps: 15
        }
      }
    );

    // 3. Credits sirf tab kaato agar Subscription NAHI hai
    if (keyData.plan_type !== 'subscription') {
        await supabase
          .from('vip_keys')
          .update({ credits: keyData.credits - 1 })
          .eq('code', vipCode);
    }

    return res.status(200).json({ 
      success: true, 
      maskUrl: output[0],
      message: keyData.plan_type === 'subscription' ? "Unlimited Plan Active" : `${keyData.credits - 1} credits left`
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
