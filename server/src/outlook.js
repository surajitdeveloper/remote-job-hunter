import nodemailer from 'nodemailer';
import { getSettings } from './settings.js';
import { readJson, writeJson, addLog } from './store.js';

/*
 * Two ways to send from Outlook:
 *  - graph: Microsoft Graph with a one-time device-code sign-in (works for outlook.com/hotmail
 *    and Microsoft 365). Needs a free Azure app registration — see README.
 *  - smtp:  smtp-mail.outlook.com with an app password. Simpler, but Microsoft is retiring
 *    password-based SMTP for many accounts, so Graph is the reliable choice.
 */

const SCOPE = 'offline_access User.Read Mail.Send';
const authBase = (tenant) => `https://login.microsoftonline.com/${tenant || 'common'}/oauth2/v2.0`;

let pending = null; // { userCode, verificationUri, message, expiresAt, status, error }

async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

const getToken = () => readJson('outlook-token.json', null);
const saveToken = (t) => writeJson('outlook-token.json', t);

export async function startDeviceLogin() {
  const { clientId, tenant } = getSettings().outlook;
  if (!clientId) throw new Error('Add your Azure app Client ID first (Settings → Outlook). See README for the 3-minute setup.');
  const { ok, data } = await postForm(`${authBase(tenant)}/devicecode`, { client_id: clientId, scope: SCOPE });
  if (!ok) throw new Error(data.error_description || data.error || 'Could not start Microsoft sign-in');

  pending = {
    userCode: data.user_code,
    verificationUri: data.verification_uri,
    message: data.message,
    expiresAt: Date.now() + data.expires_in * 1000,
    status: 'waiting',
  };
  pollDeviceLogin(clientId, tenant, data.device_code, data.interval || 5);
  return pending;
}

async function pollDeviceLogin(clientId, tenant, deviceCode, interval) {
  const login = pending;
  while (login === pending && Date.now() < login.expiresAt) {
    await new Promise((r) => setTimeout(r, interval * 1000));
    const { ok, data } = await postForm(`${authBase(tenant)}/token`, {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      client_id: clientId,
      device_code: deviceCode,
    });
    if (ok) {
      const account = await graphMe(data.access_token).catch(() => null);
      saveToken({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: Date.now() + (data.expires_in - 120) * 1000,
        account,
      });
      login.status = 'done';
      addLog(`Outlook connected as ${account?.mail || account?.userPrincipalName || 'your account'}`);
      return;
    }
    if (data.error === 'authorization_pending') continue;
    if (data.error === 'slow_down') {
      interval += 5;
      continue;
    }
    login.status = 'error';
    login.error = data.error_description || data.error;
    return;
  }
  if (login.status === 'waiting') login.status = 'expired';
}

export const deviceLoginStatus = () => pending;

async function graphMe(accessToken) {
  const res = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Graph /me ${res.status}`);
  return res.json();
}

async function accessToken() {
  const token = getToken();
  if (!token?.refreshToken) throw new Error('Outlook is not connected — sign in under Settings → Outlook.');
  if (Date.now() < token.expiresAt) return token.accessToken;
  const { clientId, tenant } = getSettings().outlook;
  const { ok, data } = await postForm(`${authBase(tenant)}/token`, {
    grant_type: 'refresh_token',
    client_id: clientId,
    refresh_token: token.refreshToken,
    scope: SCOPE,
  });
  if (!ok) throw new Error(`Outlook sign-in expired (${data.error_description || data.error}). Reconnect in Settings.`);
  saveToken({
    ...token,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || token.refreshToken,
    expiresAt: Date.now() + (data.expires_in - 120) * 1000,
  });
  return data.access_token;
}

export function outlookStatus() {
  const s = getSettings().outlook;
  if (s.method === 'smtp') {
    return { method: 'smtp', connected: Boolean(s.smtpUser && s.smtpPass), account: s.smtpUser || null };
  }
  if (s.method === 'gmail') {
    return { method: 'gmail', connected: Boolean(s.gmailUser && s.gmailPass), account: s.gmailUser || null };
  }
  const t = getToken();
  return {
    method: 'graph',
    clientIdSet: Boolean(s.clientId),
    connected: Boolean(t?.refreshToken),
    account: t?.account?.mail || t?.account?.userPrincipalName || null,
    pending: pending && pending.status === 'waiting' ? pending : null,
  };
}

export function disconnectOutlook() {
  pending = null;
  saveToken(null);
}

/**
 * @param {{to:string, subject:string, text:string, replyTo?:string, attachments?:{name:string, contentType:string, content:Buffer}[]}} msg
 */
export async function sendEmail(msg) {
  const s = getSettings().outlook;
  const attachments = msg.attachments || [];

  if (s.method === 'gmail') {
    if (!s.gmailUser || !s.gmailPass) throw new Error('Gmail email/app password not set.');
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: s.gmailUser, pass: s.gmailPass },
    });
    await transport.sendMail({
      from: s.gmailUser,
      to: msg.to,
      replyTo: msg.replyTo,
      subject: msg.subject,
      text: msg.text,
      attachments: attachments.map((a) => ({ filename: a.name, content: a.content, contentType: a.contentType })),
    });
    return;
  }

  if (s.method === 'smtp') {
    if (!s.smtpUser || !s.smtpPass) throw new Error('Outlook SMTP email/app password not set.');
    const transport = nodemailer.createTransport({
      host: 'smtp-mail.outlook.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: s.smtpUser, pass: s.smtpPass },
    });
    await transport.sendMail({
      from: s.smtpUser,
      to: msg.to,
      replyTo: msg.replyTo,
      subject: msg.subject,
      text: msg.text,
      attachments: attachments.map((a) => ({ filename: a.name, content: a.content, contentType: a.contentType })),
    });
    return;
  }

  const token = await accessToken();
  const res = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        subject: msg.subject,
        body: { contentType: 'Text', content: msg.text },
        toRecipients: [{ emailAddress: { address: msg.to } }],
        ...(msg.replyTo ? { replyTo: [{ emailAddress: { address: msg.replyTo } }] } : {}),
        attachments: attachments.map((a) => ({
          '@odata.type': '#microsoft.graph.fileAttachment',
          name: a.name,
          contentType: a.contentType,
          contentBytes: a.content.toString('base64'),
        })),
      },
      saveToSentItems: true,
    }),
  });
  if (res.status !== 202 && !res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Outlook send failed (${res.status}): ${data?.error?.message || 'unknown error'}`);
  }
}
