// pages/api/employees/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const account_id = req.query.account_id as string || req.body?.account_id;
  if (!account_id) return res.status(400).json({ error: 'account_id required' });

  if (req.method === 'GET') {
    // query params: ?q= Иван&tag_id=...
    const { data, error } = await supabaseServer
      .from('employees')
      .select('*')
      .eq('account_id', account_id)
      .order('created_at', { ascending: true });
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'POST') {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name required' });
    const payload = { account_id, name };
    const { data, error } = await supabaseServer.from('employees').insert(payload).select().single();
    if (error) return res.status(500).json({ error: error.message });
    // Optionally create employee_order entry with highest index
await supabaseServer.from('employee_order').upsert({
    account_id,
    employee_id: data.id,
    sort_index: 999999
  }, {
    onConflict: 'employee_id',  // поле, по которому конфликт
    ignoreDuplicates: true      // чтобы не падало, если запись уже есть
  });

  res.setHeader('Allow', ['GET','POST']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}}
