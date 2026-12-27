
const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");
const downloadBtn = document.getElementById("downloadBtn");
const downloadFallback = document.getElementById("downloadFallback");
const WORKER_URL = "https://snowy-lab-0796.gyf10320.workers.dev";
const DOWNLOAD_BUTTON_LABEL = downloadBtn.textContent.trim();
const SETTINGS_KEY = "bh_zarnegar_settings";
const GENERATE_TIMEOUT_MS = 120000;
const DOWNLOAD_TIMEOUT_MS = 30000;

// لایهٔ ارتباط با ایتا — همهٔ فراخوانی‌های SDK داخل try/catch تا در مرورگر معمولی هم بی‌خطا کار کند
const WB = (window.Eitaa && window.Eitaa.WebApp) || null;
const App = {
  ready() { try { if (WB) { WB.ready(); WB.expand(); } } catch (e) {} },
  user() {
    try {
      const u = WB && WB.initDataUnsafe && WB.initDataUnsafe.user;
      if (u) return { id: u.id || 0, name: u.first_name || u.username || 'کاربر' };
    } catch (e) {}
    return { id: 0, name: 'کاربر' };
  },
  showBack(v) { try { if (WB && WB.BackButton) (v ? WB.BackButton.show() : WB.BackButton.hide()); } catch (e) {} },
  onBack(cb) { try { if (WB && WB.BackButton) WB.BackButton.onClick(cb); } catch (e) {} },
  haptic(type) {
    try {
      if (WB && WB.HapticFeedback) {
        if (type === 'success') WB.HapticFeedback.notificationOccurred('success');
        else if (type === 'error') WB.HapticFeedback.notificationOccurred('error');
        else WB.HapticFeedback.impactOccurred('light');
      }
    } catch (e) {}
  }
};
App.ready();

// هماهنگ‌کردن رنگ سربرگ و پس‌زمینهٔ ایتا با تم تاریک برنامه
try { if (WB && typeof WB.setHeaderColor === "function") WB.setHeaderColor("#090909"); } catch (e) {}
try { if (WB && typeof WB.setBackgroundColor === "function") WB.setBackgroundColor("#090909"); } catch (e) {}

const styles = {
  realistic: "photorealistic, realistic details",
  "3d": "high quality 3D render",
  cartoon: "cartoon illustration",
  fantasy: "magical fantasy art",
  anime: "anime art style",
  advertising: "professional advertising photography"
};

const sizes = {
  square: "square composition, 1:1",
  portrait: "portrait composition, 4:5",
  landscape: "wide landscape composition, 16:9",
  story: "vertical story composition, 9:16"
};

let currentImage = "";
let downloadButtonResetTimeout;
let downloadFallbackTimeout;
let saveSettingsTimer;

// ذخیره و بازیابی امن آخرین تنظیمات کاربر (localStorage با JSON امن)
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      prompt: promptInput.value.slice(0, 800),
      style: styleSelect.value,
      size: sizeSelect.value
    }));
  } catch (e) {}
}

function restoreSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (typeof saved.prompt === "string") promptInput.value = saved.prompt.slice(0, 800);
    if (saved.style && styles[saved.style]) styleSelect.value = saved.style;
    if (saved.size && sizes[saved.size]) sizeSelect.value = saved.size;
  } catch (e) {}
}

function resetDownloadButton() {
  clearTimeout(downloadButtonResetTimeout);
  downloadBtn.textContent = DOWNLOAD_BUTTON_LABEL;
  downloadBtn.title = "";
}

function showDownloadButtonStatus(message, detail = "") {
  clearTimeout(downloadButtonResetTimeout);
  downloadBtn.textContent = message;
  downloadBtn.title = detail;
  downloadButtonResetTimeout = setTimeout(resetDownloadButton, 4000);
}

// دریافت پاسخ JSON با پیام فارسی در صورت پاسخ نامعتبر سرور
async function readJson(response) {
  try {
    return await response.json();
  } catch (e) {
    throw new Error("پاسخ سرور نامعتبر بود؛ لطفاً کمی بعد دوباره تلاش کن.");
  }
}

// تبدیل خطاهای فنی به پیام فارسی قابل فهم برای کاربر
function describeError(error) {
  if (error && error.name === "AbortError") {
    return "زمان انتظار برای سرور به پایان رسید؛ لطفاً دوباره تلاش کن.";
  }
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError && /fetch/i.test(message)) {
    return "ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کن.";
  }
  return message;
}

// محدودکردن زمان درخواست‌ها تا رابط کاربری برای همیشه قفل نشود
function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

// مقایسهٔ نسخهٔ ایتا با «۱.۴» برای اجازهٔ دانلود بومی
function eitaaSupportsDownload(eitaa) {
  if (typeof eitaa.downloadFile !== "function") return false;
  const [major, minor = 0] = String(eitaa.version || "")
    .split(".")
    .map(Number);
  return (
    Number.isFinite(major) &&
    Number.isFinite(minor) &&
    (major > 1 || (major === 1 && minor >= 4))
  );
}

// دانلود تصویر با مسیر مرورگر (در همهٔ محیط‌ها به‌عنوان جایگزین مطمئن)
async function browserDownload() {
  const link = document.createElement("a");
  link.download = "zarnegar-image.jpg";

  if (
    currentImage.startsWith("data:image/") ||
    currentImage.startsWith("blob:")
  ) {
    link.href = currentImage;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }

  const imageResponse = await fetchWithTimeout(currentImage, {}, DOWNLOAD_TIMEOUT_MS);
  if (!imageResponse.ok) {
    throw new Error(`دریافت تصویر ناموفق بود (${imageResponse.status}).`);
  }
  const imageBlob = await imageResponse.blob();
  const objectUrl = URL.createObjectURL(imageBlob);
  link.href = objectUrl;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

// دانلود تصویر: اول مسیر بومی ایتا، و اگر ممکن نبود، مسیر مرورگر تا کاربر بی‌راه نماند
downloadBtn.addEventListener("click", async () => {
  if (!currentImage) {
    showDownloadButtonStatus("تصویری برای دانلود وجود ندارد.");
    return;
  }

  downloadBtn.disabled = true;
  clearTimeout(downloadButtonResetTimeout);
  downloadBtn.textContent = "در حال آماده‌سازی دانلود...";
  downloadBtn.title = "";
  clearTimeout(downloadFallbackTimeout);
  downloadFallback.hidden = true;
  downloadFallback.removeAttribute("href");
  App.haptic("light");

  const isEitaaEnv = !!(WB && WB.platform && WB.platform !== "unknown");
  let eitaaHandled = false;
  let fallbackUrl = "";
  let primaryError = "";

  if (isEitaaEnv) {
    try {
      const response = await fetchWithTimeout(`${WORKER_URL}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: currentImage })
      }, DOWNLOAD_TIMEOUT_MS);
      const data = await readJson(response);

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
        }, 10000);

        WB.downloadFile(
          {
            url: data.url,
            file_name: "zarnegar-image.jpg"
          },
          isDownloading => {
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
        // نسخهٔ ایتا از دانلود بومی پشتیبانی نمی‌کند: بازکردن لینک مستقیم + نمایش لینک جایگزین
        try {
          if (typeof WB.openLink === "function") WB.openLink(fallbackUrl);
        } catch (e) {}
        downloadFallback.hidden = false;
        showDownloadButtonStatus(
          "این نسخهٔ ایتا از دانلود مستقیم پشتیبانی نمی‌کند؛ لینک مستقیم برای تو باز شد."
        );
        App.haptic("success");
        eitaaHandled = true;
      }
    } catch (error) {
      primaryError = describeError(error);
      console.error("Eitaa download failed:", error);
    }
  }

  if (!eitaaHandled) {
    // مسیر مرورگر: هم در مرورگر معمولی، هم به‌عنوان جایگزین وقتی مسیر ایتا شکست خورده است
    try {
      await browserDownload();
      const joiner = /[.!?؟]$/.test(primaryError) ? " " : "؛ ";
      showDownloadButtonStatus(
        primaryError
          ? `${primaryError}${joiner}دانلود با مرورگر انجام شد.`
          : "درخواست دانلود ارسال شد."
      );
      App.haptic("success");
    } catch (error) {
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

// ساخت تصویر
generateBtn.addEventListener("click", async () => {
  const prompt = promptInput.value.trim();

  if (!prompt) {
    preview.textContent = "لطفاً توضیح تصویر را وارد کن.";
    return;
  }

  const finalPrompt =
    `${prompt}, ${styles[styleSelect.value]}, ${sizes[sizeSelect.value]}`;

  generateBtn.disabled = true;
  generateBtn.textContent = "در حال ساخت تصویر...";
  downloadBtn.hidden = true;
  clearTimeout(downloadFallbackTimeout);
  downloadFallback.hidden = true;
  downloadFallback.removeAttribute("href");
  resetDownloadButton();
  currentImage = "";
  preview.classList.add("loading");
  preview.textContent = "لطفاً منتظر بمانید...";

  try {
    const response = await fetchWithTimeout(
      `${WORKER_URL}/api/generate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: finalPrompt })
      },
      GENERATE_TIMEOUT_MS
    );

    const data = await readJson(response);

    if (!response.ok || data.status !== "success" || !data.image) {
      throw new Error(data.details || data.message || "ساخت تصویر ناموفق بود.");
    }

    currentImage = data.image;
    preview.classList.remove("loading");
    preview.innerHTML = "";

    const image = document.createElement("img");
    image.src = currentImage;
    image.alt = "تصویر ساخته‌شده با زرنگار";
    image.style.width = "100%";
    image.style.borderRadius = "12px";

    preview.appendChild(image);
    downloadBtn.hidden = false;
    App.haptic("success");
    saveSettings();

  } catch (error) {
    preview.classList.remove("loading");
    preview.textContent = "خطا در ساخت تصویر: " + describeError(error);
    App.haptic("error");
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "✦ ساخت تصویر";
  }
});

// ذخیرهٔ خودکار آخرین تنظیمات کاربر
promptInput.addEventListener("input", () => {
  clearTimeout(saveSettingsTimer);
  saveSettingsTimer = setTimeout(saveSettings, 400);
});
styleSelect.addEventListener("change", saveSettings);
sizeSelect.addEventListener("change", saveSettings);
restoreSettings();
