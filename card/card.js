const copyButton = document.getElementById("copy-card");
const cardLink = document.getElementById("card-url");
const copyStatus = document.getElementById("copy-status");

if (navigator.clipboard?.writeText) {
  copyButton.hidden = false;
  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(cardLink.href);
      copyButton.textContent = "Link copied";
      copyStatus.textContent = "Contact card link copied.";
    } catch {
      cardLink.focus();
      copyStatus.textContent = "Use the card link below to share this page.";
    }
  });
}
