type CsvCell = string | number | boolean | null | undefined;

function sanitizeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Prevent CSV formula execution when opened in spreadsheet software.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsvContent(headers: string[], rows: CsvCell[][]): string {
  const headerLine = headers.map((cell) => sanitizeCsvCell(cell)).join(",");
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(","));
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}

export function downloadCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  const content = buildCsvContent(headers, rows);
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
