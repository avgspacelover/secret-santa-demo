
import PDFDocument from 'pdfkit';
import { randomInt } from 'node:crypto';

const json = (statusCode, body) => new Response(JSON.stringify(body), {
  status: statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }
});

// Generate random Secret Santa pairs.
function makeDraw(participants) {
  const recipients = [...participants];

  for (let i = recipients.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
  }

  return participants.map((giver, index) => ({
    giver,
    recipient: recipients[index]
  }));
}

function createPdf(pairs) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 52,
      info: { Title: 'Secret Santa — Admin Draw' }
    });

    const chunks = [];

    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fillColor('#17251f')
      .font('Helvetica-Bold')
      .fontSize(25)
      .text('Secret Santa', { align: 'center' });

    doc.moveDown(0.35)
      .fillColor('#777b72')
      .font('Helvetica')
      .fontSize(10)
      .text('CONFIDENTIAL — ADMIN COPY', {
        align: 'center',
        characterSpacing: 1.4
      });

    doc.moveDown(1.8)
      .fillColor('#17251f')
      .font('Helvetica-Bold')
      .fontSize(11);

    doc.text('GIVER', 55, doc.y, {
      continued: true,
      width: 235
    });

    doc.text('ASSIGNED RECIPIENT', { align: 'left' });
    doc.moveDown(0.5);

    pairs.forEach((pair, index) => {
      const y = doc.y;

      if (index % 2 === 0) {
        doc.rect(52, y - 5, 491, 31).fill('#f2f5f0');
      }

      doc.fillColor('#17251f')
        .font('Helvetica')
        .fontSize(10)
        .text(
          `${pair.giver.name} <${pair.giver.email}>`,
          62, y + 4,
          { width: 225, lineBreak: false }
        );

      doc.fillColor('#284638')
        .font('Helvetica-Bold')
        .text(
          `${pair.recipient.name} <${pair.recipient.email}>`,
          300, y + 4,
          { width: 235, lineBreak: false }
        );

      doc.y = y + 35;
    });

    doc.moveDown(1)
      .fillColor('#777b72')
      .font('Helvetica-Oblique')
      .fontSize(9)
      .text(
        'Please keep this list private so every participant can enjoy the surprise.',
        { align: 'center' }
      );

    doc.end();
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

async function sendEmail({
  apiKey, from, to, subject, html, attachments
}) {
  const response = await fetch(
    'https://api.resend.com/emails',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        ...(attachments ? { attachments } : {})
      })
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message || `Email provider returned ${response.status}`
    );
  }

  return result;
}

export default async (request) => {
  if (request.method !== 'POST') {
    return json(405, { error: 'Method not allowed.' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FROM_EMAIL;

  if (!apiKey || !from) {
    return json(500, {
      error: 'Email is not configured. Set RESEND_API_KEY and FROM_EMAIL in Netlify environment variables.'
    });
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Invalid request body.' });
  }

  const participants = body?.participants;
  const adminEmail =
    typeof body?.adminEmail === 'string'
      ? body.adminEmail.trim()
      : '';

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (
    !Array.isArray(participants) ||
    participants.length < 2 ||
    participants.length > 100
  ) {
    return json(400, {
      error: 'Add between 2 and 100 participants.'
    });
  }

  if (!emailPattern.test(adminEmail)) {
    return json(400, {
      error: 'Enter a valid admin email address.'
    });
  }

  for (const p of participants) {
    if (
      !p ||
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      p.name.trim().length > 60 ||
      typeof p.email !== 'string' ||
      !emailPattern.test(p.email.trim()) ||
      p.email.trim().length > 254
    ) {
      return json(400, {
        error: 'Every participant needs a valid first name and email address.'
      });
    }
  }

  const clean = participants.map(p => ({
    name: p.name.trim(),
    email: p.email.trim()
  }));

  const unique = new Set(
    clean.map(p => p.email.toLowerCase())
  );

  if (unique.size !== clean.length) {
    return json(400, {
      error: 'Participant email addresses must be unique.'
    });
  }

  const pairs = makeDraw(clean);

  const delivery = await Promise.allSettled(
    pairs.map(({ giver, recipient }) =>
      sendEmail({
        apiKey,
        from,
        to: giver.email,
        subject: 'Your Secret Santa match is here 🎁',
        html: `
          <div style="font-family:Arial,sans-serif;color:#17251f;line-height:1.6;max-width:560px">
            <p>Hello ${escapeHtml(giver.name)},</p>
            <h2 style="color:#284638">
              You're the Secret Santa for ${escapeHtml(recipient.name)}!
            </h2>
            <p>Your match is in. Keep it a secret, think of something thoughtful, and make the exchange special.</p>
            <p>Happy gifting! 🎄</p>
          </div>
        `
      })
    )
  );

  const participantEmailsSent =
    delivery.filter(item => item.status === 'fulfilled').length;

  const pdf = await createPdf(pairs);

  let adminEmailSent = false;

  try {
    await sendEmail({
      apiKey,
      from,
      to: adminEmail,
      subject: 'Secret Santa — Complete draw (confidential)',
      html: `
        <div style="font-family:Arial,sans-serif;color:#17251f;line-height:1.6">
          <h2>Your Secret Santa draw is ready.</h2>
          <p>The confidential PDF attached contains the complete list of giver-to-recipient assignments. Please do not forward it to participants.</p>
        </div>
      `,
      attachments: [{
        filename: 'secret-santa-admin-draw.pdf',
        content: pdf.toString('base64')
      }]
    });

    adminEmailSent = true;
  } catch (error) {
    console.error('Admin email failed:', error.message);
  }

  return json(200, {
    participantEmailsSent,
    participantEmailsFailed:
      delivery.length - participantEmailsSent,
    adminEmailSent
  });
};
