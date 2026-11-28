export type PasswordRule = "auth.pw.len" | "auth.pw.case" | "auth.pw.num" | "auth.pw.sym";

/** Returns the rules a password still breaks (empty = strong enough). */
export function passwordProblems(pw: string): PasswordRule[] {
  const out: PasswordRule[] = [];
  if (pw.length < 10) out.push("auth.pw.len");
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) out.push("auth.pw.case");
  if (!/\d/.test(pw)) out.push("auth.pw.num");
  if (!/[^A-Za-z0-9]/.test(pw)) out.push("auth.pw.sym");
  return out;
}
