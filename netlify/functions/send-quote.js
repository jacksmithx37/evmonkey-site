// netlify/functions/send-quote.js
//
// Called by the "Find out your price" form on index.html. Works out an instant
// price estimate from the charger the visitor picked, and emails it straight
// to them via Resend as a branded EV Monkey email.
//
// Setup needed before this works:
//   1. A Resend.com account with a verified sending domain (e.g. a subdomain
//      of evmonkey.co.uk such as mail.evmonkey.co.uk).
//   2. An environment variable RESEND_API_KEY set in Netlify
//      (Project configuration > Environment variables), scoped to Functions.
//   3. Update FROM_ADDRESS below once the sending domain is verified.

const PRICES = {
  'Sync Energy Wall Charger 2': 899,
  'Ohme ePod 7.4kW': 1049,
  'Hypervolt Home 3 Pro': 1275,
};

// Short, honest reinforcement line per charger — reduces buyer's remorse by
// confirming they picked well, using only claims already made elsewhere on
// the site (never invented).
const CHARGER_INFO = {
  'Sync Energy Wall Charger 2': {
    tag: 'Basic',
    blurb: 'Simple, reliable charging with easy app control and fixed overnight schedules — a smart, no-fuss pick.',
    extra: null,
  },
  'Ohme ePod 7.4kW': {
    tag: 'Most popular',
    blurb: 'Great choice — the Ohme ePod automatically charges at the cheapest tariff rate, so you save on every single charge.',
    extra: 'Smart app setup and scheduling configured',
  },
  'Hypervolt Home 3 Pro': {
    tag: 'Premium',
    blurb: 'Excellent choice — the Hypervolt Home 3 Pro is solar-compatible with load balancing and advanced scheduling, built for homes that want the most from their setup.',
    extra: 'Smart app setup, load balancing configured',
  },
};

// TODO: change this once a sending domain is verified in Resend.
const FROM_ADDRESS = 'EV Monkey <quotes@evmonkey.co.uk>';
const REPLY_TO = 'hello@evmonkey.co.uk';
const WHATSAPP_DIGITS = '447519355304';
const WHATSAPP_DISPLAY = '07519 355304';
const SITE_URL = 'https://evmonkey.co.uk';
const LOGO_URL = 'https://evmonkey.co.uk/images/asset-756c72f34ef3.png';

// Brand palette (matches the website)
const NEON = '#39FF14';
const FOREST = '#1A4D2E';
const DEEP = '#1E3330';
const BLACK = '#0A1A0A';
const OFFWHITE = '#F4F8F5';

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  let data;
  try {
    data = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const name = (data.name || '').trim();
  const email = (data.email || '').trim();
  const charger = (data.charger || '').trim();
  const parking = (data.parking || '').trim();

  if (!name || !email) {
    return { statusCode: 400, body: 'Missing name or email' };
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('RESEND_API_KEY is not set in Netlify environment variables');
    return { statusCode: 500, body: 'Email service not configured' };
  }

  const firstName = escapeHtml(name.split(' ')[0] || name);
  const eligible = parking !== 'No — street parking only';

  const subject = eligible
    ? 'Your instant EV Monkey price estimate ⚡'
    : 'Your EV Monkey enquiry';

  const html = eligible
    ? buildQuoteEmail(firstName, charger)
    : buildIneligibleEmail(firstName);

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_ADDRESS,
        to: [email],
        reply_to: REPLY_TO,
        subject,
        html,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error('Resend error:', resp.status, errText);
      return { statusCode: 502, body: 'Failed to send email' };
    }

    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  } catch (err) {
    console.error('Error calling Resend:', err);
    return { statusCode: 500, body: 'Error sending email' };
  }
};

function buildQuoteEmail(firstName, charger) {
  const price = PRICES[charger];
  const info = CHARGER_INFO[charger];

  const priceHtml = price
    ? `£${price.toLocaleString('en-GB')}`
    : '£899&ndash;£1,275';
  const priceCaption = price
    ? 'inc. installation'
    : 'inc. installation, depending on the charger you choose';

  const chargerName = price ? escapeHtml(charger) : null;

  const reinforcementRow = info
    ? row(`
        <p style="margin:0 0 4px;font-size:13px;font-weight:800;color:${FOREST};text-transform:uppercase;letter-spacing:0.06em;">
          ${chargerName} &middot; ${escapeHtml(info.tag)}
        </p>
        <p style="margin:0;font-size:14px;color:#333;line-height:1.6;">${info.blurb}</p>
      `, { padding: '0 32px 20px' })
    : row(`
        <p style="margin:0;font-size:14px;color:#333;line-height:1.6;">Not sure which charger's right for you yet? No problem — our team will help you choose the best fit on your virtual survey, at no extra cost.</p>
      `, { padding: '0 32px 20px' });

  const includedExtra = info && info.extra
    ? `<li style="padding:4px 0;">${escapeHtml(info.extra)}</li>`
    : '';

  const whatsappText = encodeURIComponent(
    `Hi EV Monkey, I'd like to book my virtual survey${chargerName ? ` for the ${charger}` : ''}.`
  );
  const whatsappLink = `https://wa.me/${WHATSAPP_DIGITS}?text=${whatsappText}`;

  const flashSaleText = encodeURIComponent("Hi EV Monkey, I'd like to claim my 13% off flash sale discount!");
  const flashSaleLink = `https://wa.me/${WHATSAPP_DIGITS}?text=${flashSaleText}`;

  const body = `
    ${row(`
      <p style="margin:0 0 6px;font-size:20px;font-weight:900;color:${BLACK};">Hi ${firstName} 👋</p>
      <p style="margin:0;font-size:15px;color:#333;line-height:1.6;">Thanks for getting in touch! Here's your instant price estimate:</p>
    `, { padding: '28px 32px 16px' })}

    ${row(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${OFFWHITE};border:1.5px solid #dff0e2;border-radius:12px;">
        <tr><td style="padding:22px 24px;text-align:center;">
          <div style="font-size:36px;font-weight:900;color:${FOREST};line-height:1.1;">${priceHtml}</div>
          <div style="font-size:13px;font-weight:700;color:#5a7a63;margin-top:4px;">${priceCaption}</div>
        </td></tr>
      </table>
    `, { padding: '0 32px 4px' })}

    ${reinforcementRow}

    ${row(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:16px 18px;background:#ffffff;border:1px solid #eee;border-radius:10px;">
          <p style="margin:0 0 8px;font-size:11px;font-weight:800;color:${FOREST};text-transform:uppercase;letter-spacing:0.08em;">What's included</p>
          <ul style="margin:0;padding:0 0 0 18px;font-size:13px;color:#444;line-height:1.5;">
            <li style="padding:4px 0;">NICEIC-certified wiring &amp; Part P certification</li>
            <li style="padding:4px 0;">Up to 10m cable run included</li>
            ${includedExtra}
            <li style="padding:4px 0;">2-year workmanship guarantee</li>
            <li style="padding:4px 0;">Full setup and handover</li>
          </ul>
        </td></tr>
      </table>
    `, { padding: '0 32px 20px' })}

    ${row(`
      <p style="margin:0;font-size:12px;color:#888;line-height:1.6;">
        This estimate assumes our basic installation requirements are met: private off-street parking, up to 10 metres of cable run, and a modern consumer unit that doesn't need upgrading. <strong>This is an instant estimate only</strong> — your final, fixed price is confirmed following a full quotation and virtual survey, so there are never any surprises on the day.
      </p>
    `, { padding: '0 32px 20px' })}

    ${row(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee;">
        <tr><td style="padding:18px 0 4px;">
          <p style="margin:0 0 4px;font-size:13px;color:#333;"><span style="color:${NEON};background:${BLACK};border-radius:4px;padding:1px 5px;font-size:11px;font-weight:800;">⭐ 5-STAR</span> rated on Google &amp; Checkatrade</p>
          <p style="margin:0 0 4px;font-size:13px;color:#333;">Most customers are installed within the week</p>
          <p style="margin:0;font-size:13px;color:#333;">Local competitive price guarantee</p>
        </td></tr>
      </table>
    `, { padding: '0 32px 24px' })}

    ${row(`
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
        <tr><td style="border-radius:10px;background:${NEON};">
          <a href="${whatsappLink}" style="display:block;padding:15px 28px;font-size:15px;font-weight:900;color:${BLACK};text-decoration:none;font-family:Arial,Helvetica,sans-serif;">Book my virtual survey on WhatsApp ⚡</a>
        </td></tr>
      </table>
    `, { padding: '0 32px 32px', align: 'center' })}

    ${row(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${DEEP};border-radius:12px;">
        <tr><td style="padding:20px 22px;text-align:center;">
          <p style="margin:0 0 6px;font-size:12px;font-weight:800;color:${NEON};text-transform:uppercase;letter-spacing:0.08em;">🎉 Surprise</p>
          <p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#ffffff;line-height:1.5;">We're currently running a <strong style="color:${NEON};">13% off</strong> flash sale for new customers.</p>
          <a href="${flashSaleLink}" style="display:inline-block;padding:12px 22px;background:${NEON};color:${BLACK};font-size:14px;font-weight:900;text-decoration:none;border-radius:8px;font-family:Arial,Helvetica,sans-serif;">Claim my 13% off ⚡</a>
        </td></tr>
      </table>
    `, { padding: '0 32px 32px' })}
  `;

  return wrapEmail(body);
}

function buildIneligibleEmail(firstName) {
  const body = `
    ${row(`
      <p style="margin:0 0 6px;font-size:20px;font-weight:900;color:${BLACK};">Hi ${firstName},</p>
      <p style="margin:0;font-size:15px;color:#333;line-height:1.6;">Thanks for getting in touch about an EV charger installation.</p>
    `, { padding: '28px 32px 16px' })}

    ${row(`
      <p style="margin:0;font-size:14px;color:#333;line-height:1.6;">
        Based on what you've told us, we're only able to install where there's private off-street parking (a driveway, garage or carport), so we're not able to give you a price estimate right now.
      </p>
    `, { padding: '0 32px 20px' })}

    ${row(`
      <p style="margin:0;font-size:14px;color:#333;line-height:1.6;">
        If that's changed, or we've misunderstood your situation, just reply to this email or WhatsApp us on <strong>${WHATSAPP_DISPLAY}</strong> and we'll take another look.
      </p>
    `, { padding: '0 32px 28px' })}
  `;
  return wrapEmail(body);
}

// Small helper: one full-width table row with inner padding (keeps every
// email client, Outlook included, laying things out the same way).
function row(innerHtml, opts) {
  opts = opts || {};
  const align = opts.align || 'left';
  return `<tr><td style="padding:${opts.padding || '0 32px'};text-align:${align};">${innerHtml}</td></tr>`;
}

function wrapEmail(bodyRowsHtml) {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:${OFFWHITE};font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${OFFWHITE};padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.06);">
        <tr><td style="background:${DEEP};padding:20px 32px;text-align:center;">
          <img src="${LOGO_URL}" width="40" height="40" alt="EV Monkey" style="display:inline-block;vertical-align:middle;border:0;">
          <span style="display:inline-block;vertical-align:middle;margin-left:8px;font-size:18px;font-weight:900;color:#ffffff;font-family:Arial,Helvetica,sans-serif;">EV<span style="color:${NEON};">Monkey</span></span>
        </td></tr>
        ${bodyRowsHtml}
        <tr><td style="background:${OFFWHITE};padding:18px 32px;text-align:center;border-top:1px solid #e5eee6;">
          <p style="margin:0 0 4px;font-size:12px;color:#888;">EV Monkey — Home EV Charger Installation, South East</p>
          <p style="margin:0;font-size:12px;color:#888;">No monkey business. &middot; <a href="${SITE_URL}" style="color:${FOREST};">evmonkey.co.uk</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
