import { supabase } from './supabase';

export type RadioArticleSource = {
  label?: string;
  url?: string;
  note?: string;
};

export type RadioArticle = {
  id: string;
  category: string | null;
  tag: string | null;
  featured: boolean | null;
  editor_pick: boolean | null;
  title: string;
  excerpt: string | null;
  image_url: string | null;
  image_alt: string | null;
  image_caption: string | null;
  image_position: string | null;
  read_time: string | null;
  published_at: string | null;
  content_updated_at: string | null;
  intro: string | null;
  body: string[] | string | null;
  sources: RadioArticleSource[] | null;
  source_note: string | null;
};

// Named export: this exact name is imported by src/app/index.tsx.
export async function getPublishedArticles(
  limit: number = 5
): Promise<RadioArticle[]> {
  const safeLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(Math.floor(limit), 50))
    : 5;

  const { data, error } = await supabase
    .from('articles')
    .select(
      'id, category, tag, featured, editor_pick, title, excerpt, image_url, image_alt, image_caption, image_position, read_time, published_at, content_updated_at, intro, body, sources, source_note'
    )
    .eq('status', 'published')
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(safeLimit);

  if (error) {
    console.error('Hiba a Rádió69-cikkek lekérésekor:', error.message);
    throw error;
  }

  return (data ?? []) as RadioArticle[];
}
