import nodemailer from "nodemailer";

export function gmailSender(env: NodeJS.ProcessEnv) {
  const address = env.ARTHUB_GMAIL_ADDRESS?.trim();
  const password = env.ARTHUB_GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!!address !== !!password)
    throw Error("Set both ArtHub Gmail settings or leave both empty.");
  if (!address || !password) return;
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: address, pass: password },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  return { address, transport };
}
