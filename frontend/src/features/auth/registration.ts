export type Signup = {
  name: string;
  email: string;
  password: string;
  role: "buyer" | "artist";
};
export type FieldErrors = Partial<
  Record<keyof Signup | "confirmation", string>
>;

export function validateSignup(
  data: FormData,
):
  | { errors: FieldErrors; signup?: undefined }
  | { signup: Signup; errors?: undefined } {
  const name = String(data.get("name") ?? "").trim();
  const email = String(data.get("email") ?? "").trim();
  const password = String(data.get("password") ?? "");
  const confirmation = data.get("confirmation");
  const role = data.get("role");
  const errors: FieldErrors = {};
  if (!name) errors.name = "Enter your full name.";
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email))
    errors.email = "Enter an email address like name@example.com.";
  if (password.length < 8 || password.length > 128)
    errors.password = "Use 8 to 128 characters for your password.";
  if (!confirmation) errors.confirmation = "Enter your password again.";
  else if (password !== confirmation)
    errors.confirmation = "The passwords don’t match.";
  if (role !== "buyer" && role !== "artist")
    return { errors: { ...errors, role: "Choose buyer or artist." } };
  if (Object.keys(errors).length) return { errors };
  return { signup: { name, email, password, role } };
}

export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  return Array.from(local)[0] + "•••@" + domain;
}
