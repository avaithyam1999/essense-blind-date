// Date of birth helpers. Profiles store a birthdate; age is always worked
// out from it, so it stays right on every birthday without anyone editing it.

export const MIN_AGE = 21;

// Whole years between an ISO birthdate (YYYY-MM-DD) and `today`.
export function ageOn(birthdate: string, today: Date = new Date()): number {
  const [y, m, d] = birthdate.split("-").map(Number);
  let age = today.getFullYear() - y;
  const beforeBirthday = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

// Turns the three typed boxes into an ISO date, or explains what's wrong.
export function parseBirthdate(
  month: string,
  day: string,
  year: string,
  today: Date = new Date()
): { birthdate: string; age: number } | { error: string } {
  const m = Number(month);
  const d = Number(day);
  const y = Number(year);
  if (![m, d, y].every(Number.isInteger) || year.trim().length !== 4) {
    return { error: "Enter your birthday as month, day and a 4-digit year." };
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (m < 1 || m > 12 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return { error: "That date doesn't exist. Check the month and day." };
  }
  const birthdate = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const age = ageOn(birthdate, today);
  if (age < 0 || age > 120) return { error: "Check the year of your birthday." };
  return { birthdate, age };
}
