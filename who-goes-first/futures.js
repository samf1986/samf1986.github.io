"use strict";

(() => {
  const explorer = document.getElementById("futures-explorer");
  const repair = explorer.querySelector('[name="repair"]');
  const tools = explorer.querySelector('[name="tools"]');
  const safer = explorer.querySelector('[name="safer"]');
  const growth = explorer.querySelector('[name="growth"]');
  const outcome = explorer.querySelector(".future-outcome");
  const title = document.getElementById("future-outcome-title");
  const reason = document.getElementById("future-outcome-reason");
  const link = document.getElementById("future-outcome-link");

  function updateOutcome() {
    if (!repair.checked) {
      outcome.dataset.outcome = "apocalypse";
      title.textContent = "Apocalypse: risk grows with capability";
      reason.textContent = growth.checked
        ? "A fixed repair bottleneck exposes users to repeated waves as attacker capability keeps growing."
        : "A fixed repair bottleneck can make lifetime losses grow in proportion to attacker capability.";
      link.href = "#wave";
      link.textContent = "See the patch-delay example";
    } else if (safer.checked) {
      outcome.dataset.outcome = "near-free";
      title.textContent = "Near-free software: trust gets cheap";
      const release = "Safer releases can clear the launch cutoff with less paid testing.";
      const upkeep = growth.checked ? " Continued growth can sustain an incident plateau on software in use." : "";
      const gap = !tools.checked ? " A widening tool gap still raises the bill for releases that need testing." : "";
      reason.textContent = release + upkeep + gap;
      link.href = "#launch";
      link.textContent = "See the launch cutoff";
    } else {
      outcome.dataset.outcome = "middle";
      title.textContent = "The middle ground";
      const wave = growth.checked ? "Mature risk can settle at a plateau." : "The wave passes.";
      const trust = tools.checked
        ? " The launch bill levels off, and the novelty tax still leaves some niche projects unfunded."
        : " A widening tool gap raises testing costs, putting more niche projects out of reach.";
      reason.textContent = wave + trust;
      link.href = "#welfare";
      link.textContent = "See what value is lost";
    }
  }

  explorer.addEventListener("change", updateOutcome);
  updateOutcome();
})();
