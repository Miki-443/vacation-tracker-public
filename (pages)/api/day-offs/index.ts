// GET список отпусков по сотруднику / дате
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end(`Method ${req.method} Not Allowed`);

  const { account_id, employee_id, from, to } = req.query as Record<string, string>;

  if (!account_id || !employee_id) return res.status(400).json({ error: 'account_id and employee_id required' });

  let query = supabaseServer
    .from('day_offs')
    .select('*')
    .eq('account_id', account_id)
    .eq('employee_id', employee_id);

  if (from) query = query.gte('date', from);
  if (to) query = query.lte('date', to);

  const { data, error } = await query.order('date', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });

  return res.json(data);
}
