
async function validateEitaaInitData(initData, token) {
  if (typeof initData !== "string" || !initData || !token) return null;

  try {
    const params = new URLSearchParams(initData);
    const receivedHash = params.get("hash");

    if (!receivedHash || !/^[0-9a-f]{64}$/i.test(receivedHash)) return null;

    const entries = [...params.entries()].filter(([key]) => key !== "hash");
    const keys = entries.map(([key]) => key);

    if (new Set(keys).size !== keys.length) return null;

    const dataCheckString = entries
      .map(([key, value]) => `${key}=${value}`)
      .sort()
      .join("\n");

    const encoder = new TextEncoder();

    const firstKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode("WebAppData"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const secretKey = await crypto.subtle.sign(
      "HMAC",
      firstKey,
      encoder.encode(token)
    );

    const secondKey = await crypto.subtle.importKey(
      "raw",
      secretKey,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const calculated = await crypto.subtle.sign(
      "HMAC",
      secondKey,
      encoder.encode(dataCheckString)
    );

    const calculatedHash = [...new Uint8Array(calculated)]
      .map(byte => byte.toString(16).padStart(2, "0"))
      .join("");

    if (calculatedHash.length !== receivedHash.length) return null;

    let difference = 0;

    for (let i = 0; i < calculatedHash.length; i++) {
      difference |= calculatedHash.charCodeAt(i) ^
        receivedHash.toLowerCase().charCodeAt(i);
    }

    if (difference !== 0) return null;

    const data = Object.fromEntries(entries);
    const authDate = Number(data.auth_date);
    const now = Math.floor(Date.now() / 1000);

    if (
      !Number.isSafeInteger(authDate) ||
      authDate > now + 60 ||
      now - authDate > 3600
    ) return null;

    const user = JSON.parse(data.user || "null");

    if (
      !user ||
      !Number.isSafeInteger(Number(user.id)) ||
      Number(user.id) <= 0
    ) return null;

    return user;
  } catch {
    return null;
  }
}

// ساخت توکن موقت نشست
async function createSession(userId, secret) {
  const encoder = new TextEncoder();

  const payload = {
    uid: String(userId),
    exp: Math.floor(Date.now() / 1000) + 3600
  };

  const payloadPart = btoa(JSON.stringify(payload))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode("ZarNegarSession:" + secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payloadPart)
  );

  const signaturePart = btoa(
    String.fromCharCode(...new Uint8Array(signature))
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  return `${payloadPart}.${signaturePart}`;
}

// بررسی توکن نشست
async function validateSession(request, secret) {
  try {
    const authorization = request.headers.get("Authorization") || "";
    const match = authorization.match(/^Bearer ([A-Za-z0-9_.-]+)$/);

    if (!match) return null;

    const [payloadPart, signaturePart] = match[1].split(".");
    if (!payloadPart || !signaturePart) return null;

    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode("ZarNegarSession:" + secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(payloadPart)
    );

    const expected = btoa(
      String.fromCharCode(...new Uint8Array(signature))
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");

    if (expected.length !== signaturePart.length) return null;

    let difference = 0;

    for (let i = 0; i < expected.length; i++) {
      difference |= expected.charCodeAt(i) ^
        signaturePart.charCodeAt(i);
    }

    if (difference !== 0) return null;

    const normalized = payloadPart
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const decoded = atob(
      normalized + "=".repeat((4 - normalized.length % 4) % 4)
    );

    const payload = JSON.parse(decoded);

    if (
      !payload.uid ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) return null;

    return payload;
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Cache-Control": "no-store"
    };

    const json = (data, status = 200) =>
      Response.json(data, { status, headers: corsHeaders });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === "/") {
      return json({ app: "ZarNegar", status: "online" });
    }

    if (url.pathname === "/api/status") {
      return json({
        status: "success",
        message: "API زرنگار آماده است"
      });
    }

    // احراز هویت ایتا و صدور توکن نشست
    if (url.pathname === "/api/auth/eitaa" && request.method === "POST") {
      try {
        if (!env.EITAA_BOT_TOKEN) {
          return json({ message: "توکن ایتا در سرور تنظیم نشده است" }, 500);
        }

        const body = await request.json();
        const initData = body.initData;

        if (
          typeof initData !== "string" ||
          !initData ||
          initData.length > 10000
        ) {
          return json({ message: "اطلاعات ورود معتبر نیست" }, 400);
        }

        const user = await validateEitaaInitData(
          initData,
          env.EITAA_BOT_TOKEN
        );

        if (!user) {
          return json({
            status: "error",
            authenticated: false,
            message: "اعتبار اطلاعات ورود ایتا تأیید نشد"
          }, 401);
        }

        const sessionToken = await createSession(
          user.id,
          env.EITAA_BOT_TOKEN
        );

        return json({
          status: "success",
          authenticated: true,
          sessionToken,
          user: {
            id: user.id,
            first_name: user.first_name || "",
            last_name: user.last_name || "",
            language_code: user.language_code || ""
          }
        });
      } catch {
        return json({ message: "خطا در احراز هویت" }, 500);
      }
    }

    // دریافت فایل با لینک موقت و تصادفی
    if (
      url.pathname.startsWith("/api/file/") &&
      request.method === "GET"
    ) {
      const id = url.pathname.split("/").pop().replace(/\.jpg$/i, "");

      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return new Response("لینک نامعتبر است", {
          status: 400,
          headers: corsHeaders
        });
      }

      try {
        const base64 = await env.DOWNLOADS.get(id);

        if (!base64) {
          return new Response("فایل منقضی شده یا پیدا نشد", {
            status: 404,
            headers: corsHeaders
          });
        }

        const binary = atob(base64);
        const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));

        return new Response(bytes, {
          headers: {
            ...corsHeaders,
            "Content-Type": "image/jpeg",
            "Content-Disposition": 'attachment; filename="zarnegar-image.jpg"'
          }
        });
      } catch {
        return new Response("خطا در دریافت فایل", {
          status: 500,
          headers: corsHeaders
        });
      }
    }

    // حفاظت از مسیرهای ساخت تصویر و ایجاد لینک دانلود
    const protectedRoute =
      (url.pathname === "/api/generate" ||
       url.pathname === "/api/download") &&
      request.method === "POST";

    if (protectedRoute) {
      if (!env.EITAA_BOT_TOKEN) {
        return json({ message: "تنظیمات امنیتی سرور ناقص است" }, 500);
      }

      const session = await validateSession(
        request,
        env.EITAA_BOT_TOKEN
      );

      if (!session) {
        return json({
          status: "error",
          message: "نشست معتبر نیست؛ دوباره وارد ایتا شوید."
        }, 401);
      }
    }

    // ایجاد لینک موقت دانلود
    if (url.pathname === "/api/download" && request.method === "POST") {
      try {
        if (!env.DOWNLOADS) {
          return json({ error: "فضای ذخیره دانلود تنظیم نشده است" }, 500);
        }

        const body = await request.json();
        const image = body.image;

        if (
          typeof image !== "string" ||
          !image.startsWith("data:image/jpeg;base64,")
        ) {
          return json({ error: "تصویر معتبر نیست" }, 400);
        }

        const base64 = image.split(",")[1];

        if (!base64 || base64.length > 24 * 1024 * 1024) {
          return json({ error: "حجم تصویر بیش از حد مجاز است" }, 413);
        }

        const id = crypto.randomUUID();

        await env.DOWNLOADS.put(id, base64, {
          expirationTtl: 600
        });

        return json({
          status: "success",
          url: `${url.origin}/api/file/${id}.jpg`
        });
      } catch {
        return json({ error: "ذخیره تصویر ناموفق بود" }, 500);
      }
    }

    // تولید تصویر با هوش مصنوعی
    if (url.pathname === "/api/generate" && request.method === "POST") {
      try {
        const body = await request.json();
        const prompt =
          typeof body?.prompt === "string" ? body.prompt.trim() : "";

        if (!prompt || prompt.length > 2048) {
          return json({
            error: "توضیح تصویر باید بین ۱ تا ۲۰۴۸ کاراکتر باشد"
          }, 400);
        }

        let finalPrompt = prompt;

        if (/[\u0600-\u06FF]/.test(prompt)) {
          const translation = await env.AI.run(
            "@cf/google/gemma-4-26b-a4b-it",
            {
              messages: [
                {
                  role: "system",
                  content: "Translate the user's Persian or Arabic image description into one natural English prompt for an image-generation model. Preserve the exact subjects, actions, quantities, attributes, setting, spatial relationships, lighting, and composition. Do not add, omit, or infer visual details. Return only the English prompt, without explanations or quotation marks."
                },
                { role: "user", content: prompt }
              ],
              temperature: 0,
              max_completion_tokens: 256
            }
          );

          finalPrompt =
            typeof translation?.response === "string"
              ? translation.response.trim()
              : "";

          if (!finalPrompt || finalPrompt.length > 2048) {
            throw new Error("ترجمه متن انجام نشد");
          }
        }

        const result = await env.AI.run(
          "@cf/black-forest-labs/flux-1-schnell",
          {
            prompt: finalPrompt,
            steps: 8
          }
        );

        return json({
          status: "success",
          image: `data:image/jpeg;base64,${result.image}`,
          translatedPrompt: finalPrompt
        });
      } catch (error) {
        return json({
          status: "error",
          message: "ترجمه یا تولید تصویر با خطا مواجه شد",
          details: error.message
        }, 500);
      }
    }

    return json({ error: "مسیر موردنظر پیدا نشد" }, 404);
  }
};
