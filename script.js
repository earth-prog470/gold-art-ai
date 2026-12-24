
const generateBtn = document.getElementById("generateBtn");
const promptInput = document.getElementById("prompt");
const styleSelect = document.getElementById("style");
const sizeSelect = document.getElementById("size");
const preview = document.getElementById("preview");

generateBtn.addEventListener("click", function () {
    const prompt = promptInput.value.trim();

    if (!prompt) {
        alert("لطفاً اول توضیح تصویر رو بنویس!");
        promptInput.focus();
        return;
    }

    const styles = {
        realistic: "واقع‌گرایانه",
        "3d": "سه‌بعدی",
        cartoon: "کارتونی",
        fantasy: "فانتزی",
        anime: "انیمه",
        advertising: "تبلیغاتی"
    };

    const sizes = {
        square: "مربعی ۱:۱",
        portrait: "عمودی ۴:۵",
        landscape: "افقی ۱۶:۹",
        story: "استوری ۹:۱۶"
    };

    preview.innerHTML = `
        <div>
            <h3 style="color:#e2bd70;margin-bottom:15px">
                ✦ درخواست تصویر شما آماده است
            </h3>
            <p>توضیح: ${escapeHTML(prompt)}</p>
            <p style="margin-top:10px">
                سبک: ${styles[styleSelect.value]}
            </p>
            <p style="margin-top:10px">
                اندازه: ${sizes[sizeSelect.value]}
            </p>
            <p style="margin-top:20px;color:#999">
                موتور تولید تصویر هوش مصنوعی هنوز متصل نشده است.
            </p>
        </div>
    `;
});

function escapeHTML(text) {
    return text.replace(/[&<>"']/g, function (char) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        }[char];
    });
}
