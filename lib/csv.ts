/**
 * CSV building and download. Spreadsheet programs run a cell as a formula
 * when its text starts with = + - @ (or a tab / carriage return), so any
 * TEXT cell starting that way (after optional spaces) gets a leading
 * apostrophe, which spreadsheets show as plain text. Numbers are written as
 * numbers and are never altered, so a real loss such as -0.40 stays numeric.
 */
export type Cell = string | number | null | undefined;

const FORMULA_START = /^[\s]*[=+\-@\t\r]/;

/** Make one text cell safe against formula injection. */
export function protectText(s: string): string {
  return FORMULA_START.test(s) ? `'${s}` : s;
}

/** One CSV field: guarded, then quoted if it holds a comma, quote or newline. */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return "";
  const text = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : protectText(v);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows to CSV text with a UTF-8 byte-order mark (so Excel reads ñ, é, … correctly). */
export function toCsv(rows: Cell[][]): string {
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Save `text` as a file in the browser. */
export function downloadCsv(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
