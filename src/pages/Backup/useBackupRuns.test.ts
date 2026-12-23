import { act, renderHook } from '@testing-library/react';
import { executeBackup, getBackupStatus } from '@/services/ant-design-pro/backup';
import { useBackupRuns } from './useBackupRuns';

jest.mock('@umijs/max', () => ({
  useIntl: () => ({ formatMessage: ({ id }: { id: string }) => id }),
}));
jest.mock('antd', () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));
jest.mock('@/services/ant-design-pro/backup', () => ({
  executeBackup: jest.fn(),
  getBackupStatus: jest.fn(),
}));

const execute = jest.mocked(executeBackup);
const status = jest.mocked(getBackupStatus);
const tick = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  jest.useFakeTimers();
  execute.mockReset().mockImplementation(async (id) => 'opaque/' + id);
  status.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
});

it('prevents duplicate execution and tracks concurrent jobs independently until completion', async () => {
  const reload = jest.fn();
  const { result, unmount } = renderHook(() => useBackupRuns(reload));
  status
    .mockResolvedValueOnce({ status: 'pending' })
    .mockResolvedValueOnce({ status: 'failed' })
    .mockResolvedValue({ status: 'completed' });
  await act(async () => {
    await Promise.all([
      result.current.runJobNow('2'),
      result.current.runJobNow('2'),
      result.current.runJobNow('3'),
    ]);
  });
  expect(execute).toHaveBeenCalledTimes(2);
  expect([...result.current.runningTasks]).toEqual(['2', '3']);
  await tick(3000);
  expect([...result.current.runningTasks]).toEqual(['2']);
  expect(reload).toHaveBeenCalledTimes(1);
  await tick(3000);
  expect(status.mock.calls.map(([id]) => id)).toEqual(['opaque/2', 'opaque/3', 'opaque/2']);
  expect(result.current.runningTasks.size).toBe(0);
  expect(reload).toHaveBeenCalledTimes(2);
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});

it('backs off after a transport error and cancels polling when the page closes', async () => {
  const { result, unmount } = renderHook(() => useBackupRuns(jest.fn()));
  status.mockRejectedValueOnce(new Error()).mockResolvedValue({ status: 'running' });
  await act(async () => result.current.runJobNow('9'));
  await tick(6000);
  expect(status).toHaveBeenCalledTimes(1);
  await tick(3000);
  expect(status).toHaveBeenCalledTimes(2);
  unmount();
  expect(execute.mock.calls[0][1].aborted).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

it('does not restart polling after an in-flight request finishes on a closed page', async () => {
  let finish!: () => void;
  status.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ status: 'running' });
      }),
  );
  const { result, unmount } = renderHook(() => useBackupRuns(jest.fn()));
  await act(async () => result.current.runJobNow('4'));
  await tick(3000);
  unmount();
  await act(async () => finish());
  await tick(30000);
  expect(status).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('stops watching an unavailable status and refreshes the list once', async () => {
  const reload = jest.fn();
  status.mockResolvedValue(null);
  const { result, unmount } = renderHook(() => useBackupRuns(reload));
  await act(async () => result.current.runJobNow('8'));
  await tick(30000);
  expect(status).toHaveBeenCalledTimes(1);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(result.current.runningTasks.size).toBe(0);
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});
