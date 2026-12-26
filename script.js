
const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");
const downloadBtn = document.getElementById("downloadBtn");
const downloadStatus = document.createElement("p");
const WORKER_URL = "https://snowy-lab-0796.gyf10320.workers.dev";

downloadStatus.setAttribute("role", "status");
downloadStatus.setAttribute("aria-live", "polite");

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

// دانلود تصویر از طریق SDK ایتا یا مرورگر
downloadBtn.addEventListener("click", async () => {
  if (!currentImage) {
    downloadStatus.textContent = "تصویری برای دانلود وجود ندارد.";
    return;
  }

  downloadBtn.disabled = true;
  downloadStatus.textContent = "در حال آماده‌سازی دانلود...";

  try {
    const eitaa = window.Eitaa?.WebApp;

    if (eitaa?.platform && eitaa.platform !== "unknown") {
      const [major, minor = 0] = String(eitaa.version || "")
        .split(".")
        .map(Number);

      if (
        typeof eitaa.downloadFile !== "function" ||
        !Number.isFinite(major) ||
        !Number.isFinite(minor) ||
        major < 1 ||
        (major === 1 && minor < 4)
      ) {
        throw new Error("دانلود فایل به نسخه ۱.۴ یا جدیدتر ایتا نیاز دارد.");
      }

      const response = await fetch(`${WORKER_URL}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: currentImage })
      });
      const data = await response.json();

      if (!response.ok || data.status !== "success" || !data.url) {
        throw new Error(
          data.error || data.details || "آماده‌سازی فایل دانلود ناموفق بود."
        );
      }

      if (new URL(data.url).protocol !== "https:") {
        throw new Error("آدرس فایل دانلود باید HTTPS باشد.");
      }

      eitaa.downloadFile(
        {
          url: data.url,
          file_name: "zarnegar-image.jpg"
        },
        isDownloading => {
          downloadStatus.textContent = isDownloading
            ? "دانلود در ایتا شروع شد."
            : "درخواست دانلود لغو شد.";
        }
      );
      downloadStatus.textContent = "درخواست دانلود به ایتا ارسال شد.";
      return;
    }

    const imageResponse = await fetch(currentImage);
    const imageBlob = await imageResponse.blob();
    const objectUrl = URL.createObjectURL(imageBlob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "zarnegar-image.jpg";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    downloadStatus.textContent = "دانلود تصویر آغاز شد.";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    downloadStatus.textContent = `خطا در دانلود: ${message}`;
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
    preview.appendChild(downloadStatus);
    downloadStatus.textContent = "";
    downloadBtn.hidden = false;

  } catch (error) {
    preview.textContent = "خطا در ساخت تصویر: " + error.message;
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "✦ ساخت تصویر";
  }
});

console.log("Eitaa SDK:", window.Eitaa?.WebApp);
