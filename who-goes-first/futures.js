"use strict";

(() => {
  const explorer = document.getElementById("futures-explorer");
  const repair = explorer.querySelector('[name="repair"]');
  const tools = explorer.querySelector('[name="tools"]');
  const safer = explorer.querySelector('[name="safer"]');
  const growth = explorer.querySelector('[name="growth"]');
  const outcome = explorer.querySelector(".future-outcome");
  const title = document.getElementById("future-outcome-title");
  const installedCondition = document.getElementById("future-installed-condition");
  const installedResult = document.getElementById("future-installed-result");
  const releaseCondition = document.getElementById("future-release-condition");
  const releaseResult = document.getElementById("future-release-result");

  function updateOutcome() {
    if (!repair.checked) {
      outcome.dataset.outcome = "apocalypse";
      title.textContent = "Apocalypse: risk grows with capability";
    } else if (safer.checked) {
      outcome.dataset.outcome = "near-free";
      title.textContent = "Near-free software: hardening gets cheap";
    } else {
      outcome.dataset.outcome = "middle";
      title.textContent = "The middle ground";
    }

    if (repair.checked) {
      installedCondition.textContent = "Fixes reach users promptly";
      installedResult.textContent = growth.checked ? "Incidents can settle at a plateau" : "The incident wave fades";
    } else {
      installedCondition.textContent = "Flaws pile up faster than fixes";
      installedResult.textContent = growth.checked ? "Users face repeated waves" : "More incidents before patches arrive";
    }

    if (safer.checked) {
      releaseCondition.textContent = "The library starts with lower risk";
      releaseResult.textContent = tools.checked ? "Less need for an audit or pilot" : "Less work before launch. Audits can cost more.";
    } else if (!tools.checked) {
      releaseCondition.textContent = "Defenders’ tools fall behind";
      releaseResult.textContent = "A higher bill can stall the launch";
    } else if (!repair.checked) {
      releaseCondition.textContent = "An audit finds flaws before launch";
      releaseResult.textContent = "Unfixed flaws can delay launch";
    } else {
      releaseCondition.textContent = "The library needs an audit or a pilot";
      releaseResult.textContent = "It stalls if no one can pay";
    }
  }

  explorer.addEventListener("change", updateOutcome);
  updateOutcome();
})();
