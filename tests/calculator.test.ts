import { describe, expect, it } from 'vitest';
import Decimal from 'decimal.js';
import { calculateAverage, calculateRequiredGrade, formatAverage, parseGradeValue } from '../shared/calculator';

describe('motore di calcolo Votì', () => {
  it('calcola la media aritmetica semplice', () => expect(formatAverage(calculateAverage([{ numericValue: 8, weight: 100 }, { numericValue: 6, weight: 100 }]))).toBe('7,00'));
  it('calcola la media con peso 100%', () => expect(formatAverage(calculateAverage([{ numericValue: 9, weight: 100 }]))).toBe('9,00'));
  it('applica il peso 75% come incidenza 0,75', () => expect(formatAverage(calculateAverage([{ numericValue: 8, weight: 100 }, { numericValue: 6, weight: 75 }]))).toBe('7,14'));
  it('applica il peso 50%', () => expect(formatAverage(calculateAverage([{ numericValue: 8, weight: 100 }, { numericValue: 6, weight: 50 }]))).toBe('7,33'));
  it('calcola i pesi misti senza arrotondamenti intermedi', () => expect(formatAverage(calculateAverage([{ numericValue: 8, weight: 100 }, { numericValue: 7, weight: 100 }, { numericValue: 6, weight: 75 }]))).toBe('7,09'));
  it('converte i segni secondo la convenzione Votì', () => {
    expect(parseGradeValue('7-')?.toNumber()).toBe(6.75);
    expect(parseGradeValue('7+')?.toNumber()).toBe(7.25);
    expect(parseGradeValue('7½')?.toNumber()).toBe(7.5);
  });
  it('accetta i decimali con punto e virgola', () => {
    expect(parseGradeValue('7,5')?.toNumber()).toBe(7.5);
    expect(parseGradeValue('7.5')?.toNumber()).toBe(7.5);
  });
  it('esclude annotazioni non numeriche', () => {
    expect(parseGradeValue('Assente')).toBeNull();
    expect(parseGradeValue('NC')).toBeNull();
    expect(formatAverage(calculateAverage([{ numericValue: 8, weight: 100 }, { numericValue: null, weight: 100 }]))).toBe('8,00');
  });
  it('calcola il voto necessario e rileva quello irraggiungibile', () => {
    const result = calculateRequiredGrade([{ numericValue: 7, weight: 100 }, { numericValue: 8, weight: 100 }], 8, 100);
    expect(result.required.toNumber()).toBe(9);
    expect(calculateRequiredGrade([{ numericValue: 5, weight: 100 }], 9, 100).reachable).toBe(false);
  });
  it('conserva precisione fino alla visualizzazione', () => {
    const value = calculateAverage([{ numericValue: new Decimal('7.1'), weight: 100 }, { numericValue: new Decimal('7.2'), weight: 100 }]);
    expect(formatAverage(value)).toBe('7,15');
  });
});

describe('aggregazioni e ricalcolo', () => {
  it('calcola una media per materia, una generale e una per periodo usando lo stesso motore', () => {
    const grades = [
      { subject: 'Matematica', period: 'P1', numericValue: 8, weight: 100 },
      { subject: 'Matematica', period: 'P1', numericValue: 7, weight: 100 },
      { subject: 'Inglese', period: 'P1', numericValue: 9, weight: 100 },
      { subject: 'Matematica', period: 'P2', numericValue: 6, weight: 100 }
    ];
    const math = calculateAverage(grades.filter(g => g.subject === 'Matematica').map(g => ({ numericValue: g.numericValue, weight: g.weight })));
    const all = calculateAverage(grades.map(g => ({ numericValue: g.numericValue, weight: g.weight })));
    const firstPeriod = calculateAverage(grades.filter(g => g.period === 'P1').map(g => ({ numericValue: g.numericValue, weight: g.weight })));
    expect(formatAverage(math)).toBe('7,00');
    expect(formatAverage(all)).toBe('7,50');
    expect(formatAverage(firstPeriod)).toBe('8,00');
  });

  it('ricalcola correttamente dopo modifica ed eliminazione di un voto', () => {
    let grades = [{ numericValue: 6, weight: 100 }, { numericValue: 8, weight: 100 }];
    expect(formatAverage(calculateAverage(grades))).toBe('7,00');
    grades = [{ numericValue: 6, weight: 100 }, { numericValue: 10, weight: 100 }]; // modifica
    expect(formatAverage(calculateAverage(grades))).toBe('8,00');
    grades = [{ numericValue: 6, weight: 100 }]; // eliminazione
    expect(formatAverage(calculateAverage(grades))).toBe('6,00');
  });
});
