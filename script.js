
const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");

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

generateBtn.addEventListener("click", async () => {
  const prompt = promptInput.value.trim();

  if (!prompt) {
    alert("لطفاً توضیح تصویر را وارد کن.");
    return;
  }

  const finalPrompt = `${prompt}, ${styles[styleSelect.value]}, ${sizes[sizeSelect.value]}`;

  generateBtn.disabled = true;
  generateBtn.textContent = "در حال ساخت تصویر...";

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

    if (!response.ok || data.status !== "success") {
      throw new Error(data.message || "ساخت تصویر ناموفق بود.");
    }

    preview.innerHTML = "";

    const image = document.createElement("img");
    image.src = data.image;
    image.alt = "تصویر ساخته‌شده با زرنگار";
    image.style.width = "100%";
    image.style.borderRadius = "12px";

    preview.appendChild(image);

  } catch (error) {
    preview.textContent = "خطا در ساخت تصویر: " + error.message;
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = "✦ ساخت تصویر";
  }
});
