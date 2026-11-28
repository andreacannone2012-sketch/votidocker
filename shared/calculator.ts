import Decimal from 'decimal.js';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface ConversionRules { plus: number; minus: number; half: number; }
export const DEFAULT_CONVERSION_RULES: ConversionRules = { plus: 0.25, minus: -0.25, half: 0.5 };

export interface WeightedGrade { numericValue: number | string | Decimal | null; weight: number | string | Decimal; }

/** Converte un valore visualizzato nel suo valore numerico senza alterare il testo originale. */
export function parseGradeValue(input: string, rules: ConversionRules = DEFAULT_CONVERSION_RULES): Decimal | null {
  const value = input.trim().replace(',', '.').replace(/\s+/g, '');
  if (!value) return null;
  const signMatch = value.match(/^(-?\d+(?:\.\d+)?)([+-])$/);
  if (signMatch) {
    const base = new Decimal(signMatch[1]);
    const adjustment = signMatch[2] === '+' ? rules.plus : rules.minus;
    return base.plus(adjustment);
  }
  const halfMatch = value.match(/^(-?\d+)½$/);
  if (halfMatch) return new Decimal(halfMatch[1]).plus(rules.half);
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return new Decimal(value);
  return null;
}

export function calculateAverage(grades: WeightedGrade[]): Decimal | null {
  let weightedTotal = new Decimal(0);
  let totalWeight = new Decimal(0);
  for (const grade of grades) {
    if (grade.numericValue === null || grade.numericValue === undefined || grade.weight === null || grade.weight === undefined) continue;
    const value = new Decimal(grade.numericValue);
    const weight = new Decimal(grade.weight);
    if (!value.isFinite() || !weight.isFinite() || weight.lte(0)) continue;
    weightedTotal = weightedTotal.plus(value.times(weight));
    totalWeight = totalWeight.plus(weight);
  }
  return totalWeight.isZero() ? null : weightedTotal.div(totalWeight);
}

export function calculateRequiredGrade(
  grades: WeightedGrade[], target: number | string | Decimal, nextWeight: number | string | Decimal = 100
): { required: Decimal; reachable: boolean; currentAverage: Decimal | null } {
  const valid = grades.filter(g => g.numericValue !== null && g.numericValue !== undefined && new Decimal(g.weight).gt(0));
  let weightedTotal = new Decimal(0);
  let totalWeight = new Decimal(0);
  for (const grade of valid) {
    const weight = new Decimal(grade.weight);
    weightedTotal = weightedTotal.plus(new Decimal(grade.numericValue as number | string | Decimal).times(weight));
    totalWeight = totalWeight.plus(weight);
  }
  const targetDecimal = new Decimal(target);
  const newWeight = new Decimal(nextWeight);
  if (!newWeight.isFinite() || newWeight.lte(0)) throw new Error('Il peso del prossimo voto deve essere maggiore di zero.');
  const required = targetDecimal.times(totalWeight.plus(newWeight)).minus(weightedTotal).div(newWeight);
  return { required, reachable: required.gt(0) && required.lte(10), currentAverage: totalWeight.isZero() ? null : weightedTotal.div(totalWeight) };
}

export function formatAverage(value: Decimal | number | string | null, precision = 2): string {
  if (value === null || value === undefined) return '–';
  const decimal = value instanceof Decimal ? value : new Decimal(value);
  return decimal.toFixed(precision).replace('.', ',');
}

export function averageBy<T>(items: T[], selector: (item: T) => WeightedGrade): Decimal | null {
  return calculateAverage(items.map(selector));
}
