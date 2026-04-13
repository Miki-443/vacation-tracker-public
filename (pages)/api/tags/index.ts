// GET список + POST создание
import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseServer } from '../../../lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { company_id, tag_type_id } = req.query;
    const companyId = Array.isArray(company_id) ? company_id[0] : company_id;
    const tagTypeId = Array.isArray(tag_type_id) ? tag_type_id[0] : tag_type_id;

    let query = supabaseServer.from('tags').select('*');
    if (companyId) query = query.eq('company_id', companyId);
    if (tagTypeId) query = query.eq('tag_type_id', tagTypeId);

    const { data, error } = await query.order('created_at', { ascending: true });
    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
  }

  if (req.method === 'POST') {
    const { company_id, tag_type_id, name, color } = req.body as {
      company_id?: string;
      tag_type_id?: string;
      name?: string;
      color?: string;
    };
    if (!company_id || !tag_type_id || !name || !color) {
      return res.status(400).json({ error: 'company_id, tag_type_id, name and color required' });
    }

    const { data, error } = await supabaseServer
      .from('tags')
      .insert({ company_id, tag_type_id, name, color })
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  res.setHeader('Allow', ['GET', 'POST']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
