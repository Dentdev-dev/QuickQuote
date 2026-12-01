export function businessSlugBase(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
    .replace(/-$/g, '');

  return slug || 'my-business';
}

export function createBusinessUrl(slug: string): string {
  const configuredUrl = process.env.PUBLIC_APP_URL ?? process.env.CLIENT_URL ?? 'http://127.0.0.1:5173';
  const appUrl = new URL(configuredUrl);
  return new URL(`/b/${encodeURIComponent(slug)}`, appUrl).toString();
}
