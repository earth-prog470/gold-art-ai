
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

// دانلود تصویر

downloadBtn.addEventListener("click", () => {
  if (!currentImage) {
    alert("تصویری برای دانلود وجود ندارد.");
    return;
  }

  const downloadUrl =
    "https://snowy-lab-0796.gyf10320.workers.dev/api/download?image=" +
    encodeURIComponent(currentImage);

  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = "zarnegar-image.jpg";

  document.body.appendChild(link);
  link.click();
  link.remove();
});


// ساخت تصویر
generateBtn.addEventListener("click", async () => {
   downloadBtn.onclick = function () {
  alert("تست کلیک دانلود");
};
  const prompt = promptInput.value.trim();

  if (!prompt) {
    alert("لطفاً توضیح تصویر را وارد کن.");
    return;
  }

  const finalPrompt = `${prompt}, ${styles[styleSelect.value]}, ${sizes[sizeSelect.value]}`;

  generateBtn.disabled = true;
  generateBtn.textContent = "در حال ساخت تصویر...";
  downloadBtn.hidden = true;
  currentImage = "";

  preview.innerHTML = "<span>لطفاً منتظر بمانید...</span>";

  try {
    const response = await fetch(
      "https://snowy-lab-0796.gyf10320.workers.dev/api/generate",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          prompt: finalPrompt
        })
      }
    );

    const data = await response.json();

    if (!response.ok || data.status !== "success" || !data.image) {
      throw new Error(
        data.details || data.message || "ساخت تصویر ناموفق بود."
      );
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
    currentImage = "";
    preview.textContent = "خطا در ساخت تصویر: " + error.message;

  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "✦ ساخت تصویر";
  }
});
