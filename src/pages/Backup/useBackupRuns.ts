import { useEffect, useRef, useState } from 'react';
import { message } from 'antd';
import { useIntl } from '@umijs/max';
import { executeBackup, getBackupStatus } from '@/services/ant-design-pro/backup';

interface Run {
  controller: AbortController;
  timer?: ReturnType<typeof setTimeout>;
  deadline?: ReturnType<typeof setTimeout>;
}

function cancel(run: Run) {
  clearTimeout(run.timer);
  clearTimeout(run.deadline);
  run.controller.abort();
}

export function useBackupRuns(reload: () => void) {
  const intl = useIntl();
  const active = useRef(new Map<string, Run>());
  const [runningTasks, setRunningTasks] = useState(new Set<string>());
  const text = (key: string) => intl.formatMessage({ id: 'pages.backup.messages.' + key });

  useEffect(() => {
    const runs = active.current;
    return () => {
      runs.forEach(cancel);
      runs.clear();
    };
  }, []);

  const stopWatching = (jobId: string) => {
    const run = active.current.get(jobId);
    if (!run) return;
    cancel(run);
    active.current.delete(jobId);
    setRunningTasks(new Set(active.current.keys()));
  };

  const runJobNow = async (jobId: string) => {
    if (active.current.has(jobId)) return;
    const run: Run = { controller: new AbortController() };
    const { signal } = run.controller;
    active.current.set(jobId, run);
    setRunningTasks(new Set(active.current.keys()));

    // The task ID is opaque. A refresh or another job finishing cannot clear this run.
    try {
      const taskId = await executeBackup(jobId, signal);
      if (signal.aborted) return;
      message.success(text('taskRunning'));
      const statusUnavailable = () => {
        stopWatching(jobId);
        // Losing the status does not establish that the export failed.
        message.warning(text('taskStatusFailed'));
        reload();
      };
      const poll = async () => {
        try {
          const result = await getBackupStatus(taskId, signal);
          if (signal.aborted) return;
          if (!result) {
            statusUnavailable();
          } else if (result.status === 'completed' || result.status === 'failed') {
            stopWatching(jobId);
            if (result.status === 'completed') message.success(text('taskCompleted'));
            else message.error(result.message || text('taskFailed'));
            reload();
          } else {
            run.timer = setTimeout(poll, 3000);
          }
        } catch {
          if (!signal.aborted) run.timer = setTimeout(poll, 6000);
        }
      };
      run.timer = setTimeout(poll, 3000);
      run.deadline = setTimeout(statusUnavailable, 30 * 60 * 1000);
    } catch {
      if (signal.aborted) return;
      stopWatching(jobId);
      message.error(text('taskFailed'));
    }
  };

  return { runningTasks, runJobNow, stopWatching };
}
