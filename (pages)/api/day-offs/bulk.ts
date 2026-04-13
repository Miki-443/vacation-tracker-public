// pages/api/day-offs/bulk.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

type Op = {
  employee_id: string;
  date: string; // 'YYYY-MM-DD'
  status_id?: string | null;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end();
  const { account_id, operations } = req.body as { account_id: string; operations: Op[] };
  if (!account_id || !Array.isArray(operations)) return res.status(400).json({ error: 'account_id and operations required' });

  // prepare rows
  const rows = operations.map((op) => ({
    account_id,
    employee_id: op.employee_id,
    date: op.date,
    status_id: op.status_id ?? null
  }));

    // upsert on (employee_id, date)
    const { data, error } = await supabaseServer
    .from('day_offs')
    .upsert(rows, { onConflict: 'employee_id,date', ignoreDuplicates: false })
    .select();

  if (error) return res.status(500).json({ error: error.message });
  return res.json({ count: data?.length ?? 0, rows: data });
}
