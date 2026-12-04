"use strict";

const el = (id) => document.getElementById(id);
const waveSpeed = el("wave-speed");
const rollout = el("lag");
const canvas = el("wave-chart");
const launchSpeed = el("launch-speed");
const benefit = el("benefit");

function drawWave() {
  const capability = Number(waveSpeed.value);
  const delay = rollout.checked ? 0.2 : 0;
  const hazard = (a, t) => a / (1 + 5 * a * Math.max(0, t - delay));
  const total = (a) => a * delay + Math.log1p(5 * a * (1 - delay)) / 5;
  el("wave-value").textContent = capability + "×";
  el("wave-result").textContent =
    "At " + capability + "× capability, the initial incident rate is " + capability +
    "× as high and cumulative incidents over the period are " +
    (total(capability) / total(1)).toFixed(2) + "× as high.";

  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(pixelRatio, pixelRatio);

  const left = 28;
  const right = width - 12;
  const top = 24;
  const bottom = height - 34;
  const x = (t) => left + (right - left) * t;
  const axisMax = Math.max(2, Math.ceil(capability / 2) * 2);
  const y = (value) => bottom - (bottom - top) * value / axisMax;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#655b6e";
  ctx.fillText("Incident rate", left, 13);

  for (const rate of [0, axisMax / 2, axisMax]) {
    ctx.strokeStyle = "#e3dce6";
    ctx.beginPath();
    ctx.moveTo(left, y(rate));
    ctx.lineTo(right, y(rate));
    ctx.stroke();
    ctx.fillText(String(rate), 4, y(rate) + 4);
  }
  ctx.fillText("Launch", left, bottom + 19);
  ctx.textAlign = "right";
  ctx.fillText("Later", right, bottom + 19);
  ctx.textAlign = "left";

  for (const [a, color, dash] of [[1, "#5b468b", [5, 4]], [capability, "#a63d2b", []]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x(0), y(hazard(a, 0)));
    for (let step = 1; step <= 150; step++) {
      const t = step / 150;
      ctx.lineTo(x(t), y(hazard(a, t)));
    }
    ctx.stroke();
  }
}

function drawLaunch() {
  const risk = Number(launchSpeed.value);
  const value = Number(benefit.value);
  el("launch-value").textContent = risk + "×";
  el("benefit-value").textContent = value;
  el("hazard-bar").style.width = risk * 10 + "%";
  el("benefit-bar").style.width = value * 10 + "%";
  let result = "The keenest users have an incentive to try it.";
  if (risk > value) result = "Unsponsored launch stalls.";
  if (risk === value) result = "The keenest user is at the launch cutoff.";
  el("launch-result").textContent = "Launch risk " + risk + ", benefit " + value + ". " + result;
}

waveSpeed.addEventListener("input", drawWave);
rollout.addEventListener("change", drawWave);
launchSpeed.addEventListener("input", drawLaunch);
benefit.addEventListener("input", drawLaunch);
new ResizeObserver(drawWave).observe(canvas);
drawWave();
drawLaunch();

if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("enter");
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((item) => observer.observe(item));
}
