// GET один, PUT обновление, DELETE с проверкой is_builtin
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  const statusId = Array.isArray(id) ? id[0] : id;

  if (!statusId) {
    return res.status(400).json({ error: 'id required' });
  }

  if (req.method === 'GET') {
    const { data, error } = await supabaseServer
      .from('statuses')
      .select('*')
      .eq('id', statusId)
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'PUT') {
    const { name, color, emoji } = req.body;
    if (!name && !color && !emoji) return res.status(400).json({ error: 'Nothing to update' });

    // Проверка is_builtin
    const { data: existing, error: fetchError } = await supabaseServer
      .from('statuses')
      .select('is_builtin')
      .eq('id', statusId)
      .single();
    if (fetchError) return res.status(500).json({ error: fetchError.message });
    if (existing.is_builtin) return res.status(403).json({ error: "Cannot modify builtin status" });

    const { data, error } = await supabaseServer
      .from('statuses')
      .update({ name, color, emoji })
      .eq('id', statusId)
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'DELETE') {
    // Проверка is_builtin
    const { data: existing, error: fetchError } = await supabaseServer
      .from('statuses')
      .select('is_builtin')
      .eq('id', statusId)
      .single();
    if (fetchError) return res.status(500).json({ error: fetchError.message });
    if (existing.is_builtin) return res.status(403).json({ error: "Cannot delete builtin status" });

    const { error } = await supabaseServer.from('statuses').delete().eq('id', statusId);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
