
import PDFDocument from 'pdfkit';
import { randomInt } from 'node:crypto';

const json = (statusCode, body) => new Response(JSON.stringify(body), {
  status: statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }
});

// Sattolo's algorithm creates a single-cycle permutation,
// so nobody is assigned themselves.
function makeDraw(participants) {
  const recipients = [...participants];

  for (let i = recipients.length - 1; i > 0; i--) {
    const j = randomInt(0, i);

    [recipients[i], recipients[j]] =
      [recipients[j], recipients[i]];
  }

  return participants.map((giver, index) => ({
    giver,
    recipient: recipients[index]
  }));
}

// Generate the admin PDF.
function createPdf(pairs) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 52,
      info: {
        Title: 'Secret Santa — Admin Draw'
      }
    });

    const chunks = [];

    doc.on('data', chunk => chunks.push(chunk));

    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });

    doc.on('error', reject);

    doc.fillColor('#17251f')
      .font('Helvetica-Bold')
      .fontSize(25)
      .text('Secret Santa', {
        align: 'center'
      });

    doc.moveDown(0.35)
      .fillColor('#777b72')
      .font('Helvetica')
      .fontSize(10)
      .text('CONFIDENTIAL — ADMIN COPY', {
        align: 'center',
        characterSpacing: 1.4
      });

    doc.moveDown(1.8);

    // Table heading.
    const drawTableHeader = () => {
      doc.fillColor('#17251f')
        .font('Helvetica-Bold')
        .fontSize(10);

      const y = doc.y;

      doc.text('GIVER', 55, y, {
        width: 235
      });

      doc.text('ASSIGNED RECIPIENT', 300, y, {
        width: 235
      });

      doc.moveDown(0.65);
    };

    drawTableHeader();

    // Insert all pairs.
    pairs.forEach((pair, index) => {

      // Add a new page when required.
      if (doc.y > 735) {
        doc.addPage();
        drawTableHeader();
      }

      const y = doc.y;

      // Alternating row background.
      if (index % 2 === 0) {
        doc.rect(52, y - 5, 491, 31)
          .fill('#f2f5f0');
      }

      doc.fillColor('#17251f')
        .font('Helvetica')
        .fontSize(9)
        .text(
          `${pair.giver.name} <${pair.giver.email}>`,
          62,
          y + 4,
          {
            width: 225,
            lineBreak: false
          }
        );

      doc.fillColor('#284638')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(
          `${pair.recipient.name} <${pair.recipient.email}>`,
          300,
          y + 4,
          {
            width: 235,
            lineBreak: false
          }
        );

      doc.y = y + 35;
    });

    doc.moveDown(1)
      .fillColor('#777b72')
      .font('Helvetica-Oblique')
      .fontSize(9)
      .text(
        'Please keep this list private so every participant can enjoy the surprise.',
        {
          align: 'center'
        }
      );

    doc.end();
  });
}

// Escape HTML in optional participant emails.
function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

// Optional participant email delivery through Resend.
async function sendParticipantEmail({
  apiKey,
  from,
  giver,
  recipient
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

        to: [giver.email],

        subject: 'Your Secret Santa match is here 🎁',

        html: `
          <div style="font-family:Arial,sans-serif;color:#17251f;line-height:1.6;max-width:560px">
            <p>Hello ${escapeHtml(giver.name)},</p>

            <h2 style="color:#284638">
              You're the Secret Santa for ${escapeHtml(recipient.name)}!
            </h2>

            <p>
              Your match is in. Keep it a secret, think of something thoughtful,
              and make the exchange special.
            </p>

            <p>Happy gifting! 🎄</p>
          </div>
        `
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

// Main Netlify function.
export default async (request) => {

  if (request.method !== 'POST') {
    return json(405, {
      error: 'Method not allowed.'
    });
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json(400, {
      error: 'Invalid request body.'
    });
  }

  const participants = body?.participants;
  const sendEmails = body?.sendEmails === true;

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Validate participant count.
  if (
    !Array.isArray(participants) ||
    participants.length < 2 ||
    participants.length > 100
  ) {
    return json(400, {
      error: 'Add between 2 and 100 participants.'
    });
  }

  // Validate individual participants.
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

  // Check duplicate email addresses.
  const unique = new Set(
    clean.map(p => p.email.toLowerCase())
  );

  if (unique.size !== clean.length) {
    return json(400, {
      error: 'Participant email addresses must be unique.'
    });
  }

  // Email delivery is optional.
  // PDF generation never requires email credentials.
  let delivery = [];

  if (sendEmails) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.FROM_EMAIL;

    if (!apiKey || !from) {
      return json(503, {
        error: 'Optional email sending is not configured. Uncheck the email option to download the PDF without sending emails.'
      });
    }
  }

  // Generate the draw.
  const pairs = makeDraw(clean);

  // Send participant emails only when explicitly enabled.
  if (sendEmails) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.FROM_EMAIL;

    delivery = await Promise.allSettled(
      pairs.map(({ giver, recipient }) =>
        sendParticipantEmail({
          apiKey,
          from,
          giver,
          recipient
        })
      )
    );

    delivery.forEach((item, index) => {
      if (item.status === 'rejected') {
        console.error(
          `Participant email failed for ${pairs[index].giver.email}:`,
          item.reason?.message || item.reason
        );
      }
    });
  }

  // Generate PDF regardless of whether emails were enabled.
  const pdf = await createPdf(pairs);

  const sent = delivery.filter(
    item => item.status === 'fulfilled'
  ).length;

  const failed = delivery.length - sent;

  // Return downloadable PDF directly to browser.
  return new Response(pdf, {
    status: 200,

    headers: {
      'Content-Type': 'application/pdf',

      'Content-Disposition':
        'attachment; filename="secret-santa-admin-draw.pdf"',

      'Cache-Control': 'no-store',

      'X-Participant-Emails-Sent': String(sent),

      'X-Participant-Emails-Failed': String(failed)
    }
  });
};
