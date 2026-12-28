const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");
const translatedPromptDetails = document.getElementById("translatedPromptDetails");
const translatedPromptText = document.getElementById("translatedPromptText");
const downloadBtn = document.getElementById("downloadBtn");
const downloadFallback = document.getElementById("downloadFallback");
const backBtn = document.getElementById("backBtn");

const WORKER_URL = "https://snowy-lab-0796.gyf10320.workers.dev";
const DOWNLOAD_BUTTON_LABEL = downloadBtn.textContent.trim();
const AUTH_TIMEOUT_MS = 30000;
const GENERATE_TIMEOUT_MS = 180000;
const DOWNLOAD_TIMEOUT_MS = 45000;
const MAX_GENERATE_ATTEMPTS = 2;

const WB = window.Eitaa?.WebApp || null;
const App = {
  ready() {
    try {
      if (WB) {
        WB.ready();
        WB.expand();
      }
    } catch (error) {}
  },
  showBack(show) {
    try {
      if (WB?.BackButton) {
        if (show) WB.BackButton.show();
        else WB.BackButton.hide();
      }
    } catch (error) {}
  },
  onBack(callback) {
    try {
      WB?.BackButton?.onClick(callback);
    } catch (error) {}
  },
  onResume(callback) {
    try {
      if (typeof WB?.onEvent === "function") WB.onEvent("activated", callback);
    } catch (error) {}
  },
  haptic(type) {
    try {
      if (WB?.HapticFeedback) {
        if (type === "success") WB.HapticFeedback.notificationOccurred("success");
        else if (type === "error") WB.HapticFeedback.notificationOccurred("error");
        else WB.HapticFeedback.impactOccurred("light");
      }
    } catch (error) {}
  }
};

App.ready();

try {
  if (typeof WB?.setHeaderColor === "function") WB.setHeaderColor("#090909");
} catch (error) {}
try {
  if (typeof WB?.setBackgroundColor === "function") WB.setBackgroundColor("#090909");
} catch (error) {}

const styles = {
  realistic: "photorealistic, realistic details",
  "3d": "high quality 3D render",
  cartoon: "cartoon illustration",
  fantasy: "magical fantasy art",
  anime: "anime art style",
  advertising: "professional advertising photography"
};

const persianStyles = {
  realistic: "عکس واقع‌گرایانه با جزئیات طبیعی",
  "3d": "تصویر سه‌بعدی باکیفیت",
  cartoon: "تصویرسازی کارتونی",
  fantasy: "هنر فانتزی جادویی",
  anime: "سبک انیمه",
  advertising: "عکاسی حرفه‌ای تبلیغاتی"
};

const sizes = {
  square: "square composition, 1:1",
  portrait: "portrait composition, 4:5",
  landscape: "wide landscape composition, 16:9",
  story: "vertical story composition, 9:16"
};

const persianSizes = {
  square: "ترکیب‌بندی مربعی، نسبت تصویر 1:1",
  portrait: "ترکیب‌بندی عمودی، نسبت تصویر 4:5",
  landscape: "ترکیب‌بندی افقی عریض، نسبت تصویر 16:9",
  story: "ترکیب‌بندی عمودی استوری، نسبت تصویر 9:16"
};

let currentImage = "";
let eitaaAuthenticated = false;
let sessionToken = "";
let downloadButtonResetTimeout;
let downloadFallbackTimeout;
let generationRunId = 0;
let downloadRunId = 0;

async function readJson(response) {
  try {
    return await response.json();
  } catch (error) {
    throw new Error("پاسخ سرور نامعتبر بود؛ لطفاً کمی بعد دوباره تلاش کن.");
  }
}

function describeError(error) {
  if (error?.name === "AbortError") {
    return "زمان انتظار برای سرور به پایان رسید؛ لطفاً دوباره تلاش کن.";
  }

  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError && /fetch/i.test(message)) {
    return "ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کن.";
  }
  return message;
}

function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  if (typeof AbortController === "undefined") {
    return fetch(url, options);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

function isRetryableGenerateResponse(response) {
  return [429, 502, 503, 504].includes(response.status);
}

async function authenticateWithEitaa() {
  if (!WB) {
    throw new Error("لطفاً زرنگار را از داخل ایتا باز کنید.");
  }

  if (!WB.initData) {
    throw new Error("اطلاعات ورود ایتا دریافت نشد.");
  }

  const response = await fetchWithTimeout(
    `${WORKER_URL}/api/auth/eitaa`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData: WB.initData })
    },
    AUTH_TIMEOUT_MS
  );
  const data = await readJson(response);

  if (!response.ok || data.authenticated !== true || !data.user) {
    throw new Error(data.message || "ورود ایتا ناموفق بود.");
  }
  if (typeof data.sessionToken !== "string" || !data.sessionToken) {
    throw new Error("توکن ورود از سرور دریافت نشد.");
  }

  sessionToken = data.sessionToken;
  eitaaAuthenticated = true;

  const userProfile = document.getElementById("userProfile");
  const userName = document.getElementById("userName");
  const userId = document.getElementById("userId");
  if (userProfile && userName && userId) {
    userName.textContent = data.user.first_name || "کاربر زرنگار";
    userId.textContent = data.user.id || "";
    userProfile.hidden = false;
  }
}

function resetDownloadButton() {
  clearTimeout(downloadButtonResetTimeout);
  downloadBtn.textContent = DOWNLOAD_BUTTON_LABEL;
  downloadBtn.title = "";
}

function resetPageState() {
  // لغو عملیات قبلی تا نتیجهٔ درخواست قدیمی دوباره نمایش داده نشود.
  generationRunId++;
  downloadRunId++;
  clearTimeout(downloadFallbackTimeout);
  clearTimeout(downloadButtonResetTimeout);

  // پاک‌کردن فرم و جلوگیری از بازیابی متن قبلی توسط مرورگر.
  promptInput.value = "";
  promptInput.defaultValue = "";
  promptInput.removeAttribute("value");
  promptInput.setAttribute("autocomplete", "off");

  styleSelect.selectedIndex = 0;
  sizeSelect.selectedIndex = 0;

  currentImage = "";
  preview.classList.remove("loading");
  preview.textContent = "تصویر ساخته‌شده اینجا نمایش داده می‌شود";

  translatedPromptDetails.open = false;
  translatedPromptDetails.hidden = true;
  translatedPromptText.textContent = "";

  generateBtn.disabled = !eitaaAuthenticated;
  generateBtn.textContent = "✦ ساخت تصویر";

  downloadBtn.disabled = false;
  downloadBtn.hidden = true;
  resetDownloadButton();

  downloadFallback.hidden = true;
  downloadFallback.removeAttribute("href");

  try {
    localStorage.removeItem("bh_zarnegar_settings");
    sessionStorage.removeItem("bh_zarnegar_settings");
  } catch (error) {}
}

function showDownloadButtonStatus(message, detail = "") {
  clearTimeout(downloadButtonResetTimeout);
  downloadBtn.textContent = message;
  downloadBtn.title = detail;
  downloadButtonResetTimeout = setTimeout(resetDownloadButton, 4000);
}

function eitaaSupportsDownload(eitaa) {
  if (typeof eitaa?.downloadFile !== "function") return false;

  const [major, minor = 0] = String(eitaa.version || "")
    .split(".")
    .map(Number);

  return (
    Number.isFinite(major) &&
    Number.isFinite(minor) &&
    (major > 1 || (major === 1 && minor >= 4))
  );
}

async function browserDownload(imageUrl, runId) {
  const link = document.createElement("a");
  link.download = "zarnegar-image.jpg";

  const isCurrentDownload = () => runId === downloadRunId;

  if (
    imageUrl.startsWith("data:image/") ||
    imageUrl.startsWith("blob:")
  ) {
    link.href = imageUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }

  try {
    const imageResponse = await fetchWithTimeout(
      imageUrl,
      { cache: "force-cache" },
      DOWNLOAD_TIMEOUT_MS
    );

    if (!isCurrentDownload()) return;

    if (!imageResponse.ok) {
      throw new Error(`دریافت تصویر ناموفق بود (${imageResponse.status}).`);
    }

    const imageBlob = await imageResponse.blob();

    if (!isCurrentDownload()) return;

    if (typeof URL.createObjectURL !== "function") {
      link.href = imageUrl;
    } else {
      const objectUrl = URL.createObjectURL(imageBlob);
      link.href = objectUrl;
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  } catch (error) {
    if (!isCurrentDownload()) return;
    link.href = imageUrl;
  }

  if (!isCurrentDownload()) return;

  link.target = "_blank";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

downloadBtn.addEventListener("click", async () => {
  if (!eitaaAuthenticated || !sessionToken) {
    showDownloadButtonStatus("ابتدا وارد ایتا شوید.");
    return;
  }

  if (!currentImage) {
    showDownloadButtonStatus("تصویری برای دانلود وجود ندارد.");
    return;
  }

  const runId = ++downloadRunId;
  const imageUrl = currentImage;

  downloadBtn.disabled = true;
  clearTimeout(downloadButtonResetTimeout);
  clearTimeout(downloadFallbackTimeout);

  downloadBtn.textContent = "در حال آماده‌سازی دانلود...";
  downloadBtn.title = "";

  downloadFallback.hidden = true;
  downloadFallback.removeAttribute("href");

  App.haptic("light");

  const isEitaaEnv =
    !!(WB?.platform && WB.platform !== "unknown") &&
    !imageUrl.startsWith("data:image/") &&
    !imageUrl.startsWith("blob:");

  let eitaaHandled = false;
  let fallbackUrl = "";
  let primaryError = "";

  if (isEitaaEnv) {
    try {
      const response = await fetchWithTimeout(
        `${WORKER_URL}/api/download`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${sessionToken}`
          },
          body: JSON.stringify({ image: imageUrl })
        },
        DOWNLOAD_TIMEOUT_MS
      );

      const data = await readJson(response);

      if (runId !== downloadRunId) return;

      if (!response.ok || data.status !== "success" || !data.url) {
        throw new Error(
          data.error || data.details || "آماده‌سازی فایل دانلود ناموفق بود."
        );
      }

      if (new URL(data.url).protocol !== "https:") {
        throw new Error("آدرس فایل دانلود باید HTTPS باشد.");
      }

      fallbackUrl = data.url;
      downloadFallback.href = fallbackUrl;

      if (eitaaSupportsDownload(WB)) {
        showDownloadButtonStatus("درخواست دانلود به ایتا ارسال شد.");

        downloadFallbackTimeout = setTimeout(() => {
          downloadFallback.hidden = false;
          showDownloadButtonStatus(
            "دانلود شروع نشد؟ لینک مستقیم را امتحان کنید."
          );
        }, 6000);

        WB.downloadFile(
          {
            url: data.url,
            file_name: "zarnegar-image.jpg"
          },
          isDownloading => {
            if (runId !== downloadRunId) return;

            clearTimeout(downloadFallbackTimeout);
            downloadFallback.hidden = isDownloading;

            showDownloadButtonStatus(
              isDownloading
                ? "دانلود در ایتا شروع شد."
                : "دانلود ایتا انجام نشد؛ لینک مستقیم را امتحان کنید."
            );
          }
        );

        App.haptic("success");
        eitaaHandled = true;
      } else {
        if (typeof WB.openLink === "function") {
          WB.openLink(fallbackUrl);
        }

        downloadFallback.hidden = false;

        showDownloadButtonStatus(
          "این نسخهٔ ایتا از دانلود مستقیم پشتیبانی نمی‌کند؛ لینک مستقیم برای تو باز شد."
        );

        App.haptic("success");
        eitaaHandled = true;
      }
    } catch (error) {
      if (runId !== downloadRunId) return;

      primaryError = describeError(error);
      console.error("Eitaa download failed:", error);
    }
  }

  if (!eitaaHandled) {
    try {
      await browserDownload(imageUrl, runId);

      if (runId !== downloadRunId) return;

      const joiner = /[.!?؟]$/.test(primaryError) ? " " : "؛ ";

      showDownloadButtonStatus(
        primaryError
          ? `${primaryError}${joiner}دانلود با مرورگر انجام شد.`
          : "درخواست دانلود ارسال شد."
      );

      App.haptic("success");
    } catch (error) {
      if (runId !== downloadRunId) return;

      App.haptic("error");
      clearTimeout(downloadFallbackTimeout);

      if (fallbackUrl) {
        downloadFallback.href = fallbackUrl;
        downloadFallback.hidden = false;
      }

      const message = describeError(error);
      const detail = primaryError ? `${primaryError} | ${message}` : message;

      showDownloadButtonStatus(`خطا در دانلود: ${message}`, detail);
      console.error("Image download failed:", error);
    }
  }

  downloadBtn.disabled = false;
});

generateBtn.addEventListener("click", async () => {
  if (!eitaaAuthenticated || !sessionToken) {
    preview.textContent = "ابتدا باید از طریق ایتا وارد شوید.";
    return;
  }

  const prompt = promptInput.value.trim();

  if (!prompt) {
    preview.textContent = "لطفاً توضیح تصویر را وارد کن.";
    return;
  }

  const hasPersianOrArabic = /[\u0600-\u06ff]/i.test(prompt);
  const selectedStyles = hasPersianOrArabic ? persianStyles : styles;
  const selectedSizes = hasPersianOrArabic ? persianSizes : sizes;
  const separator = hasPersianOrArabic ? "، " : ", ";

  const finalPrompt =
    `${prompt}${separator}${selectedStyles[styleSelect.value]}${separator}${selectedSizes[sizeSelect.value]}`;

  const runId = ++generationRunId;

  generateBtn.disabled = true;
  generateBtn.textContent = "در حال ساخت تصویر...";

  downloadBtn.hidden = true;
  translatedPromptDetails.hidden = true;
  translatedPromptText.textContent = "";

  clearTimeout(downloadFallbackTimeout);
  downloadFallback.hidden = true;
  downloadFallback.removeAttribute("href");

  resetDownloadButton();

  currentImage = "";
  preview.classList.add("loading");
  preview.textContent = "لطفاً منتظر بمانید...";

  try {
    let data;
    let response;

    for (let attempt = 1; attempt <= MAX_GENERATE_ATTEMPTS; attempt++) {
      if (runId !== generationRunId) return;

      if (navigator.onLine === false) {
        throw new Error("اتصال اینترنت قطع است؛ اتصال را بررسی کن و دوباره تلاش کن.");
      }

      if (attempt > 1) {
        preview.textContent = "اتصال ناپایدار بود؛ تلاش مجدد برای ساخت تصویر...";
      }

      try {
        response = await fetchWithTimeout(
          `${WORKER_URL}/api/generate`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${sessionToken}`
            },
            body: JSON.stringify({ prompt: finalPrompt })
          },
          GENERATE_TIMEOUT_MS
        );

        data = await readJson(response);

        if (runId !== generationRunId) return;
      } catch (error) {
        if (
          attempt < MAX_GENERATE_ATTEMPTS &&
          error instanceof TypeError
        ) {
          await new Promise(resolve => setTimeout(resolve, 1200 * attempt));
          continue;
        }

        throw error;
      }

      if (response.ok && data.status === "success" && data.image) {
        break;
      }

      const errorMessage =
        data.details || data.message || "ساخت تصویر ناموفق بود.";

      if (
        attempt < MAX_GENERATE_ATTEMPTS &&
        isRetryableGenerateResponse(response)
      ) {
        await new Promise(resolve => setTimeout(resolve, 1200 * attempt));
        continue;
      }

      throw new Error(errorMessage);
    }

    if (!data || data.status !== "success" || !data.image) {
      throw new Error("ساخت تصویر ناموفق بود.");
    }

    if (runId !== generationRunId) return;

    currentImage = data.image;

    if (
      typeof data.translatedPrompt === "string" &&
      data.translatedPrompt.trim()
    ) {
      translatedPromptText.textContent = data.translatedPrompt.trim();
      translatedPromptDetails.hidden = false;
    }

    preview.classList.remove("loading");
    preview.innerHTML = "";

    const image = document.createElement("img");
    image.alt = "تصویر ساخته‌شده با زرنگار";
    image.style.width = "100%";
    image.style.borderRadius = "12px";

    image.onload = () => {
      if (runId !== generationRunId) return;

      downloadBtn.hidden = false;
      App.haptic("success");
    };

    image.onerror = () => {
      if (runId !== generationRunId) return;

      currentImage = "";
      downloadBtn.hidden = true;

      preview.textContent =
        "تصویر ساخته شد اما فایل آن قابل بارگذاری نبود؛ لطفاً دوباره تلاش کن.";

      App.haptic("error");
    };

    image.decoding = "async";
    preview.appendChild(image);
    image.src = currentImage;
  } catch (error) {
    if (runId !== generationRunId) return;

    preview.classList.remove("loading");
    preview.textContent = "خطا در ساخت تصویر: " + describeError(error);
    App.haptic("error");
  } finally {
    if (runId === generationRunId) {
      generateBtn.disabled = false;
      generateBtn.textContent = "✦ ساخت تصویر";
    }
  }
});

function goBack() {
  if (typeof WB?.close === "function") {
    WB.close();
    return;
  }

  window.history.back();
}

backBtn.addEventListener("click", goBack);
App.onBack(goBack);
App.showBack(true);

generateBtn.disabled = true;

authenticateWithEitaa()
  .then(() => {
    generateBtn.disabled = false;
  })
  .catch(error => {
    eitaaAuthenticated = false;
    sessionToken = "";
    generateBtn.disabled = true;

    preview.textContent =
      "ورود به زرنگار ناموفق بود: " + describeError(error);

    console.error("Authentication failed:", error);
  });

function resetWhenAppOpens() {
  // پس از بازیابی احتمالی فرم توسط مرورگر، مقادیر را پاک می‌کنیم.
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(resetPageState);
  } else {
    setTimeout(resetPageState, 0);
  }
}

window.addEventListener("pageshow", resetWhenAppOpens);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    resetWhenAppOpens();
  }
});

App.onResume(resetWhenAppOpens);

resetPageState();