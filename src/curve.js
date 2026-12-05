'use strict';
const { fsum, mean } = require('./num');

const REVERSE_DEG = 1.0; // angle step back that counts as reverse rotation
const DROP_ANGLE_DEG = 1.0; // angle growth after the running max that makes a drop count
const TIME = 0;
const ANGLE = 1;
const TORQUE = 2;

// Index of the maximum torque. The last index wins a tie.
function peakIndex(samples) {
  let best = 0;
  samples.forEach((s, i) => {
    if (s[TORQUE] >= samples[best][TORQUE]) best = i;
  });
  return best;
}

// First index with torque at or above the threshold, or null.
function snugIndex(samples, threshold) {
  const i = samples.findIndex((s) => s[TORQUE] >= threshold);
  return i < 0 ? null : i;
}

// Least-squares slope of torque on angle inside the torque band, or null.
function gradient(samples, snug, peak, band) {
  const final = samples[peak][TORQUE];
  const low = band[0] * final;
  const high = band[1] * final;
  const pts = samples.slice(snug, peak + 1).filter((s) => s[TORQUE] >= low && s[TORQUE] <= high);
  if (pts.length < 3) return null;
  const meanA = mean(pts.map((s) => s[ANGLE]));
  const meanT = mean(pts.map((s) => s[TORQUE]));
  const sxx = fsum(pts.map((s) => (s[ANGLE] - meanA) ** 2));
  if (sxx === 0) return null;
  return fsum(pts.map((s) => (s[ANGLE] - meanA) * (s[TORQUE] - meanT))) / sxx;
}

// Maximum torque before the snug index, or null when there is none.
function earlyPeak(samples, snug) {
  if (snug === 0) return null;
  return Math.max(...samples.slice(0, snug).map((s) => s[TORQUE]));
}

// True when torque falls by more than dropPct while the angle still grows.
function hasDrop(samples, snug, dropPct) {
  let maxTorque = samples[snug][TORQUE];
  let maxAngle = samples[snug][ANGLE];
  const factor = (100.0 - dropPct) / 100.0;
  for (const s of samples.slice(snug + 1)) {
    if (s[TORQUE] < maxTorque * factor && s[ANGLE] > maxAngle + DROP_ANGLE_DEG) return true;
    if (s[TORQUE] > maxTorque) [maxTorque, maxAngle] = [s[TORQUE], s[ANGLE]];
  }
  return false;
}

// True when the angle steps back by more than REVERSE_DEG.
function hasReverse(samples) {
  return samples.some((s, i) => i > 0 && s[ANGLE] < samples[i - 1][ANGLE] - REVERSE_DEG);
}

// True when time grows with every sample.
function timeIncreasing(samples) {
  return samples.every((s, i) => i === 0 || s[TIME] > samples[i - 1][TIME]);
}

// All curve features of one trace. The samples must not be empty.
function features(samples, window) {
  const peak = peakIndex(samples);
  const snug = snugIndex(samples, window.thresholdNm);
  const base = { peak, finalTorque: samples[peak][TORQUE], reverse: hasReverse(samples) };
  if (snug === null) {
    return { ...base, snug: null, finalAngle: null, gradient: null, earlyPeak: null, drop: false };
  }
  return {
    ...base,
    snug,
    finalAngle: samples[peak][ANGLE] - samples[snug][ANGLE],
    gradient: gradient(samples, snug, peak, window.gradientBand),
    earlyPeak: earlyPeak(samples, snug),
    drop: hasDrop(samples, snug, window.dropPct),
  };
}

module.exports = {
  peakIndex, snugIndex, gradient, earlyPeak, hasDrop, hasReverse, timeIncreasing, features,
};
