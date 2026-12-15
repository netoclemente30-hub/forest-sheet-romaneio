import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { Capacitor } from "@capacitor/core";
import { origemAndroidAutenticada, urlServidorAndroid } from "@/lib/android-servidor";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) {
    return next();
  }
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  secFetchSite: (site, ctx) =>
    site === "same-origin" || (site === "cross-site" && origemAndroidAutenticada(ctx.request)),
  origin: (origin, ctx) =>
    origin === new URL(ctx.request.url).origin || origemAndroidAutenticada(ctx.request),
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  serverFns: {
    fetch: (input, init) => {
      if (!Capacitor.isNativePlatform()) return fetch(input, init);
      if (!navigator.onLine) return Promise.reject(new Error("Sem conexão com o servidor."));
      return fetch(urlServidorAndroid(String(input)), init);
    },
  },
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
