import { createClient } from '@supabase/supabase-js';
import Replicate from 'replicate';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb',
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { vipCode, videoData, clickPoint } = req.body;

    if (!vipCode) return res.status(400).json({ error: 'VIP Code Missing!' });

    const { data: keyData, error } = await supabase
      .from('vip_keys')
      .select('*')
      .eq('code', vipCode)
      .single();

    if (error || !keyData || !keyData.is_active || keyData.credits <= 0) {
      return res.status(403).json({ error: 'Invalid Code or Quota Exceeded!' });
    }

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

    await supabase
      .from('vip_keys')
      .update({ credits: keyData.credits - 1 })
      .eq('code', vipCode);

    return res.status(200).json({ 
      success: true, 
      maskUrl: output[0],
      creditsLeft: keyData.credits - 1 
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
