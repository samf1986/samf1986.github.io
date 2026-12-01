const filterBar = document.querySelector(".filter-bar");
const filters = Array.from(filterBar.querySelectorAll("button"));
const papers = Array.from(document.querySelectorAll(".paper"));
const status = document.getElementById("filter-status");
const topics = new Set(filters.map((button) => button.dataset.filter));

function applyFilter(topic) {
  const current = topics.has(topic) ? topic : "all";
  let visible = 0;

  for (const paper of papers) {
    paper.hidden = current !== "all" && !paper.dataset.topics.split(" ").includes(current);
    if (!paper.hidden) visible += 1;
  }

  for (const button of filters) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === current));
  }

  status.textContent = `${visible} ${visible === 1 ? "publication" : "publications"} shown.`;
}

function filterFromUrl() {
  applyFilter(new URL(window.location.href).searchParams.get("topic"));
}

function updateFilter(topic) {
  const url = new URL(window.location.href);

  if (topic === "all") {
    url.searchParams.delete("topic");
  } else {
    url.searchParams.set("topic", topic);
  }

  url.hash = "research";
  if (url.href !== window.location.href) {
    window.history.pushState(null, "", url);
  }
  applyFilter(topic);
}

filterBar.hidden = false;
filterFromUrl();

for (const button of filters) {
  button.addEventListener("click", () => updateFilter(button.dataset.filter));
}

window.addEventListener("popstate", filterFromUrl);
