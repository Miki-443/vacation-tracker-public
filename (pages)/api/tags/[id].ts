// GET один, PUT обновление, DELETE
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  const tagId = Array.isArray(id) ? id[0] : id;

  if (!tagId) {
    return res.status(400).json({ error: 'id required' });
  }

  if (req.method === 'GET') {
    const { data, error } = await supabaseServer
      .from('tags')
      .select('*')
      .eq('id', tagId)
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'PUT') {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name required' });

    const { data, error } = await supabaseServer
      .from('tags')
      .update({ name })
      .eq('id', tagId)
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'DELETE') {
    const { error } = await supabaseServer.from('tags').delete().eq('id', tagId);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
