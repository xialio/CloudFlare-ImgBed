export async function onRequest(context) {
    // Contents of context object
    const {
      request, // same as existing Worker API
      env, // same as existing Worker API
      params, // if filename includes [id] or [[path]]
      waitUntil, // same as ctx.waitUntil in existing Worker API
      next, // used for middleware or to fetch assets
      data, // arbitrary space for passing data between middlewares
    } = context;
    // 优先从 query 参数读取完整 key，避免文件名中的 ../ 被浏览器或
    // Cloudflare 边缘按路径规范化，导致记录无法删除（兼容旧的 path 形式）。
    const url = new URL(request.url);
    let key = url.searchParams.get('key');
    if (key === null) {
      try {
        key = decodeURIComponent(params.id);
      } catch (e) {
        key = params.id;
      }
    }
    if (!key) {
      return new Response(JSON.stringify({ error: 'Missing key' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json;charset=UTF-8' }
      });
    }

    await env.img_url.delete(key);
    const info = JSON.stringify(key);
    return new Response(info, {
      headers: { 'Content-Type': 'application/json;charset=UTF-8' }
    });

  }