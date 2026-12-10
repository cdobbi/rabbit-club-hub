// Sends member emails over SMTP. It uses the same SMTP_* settings as Warren Ledger, so the same mail account can be reused.
// Without those settings nothing is sent; the message is still saved in the outbox table so it is not lost.
const nodemailer = require("nodemailer");

function createMailer(env = process.env) {
  const port = Number(env.SMTP_PORT || 587);
  const configured = !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM);
  const transporter = configured
    ? nodemailer.createTransport({ host: env.SMTP_HOST, port, secure: port === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } })
    : null;
  return {
    configured,
    async send({ to, subject, text }) {
      if (!transporter) return { status: "not-configured" };
      try {
        await transporter.sendMail({ from: env.SMTP_FROM, replyTo: env.SMTP_REPLY_TO || "HopNcode@gmail.com", to, subject, text });
        return { status: "sent" };
      } catch (error) {
        return { status: "failed", error: String(error.message || error).slice(0, 300) };
      }
    },
  };
}

module.exports = { createMailer };
