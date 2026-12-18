// Use the recorded decimal quantities, including fractional kilograms or litres.
// Rounding a binary fraction down too early loses whole meals (e.g. 29 of 100).
function decimalParts(value: number) {
  const [mantissa, power = "0"] = String(value).split("e");
  const [integer, fraction = ""] = mantissa.split(".");
  return { units: BigInt(integer + fraction), scale: fraction.length - Number(power) };
}

export function receivedMealCapacity(estimated: number, received: number, expected: number) {
  if (!Number.isSafeInteger(estimated) || estimated <= 0 ||
      !Number.isFinite(received) || received <= 0 || !Number.isFinite(expected) || expected <= 0) return 0;
  if (received >= expected) return estimated;

  const a = decimalParts(received);
  const b = decimalParts(expected);
  const scale = Math.max(a.scale, b.scale);
  const scaled = (part: typeof a) => part.units * BigInt("1" + "0".repeat(scale - part.scale));
  return Number((BigInt(estimated) * scaled(a)) / scaled(b));
}
