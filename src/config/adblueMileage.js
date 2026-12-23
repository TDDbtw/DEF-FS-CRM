export function isSale(fill) {
  return !fill.entry_type || fill.entry_type === 'sale';
}

export function getAdblueMileage(previousOdometer, currentOdometer, refillLitres) {
  if (previousOdometer == null || previousOdometer === '' ||
      currentOdometer == null || currentOdometer === '') return null;

  const previous = Number(previousOdometer);
  const distance = Number(currentOdometer) - previous;
  const litres = Number(refillLitres);
  if (!Number.isFinite(previous) || previous < 0 ||
      !Number.isFinite(distance) || distance <= 0 ||
      !Number.isFinite(litres) || litres <= 0) return null;

  // A refill to the previous tank level replaces the AdBlue used since then.
  return { distance, kmPerLitre: distance / litres };
}
