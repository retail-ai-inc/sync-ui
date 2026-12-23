import { act, renderHook, waitFor } from '@testing-library/react';
import { getTableSchema } from '@/services/ant-design-pro/sync';
import { useTableFields } from './useTableFields';

jest.mock('@/services/ant-design-pro/sync', () => ({ getTableSchema: jest.fn() }));

const schema = jest.mocked(getTableSchema);
const request = {
  connection: {
    host: 'db.test',
    port: '3306',
    user: 'user',
    password: '********',
    database: 'app',
  },
  sourceType: 'mysql',
  taskId: '8',
  role: 'source',
};
const response = { success: true, data: { fields: [{ name: 'id', type: 'int' }] } };
beforeEach(() => {
  schema.mockReset();
});

it('probes at most three tables in parallel and reuses results for the same connection', async () => {
  const tables = ['a', 'b', 'c', 'd', 'e'];
  const finish: Array<() => void> = [];
  schema.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish.push(() => resolve(response));
      }),
  );
  const { result, rerender } = renderHook((names) => useTableFields(request, names), {
    initialProps: tables,
  });
  expect(schema).toHaveBeenCalledTimes(3);
  await act(async () => finish.splice(0).forEach((done) => done()));
  expect(schema).toHaveBeenCalledTimes(5);
  expect(result.current.fields.size).toBe(3);
  await act(async () => finish.splice(0).forEach((done) => done()));
  rerender(['e', 'd']);
  expect(schema).toHaveBeenCalledTimes(5);
  expect(result.current.fields.get('d')).toEqual(response.data.fields);
});

it('discards a late response and cached fields after the connection changes', async () => {
  let finish!: () => void;
  schema
    .mockResolvedValueOnce(response)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(response);
        }),
    )
    .mockResolvedValue({ success: true, data: { fields: null } });
  const tables = ['items', 'archive'];
  const { result, rerender } = renderHook((params) => useTableFields(params, tables), {
    initialProps: request,
  });
  await waitFor(() => expect(result.current.fields.has('items')).toBe(true));
  rerender({ ...request, connection: { ...request.connection, host: 'other.test' } });
  expect(schema.mock.calls[1][1]?.aborted).toBe(true);
  await act(async () => finish());
  expect(schema).toHaveBeenCalledTimes(4);
  expect(result.current.fields.get('items')).toEqual([]);
  expect(result.current.fields.get('archive')).toEqual([]);
});

it('keeps successful probes and retries only unavailable fields', async () => {
  const tables = ['users', 'orders'];
  schema
    .mockResolvedValueOnce(response)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue(response);
  const { result } = renderHook(() => useTableFields(request, tables));
  await waitFor(() => expect(result.current.fields.get('orders')).toBeNull());
  await act(async () => result.current.retry());
  expect(schema.mock.calls.map(([params]) => params.tableName)).toEqual([
    'users',
    'orders',
    'orders',
  ]);
  expect(result.current.fields.get('orders')).toEqual(response.data.fields);
});

it('skips intermediate pattern matches and aborts work when the wizard closes', () => {
  jest.useFakeTimers();
  try {
    schema.mockImplementation(() => new Promise(() => {}));
    const { rerender, unmount } = renderHook((tables) => useTableFields(request, tables, 300), {
      initialProps: ['all', 'items'],
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    rerender(['items']);
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(schema).toHaveBeenCalledTimes(1);
    expect(schema.mock.calls[0][0]).toEqual({ ...request, tableName: 'items' });
    unmount();
    expect(schema.mock.calls[0][1]?.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
