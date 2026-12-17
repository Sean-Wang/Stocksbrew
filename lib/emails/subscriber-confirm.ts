/**
 * The confirmation email for the no-account morning email (lib/email-subscribers.ts). Drawn in the backend/mail kit's
 * look (backend/mail/theme.py, kit.render): the app's Studio page with Night for dark mode, hairlines, one ink button.
 */

import { confirmHeadline, whenLine } from "@/lib/email-capture-copy";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://")
  ? process.env.NEXT_PUBLIC_APP_URL!.replace(/\/$/, "")
  : "https://www.stocksbrew.online";
const CONTACT_EMAIL = process.env.STOCKSBREW_CONTACT_EMAIL ?? "tomartarun2001@gmail.com";

// backend/mail/theme.py, baked to hex: email clients cannot read CSS custom properties.
const PAGE = "#ffffff";
const INK = "#171b20";
const BODY = "#343a40";
const MUTED = "#5f676d";
const DIVIDER = "#e6e8e8";
const ACTION = "#1c2124";
const ACTION_FG = "#ffffff";
const FONT = "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Arial,sans-serif";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** The confirm page's link; with `add`, the link that adds that one stock to a confirmed record. */
export function confirmUrl(id: string, token: string, add?: string): string {
  return `${APP_URL}/email/confirm?${new URLSearchParams({ s: id, t: token, ...(add ? { a: add } : {}) }).toString()}`;
}

/**
 * The confirmation, or with `add` the one-stock version a confirmed address gets when a signup asks for a new stock:
 * the form takes any address, so a stock joins a confirmed list only from a click in that inbox.
 */
export function buildSubscriberConfirmEmail(params: { tickers: readonly string[]; confirmUrl: string; add?: string }): { subject: string; html: string; text: string } {
  const add = params.add;
  const subject = add ? `Add ${add} to your morning email?` : "Confirm your email from stocksbrew";
  // The same promise as the form (lib/email-capture-copy.ts): before the open, only on days something happens.
  const headline = add ? `Add ${add} to your morning email?` : confirmHeadline(params.tickers);
  const line = add ? whenLine([add]) : whenLine(params.tickers);
  const button = add ? `Add ${add}` : "Confirm my email";
  const ignore = add ? "Didn't ask for this? Ignore it and nothing changes." : "Didn't ask for this? Ignore it and you won't hear from us.";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>${esc(subject)}</title>
<!--[if mso]><style>* { font-family:Arial,sans-serif !important; }</style><![endif]-->
<style>
  @font-face { font-family:Geist; src:url(${APP_URL}/email/geist.woff2) format('woff2'); font-weight:100 900; font-style:normal; }
</style>
<style>
  @media only screen and (max-width:620px) {
    .sb-pad { padding-left:20px !important; padding-right:20px !important; }
    .sbh1 { font-size:27px !important; }
    .sbbtn { width:100% !important; }
  }
  @media (prefers-color-scheme: dark) {
    .sbp { background:#121619 !important; }
    .sbmark { background:#eff2f5 !important; }
    .sbi { color:#eff2f5 !important; }
    .sbt { color:#d3d9de !important; }
    .sbm { color:#a1aab3 !important; }
    .sbe { border-color:#2f373e !important; }
    .sba { background:#e6eff4 !important; }
    .sbaf { color:#162125 !important; }
  }
</style>
</head>
<body class="sbp" style="margin:0;padding:0;background:${PAGE};font-family:${FONT};color:${BODY}">
<div style="display:none;font-size:0;line-height:0;max-height:0;overflow:hidden;opacity:0;color:${PAGE}">${esc(line)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="sbp" bgcolor="${PAGE}" style="background:${PAGE}">
<tr><td align="center" style="padding:0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
    <tr><td class="sb-pad" style="padding:22px 24px 0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td class="sbi sbe" style="padding:0 0 18px;border-bottom:1px solid ${DIVIDER};font-family:${FONT};font-size:18px;font-weight:600;letter-spacing:-0.03em;color:${INK}">
          <img class="sbmark" src="${APP_URL}/email/mark.png" width="22" height="22" alt="" style="width:22px;height:22px;padding:2px;vertical-align:-7px;margin-right:6px;border-radius:7px" />stocksbrew
        </td>
      </tr></table>
    </td></tr>
    <tr><td class="sb-pad" style="padding:28px 24px 34px;font-family:${FONT}">
      <h1 class="sbi sbh1" style="margin:0 0 14px;font-size:30px;line-height:1.14;font-weight:600;letter-spacing:-0.035em;color:${INK}">${esc(headline)}</h1>
      <p class="sbt" style="margin:0;font-size:16px;line-height:1.55;color:${BODY}">${esc(line)}</p>
      <table role="presentation" class="sbbtn" cellpadding="0" cellspacing="0" style="margin:28px 0 4px"><tr>
        <td class="sba" align="center" bgcolor="${ACTION}" style="border-radius:10px;background:${ACTION}">
          <a class="sbaf" href="${esc(params.confirmUrl)}" style="display:block;padding:14px 24px;font-size:16px;line-height:1.25;font-weight:600;color:${ACTION_FG};text-decoration:none;border-radius:10px">${esc(button)}</a>
        </td>
      </tr></table>
    </td></tr>
    <tr><td class="sb-pad" style="padding:0 24px 28px;font-family:${FONT}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="sbe" style="border-top:1px solid ${DIVIDER};padding:18px 0 0">
        <p class="sbm" style="margin:0 0 6px;font-size:13px;line-height:1.6;color:${MUTED}">${esc(ignore)}</p>
        <p class="sbm" style="margin:0;font-size:13px;line-height:1.6;color:${MUTED}">Research to help you decide, not investment advice.<br />stocksbrew &middot; <a class="sbm" href="mailto:${esc(CONTACT_EMAIL)}" style="color:${MUTED};text-decoration:underline">${esc(CONTACT_EMAIL)}</a></p>
      </td></tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  const text = `${headline}\n\n${line}\n\n${button}: ${params.confirmUrl}\n\n--\n${ignore}\nResearch to help you decide, not investment advice. stocksbrew · ${CONTACT_EMAIL}`;
  return { subject, html, text };
}
