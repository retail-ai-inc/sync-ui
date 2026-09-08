/**
 * Monitor.tsx
 * src/pages/Sync/Monitor.tsx
 */
import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Descriptions, message, Modal, Space, Switch, Tag } from 'antd';
import { useSearchParams, useNavigate, useAccess } from '@umijs/max';
import { fetchMonitorData, startSync, stopSync } from '@/services/ant-design-pro/sync';

interface MonitorData {
  applied: number;
  delay: number;
  status: string;
}

const Monitor: React.FC = () => {
  const [monitorData, setMonitorData] = useState<MonitorData>({
    applied: 0,
    delay: 0,
    status: 'Unknown',
  });

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const taskId = searchParams.get('taskId');
  const access = useAccess();
  const isGuest = !access.canAdmin;

  // Global auto refresh
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);

  // ========== API Calls ==========
  const loadMonitor = async () => {
    if (!taskId) return;
    try {
      const res = await fetchMonitorData(Number(taskId));
      if (res.success) {
        const { applied, delay, status } = res.data;
        setMonitorData({ applied, delay, status });
      }
    } catch {
      message.error('Failed to load monitoring data');
    }
  };

  // Pause => call stopSync
  const handlePause = async () => {
    if (!taskId) return;
    Modal.confirm({
      title: 'Confirm to pause this sync task?',
      content: `Task ID: ${taskId}`,
      onOk: async () => {
        try {
          const res = await stopSync(Number(taskId));
          if (res.success) {
            message.success(res.data.msg || 'Paused successfully');
            loadMonitor();
          } else {
            message.error('Pause failed');
          }
        } catch {
          message.error('Pause failed');
        }
      },
    });
  };

  // Resume => call startSync
  const handleResume = async () => {
    if (!taskId) return;
    Modal.confirm({
      title: 'Confirm to resume this sync task?',
      content: `Task ID: ${taskId}`,
      onOk: async () => {
        try {
          const res = await startSync(Number(taskId));
          if (res.success) {
            message.success(res.data.msg || 'Resumed successfully');
            loadMonitor();
          } else {
            message.error('Resume failed');
          }
        } catch {
          message.error('Resume failed');
        }
      },
    });
  };

  // ========== Effects ==========
  useEffect(() => {
    loadMonitor();
  }, []);

  useEffect(() => {
    let timer: NodeJS.Timeout | undefined;
    if (autoRefresh) {
      timer = setInterval(loadMonitor, 3000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [autoRefresh]);

  // ========== Return JSX ==========
  return (
    <Card
      title={
        <Space>
          <span>{`Current Monitoring Task (ID: ${taskId || 'N/A'})`}</span>
          <Tag color={monitorData.status === 'Running' ? 'green' : 'orange'}>
            {monitorData.status}
          </Tag>
        </Space>
      }
      extra={
        <Space>
          <Button
            onClick={handlePause}
            disabled={isGuest}
            title={isGuest ? 'Guest用户无权操作' : ''}
          >
            Pause
          </Button>
          <Button
            onClick={handleResume}
            type="primary"
            disabled={isGuest}
            title={isGuest ? 'Guest用户无权操作' : ''}
          >
            Resume
          </Button>
          <Switch
            checkedChildren="Auto Refresh"
            unCheckedChildren="Auto Refresh"
            checked={autoRefresh}
            onChange={(checked) => setAutoRefresh(checked)}
          />
          <Button onClick={() => navigate('/Sync')}>Back to list</Button>
        </Space>
      }
    >
      <Descriptions column={2} size="small" bordered>
        <Descriptions.Item label="Changes applied">
          {monitorData.applied.toLocaleString()}
        </Descriptions.Item>
        <Descriptions.Item label="Replication lag">
          {`${monitorData.delay.toFixed(2)} s`}
        </Descriptions.Item>
      </Descriptions>
      <Alert
        type="info"
        showIcon
        style={{ marginTop: 16 }}
        message="Row counts, lag over time and the copy's progress are on the sync-replication dashboard in Grafana."
      />
    </Card>
  );
};

export default Monitor;
