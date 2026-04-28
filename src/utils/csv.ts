import { Response } from 'express';

type Row = Record<string, string | number | boolean | null | undefined>;

export function streamCsv(res: Response, filename: string, headers: string[], rows: Row[]): void {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  // Write header row
  res.write(headers.join(',') + '\n');

  // Write data rows
  for (const row of rows) {
    const line = headers
      .map((h) => {
        const val = row[h] ?? '';
        const str = String(val).replace(/"/g, '""');
        return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
      })
      .join(',');
    res.write(line + '\n');
  }

  res.end();
}
