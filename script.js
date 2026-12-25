
const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");
const downloadBtn = document.getElementById("downloadBtn");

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

// دانلود تصویر از طریق SDK ایتا
downloadBtn.addEventListener("click", async () => {
  if (!currentImage) return;

  try {
    downloadBtn.disabled = true;
    downloadBtn.textContent = "در حال آماده‌سازی دانلود...";

    const response = await fetch(
      "https://snowy-lab-0796.gyf10320.workers.dev/api/download",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ image: currentImage })
      }
    );

    const data = await response.json();

    if (!response.ok || data.status !== "success" || !data.url) {
      throw new Error(data.error || "ساخت لینک دانلود ناموفق بود");
    }

    const eitaa = window.Eitaa?.WebApp;

    if (!eitaa || typeof eitaa.downloadFile !== "function") {
      throw new Error("قابلیت دانلود ایتا در دسترس نیست");
    }

    eitaa.downloadFile({
      url: data.url,
      file_name: "zarnegar-image.jpg"
    });

  } catch (error) {
    preview.textContent = "خطا در دانلود: " + error.message;
  } finally {
    downloadBtn.disabled = false;
    downloadBtn.textContent = "↓ دانلود تصویر";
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
      "https://snowy-lab-0796.gyf10320.workers.dev/api/generate",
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

  } catch (error) {
    preview.textContent = "خطا در ساخت تصویر: " + error.message;
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "✦ ساخت تصویر";
  }
});

console.log("Eitaa SDK:", window.Eitaa?.WebApp);
preview.textContent = window.Eitaa?.WebApp
  ? "SDK ایتا شناسایی شد"
  : "SDK ایتا شناسایی نشد";