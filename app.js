const list = document.querySelector('#participant-list');
const count = document.querySelector('#count');
const addButton = document.querySelector('#add-person');
const drawButton = document.querySelector('#draw-button');
const status = document.querySelector('#status');

function updateCount() {
  const n = list.querySelectorAll('.participant-row').length;
  count.textContent = `${n} ${n === 1 ? 'person' : 'people'}`;
  list.querySelectorAll('.remove').forEach(button => button.disabled = n <= 2);
}
function addRow() {
  const row = document.createElement('div');
  row.className = 'participant-row';
  row.innerHTML = '<label class="sr-only">First name</label><input name="name" autocomplete="given-name" placeholder="First name" maxlength="60" required><label class="sr-only">Email address</label><input name="email" type="email" autocomplete="email" placeholder="Email address" maxlength="254" required><button class="remove" type="button" aria-label="Remove participant">×</button>';
  list.append(row);
  updateCount();
  row.querySelector('input').focus();
}
addButton.addEventListener('click', addRow);
list.addEventListener('click', event => {
  const remove = event.target.closest('.remove');
  if (remove && list.querySelectorAll('.participant-row').length > 2) {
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
drawButton.addEventListener('click', async () => {
  const participants = getParticipants();
  const adminEmail = document.querySelector('#admin-email').value.trim();
  if (participants.some(p => !p.name || !p.email)) return showStatus('Please complete every participant name and email address.', 'error');
  if (!adminEmail) return showStatus('Please enter the admin email address.', 'error');
  const emails = participants.map(p => p.email.toLowerCase());
  if (new Set(emails).size !== emails.length) return showStatus('Each participant must have a unique email address.', 'error');
  if (emails.includes(adminEmail.toLowerCase()) && !confirm('The admin email is also a participant email. Continue?')) return;

  drawButton.disabled = true;
  drawButton.querySelector('.button-label').textContent = 'Making the draw…';
  showStatus('Creating the matches and sending the emails. Please keep this page open.');
  try {
    const response = await fetch('/.netlify/functions/draw', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participants, adminEmail })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
    const failed = result.participantEmailsFailed || 0;
    showStatus(`The draw is complete. ${result.participantEmailsSent} participant email(s) sent; admin PDF ${result.adminEmailSent ? 'sent' : 'could not be sent'}.${failed ? ` ${failed} participant email(s) failed.` : ''}${result.adminEmailSent ? ' Check the admin inbox for the full list.' : ' Please check your email configuration and try again.'}`, result.adminEmailSent && failed === 0 ? 'success' : 'error');
  } catch (error) {
    showStatus(error.message || 'Unable to complete the draw. Please try again.', 'error');
  } finally {
    drawButton.disabled = false;
    drawButton.querySelector('.button-label').textContent = 'Make the draw';
  }
});
updateCount();
