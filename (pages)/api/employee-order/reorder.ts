// pages/api/employee-order/reorder.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end();

  const { account_id, ordered_employee_ids } = req.body as { account_id: string; ordered_employee_ids: string[] };
  if (!account_id || !Array.isArray(ordered_employee_ids))
    return res.status(400).json({ error: 'account_id and ordered_employee_ids required' });

  const rows = ordered_employee_ids.map((eid, idx) => ({
    account_id,
    employee_id: eid,
    sort_index: idx + 1
  }));

  const { data, error } = await supabaseServer
    .from('employee_order')
    .upsert(rows, { onConflict: 'account_id,employee_id' })
    .select();

  if (error) return res.status(500).json({ error: error.message });

  return res.json({ ok: true, rows: data });
}
