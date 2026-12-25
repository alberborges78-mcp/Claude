const upstreamUrl = "https://flashwifi-api-homologacao.alberborges78.workers.dev/webhooks/mercadopago";
const maxBodyBytes = 64 * 1024;

export default {
  async fetch(request: Request) {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    if (Number(request.headers.get("content-length")) > maxBodyBytes) {
      return new Response(null, { status: 413 });
    }
    try {
      const body = await request.arrayBuffer();
      if (body.byteLength > maxBodyBytes) return new Response(null, { status: 413 });

      const target = new URL(upstreamUrl);
      target.search = new URL(request.url).search;
      const headers = new Headers({ "User-Agent": "FlashWiFi-Webhook-Relay/1.0" });
      for (const name of ["content-type", "x-signature", "x-request-id"]) {
        const value = request.headers.get(name);
        if (value !== null) headers.set(name, value);
      }
      const upstream = await fetch(target, {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(8000)
      });
      console.info("mercadopago_webhook_relay", { upstreamStatus: upstream.status });
      return new Response(null, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.warn("mercadopago_webhook_relay_failed", { error: (error as Error).name });
      return new Response(null, { status: 502 });
    }
  }
};
