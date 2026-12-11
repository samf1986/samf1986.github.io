"use strict";

const el = (id) => document.getElementById(id);
const capabilityControl = el("attacker-capability");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const stepsPerDecade = 100;
const maxCapability = 10 ** (Number(capabilityControl.max) / stepsPerDecade);
const rollout = el("lag");
const canvas = el("wave-chart");
const launchCanvas = el("launch-chart");
const launchExposureLimit = el("launch-exposure-limit");
const auditCanvas = el("audit-chart");
const auditRows = document.querySelectorAll("[data-audit-program]");
const stackRows = document.querySelectorAll("[data-stack]");
const launchCutoff = 4;
const lowestBenefit = 1;
const capabilityTicks = [1, 2, launchCutoff, 10, 20, 50, maxCapability];
const capabilityPosition = (level) => stepsPerDecade * Math.log10(level);
const markedCapabilities = new Map([...capabilityTicks, 5].map((level) => [Math.round(capabilityPosition(level)), level]));

function readCapability() {
  const position = Number(capabilityControl.value);
  return markedCapabilities.get(position) ?? Number((10 ** (position / stepsPerDecade)).toFixed(2));
}

function capabilityPlotScale(capability) {
  return 20 * Math.ceil(capability / 20);
}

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
  for (const tick of capabilityTicks) {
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
  const capability = readCapability();
  // OpenSSL anchor: pre-AI discovery intensity of about 12 over 23 years.
  const repairRatePerYear = 12 / 23;
  const horizonYears = 5;
  const delayYears = rollout.checked ? 43 / 365.25 : 0;
  // Hold the testing record fixed as capability changes (Revision 33, Section 6).
  const testingRecord = 4;
  const riskRatio = 1 + capability * testingRecord;
  const hazard = (initialRate, years) => initialRate / (1 + repairRatePerYear * initialRate * Math.max(0, years - delayYears));
  const total = (a) => a * delayYears + Math.log1p(repairRatePerYear * a * (horizonYears - delayYears)) / repairRatePerYear;
  const totalRatio = (total(capability) / total(1)).toFixed(2) + "×";
  el("switching-ratio").textContent = Number(riskRatio.toFixed(1)) + "× as high";
  el("switching-total").textContent = totalRatio + " as many incidents";
  el("wave-result").textContent = "New at launch " + capability + "× · Five-year total " + totalRatio;

  const plot = fitCanvas(canvas);
  if (!plot) return;
  const { ctx, width, height } = plot;

  const scale = capabilityPlotScale(capability);
  const left = scale > 20 ? 34 : 28;
  const right = width - 12;
  const top = 24;
  const bottom = height - 34;
  const x = (years) => left + (right - left) * years / horizonYears;
  const y = (value) => bottom - (bottom - top) * value / scale;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#655b6e";
  ctx.fillText("Incident rate (1× new library starts at 1)", left, 13);

  for (const share of [0, 0.25, 0.5, 0.75, 1]) {
    const rate = share * scale;
    ctx.strokeStyle = "#e3dce6";
    ctx.beginPath();
    ctx.moveTo(left, y(rate));
    ctx.lineTo(right, y(rate));
    ctx.stroke();
    ctx.fillText(String(rate), 4, y(rate) + 4);
  }
  ctx.fillText("Start", left, bottom + 19);
  ctx.textAlign = "center";
  ctx.fillText("1 year", x(1), bottom + 19);
  ctx.fillText("3 years", x(3), bottom + 19);
  ctx.textAlign = "right";
  ctx.fillText(horizonYears + " years", right, bottom + 19);
  ctx.textAlign = "left";

  // Sample more densely near launch and keep the patch-delay kink on the curve.
  const times = [...new Set([delayYears, ...Array.from({ length: 201 }, (_, step) => horizonYears * (step / 200) ** 2)])]
    .sort((first, second) => first - second);
  const wavePoints = (initialRate) => times.map((t) => [x(t), y(hazard(initialRate, t))]);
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
}

// Proposition B.1 under incident-driven learning, applied to a 25% public launch target.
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
  const capability = readCapability();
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
  const audited = bestKey === "audit" || bestKey === "mixed";
  el("audit-exposure-label").textContent = audited ? "Exposure after audit" : "Starting exposure";
  el("audit-exposure").textContent = audited ? percent(afterAudit) : "No audit";
  el("audit-exposure-detail").textContent = audited ? "of original exposure" : "100% of original exposure";
  el("audit-exposure-meter").value = afterAudit;
  el("launch-exposure").textContent = percent(atLaunch);
  el("launch-exposure-meter").value = atLaunch;
}

function drawAuditCurve() {
  const capability = readCapability();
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
    const level = auditTarget * (maxCapability / auditTarget) ** (step / steps);
    ctx.lineTo(x(level), y(billShare(level)));
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x(capability), y(current), 4.25, 0, 2 * Math.PI);
  ctx.fillStyle = "#5b468b";
  ctx.fill();
}

function launchPath(capability, steps) {
  // With uniformly distributed benefits, users adopt when their benefit exceeds 1 / stock.
  const adoptionShare = (stock) => Math.min(1, Math.max(0,
    (launchCutoff - 1 / stock) / (launchCutoff - lowestBenefit)));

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

function drawLaunch() {
  const capability = readCapability();
  const steps = 240;
  const shares = launchPath(capability, steps);
  const percent = (share) => Math.round(100 * share) + "%";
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
  const capability = readCapability();
  // Illustrative applications of Proposition 5 with identical component hazards.
  const librariesRisk = 0.8 * capability / (1 + 4 * capability);
  const freshConnectionRisk = 0.4 * capability;
  const sharedConnectionRisk = freshConnectionRisk / (1 + 2 * capability);
  const sharedBenefit = 1;
  const customBenefit = 2;
  // Keep the decision thresholds visible even when custom launch risk is very high.
  const riskScale = 3;
  const riskWidth = (risk) => (100 * risk / riskScale) + "%";

  for (const row of stackRows) {
    const shared = row.dataset.stack === "shared";
    const connectionRisk = shared ? sharedConnectionRisk : freshConnectionRisk;
    const benefit = shared ? sharedBenefit : customBenefit;
    const risk = librariesRisk + connectionRisk;
    const exceedsScale = risk > riskScale;
    const track = row.querySelector(".stack-track");
    row.querySelector(".libraries-risk").style.width = riskWidth(librariesRisk);
    row.querySelector(".connection-risk").style.width = riskWidth(Math.min(connectionRisk, riskScale - librariesRisk));
    track.style.setProperty("--benefit-position", riskWidth(benefit));
    track.classList.toggle("extends-beyond-scale", exceedsScale);
    row.querySelector("output").textContent =
      "Risk " + risk.toFixed(2) + " · Benefit " + benefit.toFixed(2) + (exceedsScale ? " · Risk extends past scale" : "");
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
  const capability = readCapability();
  el("capability-value").textContent = capability + "×";
  capabilityControl.setAttribute("aria-valuetext", capability + " times baseline");
  drawWave();
  if (launchExposureLimit) {
    launchExposureLimit.textContent = Number((100 / capability).toFixed(1)) + "%";
  }
  drawLaunch();
  drawAuditCost();
  drawAuditCurve();
  drawStackTradeoffs();
}

capabilityControl.addEventListener("input", updateCapabilityCharts);
const capabilityBar = capabilityControl.closest(".capability-bar");
let capabilityInteracted = false;
const capabilityObserver = "IntersectionObserver" in window ? new IntersectionObserver(([entry], observer) => {
  if (capabilityInteracted || entry.intersectionRatio < 0.5) return;
  capabilityBar.classList.add("is-highlighted");
  observer.disconnect();
}, { threshold: 0.5 }) : null;

function clearCapabilityHighlight() {
  capabilityInteracted = true;
  capabilityBar.classList.remove("is-highlighted");
  capabilityObserver?.disconnect();
}

capabilityControl.addEventListener("pointerdown", clearCapabilityHighlight, { once: true });
capabilityControl.addEventListener("input", clearCapabilityHighlight, { once: true });
if (capabilityObserver) {
  capabilityObserver.observe(capabilityBar);
} else {
  capabilityBar.classList.add("is-highlighted");
}

capabilityControl.parentElement.style.setProperty(
  "--launch-cutoff-position", capabilityPosition(launchCutoff) / Number(capabilityControl.max) * 100 + "%",
);
rollout.addEventListener("change", drawWave);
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
