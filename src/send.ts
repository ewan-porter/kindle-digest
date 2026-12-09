import nodemailer from "nodemailer";

export async function sendToKindle(file: Buffer, filename: string, subject: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, FROM_EMAIL, KINDLE_EMAIL } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !FROM_EMAIL || !KINDLE_EMAIL) {
    throw new Error("Missing SMTP_HOST/SMTP_USER/SMTP_PASS/FROM_EMAIL/KINDLE_EMAIL env vars");
  }
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT ?? 587),
    secure: Number(SMTP_PORT ?? 587) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  await transport.sendMail({
    from: FROM_EMAIL,
    to: KINDLE_EMAIL,
    subject,
    text: "Daily digest",
    attachments: [{ filename, content: file, contentType: "application/epub+zip" }],
  });
}
