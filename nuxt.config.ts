// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    "@nuxt/eslint",
    "@nuxt/image",
    "@nuxt/ui",
    "@nuxtjs/turnstile",
    "nuxt-auth-utils",
  ],
  // Logged-in dashboard only: no SEO need, so render client-side.
  ssr: false,
  devtools: { enabled: true },
  css: ["~/assets/main.css"],
  colorMode: { preference: "light", fallback: "light" },
  app: {
    head: {
      htmlAttrs: { lang: "th" },
      title: "โปรแกรมเจ้ามือหวย ลาว · ไทย",
      meta: [
        { name: "description", content: "จัดการโพยหวยลาว 2 ตัว และหวยไทย 3 ตัว / 2 ตัว คำนวณความเสี่ยง ตัดส่ง และสรุปผลได้ผลเสีย" },
        { name: "theme-color", content: "#004dff" },
        { property: "og:type", content: "website" },
        { property: "og:title", content: "โปรแกรมเจ้ามือหวย ลาว · ไทย" },
        { property: "og:description", content: "จัดการโพย · คำนวณความเสี่ยง · ตัดส่ง · สรุปผล" },
        // Relative URL works for most chat apps; set an absolute URL once the domain is final.
        { property: "og:image", content: "/og-image.png" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossorigin: "",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=K2D:wght@300;400;500;600;700;800&display=swap",
        },
      ],
    },
  },
  compatibilityDate: "2025-07-15",
  nitro: {
    preset: "cloudflare_module",
    // Generate .output/server/wrangler.json so `npx wrangler deploy` works from the repo root.
    cloudflare: { deployConfig: true, nodeCompat: true },
  },
  routeRules: {
    // Applied to Worker responses and written to _headers for static assets.
    "/**": {
      headers: {
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      },
    },
    "/api/**": { headers: { "Cache-Control": "no-store" } },
  },
  runtimeConfig: {
    // Sessions expire after 12 hours (without maxAge the sealed cookie never expires).
    session: { maxAge: 60 * 60 * 12 },
    // Server-only: NUXT_ADMIN_USERNAME / NUXT_ADMIN_PASSWORD
    admin: { username: "", password: "" },
    turnstile: { secretKey: "" },
    public: { turnstile: { siteKey: "" } },
  },
});
