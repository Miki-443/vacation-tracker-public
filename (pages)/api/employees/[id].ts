// pages/api/employees/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  const employeeId = Array.isArray(id) ? id[0] : id;

  if (!employeeId) {
    return res.status(400).json({ error: 'id required' });
  }

  if (req.method === 'GET') {
    const { data, error } = await supabaseServer
      .from('employees')
      .select('*')
      .eq('id', employeeId)
      .single();
    if (error) return res.status(404).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'PUT') {
    const { name } = req.body as { name?: string };
    const { data, error } = await supabaseServer
      .from('employees')
      .update({ name })
      .eq('id', employeeId)
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'DELETE') {
    // MVP: delete related day_offs, employee_order, employee_tags, then employee
    await supabaseServer.from('day_offs').delete().eq('employee_id', employeeId);
    await supabaseServer.from('employee_order').delete().eq('employee_id', employeeId);
    await supabaseServer.from('employee_tags').delete().eq('employee_id', employeeId);
    const { error } = await supabaseServer.from('employees').delete().eq('id', employeeId);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
