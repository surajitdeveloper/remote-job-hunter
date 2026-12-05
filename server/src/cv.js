import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
// Import the lib file directly: pdf-parse's index.js runs a debug self-test when imported.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { CV_DIR, readJson, writeJson } from './store.js';

const ALLOWED = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
};

export async function extractText(buffer, ext) {
  if (ext === '.pdf') return (await pdfParse(buffer)).text;
  if (ext === '.docx') return (await mammoth.extractRawText({ buffer })).value;
  return buffer.toString('utf8');
}

export async function saveCv(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED[ext]) throw new Error('Upload your CV as PDF, DOCX, TXT or MD');
  const text = (await extractText(file.buffer, ext)).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 100) throw new Error('Could not read text from this CV (is it a scanned image?). Try a text-based PDF or DOCX.');

  for (const f of fs.readdirSync(CV_DIR)) fs.unlinkSync(path.join(CV_DIR, f));
  const stored = path.join(CV_DIR, `cv${ext}`);
  fs.writeFileSync(stored, file.buffer);

  const info = {
    fileName: file.originalname,
    mimeType: ALLOWED[ext],
    storedAs: path.basename(stored),
    size: file.size,
    text,
    uploadedAt: new Date().toISOString(),
  };
  writeJson('cv.json', info);
  return info;
}

export function getCv() {
  const info = readJson('cv.json', null);
  if (!info) return null;
  const file = path.join(CV_DIR, info.storedAs);
  return fs.existsSync(file) ? { ...info, path: file } : null;
}

export function deleteCv() {
  for (const f of fs.readdirSync(CV_DIR)) fs.unlinkSync(path.join(CV_DIR, f));
  writeJson('cv.json', null);
}

/** Attachment payload for email. */
export function cvAttachment() {
  const cv = getCv();
  if (!cv) return null;
  const ext = path.extname(cv.storedAs);
  const niceName = (cv.fileName || `CV${ext}`).replace(/[^\w.\- ]+/g, '');
  return { name: niceName, contentType: cv.mimeType, content: fs.readFileSync(cv.path) };
}
