/**
 * Normalizes an international phone number to E.164 (+998901234567).
 * Accepts spaces, dashes, brackets and a leading 00. Numbers without a
 * country code are treated as Uzbek numbers (9 national digits).
 * Returns null when the number cannot be valid.
 */
export function normalizePhone(input: string): string | null {
  if (!input) return null;
  let s = input.trim().replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) {
    const digits = s.replace(/\D/g, "");
    if (digits.length === 9) s = "+998" + digits; // local UZ number
    else if (digits.length === 12 && digits.startsWith("998")) s = "+" + digits;
    else s = "+" + digits;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return null;
  if (s.startsWith("+998") && s.length !== 13) return null;
  return s;
}

export function maskPhone(phone: string): string {
  if (phone.length < 7) return phone;
  return phone.slice(0, 4) + "•••" + phone.slice(-4);
}
