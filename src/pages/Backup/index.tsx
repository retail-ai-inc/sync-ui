import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Button,
  Dropdown,
  Empty,
  Input,
  Modal,
  Space,
  Switch,
  Table,
  Tooltip,
  message,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  FolderOpenOutlined,
  MoreOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useAccess, useIntl } from '@umijs/max';
import dayjs from 'dayjs';
import type { ColumnsType } from 'antd/es/table';
import {
  Chip,
  CountFilter,
  Endpoint,
  EngineTag,
  PageHeader,
  Panel,
  RecordName,
  StatusBadge,
  Timestamp,
} from '@/components/ui';
import { brand } from '@/theme';
import {
  changeBackupStatus,
  deleteBackup,
  fetchBackupList,
} from '@/services/ant-design-pro/backup';
import { toJob, filterJobs, type BackupJob, type JobStatus } from './jobs';
import { describeSchedule } from './schedule';
import { useBackupRuns } from './useBackupRuns';
import BackupForm from './BackupForm';

type View = 'all' | 'enabled' | 'paused' | 'failed';

const inView = (job: BackupJob, view: View) =>
  view === 'all' ||
  (view === 'enabled' && job.status === 'enabled') ||
  (view === 'paused' && (job.status === 'paused' || job.status === 'disabled')) ||
  (view === 'failed' && job.lastExecution?.status === 'failed');

const JobList: React.FC = () => {
  const intl = useIntl();
  const { canAdmin } = useAccess();
  const [jobs, setJobs] = useState<BackupJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [editor, setEditor] = useState<{ job?: BackupJob }>();
  const [searchText, setSearchText] = useState('');
  const [view, setView] = useState<View>('all');
  const filteredJobs = useMemo(
    () => filterJobs(jobs, searchText).filter((job) => inView(job, view)),
    [jobs, searchText, view],
  );
  const count = (name: View) => jobs.filter((job) => inView(job, name)).length;
  const listRequest = useRef<AbortController>();
  const fetchJobs = useCallback(
    async (refresh = false) => {
      listRequest.current?.abort();
      const controller = new AbortController();
      listRequest.current = controller;
      setLoading(true);
      try {
        const data = await fetchBackupList(controller.signal);
        if (controller.signal.aborted) return;
        setJobs(data.map(toJob));
        if (refresh)
          message.success(intl.formatMessage({ id: 'pages.backup.messages.refreshSuccess' }));
      } catch {
        if (!controller.signal.aborted)
          message.error(intl.formatMessage({ id: 'pages.backup.messages.fetchFailed' }));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [intl],
  );

  useEffect(() => {
    fetchJobs();
    return () => listRequest.current?.abort();
  }, [fetchJobs]);

  const { runningTasks, runJobNow, stopWatching } = useBackupRuns(fetchJobs);

  const handleDeleteJob = async (jobId: string) => {
    try {
      await deleteBackup(jobId);
      stopWatching(jobId);
      message.success(intl.formatMessage({ id: 'pages.backup.messages.taskDeleted' }));
      setJobs((current) => current.filter((job) => job.id !== jobId));
      await fetchJobs();
    } catch {
      message.error('Could not delete the workflow.');
    }
  };

  const toggleJobStatus = async (jobId: string, currentStatus: JobStatus) => {
    const pause = currentStatus === 'enabled';
    try {
      await changeBackupStatus(jobId, pause ? 'pause' : 'resume');
      message.success(
        intl.formatMessage({
          id: pause ? 'pages.backup.messages.taskPaused' : 'pages.backup.messages.taskEnabled',
        }),
      );
      await fetchJobs();
    } catch {
      message.error('Could not change the workflow status.');
    }
  };

  const openFiles = (job: BackupJob) => {
    if (!job.destination.gcsPath) {
      message.error(intl.formatMessage({ id: 'pages.backup.messages.noGcsPath' }));
      return;
    }
    const gcsPath = job.destination.gcsPath;
    const match = gcsPath.match(/^gs:\/\/([^/]+)\/?(.*)$/);
    if (!match) {
      message.error(intl.formatMessage({ id: 'pages.backup.messages.invalidGcsPath' }));
      return;
    }
    const segments = [match[1], ...match[2].split('/').filter(Boolean)];
    const path = segments.map(encodeURIComponent).join('/');
    window.open(
      'https://console.cloud.google.com/storage/browser/' + path,
      '_blank',
      'noopener,noreferrer',
    );
  };
  /** What a run of this job actually did, as a word plus a colour. */
  const executionStatus = (record: BackupJob) => {
    if (runningTasks.has(record.id) || record.lastExecution?.status === 'running') {
      return {
        status: 'running',
        label: intl.formatMessage({ id: 'pages.backup.status.running' }),
      };
    }
    if (record.lastExecution?.status === 'unknown') return { status: '', label: 'Unknown' };
    if (!record.lastExecution?.status) {
      return { status: '', label: intl.formatMessage({ id: 'pages.backup.status.notRun' }) };
    }
    if (record.lastExecution.status === 'success') {
      return {
        status: 'success',
        label: intl.formatMessage({ id: 'pages.backup.status.success' }),
      };
    }
    if (record.lastExecution.status === 'failed') {
      return { status: 'failed', label: intl.formatMessage({ id: 'pages.backup.status.failed' }) };
    }
    return { status: '', label: intl.formatMessage({ id: 'pages.backup.status.notRun' }) };
  };
  const confirm = (
    title: string,
    record: BackupJob,
    content: string,
    okText: string,
    onOk: () => Promise<unknown>,
    danger = false,
  ) =>
    Modal.confirm({
      title,
      content: (
        <span style={{ color: brand.muted }}>
          <strong style={{ color: brand.ink }}>{record.name}</strong>: {content}
        </span>
      ),
      okText,
      okButtonProps: { danger },
      cancelText: 'Cancel',
      onOk,
    });

  const columns: ColumnsType<BackupJob> = [
    {
      title: 'Workflow',
      key: 'name',
      width: 250,
      render: (_, record) => (
        <RecordName
          name={record.name}
          detail={
            <Space size={6}>
              <EngineTag engine={record.sourceType || 'mongodb'} />
              {record.database?.database || '—'}
            </Space>
          }
          onOpen={canAdmin ? () => setEditor({ job: record }) : undefined}
        />
      ),
    },
    {
      title: 'Data',
      key: 'data',
      width: 230,
      ellipsis: true,
      render: (_, record) => {
        const tables = record.database?.tables || [];
        const scope =
          record.tableSelectionMode === 'regex'
            ? `Matching ${record.regexPattern || '—'}`
            : tables.length > 2
              ? `${tables.length} tables`
              : tables.join(', ') || 'Whole database';
        return (
          <>
            <Tooltip title={tables.join(', ')}>
              <div className="cell-text">{scope}</div>
            </Tooltip>
            <Space size={4}>
              <Chip>{record.fileType}</Chip>
              <Chip>{record.backupType}</Chip>
            </Space>
          </>
        );
      },
    },
    {
      title: 'Schedule',
      dataIndex: 'schedule',
      key: 'schedule',
      width: 210,
      render: (schedule: string, record) => {
        const enabled = record.status === 'enabled';
        const paused = record.status === 'paused' || record.status === 'disabled';
        return (
          <div className="schedule-cell">
            <Tooltip title={enabled ? 'Pause schedule' : 'Resume schedule'}>
              <Switch
                size="small"
                aria-label={`Schedule for ${record.name}`}
                checked={enabled}
                disabled={!canAdmin}
                onChange={() => {
                  if (!enabled) return toggleJobStatus(record.id, record.status);
                  confirm(
                    'Pause this schedule?',
                    record,
                    'no backup will run until it is resumed.',
                    'Pause',
                    () => toggleJobStatus(record.id, record.status),
                  );
                }}
              />
            </Tooltip>
            <div>
              <Tooltip title={schedule}>
                <div className="cell-text" style={enabled ? undefined : { color: brand.faint }}>
                  {describeSchedule(schedule) || 'Not scheduled'}
                </div>
              </Tooltip>
              {!enabled && (
                <small style={{ color: paused ? brand.warning : brand.danger }}>
                  {paused ? 'Paused' : 'Schedule error'}
                </small>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Destination',
      dataIndex: ['destination', 'gcsPath'],
      key: 'destination',
      ellipsis: true,
      render: (path: string) => <Endpoint value={path} />,
    },
    {
      title: 'Last run',
      key: 'lastRun',
      width: 190,
      render: (_, record) => {
        const outcome = executionStatus(record);
        const time = record.lastExecution?.time;
        const parsed = time ? dayjs(time) : null;
        return (
          <>
            <Tooltip title={runningTasks.has(record.id) ? '' : record.lastExecution?.message}>
              <span>
                <StatusBadge
                  status={outcome.status}
                  label={outcome.label}
                  pulse={outcome.status === 'running'}
                />
              </span>
            </Tooltip>
            {time && (
              <div style={{ marginTop: 4 }}>
                <Timestamp
                  value={parsed?.isValid() ? parsed.format('YYYY-MM-DD HH:mm:ss') : time}
                />
              </div>
            )}
          </>
        );
      },
    },
    {
      title: '',
      key: 'action',
      width: 116,
      fixed: 'right' as const,
      render: (_, record) => {
        const running = runningTasks.has(record.id) || record.lastExecution?.status === 'running';
        const paused = record.status === 'paused' || record.status === 'disabled';
        return (
          <Space size={2}>
            <Tooltip title={paused ? 'Resume the schedule to run it' : 'Run now'}>
              <Button
                type="text"
                size="small"
                aria-label="Run workflow"
                loading={running}
                disabled={!canAdmin || paused || running}
                icon={<PlayCircleOutlined />}
                onClick={() =>
                  confirm(
                    'Run this backup now?',
                    record,
                    'the export starts immediately.',
                    'Run now',
                    () => runJobNow(record.id),
                  )
                }
              />
            </Tooltip>
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                aria-label="Edit workflow"
                disabled={!canAdmin}
                icon={<EditOutlined />}
                onClick={() => setEditor({ job: record })}
              />
            </Tooltip>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'files',
                    icon: <FolderOpenOutlined />,
                    label: 'Open backup files',
                    onClick: () => openFiles(record),
                  },
                  { type: 'divider' },
                  {
                    key: 'delete',
                    disabled: !canAdmin,
                    danger: true,
                    icon: <DeleteOutlined />,
                    label: 'Delete workflow',
                    onClick: () =>
                      confirm(
                        'Delete this workflow?',
                        record,
                        intl.formatMessage({ id: 'pages.backup.confirm.deleteContent' }),
                        'Delete',
                        () => handleDeleteJob(record.id),
                        true,
                      ),
                  },
                ],
              }}
            >
              <Button
                aria-label="Workflow actions"
                type="text"
                size="small"
                icon={<MoreOutlined />}
              />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="page job-list-container">
      <PageHeader
        title={intl.formatMessage({ id: 'pages.backup.jobList.title' })}
        actions={
          <Tooltip title={canAdmin ? undefined : 'A guest account cannot change workflows'}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canAdmin}
              onClick={() => setEditor({})}
            >
              {intl.formatMessage({ id: 'pages.backup.jobList.createButton' })}
            </Button>
          </Tooltip>
        }
      />
      <Panel
        toolbar={
          <>
            <CountFilter<View>
              value={view}
              onChange={setView}
              items={[
                { value: 'all', label: 'All', count: count('all') },
                { value: 'enabled', label: 'Enabled', count: count('enabled') },
                { value: 'paused', label: 'Paused', count: count('paused') },
                { value: 'failed', label: 'Last run failed', count: count('failed'), danger: true },
              ]}
            />
            <Space>
              <Input
                allowClear
                placeholder="Search name, table or path"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                prefix={<SearchOutlined style={{ color: brand.faint }} />}
                style={{ width: 260 }}
              />
              <Tooltip title="Refresh">
                <Button
                  aria-label="Refresh"
                  icon={<ReloadOutlined />}
                  onClick={() => fetchJobs(true)}
                  loading={loading}
                />
              </Tooltip>
            </Space>
          </>
        }
      >
        <Table
          columns={columns}
          dataSource={filteredJobs}
          rowKey="id"
          loading={loading}
          pagination={filteredJobs.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
          scroll={{ x: 1180 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  jobs.length === 0
                    ? 'No backup workflow has been created yet'
                    : 'No workflow matches this filter'
                }
                style={{ padding: '36px 0' }}
              />
            ),
          }}
        />
      </Panel>
      {canAdmin && editor && (
        <BackupForm
          job={editor.job}
          onCancel={() => setEditor(undefined)}
          onSaved={() => {
            setEditor(undefined);
            fetchJobs();
          }}
        />
      )}
    </div>
  );
};

export default JobList;
