// Pages serve o index para rotas SPA desconhecidas. Para arquivos estáticos
// ausentes, não devolva o HTML da SPA como se fosse um asset válido.
export async function onRequest(context) {
  const response = await context.next();
  const contentType = response.headers.get("content-type") || "";
  const pathname = new URL(context.request.url).pathname;
  const isAssetPath = /\/[^/]+\.[^/]+$/.test(pathname);
  if (isAssetPath && response.ok && /^text\/html(?:\s*;|$)/i.test(contentType)) {
    return new Response(context.request.method === "HEAD" ? null : "Arquivo não encontrado.\n", {
      status: 404,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
  return response;
}
