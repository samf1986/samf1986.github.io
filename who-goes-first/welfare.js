"use strict";

(() => {
  const byId = (id) => document.getElementById(id);
  const nicheShareControl = byId("welfare-niche-share");
  const plotCanvas = byId("welfare-chart");
  const shelfGrid = byId("shelf-grid");
  const minimumAudience = 0.06;
  const nicheThreshold = 5 * minimumAudience;
  const maximumAudience = 100 * minimumAudience;
  // Table B2 with incident-driven learning: v = C = 1 and no pilot setup fee.
  const auditPrice = 0.07;
  const auditFee = 0.02;
  const sponsorValue = 0.1;
  const deadline = 2;
  const lifetime = 3;
  // The largest available pilot learns fastest at a given pilot loss.
  const pilotSize = 0.25;
  const minimumPilotStock = 1 - deadline * pilotSize;
  const mixedStock = 1 / (1 + auditPrice);
  const medianExposure = 0.5;
  const curveColor = "#5b468b";
  const logSamples = Array.from({ length: 27 }, (_, index) => maxCapability ** ((index + 1) / 28));
  const plotCapabilities = [...new Set([...capabilityTicks, 5, ...logSamples])].sort((first, second) => first - second);

  function launchProgram(initialStock, auditedStock) {
    const auditCost = auditedStock > initialStock ? auditFee + auditPrice * (auditedStock - initialStock) : 0;
    const pilotLoss = auditedStock < 1 ? -Math.log(auditedStock) - (1 - auditedStock) : 0;
    return {
      cost: auditCost + pilotLoss,
      start: Math.max(1, auditedStock),
      launchTime: Math.max(0, 1 - auditedStock) / pilotSize,
    };
  }

  function programFor(initialStock) {
    if (initialStock >= 1) return launchProgram(initialStock, initialStock);

    const stocks = [1, Math.max(initialStock, minimumPilotStock, mixedStock)];
    if (initialStock >= minimumPilotStock) stocks.push(initialStock);
    return stocks.map((stock) => launchProgram(initialStock, stock))
      .sort((first, second) => (first.cost - second.cost) || (first.launchTime - second.launchTime))[0];
  }

  function findPilotSwitch() {
    // In the fixed Table B2 menu, a pure pilot gives way to an audit plus pilot.
    let low = minimumPilotStock;
    let high = mixedStock;
    for (let step = 0; step < 40; step++) {
      const stock = (low + high) / 2;
      if (launchProgram(stock, stock).cost > launchProgram(stock, mixedStock).cost) {
        low = stock;
      } else {
        high = stock;
      }
    }
    return (low + high) / 2;
  }

  const pilotSwitch = findPilotSwitch();

  function averageOverExposure(capabilities, accumulate) {
    // The log of exposure is normal with standard deviation one. Split the
    // integral at entry and program switches, where cost or launch time can kink.
    const boundaries = new Set([-8, 8]);
    for (const capability of capabilities) {
      for (const stock of [1, pilotSwitch]) {
        const boundary = -Math.log(capability * medianExposure * stock);
        if (boundary > -8 && boundary < 8) boundaries.add(boundary);
      }
    }
    const sorted = [...boundaries].sort((first, second) => first - second);
    // Composite four-point Gauss–Legendre quadrature over each smooth interval.
    const nodes = [-0.8611363116, -0.3399810436, 0.3399810436, 0.8611363116];
    const weights = [0.3478548451, 0.6521451549, 0.6521451549, 0.3478548451];
    const panels = 8;
    for (let index = 1; index < sorted.length; index++) {
      const halfWidth = (sorted[index] - sorted[index - 1]) / (2 * panels);
      for (let panel = 0; panel < panels; panel++) {
        const middle = sorted[index - 1] + (2 * panel + 1) * halfWidth;
        for (let node = 0; node < nodes.length; node++) {
          const deviation = middle + halfWidth * nodes[node];
          const density = Math.exp(-deviation * deviation / 2) / Math.sqrt(2 * Math.PI);
          accumulate(medianExposure * Math.exp(deviation), halfWidth * weights[node] * density);
        }
      }
    }
  }

  function shapeForNicheShare(nicheShare) {
    return -Math.log1p(-nicheShare) / Math.log(nicheThreshold / minimumAudience);
  }

  function audienceDistribution(shape) {
    // Cap the right tail to keep average value finite even when shape <= 1.
    // The cap is above the niche threshold, so it preserves its percentile.
    const logSize = (audience) => Math.log(Math.max(minimumAudience, audience) / minimumAudience);
    const survival = (audience) => audience > maximumAudience ? 0 : Math.exp(-shape * logSize(audience));
    const weightedGrowth = 1 - shape;
    const densityScale = shape * minimumAudience;
    const audienceBelow = (audience) => {
      const logAudience = logSize(audience);
      return densityScale * (weightedGrowth === 0
        ? logAudience
        : Math.expm1(weightedGrowth * logAudience) / weightedGrowth);
    };
    const audienceBelowCap = audienceBelow(maximumAudience);
    const meanAudience = audienceBelowCap + maximumAudience * survival(maximumAudience);
    const capQuantile = audienceBelowCap / meanAudience;
    return {
      meanAudience,
      survival,
      // Use mass strictly below each cutoff so a project at the cap is counted once.
      weightedBelow: (audience) => audience > maximumAudience ? 1 : audienceBelow(audience) / meanAudience,
      audienceAt: (quantile) => {
        if (quantile >= capQuantile) return maximumAudience;
        const mass = quantile * meanAudience / densityScale;
        const logAudience = weightedGrowth === 0 ? mass : Math.log1p(weightedGrowth * mass) / weightedGrowth;
        return minimumAudience * Math.exp(logAudience);
      },
    };
  }

  function sampleProjects() {
    // Keep the same ranked audience quantiles and independent exposure draws on every run.
    let seed = 20261205;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed + 0.5) / 4294967296;
    };
    const count = 400;
    return Array.from({ length: count }, (_, index) => {
      const quantile = (index + random()) / count;
      const standardNormal = Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
      const exposure = medianExposure * Math.exp(standardNormal);
      const tile = document.createElement("span");
      return { quantile, exposure, tile };
    });
  }

  const projects = sampleProjects();
  shelfGrid.append(...projects.map((project) => project.tile));
  let lastShelfMix;

  function updateShelf() {
    const capability = readCapability();
    const nicheShare = Number(nicheShareControl.value) / 100;
    if (lastShelfMix !== nicheShare) {
      lastShelfMix = nicheShare;
      const shape = shapeForNicheShare(nicheShare);
      const logRange = Math.log(maximumAudience / minimumAudience);
      for (const project of projects) {
        const logAudience = Math.min(logRange, -Math.log1p(-project.quantile) / shape);
        project.audience = minimumAudience * Math.exp(logAudience);
        const tileScale = 0.38 + 0.62 * Math.sqrt(logAudience / logRange);
        project.tile.style.setProperty("--tile-scale", tileScale.toFixed(3));
      }
    }

    const counts = { unsponsored: 0, sponsored: 0, stalled: 0 };
    for (const project of projects) {
      const initialStock = 1 / (capability * project.exposure);
      let state = "unsponsored";
      if (initialStock < 1) {
        state = sponsorValue * project.audience >= programFor(initialStock).cost ? "sponsored" : "stalled";
      }
      counts[state]++;
      if (project.tile.dataset.outcome !== state) project.tile.dataset.outcome = state;
    }
    const readout = byId("shelf-result");
    const summary = "At " + capability + "×, " + counts.unsponsored + " launch on their own, " +
      counts.sponsored + " launch with sponsored testing, and " + counts.stalled + " never launch.";
    if (readout.textContent !== summary) readout.textContent = summary;
  }

  function operatingTotals(program, from, to, audience) {
    const lower = audience.weightedBelow(from);
    const share = audience.weightedBelow(to) - lower;
    if (share === 0) return { value: 0, incidents: 0 };

    const operatingTime = lifetime - program.launchTime;
    const steps = 128;
    const width = share / steps;
    let incidents = 0;
    for (let index = 0; index < steps; index++) {
      const size = audience.audienceAt(lower + (index + 0.5) * width);
      incidents += Math.log1p(size * operatingTime / program.start) / size;
    }
    incidents *= width;
    const projects = audience.survival(from) - audience.survival(to);
    // Appendix B.4, equation B3, normalized by the mean potential audience.
    const value = share * (sponsorValue + operatingTime) - incidents -
      program.cost * projects / audience.meanAudience;
    return { value, incidents };
  }

  function portfolioValue(capability, audience) {
    let value = 0;
    averageOverExposure([capability], (exposure, weight) => {
      const program = programFor(1 / (capability * exposure));
      value += weight * operatingTotals(program, program.cost / sponsorValue, Infinity, audience).value;
    });
    return value;
  }

  function comparePortfolio(capability, audience) {
    const totals = {
      missing: 0, testing: 0, incidents: 0, baselineLaunches: 0, launches: 0, baselineIncidents: 0, publicIncidents: 0,
    };
    averageOverExposure([1, capability], (exposure, weight) => {
      const baseline = programFor(1 / exposure);
      const current = programFor(1 / (capability * exposure));
      const baselineCutoff = baseline.cost / sponsorValue;
      // Each program becomes weakly more costly to reach as initial risk rises.
      const cutoff = Math.max(baselineCutoff, current.cost / sponsorValue);
      const continuingProjects = audience.survival(cutoff);
      const continuingUsers = 1 - audience.weightedBelow(cutoff);
      const lost = operatingTotals(baseline, baselineCutoff, cutoff, audience);
      const baselineContinuing = operatingTotals(baseline, cutoff, Infinity, audience);
      const currentContinuing = operatingTotals(current, cutoff, Infinity, audience);
      totals.missing += weight * lost.value;
      totals.testing += weight * (
        (current.cost - baseline.cost) * continuingProjects / audience.meanAudience +
        (current.launchTime - baseline.launchTime) * continuingUsers
      );
      totals.incidents += weight * (currentContinuing.incidents - baselineContinuing.incidents);
      totals.baselineIncidents += weight * (baselineContinuing.incidents + lost.incidents);
      totals.publicIncidents += weight * currentContinuing.incidents;
      totals.baselineLaunches += weight * audience.survival(baselineCutoff);
      totals.launches += weight * continuingProjects;
    });
    return totals;
  }

  function drawValueCurve(capability, series, remaining) {
    const plot = fitCanvas(plotCanvas);
    if (!plot) return;
    const { ctx, width, height } = plot;
    const left = 36;
    const right = width - 14;
    const bottom = height - 36;
    const top = 12;
    const y = (share) => bottom - (bottom - top) * share;

    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#655b6e";
    ctx.textAlign = "right";
    for (const share of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.strokeStyle = "#e3dce6";
      ctx.beginPath();
      ctx.moveTo(left, y(share));
      ctx.lineTo(right, y(share));
      ctx.stroke();
      ctx.fillText((100 * share) + "%", left - 5, y(share) + 4);
    }
    const x = drawCapabilityAxis(ctx, left, right, top, bottom);

    ctx.save();
    ctx.setLineDash([1, 4]);
    ctx.lineCap = "round";
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = curveColor;
    ctx.beginPath();
    ctx.moveTo(left, y(series.floor));
    ctx.lineTo(right, y(series.floor));
    ctx.stroke();
    ctx.restore();

    if (capability !== launchCutoff) {
      ctx.strokeStyle = "#a198ab";
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(x(capability), top);
      ctx.lineTo(x(capability), bottom);
      ctx.stroke();
    }
    ctx.lineWidth = 2.25;
    ctx.strokeStyle = curveColor;
    ctx.setLineDash([]);
    ctx.beginPath();
    series.points.forEach((share, index) => {
      const level = plotCapabilities[index];
      if (plotCapabilities[index - 1] < capability && capability < level) {
        ctx.lineTo(x(capability), y(remaining));
      }
      ctx.lineTo(x(level), y(share));
    });
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(capability), y(remaining), 4.25, 0, 2 * Math.PI);
    ctx.fillStyle = curveColor;
    ctx.fill();
  }

  let series;
  let remaining;
  let displayedCapability;
  const percent = (share) => (100 * share).toFixed(1) + "%";

  function updateWelfare() {
    const capability = readCapability();
    displayedCapability = capability;
    const nichePercent = Number(nicheShareControl.value);
    if (series?.nichePercent !== nichePercent) {
      const shape = shapeForNicheShare(nichePercent / 100);
      const audience = audienceDistribution(shape);
      byId("welfare-niche-share-value").textContent = nichePercent + "%";
      byId("welfare-tail-shape").textContent = shape.toFixed(3);
      nicheShareControl.setAttribute("aria-valuetext", nichePercent + " percent");
      const baseline = portfolioValue(1, audience);
      const points = plotCapabilities.map((level) => level === 1 ? 1 : portfolioValue(level, audience) / baseline);
      // Any positive starting exposure yields the same launch program at the limit.
      const limit = programFor(0);
      const floorValue = operatingTotals(limit, limit.cost / sponsorValue, Infinity, audience).value;
      series = { nichePercent, audience, baseline, points, floor: floorValue / baseline };
    }
    const selectedIndex = plotCapabilities.indexOf(capability);
    const totals = comparePortfolio(capability, series.audience);
    const baseline = series.baseline;
    remaining = series.points[selectedIndex] ?? portfolioValue(capability, series.audience) / baseline;
    byId("welfare-launches").textContent = capability === 1
      ? percent(totals.baselineLaunches) + " of projects launch at 1×."
      : "At 1×, " + percent(totals.baselineLaunches) + " of projects launch. At " +
        capability + "×, " + percent(totals.launches) + " launch.";
    byId("welfare-curve-readout").textContent = "At " + capability + "×, " +
      percent(remaining) + " of baseline value remains.";
    byId("welfare-limit").textContent = "The dotted line shows where net value levels off at very high capability (" +
      percent(series.floor) + " of baseline).";
    for (const [name, value] of [
      ["missing", totals.missing], ["launch-cost", totals.testing], ["incidents", totals.incidents],
    ]) {
      const output = byId("welfare-" + name);
      const share = value / baseline;
      const direction = Math.abs(share) < 0.0005 ? "" : share > 0 ? "loss" : "gain";
      const sign = direction === "loss" ? "−" : direction === "gain" ? "+" : "";
      output.textContent = sign + percent(Math.abs(share));
      output.dataset.direction = direction;
    }
    byId("welfare-loss").textContent = "Overall, " + percent(remaining) + " of baseline net value remains.";
    const publicIncidentChange = totals.publicIncidents / totals.baselineIncidents - 1;
    const incidentVerb = publicIncidentChange < 0 ? "fall" : "rise";
    byId("welfare-public-incidents").textContent = capability === 1 ? "" :
      "At " + capability + "×, expected incidents in public use " + incidentVerb + " by " +
      percent(Math.abs(publicIncidentChange)) + " while " + percent(remaining) + " of baseline net value remains.";
    drawValueCurve(capability, series, remaining);
  }

  function updateValueCharts() {
    updateShelf();
    updateWelfare();
  }

  capabilityControl.addEventListener("input", updateValueCharts);
  nicheShareControl.addEventListener("input", updateValueCharts);
  new ResizeObserver(() => drawValueCurve(displayedCapability, series, remaining)).observe(plotCanvas);
  updateValueCharts();
})();
