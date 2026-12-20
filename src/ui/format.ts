/** "25.0 ly", or "310 ly" once the decimal stops meaning anything. */
export const ly = (d: number): string => (d < 100 ? d.toFixed(1) : d.toFixed(0)) + ' ly';
