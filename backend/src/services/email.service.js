const nodemailer = require('nodemailer');

let transporter = null;

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

async function sendConfirmationEmail({ to, subject, heading, bodyText, details = [] }) {
  if (!to || !isSmtpConfigured()) {
    return { sent: false, reason: !to ? 'no_recipient' : 'smtp_not_configured' };
  }

  try {
    const tx = getTransporter();
    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    const rowsHtml = details
      .map(
        ([label, val]) =>
          `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;">${label}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;font-size:13px;text-align:right;">${val}</td></tr>`
      )
      .join('');

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff;">
        <div style="background:#0B162C;color:#ffffff;padding:18px 24px;">
          <div style="font-size:16px;font-weight:700;">Apex Steel &amp; Cement Distributors</div>
          <div style="font-size:12px;color:#94a3b8;">Automated Confirmation</div>
        </div>
        <div style="padding:24px;">
          <h2 style="margin:0 0 10px;font-size:18px;color:#0f172a;">${heading}</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">${bodyText}</p>
          ${details.length ? `<table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:8px;">${rowsHtml}</table>` : ''}
        </div>
      </div>
    `;

    await tx.sendMail({
      from,
      to,
      subject,
      text: `${heading}\n\n${bodyText}\n\n${details.map(([k, v]) => `${k}: ${v}`).join('\n')}`,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error('[Email Warning]', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { isSmtpConfigured, sendConfirmationEmail };
