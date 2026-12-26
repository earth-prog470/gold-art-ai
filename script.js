
const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");
const downloadBtn = document.getElementById("downloadBtn");
const downloadFallback = document.getElementById("downloadFallback");
const WORKER_URL = "https://snowy-lab-0796.gyf10320.workers.dev";
const DOWNLOAD_BUTTON_LABEL = downloadBtn.textContent.trim();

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
let currentDownloadUrl = "";
let downloadPreparationId = 0;
let downloadButtonResetTimeout;
let downloadFallbackTimeout;

function supportsEitaaDownload(eitaa) {
  const [major, minor = 0] = String(eitaa.version || "")
    .split(".")
    .map(Number);

  return (
    typeof eitaa.downloadFile === "function" &&
    Number.isFinite(major) &&
    Number.isFinite(minor) &&
    (major > 1 || (major === 1 && minor >= 4))
  );
}

async function prepareEitaaDownloadUrl(image) {
  const response = await fetch(`${WORKER_URL}/api/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image })
  });
  const data = await response.json();

  if (!response.ok || data.status !== "success" || !data.url) {
    throw new Error(
      data.error || data.details || "آماده‌سازی فایل دانلود ناموفق بود."
    );
  }

  const downloadUrl = new URL(data.url);
  if (downloadUrl.protocol !== "https:") {
    throw new Error("آدرس فایل دانلود باید HTTPS باشد.");
  }

  return downloadUrl.href;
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

// دانلود تصویر از طریق SDK ایتا یا مرورگر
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

  let fallbackUrl = "";
  try {
    const eitaa = window.Eitaa?.WebApp;

    if (eitaa?.platform && eitaa.platform !== "unknown") {
      if (!supportsEitaaDownload(eitaa)) {
        throw new Error("دانلود فایل به نسخه ۱.۴ یا جدیدتر ایتا نیاز دارد.");
      }

      if (!currentDownloadUrl) {
        const preparationId = downloadPreparationId;
        downloadBtn.textContent = "در حال آماده‌سازی دانلود...";

        try {
          const downloadUrl = await prepareEitaaDownloadUrl(currentImage);
          if (preparationId !== downloadPreparationId) {
            return;
          }
          currentDownloadUrl = downloadUrl;
          showDownloadButtonStatus(
            "لینک آماده شد؛ دوباره دکمه دانلود را بزنید."
          );
        } catch (error) {
          if (preparationId !== downloadPreparationId) {
            return;
          }
          const message =
            error instanceof Error ? error.message : String(error);
          showDownloadButtonStatus(
            `خطا در آماده‌سازی دانلود: ${message}`,
            message
          );
          console.error("Image download preparation failed:", error);
        }
        return;
      }

      fallbackUrl = currentDownloadUrl;
      downloadFallback.href = fallbackUrl;
      showDownloadButtonStatus("درخواست دانلود به ایتا ارسال شد.");
      downloadFallbackTimeout = setTimeout(() => {
        downloadFallback.hidden = false;
        showDownloadButtonStatus(
          "دانلود شروع نشد؟ لینک مستقیم را امتحان کنید."
        );
      }, 10000);

      eitaa.downloadFile(
        {
          url: currentDownloadUrl,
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
      return;
    }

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
      showDownloadButtonStatus("درخواست دانلود ارسال شد.");
      return;
    }

    const imageResponse = await fetch(currentImage);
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
    showDownloadButtonStatus("درخواست دانلود ارسال شد.");
  } catch (error) {
    clearTimeout(downloadFallbackTimeout);
    if (fallbackUrl) {
      downloadFallback.href = fallbackUrl;
      downloadFallback.hidden = false;
    }
    const message = error instanceof Error ? error.message : String(error);
    showDownloadButtonStatus(`خطا در دانلود: ${message}`, message);
    console.error("Image download failed:", error);
  } finally {
    downloadBtn.disabled = false;
  }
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
  downloadBtn.disabled = false;
  currentDownloadUrl = "";
  const preparationId = ++downloadPreparationId;
  clearTimeout(downloadFallbackTimeout);
  downloadFallback.hidden = true;
  downloadFallback.removeAttribute("href");
  resetDownloadButton();
  currentImage = "";
  preview.textContent = "لطفاً منتظر بمانید...";

  try {
    const response = await fetch(
      `${WORKER_URL}/api/generate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: finalPrompt })
      }
    );

    const data = await response.json();

    if (!response.ok || data.status !== "success" || !data.image) {
      throw new Error(data.details || data.message || "ساخت تصویر ناموفق بود.");
    }

    currentImage = data.image;
    preview.innerHTML = "";

    const image = document.createElement("img");
    image.src = currentImage;
    image.alt = "تصویر ساخته‌شده با زرنگار";
    image.style.width = "100%";
    image.style.borderRadius = "12px";

    preview.appendChild(image);
    downloadBtn.hidden = false;

    const eitaa = window.Eitaa?.WebApp;
    if (
      eitaa?.platform &&
      eitaa.platform !== "unknown" &&
      supportsEitaaDownload(eitaa)
    ) {
      downloadBtn.disabled = true;
      downloadBtn.textContent = "در حال آماده‌سازی دانلود...";
      prepareEitaaDownloadUrl(currentImage)
        .then(downloadUrl => {
          if (preparationId !== downloadPreparationId) {
            return;
          }
          currentDownloadUrl = downloadUrl;
          downloadBtn.disabled = false;
          resetDownloadButton();
        })
        .catch(error => {
          if (preparationId !== downloadPreparationId) {
            return;
          }
          downloadBtn.disabled = false;
          const message =
            error instanceof Error ? error.message : String(error);
          showDownloadButtonStatus(
            `خطا در آماده‌سازی دانلود: ${message}`,
            message
          );
          console.error("Image download preparation failed:", error);
        });
    }

  } catch (error) {
    preview.textContent = "خطا در ساخت تصویر: " + error.message;
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "✦ ساخت تصویر";
  }
});

console.log("Eitaa SDK:", window.Eitaa?.WebApp);
