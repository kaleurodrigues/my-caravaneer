/** Calendário do jogo: o save guarda só o número do dia, e a tela mostra a data, como no Caravaneer 2. */

/** Data do dia 1: 1º de julho de 2080. */
const START = { year: 2080, month: 6 };
const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/** Dia, mês e ano, como em "25-JUL-80". Em UTC, para o fuso do computador não mudar a data. */
export function formatDate(day: number): string {
  const d = new Date(Date.UTC(START.year, START.month, day));
  const two = (n: number) => String(n % 100).padStart(2, '0');
  return `${two(d.getUTCDate())}-${MONTHS[d.getUTCMonth()]}-${two(d.getUTCFullYear())}`;
}
