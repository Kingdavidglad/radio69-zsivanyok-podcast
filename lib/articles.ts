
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
