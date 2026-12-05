"use strict";

const el = (id) => document.getElementById(id);
const capabilityControl = el("attacker-capability");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const maxCapability = Number(capabilityControl.max);
const rollout = el("lag");
const canvas = el("wave-chart");
const launchCanvas = el("launch-chart");
const auditCanvas = el("audit-chart");
const auditRows = document.querySelectorAll("[data-audit-program]");
const stackRows = document.querySelectorAll("[data-stack]");
const launchCutoff = 4;
const lowestBenefit = 1;

function fitCanvas(element) {
  const width = element.clientWidth;
  const height = element.clientHeight;
  if (!width || !height) return null;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
  element.width = Math.round(width * pixelRatio);
  element.height = Math.round(height * pixelRatio);
  const ctx = element.getContext("2d");
  if (!ctx) return null;
  ctx.scale(pixelRatio, pixelRatio);
  return { ctx, width, height };
}

function drawCapabilityAxis(ctx, left, right, top, bottom) {
  const x = (value) => left + (right - left) * Math.log(value) / Math.log(maxCapability);
  const cutoffX = x(launchCutoff);
  ctx.save();
  ctx.textAlign = "center";
  for (const tick of [1, 2, launchCutoff, 10, maxCapability]) {
    ctx.fillStyle = tick === launchCutoff ? "#a63d2b" : "#655b6e";
    ctx.fillText(tick + "×", x(tick), bottom + 15);
  }
  ctx.fillStyle = "#655b6e";
  ctx.fillText("Attacker capability", (left + right) / 2, bottom + 31);
  ctx.strokeStyle = "#a63d2b";
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cutoffX, top);
  ctx.lineTo(cutoffX, bottom);
  ctx.stroke();
  ctx.restore();
  return x;
}

function drawWave() {
  const capability = Number(capabilityControl.value);
  const repairRate = 5;
  // OpenSSL anchor: pre-AI discovery intensity of about 12 over 23 years.
  const horizonYears = repairRate * 23 / 12;
  const delay = rollout.checked ? 43 / (365.25 * horizonYears) : 0;
  // Hold the testing record fixed as capability changes (Revision 33, Section 6).
  const testingRecord = 4;
  const riskRatio = 1 + capability * testingRecord;
  const matureRate = capability / riskRatio;
  const hazard = (initialRate, t) => initialRate / (1 + repairRate * initialRate * Math.max(0, t - delay));
  const total = (a) => a * delay + Math.log1p(repairRate * a * (1 - delay)) / repairRate;
  const totalRatio = (total(capability) / total(1)).toFixed(2) + "×";
  el("switching-ratio").textContent = Number(riskRatio.toFixed(1)) + "× as high";
  el("switching-total").textContent = totalRatio + " as many incidents";
  el("wave-result").textContent = "New at launch " + capability +
    "× · Tested scheduler today " + matureRate.toFixed(2) + "× · Ten-year total " + totalRatio;

  const plot = fitCanvas(canvas);
  if (!plot) return;
  const { ctx, width, height } = plot;

  const left = 28;
  const right = width - 12;
  const top = 24;
  const bottom = height - 34;
  const x = (t) => left + (right - left) * t;
  const y = (value) => bottom - (bottom - top) * value / maxCapability;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#655b6e";
  ctx.fillText("Incident rate (1× new library starts at 1)", left, 13);

  for (const rate of [0, 5, 10, 15, 20]) {
    ctx.strokeStyle = "#e3dce6";
    ctx.beginPath();
    ctx.moveTo(left, y(rate));
    ctx.lineTo(right, y(rate));
    ctx.stroke();
    ctx.fillText(String(rate), 4, y(rate) + 4);
  }
  ctx.fillText("Start", left, bottom + 19);
  ctx.textAlign = "center";
  ctx.fillText("5 years", x(5 / horizonYears), bottom + 19);
  ctx.textAlign = "right";
  ctx.fillText("≈10 years", right, bottom + 19);
  ctx.textAlign = "left";

  const wavePoints = (initialRate) => Array.from({ length: 151 }, (_, step) => {
    const t = step / 150;
    return [x(t), y(hazard(initialRate, t))];
  });
  const baselinePoints = wavePoints(1);
  const selectedPoints = wavePoints(capability);
  const trace = (points) => {
    for (const point of points) ctx.lineTo(...point);
  };

  ctx.beginPath();
  ctx.moveTo(left, bottom);
  trace(baselinePoints);
  ctx.lineTo(right, bottom);
  ctx.closePath();
  ctx.fillStyle = "rgb(91 70 139 / 16%)";
  ctx.fill();

  if (capability > 1) {
    ctx.beginPath();
    ctx.moveTo(...selectedPoints[0]);
    trace(selectedPoints);
    trace(baselinePoints.slice().reverse());
    ctx.closePath();
    ctx.fillStyle = "rgb(224 112 80 / 32%)";
    ctx.fill();
  }

  for (const [points, color, dash] of [[baselinePoints, "#5b468b", [5, 4]], [selectedPoints, "#a63d2b", []]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    trace(points);
    ctx.stroke();
  }

  const matureY = y(matureRate);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(left, matureY);
  ctx.lineTo(right, matureY);
  ctx.strokeStyle = "#226052";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const matureLabel = "Tested scheduler today · " + matureRate.toFixed(2);
  ctx.strokeStyle = "#fffdfa";
  ctx.lineWidth = 3;
  ctx.fillStyle = "#226052";
  ctx.strokeText(matureLabel, left + 8, matureY - 9);
  ctx.fillText(matureLabel, left + 8, matureY - 9);
}

// Proposition 8 under incident-driven learning, applied to a 25% public launch target.
const auditTarget = launchCutoff - 0.25 * (launchCutoff - lowestBenefit);
const auditPrice = 0.1 * auditTarget;
const auditFee = 0.01;
const pilotFee = 0.002;
const pilotSize = 0.25;
const pilotDeadline = 0.25;
const auditCeiling = auditFee + auditPrice / auditTarget;

function auditBill(initialStock, finalStock) {
  return auditFee + auditPrice * (finalStock - initialStock);
}

function auditPrograms(initialStock, deadline) {
  const targetStock = 1 / auditTarget;
  if (initialStock >= targetStock) return {};

  const pilotBill = (stock) => pilotFee + Math.log(targetStock / stock) -
    auditTarget * (targetStock - stock);
  const programs = {
    audit: { stock: targetStock, audit: auditBill(initialStock, targetStock), pilot: 0 },
  };
  const earliestPilotStock = targetStock - deadline * pilotSize;
  if (initialStock >= earliestPilotStock) {
    programs.pilot = { stock: initialStock, audit: 0, pilot: pilotBill(initialStock) };
  }
  // Compare the interior mixed optimum with the pure options, which save a fixed fee.
  const mixedStock = Math.max(initialStock, earliestPilotStock, 1 / (auditTarget + auditPrice));
  if (mixedStock > initialStock && mixedStock < targetStock) {
    programs.mixed = { stock: mixedStock, audit: auditBill(initialStock, mixedStock), pilot: pilotBill(mixedStock) };
  }
  return programs;
}

function drawAuditCost() {
  const capability = Number(capabilityControl.value);
  const initialStock = 1 / capability;
  const programs = auditPrograms(initialStock, pilotDeadline);
  const choices = Object.entries(programs);
  const total = (program) => program.audit + program.pilot;
  choices.sort(([, first], [, second]) => total(first) - total(second));
  const [bestKey, best] = choices[0] ?? [];
  const scale = Math.max(auditCeiling, ...choices.map(([, program]) => total(program)));
  const percent = (share) => Number((100 * share).toFixed(1)) + "%";

  el("audit-options").style.setProperty("--audit-ceiling-position", percent(auditCeiling / scale));
  for (const row of auditRows) {
    const key = row.dataset.auditProgram;
    const program = programs[key];
    const [auditBar, pilotBar] = row.querySelectorAll(".audit-bar span");
    row.classList.toggle("is-best", key === bestKey);
    auditBar.style.width = percent((program?.audit ?? 0) / scale);
    pilotBar.style.width = percent((program?.pilot ?? 0) / scale);
    const unavailable = { pilot: "Too slow", mixed: "No saving" };
    row.querySelector("output").textContent = program ? percent(total(program) / auditCeiling)
      : best ? unavailable[key] : "Unneeded";
  }

  const result = {
    audit: "Audit only is cheapest. The audit reaches the launch target immediately.",
    pilot: "Pilot only is cheapest. Repairs during the pilot bring risk down to the launch target.",
    mixed: "Audit + pilot is cheapest. The audit gets the library far enough for the pilot to finish before launch.",
  };
  el("audit-result").textContent = result[bestKey] ?? "At least a quarter of users would already adopt at release.";
  const afterAudit = best ? initialStock / best.stock : 1;
  const atLaunch = Math.min(1, auditTarget / capability);
  el("audit-exposure").textContent = percent(afterAudit);
  el("audit-exposure-meter").value = afterAudit;
  el("launch-exposure").textContent = percent(atLaunch);
  el("launch-exposure-meter").value = atLaunch;
}

function drawAuditCurve() {
  const capability = Number(capabilityControl.value);
  const billShare = (level) => level > auditTarget ? auditBill(1 / level, 1 / auditTarget) / auditCeiling : 0;
  const current = billShare(capability);
  el("audit-curve-result").textContent = current === 0
    ? "At " + capability + "×, the supplier can meet the launch target without an audit."
    : "At " + capability + "×, the audit bill is " + (100 * current).toFixed(1) + "% of its ceiling.";

  const plot = fitCanvas(auditCanvas);
  if (!plot) return;
  const { ctx, width, height } = plot;
  const left = 40;
  const right = width - 14;
  const top = 24;
  const bottom = height - 36;
  const y = (share) => bottom - (bottom - top) * share;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#655b6e";
  ctx.fillText("Audit bill as a share of its ceiling", left, 13);
  ctx.textAlign = "right";
  for (const share of [0, 0.5, 1]) {
    ctx.setLineDash(share === 1 ? [1, 4] : []);
    ctx.lineCap = share === 1 ? "round" : "butt";
    ctx.lineWidth = share === 1 ? 1.5 : 1;
    ctx.strokeStyle = share === 1 ? "#5b468b" : "#e3dce6";
    ctx.beginPath();
    ctx.moveTo(left, y(share));
    ctx.lineTo(right, y(share));
    ctx.stroke();
    ctx.fillText((100 * share) + "%", left - 5, y(share) + 4);
  }
  const x = drawCapabilityAxis(ctx, left, right, top, bottom);
  if (capability !== launchCutoff) {
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "#a198ab";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x(capability), top);
    ctx.lineTo(x(capability), bottom);
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.strokeStyle = "#5b468b";
  ctx.lineWidth = 2.25;
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(x(auditTarget), bottom);
  ctx.moveTo(x(auditTarget), y(auditFee / auditCeiling));
  const steps = 120;
  for (let step = 1; step <= steps; step++) {
    const level = auditTarget + (maxCapability - auditTarget) * step / steps;
    ctx.lineTo(x(level), y(billShare(level)));
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x(capability), y(current), 4.25, 0, 2 * Math.PI);
  ctx.fillStyle = "#5b468b";
  ctx.fill();
}

function launchPath(capability, steps, users = 0) {
  // With uniformly distributed benefits, users adopt when their benefit exceeds 1 / stock.
  const adoptionShare = (stock) => {
    const share = Math.min(1, Math.max(0, (launchCutoff - 1 / stock) / (launchCutoff - lowestBenefit)));
    // The crowd samples benefits at the midpoints of equal-width bins.
    return users ? Math.ceil(share * users - 0.5) / users : share;
  };

  // Incident-driven learning adds to the security stock in proportion to adoption.
  const dt = 1 / steps;
  let stock = 1 / capability;
  const shares = [adoptionShare(stock)];
  for (let step = 0; step < steps; step++) {
    const midpointStock = stock + adoptionShare(stock) * dt / 2;
    stock += adoptionShare(midpointStock) * dt;
    shares.push(adoptionShare(stock));
  }
  return shares;
}

function setupAdoptionCrowd() {
  const grid = el("crowd-grid");
  const button = el("crowd-play");
  const timeline = el("crowd-progress");
  const result = el("crowd-result");
  const status = el("crowd-status");
  const count = 100;
  const duration = 3600;
  const steps = 240;
  const dots = Array.from({ length: count }, () => document.createElement("span"));
  grid.append(...dots);
  let selectedCapability;
  let path;
  let activeCount = 0;
  let progress = 0;
  let startedAt = 0;
  let frame = 0;
  let playing = false;

  function drawCrowd(time) {
    if (timeline.value !== time) timeline.value = time;
    const adopters = Math.round(count * path[Math.round(time * steps)]);
    const firstChanged = Math.min(adopters, activeCount);
    const lastChanged = Math.max(adopters, activeCount);
    for (let index = firstChanged; index < lastChanged; index++) {
      dots[index].classList.toggle("adopted", index < adopters);
    }
    activeCount = adopters;
    let text = "Everyone waits.";
    if (adopters > 0) {
      const when = time === 0 ? " adopt at release." : time === 1 ? " have adopted by the end." : " have adopted so far.";
      text = adopters + " of 100 users" + when;
    }
    if (result.textContent !== text) result.textContent = text;
  }

  function setButton(label) {
    button.children[0].textContent = playing ? "Ⅱ" : "▶";
    button.children[1].textContent = label;
    button.setAttribute("aria-label", label === "Play adoption" ? "Play adoption timeline" : label);
  }

  function stop(label) {
    playing = false;
    cancelAnimationFrame(frame);
    setButton(label);
  }

  function resetCrowd() {
    const capability = Number(capabilityControl.value);
    if (capability === selectedCapability) return;
    selectedCapability = capability;
    stop("Play adoption");
    progress = 0;
    path = launchPath(capability, steps, count);
    status.textContent = "";
    drawCrowd(progress);
  }

  function advance(now) {
    progress = Math.min(1, (now - startedAt) / duration);
    const time = reducedMotion.matches ? Math.floor(progress * 4) / 4 : progress;
    drawCrowd(time);
    if (progress >= 1) {
      stop("Replay adoption");
      status.textContent = "Adoption playback complete. " + result.textContent;
    } else {
      frame = requestAnimationFrame(advance);
    }
  }

  button.addEventListener("click", () => {
    if (playing) {
      stop("Resume adoption");
      status.textContent = "Adoption playback paused. " + result.textContent;
      return;
    }
    if (progress >= 1) {
      progress = 0;
      drawCrowd(progress);
    }
    playing = true;
    setButton("Pause adoption");
    status.textContent = "Playing the adoption timeline.";
    startedAt = performance.now() - progress * duration;
    frame = requestAnimationFrame(advance);
  });
  capabilityControl.addEventListener("input", resetCrowd);
  resetCrowd();
}

function drawLaunch() {
  const capability = Number(capabilityControl.value);
  const steps = 240;
  const shares = launchPath(capability, steps);
  const percent = (share) => Math.round(100 * share) + "%";
  el("launch-exposure-limit").textContent = Number((100 / capability).toFixed(1)) + "%";
  let result = percent(shares[0]) + " adopt at release. As their use leads to fixes, adoption reaches " +
    percent(shares[steps]) + " by the end of the period.";
  if (shares[0] === 1) result = "All potential users adopt at release.";
  if (shares[0] === 0) result = "Launch stalls. Nobody goes first, so no repairs from use make it safer to adopt.";
  el("launch-result").textContent = result;

  const plot = fitCanvas(launchCanvas);
  if (!plot) return;
  const { ctx, width, height } = plot;
  const left = 41;
  const right = width - 12;
  const top = 24;
  const bottom = height - 34;
  const x = (step) => left + (right - left) * step / steps;
  const y = (share) => bottom - (bottom - top) * share;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#655b6e";
  ctx.fillText("Share using the library", left, 13);
  for (const share of [0, 0.5, 1]) {
    ctx.strokeStyle = "#e3dce6";
    ctx.beginPath();
    ctx.moveTo(left, y(share));
    ctx.lineTo(right, y(share));
    ctx.stroke();
    ctx.fillText(percent(share), 4, y(share) + 4);
  }
  ctx.fillText("Release", left, bottom + 19);
  ctx.textAlign = "right";
  ctx.fillText("Later", right, bottom + 19);

  for (const [path, color, dash] of [
    [launchPath(1, steps), "#8f809e", []],
    [launchPath(2, steps), "#857594", [5, 4]],
    [launchPath(3, steps), "#716281", [1, 3]],
    [shares, "#a63d2b", []],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = path === shares ? 2.5 : 1.5;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x(0), y(path[0]));
    for (let step = 1; step <= steps; step++) ctx.lineTo(x(step), y(path[step]));
    ctx.stroke();
  }
}

function drawStackTradeoffs() {
  const capability = Number(capabilityControl.value);
  // Illustrative applications of Proposition 5 with identical component hazards.
  const librariesRisk = 0.8 * capability / (1 + 4 * capability);
  const freshConnectionRisk = 0.4 * capability;
  const sharedConnectionRisk = freshConnectionRisk / (1 + 2 * capability);
  const sharedBenefit = 1;
  const customBenefit = 2;
  const riskScale = 0.4 * maxCapability + 0.2;
  const riskWidth = (risk) => (100 * risk / riskScale) + "%";

  for (const row of stackRows) {
    const shared = row.dataset.stack === "shared";
    const connectionRisk = shared ? sharedConnectionRisk : freshConnectionRisk;
    const benefit = shared ? sharedBenefit : customBenefit;
    row.querySelector(".libraries-risk").style.width = riskWidth(librariesRisk);
    row.querySelector(".connection-risk").style.width = riskWidth(connectionRisk);
    row.querySelector(".stack-track").style.setProperty("--benefit-position", riskWidth(benefit));
    row.querySelector("output").textContent =
      "Risk " + (librariesRisk + connectionRisk).toFixed(2) + " · Benefit " + benefit.toFixed(2);
  }

  const customPaysMore = customBenefit - freshConnectionRisk > sharedBenefit - sharedConnectionRisk;
  let result = customPaysMore
    ? "The custom connection’s better fit is worth the added launch risk."
    : "The shared connection offers the better payoff at this capability.";
  if (librariesRisk + freshConnectionRisk > customBenefit) {
    result += " The custom connection’s launch risk now exceeds its benefit.";
  }
  el("stack-result").textContent = result;

  // Corollary 3, with the original stack at its launch-risk target at 1×.
  const exposurePremium = 1 / (2 * capability);
  const repairPremium = 1 - 1 / capability;
  el("stack-exposure-bar").style.width = (100 * exposurePremium) + "%";
  el("stack-repair-bar").style.width = (100 * repairPremium) + "%";
  el("stack-exposure-cost").textContent = (100 * exposurePremium).toFixed(1) + "% of the ceiling";
  el("stack-repair-cost").textContent = (100 * repairPremium).toFixed(1) + "% of the ceiling";
}

function updateCapabilityCharts() {
  const capability = capabilityControl.value;
  el("capability-value").textContent = capability + "×";
  capabilityControl.setAttribute("aria-valuetext", capability + " times baseline");
  drawWave();
  drawLaunch();
  drawAuditCost();
  drawAuditCurve();
  drawStackTradeoffs();
}

capabilityControl.addEventListener("input", updateCapabilityCharts);
rollout.addEventListener("change", drawWave);
setupAdoptionCrowd();
new ResizeObserver(drawWave).observe(canvas);
new ResizeObserver(drawLaunch).observe(launchCanvas);
new ResizeObserver(drawAuditCurve).observe(auditCanvas);
updateCapabilityCharts();

if ("IntersectionObserver" in window && !reducedMotion.matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("enter");
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((item) => observer.observe(item));
}
