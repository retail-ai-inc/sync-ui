import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Button,
  Table,
  Space,
  Modal,
  Input,
  message,
  Tooltip,
  Empty,
  Popover,
  Checkbox,
  Dropdown,
} from 'antd';
import type { InputRef } from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  HistoryOutlined,
  SearchOutlined,
  ReloadOutlined,
  SettingOutlined,
  SyncOutlined,
  CloudUploadOutlined,
  MoreOutlined,
} from '@ant-design/icons';
import { useAccess, useIntl } from '@umijs/max';
import dayjs from 'dayjs';
import type { ColumnsType } from 'antd/es/table';
import {
  Chip,
  Endpoint,
  EngineTag,
  PageHeader,
  StatRow,
  StatusBadge,
  Timestamp,
} from '@/components/ui';
import { brand, mono, shadow } from '@/theme';
import {
  changeBackupStatus,
  deleteBackup,
  fetchBackupList,
} from '@/services/ant-design-pro/backup';
import { toJob, filterJobs, type BackupJob, type JobStatus } from './jobs';
import { useBackupRuns } from './useBackupRuns';
import BackupForm from './BackupForm';
import './index.less';

const JobList: React.FC = () => {
  const intl = useIntl();
  const { canAdmin } = useAccess();
  const [jobs, setJobs] = useState<BackupJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [editor, setEditor] = useState<{ job?: BackupJob }>();
  const [searchText, setSearchText] = useState('');
  const filteredJobs = useMemo(() => filterJobs(jobs, searchText), [jobs, searchText]);
  const [visibleColumns, setVisibleColumns] = useState([
    'name',
    'status',
    'jobStatus',
    'description',
    'frequency',
    'destination',
    'lastRun',
    'action',
  ]);
  const searchInputRef = useRef<InputRef>(null);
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

  const viewJobHistory = (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job || !job.destination.gcsPath) {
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
  /** A cron expression as a sentence, falling back to the expression itself. */
  const scheduleText = (schedule: string) => {
    if (schedule === '0 2 * * *') {
      return intl.formatMessage({ id: 'pages.backup.scheduleTimes.daily' }, { time: '02:00' });
    }
    if (schedule === '0 0 * * 0') {
      return intl.formatMessage({ id: 'pages.backup.scheduleTimes.weekly' }, { time: '00:00' });
    }
    if (schedule === '0 1 1 * *') {
      return intl.formatMessage({ id: 'pages.backup.scheduleTimes.monthly' }, { time: '01:00' });
    }
    const daily = schedule.match(/^(\d{1,2}) (\d{1,2}) \* \* \*$/);
    if (daily) {
      return `Daily at ${daily[2].padStart(2, '0')}:${daily[1].padStart(2, '0')}`;
    }
    const weekly = schedule.match(/^(\d{1,2}) (\d{1,2}) \* \* ([0-6])$/);
    if (weekly) {
      const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
        Number(weekly[3])
      ];
      return `Weekly on ${day} at ${weekly[2].padStart(2, '0')}:${weekly[1].padStart(2, '0')}`;
    }
    const monthly = schedule.match(/^(\d{1,2}) (\d{1,2}) (\d{1,2}) \* \*$/);
    if (monthly) {
      return `Monthly on day ${monthly[3]} at ${monthly[2].padStart(2, '0')}:${monthly[1].padStart(2, '0')}`;
    }
    return schedule;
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
  const columns: ColumnsType<BackupJob> = [
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.name' }),
      dataIndex: 'name',
      key: 'name',
      width: 215,
      render: (text: string, record) => (
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontWeight: 570,
              color: brand.ink,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {text}
          </div>
          <div
            style={{
              marginTop: 3,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: brand.faint,
            }}
          >
            <EngineTag engine={record.sourceType || 'mongodb'} />
            <span>{record.database?.database || '—'}</span>
          </div>
        </div>
      ),
    },
    {
      title: <span style={{ whiteSpace: 'nowrap' }}>Last result</span>,
      dataIndex: 'lastExecution',
      key: 'status',
      width: 140,
      render: (_: any, record: BackupJob) => {
        const outcome = executionStatus(record);
        const badge = (
          <StatusBadge
            status={outcome.status}
            label={outcome.label}
            pulse={outcome.status === 'running'}
          />
        );
        return !runningTasks.has(record.id) && record.lastExecution?.message ? (
          <Tooltip title={record.lastExecution.message}>{badge}</Tooltip>
        ) : (
          badge
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.status' }),
      dataIndex: 'status',
      key: 'jobStatus',
      width: 120,
      render: (status: JobStatus) => {
        if (status === 'enabled') {
          return (
            <StatusBadge
              status="enabled"
              label={intl.formatMessage({ id: 'pages.backup.status.enabled' })}
            />
          );
        }
        if (status === 'paused' || status === 'disabled') {
          return (
            <StatusBadge
              status="paused"
              label={intl.formatMessage({ id: 'pages.backup.status.paused' })}
            />
          );
        }
        if (status === 'error') {
          return (
            <StatusBadge
              status="error"
              label={intl.formatMessage({ id: 'pages.backup.status.error' })}
            />
          );
        }
        return <StatusBadge status={status} label={status || '—'} />;
      },
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.description' }),
      key: 'description',
      width: 215,
      render: (_, record) => {
        const tables = record.database?.tables || [];
        const scope =
          record.tableSelectionMode === 'regex'
            ? `Pattern ${record.regexPattern || '—'}`
            : tables.length === 0
              ? 'Whole database'
              : tables.join(', ');
        return (
          <div style={{ minWidth: 0 }}>
            <Tooltip title={scope}>
              <div
                style={{
                  fontSize: 13,
                  color: brand.body,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {scope}
              </div>
            </Tooltip>
            <div style={{ marginTop: 3, display: 'flex', gap: 6 }}>
              <Chip>{(record.fileType || '').toUpperCase()}</Chip>
              {record.backupType ? <Chip>{record.backupType}</Chip> : null}
              {record.compressionType && record.compressionType !== 'none' ? (
                <Chip>{record.compressionType}</Chip>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.frequency' }),
      dataIndex: 'schedule',
      key: 'frequency',
      width: 150,
      render: (schedule: string) => (
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, color: brand.body }}>{scheduleText(schedule)}</div>
          <div style={{ marginTop: 2, fontFamily: mono, fontSize: 11.5, color: brand.faint }}>
            {schedule}
          </div>
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.destination' }),
      dataIndex: ['destination', 'gcsPath'],
      key: 'destination',
      width: 210,
      ellipsis: true,
      render: (path: string) => <Endpoint value={path} />,
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.lastRun' }),
      dataIndex: ['lastExecution', 'time'],
      key: 'lastRun',
      width: 155,
      render: (time: string) => {
        const parsed = time ? dayjs(time) : null;
        return (
          <Timestamp value={parsed?.isValid() ? parsed.format('YYYY-MM-DD HH:mm:ss') : time} />
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.nextRun' }),
      dataIndex: 'nextExecution',
      key: 'nextRun',
      width: 155,
      render: (time: string) => {
        const parsed = time ? dayjs(time) : null;
        return (
          <Timestamp
            value={parsed?.isValid() ? parsed.format('YYYY-MM-DD HH:mm:ss') : time}
            empty="Not scheduled"
          />
        );
      },
    },
    {
      title: '',
      key: 'action',
      width: 132,
      fixed: 'right' as const,
      render: (_, record) => {
        const running = runningTasks.has(record.id) || record.lastExecution?.status === 'running';
        return (
          <Space size={2}>
            {record.status === 'enabled' ? (
              <Tooltip title={intl.formatMessage({ id: 'pages.backup.tooltip.pause' })}>
                <Button
                  type="text"
                  size="small"
                  aria-label="Pause workflow"
                  disabled={!canAdmin}
                  icon={<PauseCircleOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    Modal.confirm({
                      title: intl.formatMessage({ id: 'pages.backup.confirm.pauseTitle' }),
                      content: intl.formatMessage({ id: 'pages.backup.confirm.pauseContent' }),
                      okText: intl.formatMessage({ id: 'pages.backup.confirm.ok' }),
                      cancelText: intl.formatMessage({ id: 'pages.backup.confirm.cancel' }),
                      onOk: () => toggleJobStatus(record.id, record.status),
                    });
                  }}
                />
              </Tooltip>
            ) : (
              <Tooltip title={intl.formatMessage({ id: 'pages.backup.tooltip.enable' })}>
                <Button
                  type="text"
                  size="small"
                  aria-label="Resume workflow"
                  disabled={!canAdmin}
                  icon={<PlayCircleOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    Modal.confirm({
                      title: intl.formatMessage({ id: 'pages.backup.confirm.enableTitle' }),
                      content: intl.formatMessage({ id: 'pages.backup.confirm.enableContent' }),
                      okText: intl.formatMessage({ id: 'pages.backup.confirm.ok' }),
                      cancelText: intl.formatMessage({ id: 'pages.backup.confirm.cancel' }),
                      onOk: () => toggleJobStatus(record.id, record.status),
                    });
                  }}
                />
              </Tooltip>
            )}
            {running ? (
              <Tooltip title={intl.formatMessage({ id: 'pages.backup.status.running' })}>
                <Button
                  type="text"
                  size="small"
                  disabled
                  icon={<SyncOutlined spin />}
                  style={{ color: brand.primary }}
                />
              </Tooltip>
            ) : (
              <Tooltip title={intl.formatMessage({ id: 'pages.backup.tooltip.runNow' })}>
                <Button
                  type="text"
                  size="small"
                  aria-label="Run workflow"
                  disabled={!canAdmin || record.status === 'paused' || record.status === 'disabled'}
                  icon={<CloudUploadOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    Modal.confirm({
                      title: intl.formatMessage({ id: 'pages.backup.confirm.runNowTitle' }),
                      content: intl.formatMessage({ id: 'pages.backup.confirm.runNowContent' }),
                      okText: intl.formatMessage({ id: 'pages.backup.confirm.ok' }),
                      cancelText: intl.formatMessage({ id: 'pages.backup.confirm.cancel' }),
                      onOk: () => runJobNow(record.id),
                    });
                  }}
                />
              </Tooltip>
            )}
            <Tooltip title={intl.formatMessage({ id: 'pages.backup.tooltip.edit' })}>
              <Button
                type="text"
                size="small"
                aria-label="Edit workflow"
                disabled={!canAdmin}
                icon={<EditOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  setEditor({ job: record });
                }}
              />
            </Tooltip>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'history',
                    icon: <HistoryOutlined />,
                    label: intl.formatMessage({ id: 'pages.backup.tooltip.openGcs' }),
                    onClick: () => viewJobHistory(record.id),
                  },
                  { type: 'divider' },
                  {
                    key: 'delete',
                    disabled: !canAdmin,
                    danger: true,
                    icon: <DeleteOutlined />,
                    label: intl.formatMessage({ id: 'pages.backup.tooltip.delete' }),
                    onClick: () =>
                      Modal.confirm({
                        title: intl.formatMessage({ id: 'pages.backup.confirm.deleteTitle' }),
                        content: intl.formatMessage({ id: 'pages.backup.confirm.deleteContent' }),
                        okText: intl.formatMessage({ id: 'pages.backup.confirm.ok' }),
                        cancelText: intl.formatMessage({ id: 'pages.backup.confirm.cancel' }),
                        onOk: () => handleDeleteJob(record.id),
                      }),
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
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (searchInputRef.current) {
        searchInputRef.current.blur();
      }
    }
  };
  const handleColumnVisibilityChange = (checkedValues: string[]) => {
    setVisibleColumns(checkedValues);
  };
  const getVisibleColumns = () => {
    return columns.filter((col) => {
      const key = col.key as string;
      return visibleColumns.includes(key);
    });
  };
  const ColumnSelectionContent = () => (
    <div className="column-selection-content">
      <Checkbox.Group value={visibleColumns} onChange={handleColumnVisibilityChange}>
        <div className="column-selection-list">
          {columns.map((column) => {
            const key = column.key as string;
            if (!key) return null;
            return (
              <div key={key} className="column-selection-item">
                <Checkbox value={key}>
                  {key === 'action' ? 'Actions' : (column.title as React.ReactNode)}
                </Checkbox>
              </div>
            );
          })}
        </div>
      </Checkbox.Group>
    </div>
  );
  return (
    <div className="job-list-container" style={{ padding: '20px 24px 32px' }}>
      <PageHeader
        title={intl.formatMessage({ id: 'pages.backup.jobList.title' })}
        description="Scheduled exports of source data to object storage, with the result of the last run of each."
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => fetchJobs(true)} loading={loading}>
              {intl.formatMessage({ id: 'pages.backup.jobList.refresh' })}
            </Button>
            <Popover
              content={<ColumnSelectionContent />}
              title={intl.formatMessage({ id: 'pages.backup.jobList.columns' })}
              trigger="click"
              placement="bottomRight"
              classNames={{ root: 'column-selection-popover' }}
            >
              <Button icon={<SettingOutlined />}>
                {intl.formatMessage({ id: 'pages.backup.jobList.columns' })}
              </Button>
            </Popover>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canAdmin}
              onClick={() => setEditor({})}
            >
              {intl.formatMessage({ id: 'pages.backup.jobList.createButton' })}
            </Button>
          </>
        }
      />
      <StatRow
        items={[
          { label: 'Workflows', value: jobs.length },
          {
            label: 'Enabled',
            value: jobs.filter((job) => job.status === 'enabled').length,
            tone: 'success',
          },
          {
            label: 'Last run failed',
            value: jobs.filter((job) => job.lastExecution?.status === 'failed').length,
            tone: jobs.some((job) => job.lastExecution?.status === 'failed') ? 'danger' : 'neutral',
          },
          {
            label: 'Never run',
            value: jobs.filter((job) => !job.lastExecution?.status).length,
          },
        ]}
      />
      <div
        style={{
          background: brand.surface,
          border: `1px solid ${brand.line}`,
          borderRadius: 12,
          boxShadow: shadow.card,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
            borderBottom: `1px solid ${brand.lineSoft}`,
          }}
        >
          <span style={{ fontSize: 13, color: brand.muted }}>
            {filteredJobs.length === jobs.length
              ? `${jobs.length} workflow${jobs.length === 1 ? '' : 's'}`
              : `${filteredJobs.length} of ${jobs.length} workflows`}
          </span>
          <Input
            ref={searchInputRef}
            allowClear
            placeholder={intl.formatMessage({ id: 'pages.backup.jobList.search.placeholder' })}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onKeyDown={handleKeyDown}
            prefix={<SearchOutlined style={{ color: brand.faint }} />}
            style={{ width: 300 }}
          />
        </div>
        <Table
          columns={getVisibleColumns()}
          dataSource={filteredJobs}
          rowKey="id"
          loading={loading}
          pagination={filteredJobs.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
          scroll={{ x: 1420 }}
          sticky
          className="backup-table"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  jobs.length === 0
                    ? 'No backup workflow has been created yet'
                    : 'No workflow matches this search'
                }
                style={{ padding: '36px 0' }}
              />
            ),
          }}
        />
      </div>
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
const BackupPage: React.FC = () => {
  return (
    <div className="backup-container">
      <JobList />
    </div>
  );
};
export default BackupPage;
