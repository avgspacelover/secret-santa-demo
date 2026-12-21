
const list = document.querySelector('#participant-list');
const count = document.querySelector('#count');
const addButton = document.querySelector('#add-person');
const drawButton = document.querySelector('#draw-button');
const status = document.querySelector('#status');
const sendEmailsInput = document.querySelector('#send-emails');

function updateCount() {
  const n = list.querySelectorAll('.participant-row').length;

  count.textContent = `${n} ${n === 1 ? 'person' : 'people'}`;

  list.querySelectorAll('.remove').forEach(button => {
    button.disabled = n <= 2;
  });
}

function addRow() {
  const row = document.createElement('div');

  row.className = 'participant-row';

  row.innerHTML = `
    <label class="sr-only">First name</label>
    <input name="name" autocomplete="given-name" placeholder="First name" maxlength="60" required>

    <label class="sr-only">Email address</label>
    <input name="email" type="email" autocomplete="email" placeholder="Email address" maxlength="254" required>

    <button class="remove" type="button" aria-label="Remove participant">×</button>
  `;

  list.append(row);
  updateCount();

  row.querySelector('input').focus();
}

addButton.addEventListener('click', addRow);

list.addEventListener('click', event => {
  const remove = event.target.closest('.remove');

  if (
    remove &&
    list.querySelectorAll('.participant-row').length > 2
  ) {
    remove.closest('.participant-row').remove();
    updateCount();
  }
});

function showStatus(message, kind = '') {
  status.textContent = message;
  status.className = `status ${kind}`;
}

function getParticipants() {
  return [...list.querySelectorAll('.participant-row')].map(row => ({
    name: row.querySelector('[name="name"]').value.trim(),
    email: row.querySelector('[name="email"]').value.trim()
  }));
}

function downloadPdf(blob, filename) {
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

drawButton.addEventListener('click', async () => {
  const participants = getParticipants();
  const sendEmails = sendEmailsInput.checked;

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Validate participant details.
  if (
    participants.some(p => !p.name || !emailPattern.test(p.email))
  ) {
    return showStatus(
      'Please enter a first name and valid email address for every participant.',
      'error'
    );
  }

  // Prevent duplicate email addresses.
  const emails = participants.map(p => p.email.toLowerCase());

  if (new Set(emails).size !== emails.length) {
    return showStatus(
      'Each participant must have a unique email address.',
      'error'
    );
  }

  // Confirm before sending optional emails.
  if (
    sendEmails &&
    !confirm('Send each participant an email revealing their Secret Santa match?')
  ) {
    return;
  }

  drawButton.disabled = true;

  drawButton.querySelector('.button-label').textContent =
    'Making the draw…';

  showStatus(
    sendEmails
      ? 'Creating the matches and sending participant emails…'
      : 'Creating the matches and preparing your PDF…'
  );

  try {
    const response = await fetch('/.netlify/functions/draw', {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        participants,
        sendEmails
      })
    });

    if (!response.ok) {
      let message = 'Something went wrong. Please try again.';

      try {
        const error = await response.json();
        message = error.error || message;
      } catch {}

      throw new Error(message);
    }

    // Receive PDF from Netlify function.
    const pdf = await response.blob();

    if (!pdf.size || pdf.type !== 'application/pdf') {
      throw new Error(
        'The server did not return a valid PDF. Please try again.'
      );
    }

    // Download the admin PDF.
    downloadPdf(pdf, 'secret-santa-admin-draw.pdf');

    const sent = Number(
      response.headers.get('X-Participant-Emails-Sent') || 0
    );

    const failed = Number(
      response.headers.get('X-Participant-Emails-Failed') || 0
    );

    if (sendEmails) {
      showStatus(
        `Your admin PDF has downloaded. ${sent} participant email(s) accepted; ${failed} failed.`,
        failed ? 'error' : 'success'
      );
    } else {
      showStatus(
        'Your Secret Santa draw is complete. The admin PDF has downloaded. No emails were sent.',
        'success'
      );
    }

  } catch (error) {
    showStatus(
      error.message || 'Unable to complete the draw. Please try again.',
      'error'
    );

  } finally {
    drawButton.disabled = false;

    drawButton.querySelector('.button-label').textContent =
      'Make the draw & download PDF';
  }
});

updateCount();
