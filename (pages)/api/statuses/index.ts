// GET список + POST создание
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { account_id } = req.query;
    const accountId = Array.isArray(account_id) ? account_id[0] : account_id;

    let query = supabaseServer.from('statuses').select('*');
    if (accountId) {
      query = query.eq('account_id', accountId);
    }

    const { data, error } = await query.order('created_at', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'POST') {
    const { account_id, name, color, emoji, is_builtin } = req.body as {
      account_id?: string;
      name?: string;
      color?: string;
      emoji?: string | null;
      is_builtin?: boolean;
    };
    if (!name || !color) return res.status(400).json({ error: 'name and color required' });

    const payload = { account_id, name, color, emoji, is_builtin: !!is_builtin };
    const { data, error } = await supabaseServer.from('statuses').insert(payload).select().single();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  res.setHeader('Allow', ['GET', 'POST']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
