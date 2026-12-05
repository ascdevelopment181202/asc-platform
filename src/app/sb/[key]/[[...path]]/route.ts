import { blogSiteForToken, livePosts, BLOG_FIELDS } from "@/lib/blog";
import { renderIndex, renderPost, renderSitemap, type BlogPost } from "@/lib/blog-html";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, s-maxage=300, stale-while-revalidate=3600" } });

/**
 * A client's blog. Their site proxies /blog and /blog/* here (a rewrite in their vercel.json), so pages live on their domain.
 * /sb/<tracking token>/            the list of posts
 * /sb/<tracking token>/<slug>      one post
 * /sb/<tracking token>/sitemap.xml the blog's sitemap
 */
export async function GET(_req: Request, ctx: { params: Promise<{ key: string; path?: string[] }> }) {
  const { key, path = [] } = await ctx.params;
  const found = await blogSiteForToken(key);
  if (!found) return new Response("Not found", { status: 404 });
  const { site, clientId } = found;
  if (path.length === 0) return html(renderIndex(site, await livePosts(clientId)));
  if (path.length === 1 && path[0] === "sitemap.xml") return new Response(renderSitemap(site, await livePosts(clientId, 1000)), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, s-maxage=3600" } });
  if (path.length !== 1 || !/^[a-z0-9-]{1,90}$/.test(path[0])) return new Response("Not found", { status: 404 });
  const { data: post } = await db().from("blog_posts").select(BLOG_FIELDS).eq("client_id", clientId).eq("slug", path[0]).eq("status", "live").lte("published_at", new Date().toISOString()).maybeSingle<BlogPost>();
  if (!post) return html(renderIndex(site, await livePosts(clientId)).replace("<title>", "<title>Not found | "), 404);
  return html(renderPost(site, post, await livePosts(clientId, 6)));
}
