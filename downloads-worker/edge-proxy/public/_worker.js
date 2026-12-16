// Service-binding edge bridge so downloads.nyasb.com (zone in Sam's Cloudflare account)
// routes straight to the nyasb-downloads Worker (D1 + R2 in nyasb.devs) with zero extra hops.
export default {
  fetch(request, env) {
    return env.DOWNLOADS.fetch(request);
  },
};
