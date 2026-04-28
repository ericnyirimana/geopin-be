import { parsePagination, paginated } from '../utils/pagination';
import { streamCsv } from '../utils/csv';
import { Response } from 'express';

describe('pagination utils', () => {
  it('defaults to page 1 and pageSize 20', () => {
    const result = parsePagination({});
    expect(result).toMatchObject({ page: 1, pageSize: 20, skip: 0, take: 20 });
  });

  it('calculates skip correctly', () => {
    const result = parsePagination({ page: '3', limit: '10' });
    expect(result).toMatchObject({ page: 3, pageSize: 10, skip: 20, take: 10 });
  });

  it('clamps pageSize to 100 max', () => {
    const result = parsePagination({ limit: '999' });
    expect(result.pageSize).toBe(100);
  });

  it('clamps page to 1 min', () => {
    const result = parsePagination({ page: '-5' });
    expect(result.page).toBe(1);
  });

  it('paginated wraps data with metadata', () => {
    const params = parsePagination({ page: '2', limit: '5' });
    const result = paginated(['a', 'b'], 20, params);
    expect(result).toEqual({ data: ['a', 'b'], total: 20, page: 2, pageSize: 5 });
  });
});

describe('streamCsv util', () => {
  it('writes headers and rows to response', () => {
    const writes: string[] = [];
    const res = {
      setHeader: jest.fn(),
      write: (chunk: string) => writes.push(chunk),
      end: jest.fn(),
    } as unknown as Response;

    streamCsv(res, 'test.csv', ['id', 'name'], [
      { id: '1', name: 'Alice' },
      { id: '2', name: 'Bob, the Builder' },
    ]);

    expect(writes[0]).toBe('id,name\n');
    expect(writes[1]).toBe('1,Alice\n');
    expect(writes[2]).toBe('2,"Bob, the Builder"\n');
    expect(res.end).toHaveBeenCalled();
  });
});
