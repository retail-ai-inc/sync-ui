import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import {
  Card,
  Button,
  Table,
  Space,
  Modal,
  Form,
  Input,
  Select,
  Row,
  Col,
  Tag,
  message,
  Tooltip,
  Transfer,
  Empty,
  Badge,
  List,
  Popover,
  Checkbox,
  Typography,
  Tabs,
  Radio,
  Dropdown,
} from 'antd';
import { StepsForm } from '@ant-design/pro-components';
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
  TableOutlined,
  DatabaseOutlined,
  FilterOutlined,
  CloudServerOutlined,
  SyncOutlined,
  CloudUploadOutlined,
  MoreOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import dayjs from 'dayjs';
import type { ColumnsType } from 'antd/es/table';
import type { FormInstance } from 'antd';
import type { Key } from 'antd/es/table/interface';
import { testConnection } from '@/services/ant-design-pro/sync';
import './index.less';
import { authFetch } from '@/utils/authFetch';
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

const { Option } = Select;

// Backup job status
type JobStatus = 'enabled' | 'paused' | 'error' | 'disabled';

// Execution status
type ExecutionStatus = 'success' | 'failed' | 'running' | 'not_run';

// Backup job interface
interface BackupJob {
  id: string;
  name: string;
  database: {
    url: string;
    username: string;
    password: string;
    database: string;
    tables: string[];
    fields: { [key: string]: string[] };
  };
  destination: {
    gcsPath: string;
    fileNamePattern: string; // Changed to filename regular expression
  };
  schedule: string; // Cron expression
  lastExecution: {
    status: ExecutionStatus;
    time: string;
    message?: string;
  };
  nextExecution: string;
  status: JobStatus;
  fileType: 'json' | 'bson' | 'csv' | 'sql';
  compressionType: 'zip' | 'gzip' | 'none'; // New: compression format
  backupType: 'full' | 'incremental'; // New: backup type
  query?: string; // New: query conditions for incremental backup, JSON string format
  sourceType?: 'mongodb' | 'mysql'; // New: data source type
  // New: regular expression pattern support
  tableSelectionMode?: 'fixed' | 'regex'; // Table selection mode
  regexPattern?: string; // Regular expression pattern
  sharedConfig?: {
    fields: string[]; // Shared field configuration
    query: string; // Shared query conditions
  };
  createdAt: string;
  updatedAt: string;
}

// Create task form data structure
interface JobFormData {
  name: string;
  host: string;
  port: string;
  username: string;
  password: string;
  database: string;
  tables: string[];
  selectedFields: {
    [table: string]: string[];
  };
  gcsPath: string;
  fileNamePattern: string; // Changed to filename regular expression
  cronExpression: string;
  fileType: 'json' | 'bson' | 'csv' | 'sql';
  compressionType: 'zip' | 'gzip' | 'none'; // New: compression format
  backupType: 'full' | 'incremental'; // New: backup type
  query: string; // New: query conditions, JSON format string
  sourceType?: 'mongodb' | 'mysql'; // New: data source type

  // New: regular expression pattern support
  tableSelectionMode: 'fixed' | 'regex'; // Table selection mode
  regexPattern?: string; // Regular expression pattern
  sharedConfig?: {
    fields: string[]; // Shared field configuration
    query: string; // Shared query conditions
  };
}

// Table/collection item interface
interface TableItem {
  key: string;
  title: string;
  chosen: boolean;
}

// Field item interface
interface FieldItem {
  key: string;
  name: string;
  type: string;
  selected: boolean;
}

// Add getTableSchema service function
const getTableSchema = async (params: {
  sourceType: string;
  connection: {
    host: string;
    port: string;
    user: string;
    password: string;
    database: string;
  };
  tableName: string;
  // 编辑既有备份任务时带上：任务列表把密码打了掩码，后端要靠它把掩码解析回已存的密码
  backupId?: string;
}) => {
  try {
    const response = await authFetch('/api/tables/schema', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error getting table schema:', error);
    return { success: false, message: 'Error getting table schema' };
  }
};

// 1. Remove original DateRangeConfig interface, define types directly in QueryField
interface QueryField {
  field: string; // Field name
  operator: string; // Operator
  value: string; // Value
  table: string; // Table name
  isDateRange?: boolean; // Whether it's a date range query
  dateRange?: {
    type: 'daily' | 'weekly' | 'monthly' | 'custom'; // Daily, weekly, monthly or custom
    startOffset: number; // Offset relative to current time, negative values indicate past
    endOffset: number; // Offset relative to current time
  };
}

const JobList: React.FC = () => {
  const intl = useIntl();
  const [form] = Form.useForm();
  const formRef = useRef<FormInstance>();
  const [currentStep, setCurrentStep] = useState(0);
  const [jobs, setJobs] = useState<BackupJob[]>([]);
  const [filteredJobs, setFilteredJobs] = useState<BackupJob[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [jobModalVisible, setJobModalVisible] = useState<boolean>(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [tableFields, setTableFields] = useState<{
    [table: string]: { name: string; type: string }[];
  }>({});
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [jobFormData, setJobFormData] = useState<JobFormData>({
    name: '',
    host: '',
    port: '',
    username: '',
    password: '',
    database: '',
    tables: [],
    selectedFields: {},
    gcsPath: '',
    fileNamePattern: '',
    cronExpression: '0 2 * * *',
    fileType: 'json',
    compressionType: 'zip',
    backupType: 'full',
    query: '{}',
    sourceType: 'mongodb',
    tableSelectionMode: 'fixed',
    regexPattern: '',
    sharedConfig: {
      fields: ['all'],
      query: '{}',
    },
  });
  const [targetTableKeys, setTargetTableKeys] = useState<string[]>([]);
  const [tableItems, setTableItems] = useState<TableItem[]>([]);
  const [fieldDataSource, setFieldDataSource] = useState<FieldItem[]>([]);
  const [currentTable, setCurrentTable] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');

  // New: regular expression pattern related states
  const [regexPattern, setRegexPattern] = useState<string>('');
  const [matchedTables, setMatchedTables] = useState<string[]>([]);
  const [patternValidation, setPatternValidation] = useState<{ valid: boolean; error?: string }>({
    valid: true,
  });
  const [allTables, setAllTables] = useState<string[]>([]);
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    'name',
    'status',
    'jobStatus',
    'description',
    'frequency',
    'destination',
    'lastRun',
    'action',
  ]);

  // Track running tasks
  const [runningTasks, setRunningTasks] = useState<Set<string>>(new Set());

  // Track polling tasks for timer cleanup
  // Modification note: Backup execution API changed from sync to async, current flow is:
  // 1. Call /api/backup/execute/{jobId} to get taskId
  // 2. Use taskId to poll /api/backup/status/{taskId} for status
  // 3. Update UI based on status (running/completed/failed)
  const [pollingTasks, setPollingTasks] = useState<Map<string, NodeJS.Timeout>>(new Map());

  // Add search input reference
  const searchInputRef = useRef<any>(null);

  // 3. Modify queryFields state definition, use new type
  const [queryFields, setQueryFields] = useState<QueryField[]>([]);
  const [currentQueryField, setCurrentQueryField] = useState<string>('');
  const [currentQueryOperator, setCurrentQueryOperator] = useState<string>('eq');
  const [currentQueryValue, setCurrentQueryValue] = useState<string>('');
  const [currentQueryTable, setCurrentQueryTable] = useState<string>('');

  // Add debug code to check formRef
  useEffect(() => {
    console.log('FormRef initialized:', formRef);
    // Print every time formRef changes
    if (formRef.current) {
      console.log('FormRef.current is available:', formRef.current);
    }
  }, [formRef.current]);

  // When jobFormData changes and in edit mode, update form values
  useEffect(() => {
    if (editingJobId && formRef.current && jobModalVisible) {
      console.log('Updating form values from jobFormData:', jobFormData.name);
      formRef.current.setFieldsValue({
        basic: {
          name: jobFormData.name,
          host: jobFormData.host,
          port: jobFormData.port,
          username: jobFormData.username,
          password: jobFormData.password,
          database: jobFormData.database,
          cronExpression: jobFormData.cronExpression,
          fileType: jobFormData.fileType,
        },
        dataSelection: {
          backupType: jobFormData.backupType,
        },
        destination: {
          gcsPath: jobFormData.gcsPath,
          fileNamePattern: jobFormData.fileNamePattern,
        },
      });
    }
  }, [editingJobId, jobFormData, jobModalVisible]);

  // Listen to form ref changes, ensure it's properly initialized
  useEffect(() => {
    if (formRef.current) {
      console.log('Form instance initialized:', formRef.current);

      // Set form initial values in edit mode
      if (editingJobId && jobFormData) {
        console.log('Setting form values on formRef ready:', jobFormData);
        formRef.current.setFieldsValue({
          basic: {
            name: jobFormData.name,
            host: jobFormData.host,
            port: jobFormData.port,
            username: jobFormData.username,
            password: jobFormData.password,
            database: jobFormData.database,
            cronExpression: jobFormData.cronExpression,
            fileType: jobFormData.fileType,
          },
          destination: {
            gcsPath: jobFormData.gcsPath,
            fileNamePattern: jobFormData.fileNamePattern,
          },
        });
      }
    }
  }, [formRef.current, editingJobId, jobFormData, jobModalVisible]);

  // Monitor currentStep changes for debugging
  useEffect(() => {
    console.log('Current step changed to:', currentStep);
    console.log('Editing job id:', editingJobId);

    // If in edit mode and step changed, ensure data loads correctly
    if (editingJobId && jobFormData) {
      console.log('Form data in current step:', jobFormData);
    }
  }, [currentStep, editingJobId]);

  // Monitor modal display state, ensure data loads correctly
  useEffect(() => {
    // When modal is open and in edit state
    if (jobModalVisible && editingJobId) {
      console.log('Modal opened for editing, ensuring data is loaded...');

      // Get current task data being edited
      const job = jobs.find((j) => j.id === editingJobId);
      if (!job) return;

      // Try again to set form values, enhance data loading reliability
      setTimeout(() => {
        console.log('Re-setting form values for editing job:', job.name);

        // Get field selection info returned by API
        const selectedFields: { [table: string]: string[] } = {};

        // Convert API returned fields to frontend required format
        if (job.database.fields) {
          Object.keys(job.database.fields).forEach((table) => {
            if (typeof job.database.fields[table] === 'string') {
              const fieldValue = job.database.fields[table] as string;
              // If it's "all" identifier, use directly
              if (fieldValue === 'all') {
                selectedFields[table] = ['all'];
              } else {
                // If it's a string, split into array
                selectedFields[table] = [fieldValue];
              }
            } else if (Array.isArray(job.database.fields[table])) {
              const fieldArray = job.database.fields[table] as unknown as string[];
              // If array contains "all" identifier, use directly
              if (fieldArray.includes('all')) {
                selectedFields[table] = ['all'];
              } else {
                // If already an array, use directly
                selectedFields[table] = fieldArray;
              }
            }
          });
        }

        console.log('Processed field selection info:', selectedFields);

        // Fill form data - use latest data from jobs, not rely on previous state
        const formData: JobFormData = {
          name: job.name,
          host: job.database.url.split(':')[0],
          port: job.database.url.split(':')[1],
          username: job.database.username,
          password: job.database.password,
          database: job.database.database,
          tables: job.database.tables,
          selectedFields: selectedFields,
          gcsPath: job.destination.gcsPath,
          fileNamePattern: job.destination.fileNamePattern,
          cronExpression: job.schedule,
          fileType: job.fileType,
          compressionType: job.compressionType || 'zip',
          backupType: job.backupType,
          query: job.query || '{}',
          sourceType: job.sourceType || 'mongodb',
          tableSelectionMode: job.tableSelectionMode || 'fixed',
          regexPattern: job.regexPattern || '',
          sharedConfig: job.sharedConfig || {
            fields: ['all'],
            query: '{}',
          },
        };

        console.log('JobFormData set based on latest task data:', formData);

        // Ensure state update
        setJobFormData(formData);
        setSelectedTables(job.database.tables);
      }, 500);
    }
  }, [jobModalVisible, editingJobId, jobs]);

  // When editingJobId changes, get latest task data from jobs
  useEffect(() => {
    if (editingJobId && jobs.length > 0) {
      console.log('EditingJobId changed, getting latest task data');

      const job = jobs.find((j) => j.id === editingJobId);
      if (!job) {
        console.error('Task data not found for ID', editingJobId);
        return;
      }

      console.log('Task data found by editingJobId:', job);

      // 填充表单数据
      const formData: JobFormData = {
        name: job.name,
        host: job.database.url.split(':')[0],
        port: job.database.url.split(':')[1],
        username: job.database.username,
        password: job.database.password || '', // Ensure password has value
        database: job.database.database,
        tables: job.database.tables,
        selectedFields: {}, // Need to get from API
        gcsPath: job.destination.gcsPath,
        fileNamePattern: job.destination.fileNamePattern,
        cronExpression: job.schedule,
        fileType: job.fileType || 'json', // Ensure fileType has value
        compressionType: job.compressionType || 'zip', // Default to zip
        backupType: job.backupType || 'full', // Default to full backup
        query: job.query || '{}', // Ensure query is not undefined
        sourceType: job.sourceType || 'mongodb',
        tableSelectionMode: job.tableSelectionMode || 'fixed',
        regexPattern: job.regexPattern || '',
        sharedConfig: job.sharedConfig || {
          fields: ['all'],
          query: '{}',
        },
      };

      console.log('根据最新任务数据设置的jobFormData:', formData);

      // 确保状态更新
      setJobFormData(formData);
      setSelectedTables(job.database.tables);
    }
  }, [editingJobId, jobs]);

  // Get task list
  const fetchJobs = async () => {
    setLoading(true);
    try {
      // 调用真实API
      const response = await authFetch('/api/backup', {
        method: 'GET',
      });

      const result = await response.json();

      if (result.success) {
        // 将API返回数据格式映射到应用所需格式
        // 确保result.data是数组，如果为null或undefined则使用空数组
        const rawData = Array.isArray(result.data) ? result.data : [];

        const mappedData = rawData.map((item: any) => {
          // 处理fields字段，确保格式正确
          const fields: { [table: string]: string[] } = {};

          if (item.database && item.database.fields) {
            Object.keys(item.database.fields).forEach((table) => {
              if (typeof item.database.fields[table] === 'string') {
                const fieldValue = item.database.fields[table];
                // If it's "all" identifier, use directly
                if (fieldValue === 'all') {
                  fields[table] = ['all'];
                } else {
                  // If it's a string, convert to array
                  fields[table] = [fieldValue];
                }
              } else if (Array.isArray(item.database.fields[table])) {
                const fieldArray = item.database.fields[table];
                // If array contains "all" identifier, use directly
                if (fieldArray.includes('all')) {
                  fields[table] = ['all'];
                } else {
                  // If already an array, use directly
                  fields[table] = fieldArray;
                }
              }
            });
          }

          return {
            // The API answers with the row's id as a number; this interface
            // says string and nothing checks it, so the number travelled all
            // the way back to the server as one and was refused there.
            id: String(item.id),
            name: item.name || '',
            database: {
              url: item.database?.url || '',
              username: item.database?.username || '',
              password: item.database?.password || '',
              database: item.database?.database || '',
              tables: item.database?.tables || [],
              fields: fields, // Use processed fields
            },
            destination: {
              gcsPath: item.destination?.gcsPath || '',
              fileNamePattern: item.destination?.fileNamePattern || '',
            },
            schedule: item.schedule || '',
            // What the run actually did, which the API reports: the previous
            // reading of this assumed a backup time meant success, so a job
            // whose overnight run failed was drawn as a green tick.
            lastExecution:
              item.lastRunStatus || item.lastBackupTime
                ? {
                    status: ((): ExecutionStatus => {
                      if (item.lastRunStatus === 'completed') return 'success';
                      if (item.lastRunStatus === 'failed') return 'failed';
                      if (item.lastRunStatus === 'running' || item.lastRunStatus === 'pending') {
                        return 'running';
                      }
                      return item.lastBackupTime ? 'success' : 'not_run';
                    })(),
                    time: item.lastRunTime || item.lastBackupTime,
                    message: item.lastRunMessage || '',
                  }
                : undefined,
            nextExecution: item.nextBackupTime || '',
            status: (item.status as JobStatus) || 'disabled',
            fileType: (item.format as 'json' | 'bson' | 'csv' | 'sql') || 'json',
            compressionType: (item.compressionType as 'zip' | 'gzip' | 'none') || 'zip', // Handle compression type
            backupType: (item.backupType as 'full' | 'incremental') || 'full', // Handle backup type
            query: item.query || '{}', // Handle query conditions
            sourceType: item.sourceType as 'mongodb' | 'mysql', // Use API returned source type directly
            tableSelectionMode: (item.tableSelectionMode as 'fixed' | 'regex') || 'fixed', // Add table selection mode
            regexPattern: item.regexPattern || '', // Add regular expression pattern
            createdAt: item.lastUpdateTime || '',
            updatedAt: item.lastUpdateTime || '',
          };
        });

        setJobs(mappedData);
        setFilteredJobs(mappedData);

        // 清理运行状态标记，因为我们获取到了最新的实际状态
        setRunningTasks(new Set());

        // 清理已完成任务的轮询定时器
        const completedTasks = Array.from(pollingTasks.keys()).filter((taskId) => {
          const jobId = taskId.split('_')[1]; // 假设taskId格式为 backup_jobId_timestamp
          const job = mappedData.find((j: BackupJob) => j.id === jobId);
          return job && job.lastExecution && job.lastExecution.status !== 'running';
        });

        if (completedTasks.length > 0) {
          setPollingTasks((prev) => {
            const newMap = new Map(prev);
            completedTasks.forEach((taskId) => {
              const timer = newMap.get(taskId);
              if (timer) {
                clearTimeout(timer);
                newMap.delete(taskId);
              }
            });
            return newMap;
          });
        }

        console.log('Retrieved task data:', mappedData);
        if (mappedData.length > 0) {
          console.log('Field mapping result example:', mappedData[0].database.fields || {});
        } else {
          console.log('No backup workflows found');
        }
      } else {
        // 只有在API明确返回错误时才显示错误消息
        console.error('Failed to get task list:', result.message);
        message.error(
          result.message || intl.formatMessage({ id: 'pages.backup.messages.fetchFailed' }),
        );
      }
    } catch (error) {
      // 只有在网络错误或解析错误时才显示错误消息
      console.error('Failed to get task list:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.fetchFailed' }));
    } finally {
      setLoading(false);
    }
  };

  // 在组件加载时获取任务列表
  useEffect(() => {
    fetchJobs();
  }, []);

  // 使用ref来保存当前的pollingTasks，确保在清理时能获取到最新值
  const pollingTasksRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // 同步pollingTasks状态到ref
  useEffect(() => {
    pollingTasksRef.current = pollingTasks;
  }, [pollingTasks]);

  // 在组件卸载时清理所有轮询定时器
  useEffect(() => {
    return () => {
      // 清理所有正在进行的轮询定时器
      pollingTasksRef.current.forEach((timer) => {
        clearTimeout(timer);
      });
      pollingTasksRef.current.clear();
    };
  }, []);

  // 监听pollingTasks变化，确保在状态更新时清理已完成的任务
  useEffect(() => {
    // 这个effect主要用于调试和监控
    if (pollingTasks.size > 0) {
      console.log('Currently polling tasks:', Array.from(pollingTasks.keys()));
    }
  }, [pollingTasks]);

  // 获取数据库表字段
  const fetchTableFields = async (tableName: string, formData: JobFormData) => {
    try {
      // 使用与AddSync.tsx相同的服务函数
      try {
        const response = await getTableSchema({
          sourceType: formData.sourceType || 'mongodb', // 使用表单中选择的数据库类型
          connection: {
            host: formData.host || '',
            port: formData.port || '',
            user: formData.username || '',
            password: formData.password || '',
            database: formData.database || '',
          },
          tableName,
          backupId: editingJobId || '',
        });

        if (response.success && response.data.fields) {
          // 转换API返回的数据格式为组件需要的格式，与AddSync.tsx保持一致
          const fieldData = response.data.fields.map((field: any) => ({
            name: field.name,
            type: field.type,
          }));

          // 更新表字段状态
          setTableFields((prev) => ({
            ...prev,
            [tableName]: fieldData,
          }));

          return fieldData;
        } else {
          console.error(`获取表 ${tableName} 字段失败:`, response.message || '未知错误');

          // 使用模拟数据
          const mockFields = [
            { name: '_id', type: 'ObjectId' },
            { name: 'name', type: 'String' },
            { name: 'description', type: 'String' },
            { name: 'created_at', type: 'Date' },
            { name: 'updated_at', type: 'Date' },
            { name: 'field1', type: 'String' },
            { name: 'field2', type: 'String' },
          ];

          // 更新表字段状态
          setTableFields((prev) => ({
            ...prev,
            [tableName]: mockFields,
          }));

          return mockFields;
        }
      } catch (error) {
        console.error(`获取表 ${tableName} 字段失败:`, error);

        // 使用模拟数据
        const mockFields = [
          { name: '_id', type: 'ObjectId' },
          { name: 'name', type: 'String' },
          { name: 'description', type: 'String' },
          { name: 'created_at', type: 'Date' },
          { name: 'updated_at', type: 'Date' },
          { name: 'field1', type: 'String' },
          { name: 'field2', type: 'String' },
        ];

        // 更新表字段状态
        setTableFields((prev) => ({
          ...prev,
          [tableName]: mockFields,
        }));

        return mockFields;
      }
    } catch (error) {
      console.error('Failed to get database table fields:', error);
      return [];
    }
  };

  // 处理表数据更新，当测试连接成功后调用
  const handleTablesUpdated = async (tables: string[], formData: JobFormData) => {
    try {
      if (!tables || tables.length === 0) {
        return;
      }

      // 将所有表格数据添加到tableItems状态
      const items: TableItem[] = tables.map((table) => ({
        key: table,
        title: table,
        chosen: selectedTables.includes(table),
      }));

      // 设置表格项到状态中，这样穿梭框能显示所有可用表格
      setTableItems(items);

      // 判断是新建任务还是编辑任务
      if (editingJobId) {
        // 编辑模式：保留之前选中的表，但只保留那些在新表列表中存在的
        const validSelectedTables = selectedTables.filter((t) => tables.includes(t));
        setSelectedTables(validSelectedTables);
        setTargetTableKeys(validSelectedTables);
      } else {
        // 新建模式：默认不选中任何表
        setSelectedTables([]);
        setTargetTableKeys([]);
      }

      // 为每个表获取字段信息
      const fieldsPromises = tables.map(async (table) => {
        const fields = await fetchTableFields(table, formData);
        return { table, fields };
      });

      // 并行请求所有表的字段
      const fieldsResults = await Promise.all(fieldsPromises);

      // 更新表字段状态
      const newTableFields: { [table: string]: { name: string; type: string }[] } = {};
      fieldsResults.forEach((result) => {
        if (result.fields && result.fields.length > 0) {
          newTableFields[result.table] = result.fields;
        }
      });

      setTableFields(newTableFields);

      return tables;
    } catch (error) {
      console.error('Error processing table data:', error);
      return [];
    }
  };

  // 处理表选择变化
  const handleTableChange = (targetKeys: Key[]) => {
    const stringTargetKeys = targetKeys as string[];
    setTargetTableKeys(stringTargetKeys);
    setSelectedTables(stringTargetKeys);

    // 初始化新选择的表对应的字段
    const newSelectedFields = { ...jobFormData.selectedFields };

    stringTargetKeys.forEach((table) => {
      if (!newSelectedFields[table] && tableFields[table]) {
        // 默认选择所有字段，使用"all"标识符
        newSelectedFields[table] = ['all'];
      }
    });

    // 移除不再选择的表的字段
    Object.keys(newSelectedFields).forEach((table) => {
      if (!stringTargetKeys.includes(table)) {
        delete newSelectedFields[table];
      }
    });

    setJobFormData({
      ...jobFormData,
      tables: stringTargetKeys,
      selectedFields: newSelectedFields,
    });

    // 如果当前查看的表不在选中表列表中，重置当前表
    if (currentTable && !stringTargetKeys.includes(currentTable)) {
      setCurrentTable(null);
      setFieldDataSource([]);
    }
  };

  // 处理查看表字段
  const handleViewTableFields = (tableName: string) => {
    setCurrentTable(tableName);

    // 生成字段数据
    if (tableFields[tableName]) {
      // 确保从jobFormData中获取当前表的已选择字段，如果不存在则使用空数组
      const selectedFieldsForTable = jobFormData.selectedFields[tableName] || [];
      console.log(`表 ${tableName} 的已选择字段:`, selectedFieldsForTable);

      // 检查是否选择了所有字段（使用"all"标识符）
      const isSelectAll = selectedFieldsForTable.includes('all');

      const fieldItems: FieldItem[] = tableFields[tableName].map((field) => ({
        key: field.name,
        name: field.name,
        type: field.type, // 使用API返回的真实类型
        selected: isSelectAll || selectedFieldsForTable.includes(field.name),
      }));

      setFieldDataSource(fieldItems);
    } else {
      setFieldDataSource([]);
    }
  };

  // 处理字段选择变化
  const handleFieldSelectionChange = (selectedRowKeys: React.Key[]) => {
    if (!currentTable) return;

    const selectedFields = selectedRowKeys as string[];
    const allFields = tableFields[currentTable]?.map((f) => f.name) || [];

    // 如果选择了所有字段，使用特殊标识符 "all"
    const isSelectAll = selectedFields.length === allFields.length && allFields.length > 0;
    const fieldsToStore = isSelectAll ? ['all'] : selectedFields;

    setJobFormData({
      ...jobFormData,
      selectedFields: {
        ...jobFormData.selectedFields,
        [currentTable]: fieldsToStore,
      },
    });

    // 更新字段数据源中的选中状态
    setFieldDataSource((prevFields) =>
      prevFields.map((field) => ({
        ...field,
        selected: selectedFields.includes(field.key),
      })),
    );
  };

  // 穿梭框的筛选功能
  const filterTableOption = (inputValue: string, option: TableItem) => {
    return option.title.toLowerCase().indexOf(inputValue.toLowerCase()) > -1;
  };

  // 验证正则表达式
  const validateRegexPattern = (pattern: string) => {
    try {
      new RegExp(pattern);
      return { valid: true };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'Invalid regular expression',
      };
    }
  };

  // 获取当前表列表（优先使用API数据，否则使用模拟数据）
  const getCurrentTables = () => {
    if (allTables.length > 0) {
      return allTables;
    }
    // 降级到模拟数据，但移除不存在的 users2
    return [
      'users',
      'users1',
      'orders',
      'PurchaseHistory_202408',
      'PurchaseHistory_202409',
      'PurchaseHistory_202410',
      'PurchaseHistory_202411',
      'PurchaseHistory_202412',
      'StaffItemScanHistory_202408',
      'StaffItemScanHistory_202409',
      'StaffItemScanHistory_202410',
      'StaffItemScanHistory_202411',
      'StaffItemScanHistory_202412',
      'SalesHistory_202408',
      'SalesHistory_202409',
      'inventory',
      'products',
      'PurchaseHistoryForCompany',
      'StaffItemScanHistoryForCompany',
    ];
  };

  // 正则表达式匹配表名
  const matchTablesByRegex = (pattern: string) => {
    console.log('=== matchTablesByRegex called ===');
    console.log('Input pattern:', pattern);
    console.log('Current allTables state:', allTables);

    if (!pattern.trim()) {
      console.log('pattern is empty, clearing match results');
      setMatchedTables([]);
      setPatternValidation({ valid: true });
      return;
    }

    console.log('Starting regex validation...');
    const validation = validateRegexPattern(pattern);
    console.log('Validation result:', validation);
    setPatternValidation(validation);

    if (!validation.valid) {
      console.log('Invalid regex pattern, clearing match results');
      setMatchedTables([]);
      return;
    }

    try {
      const regex = new RegExp(pattern);
      const tables = getCurrentTables();
      console.log('=== Starting table matching ===');
      console.log('Using table list:', tables);
      console.log('Using regex pattern:', regex);
      const matched = tables.filter((table) => regex.test(table));
      console.log('Match results:', matched);
      setMatchedTables(matched);
    } catch (error) {
      console.error('Error during matching process:', error);
      setMatchedTables([]);
    }
  };

  // 打开创建任务模态框
  const showCreateJobModal = () => {
    // 重置表单状态
    setJobFormData({
      name: '',
      host: '',
      port: '',
      username: '',
      password: '',
      database: '',
      tables: [],
      selectedFields: {},
      gcsPath: '',
      fileNamePattern: '',
      cronExpression: '0 2 * * *',
      fileType: 'json',
      compressionType: 'zip',
      backupType: 'full',
      query: '{}',
      sourceType: 'mongodb',
      tableSelectionMode: 'fixed', // 默认为固定模式
      regexPattern: '',
      sharedConfig: {
        fields: ['all'], // 默认所有字段
        query: '{}',
      },
    });

    setSelectedTables([]);
    setTargetTableKeys([]);
    setTableItems([]);
    setCurrentTable('');
    setTableFields({});
    setQueryFields([]); // 重置查询字段
    setCurrentStep(0);
    setEditingJobId('');

    // 重置正则相关状态
    setRegexPattern('');
    setMatchedTables([]);
    setPatternValidation({ valid: true });

    // 打开对话框
    setJobModalVisible(true);
  };

  // 打开编辑任务对话框
  const showEditJobModal = (jobId: string) => {
    console.log('=== showEditJobModal function called ===');
    console.log('Requested task ID for editing:', jobId);
    console.log('Current state before function call:');
    console.log('- Current editingJobId:', editingJobId);
    console.log('- Current jobFormData.tableSelectionMode:', jobFormData.tableSelectionMode);
    console.log('- Current regexPattern:', regexPattern);
    console.log('- Current matchedTables:', matchedTables);

    // 从jobs数组中获取完整的任务数据
    const job = jobs.find((j) => j.id === jobId);
    if (!job) {
      message.error(intl.formatMessage({ id: 'pages.backup.messages.notFound' }));
      return;
    }

    console.log('=== Starting task editing ===');
    console.log('Task ID:', jobId);
    console.log('Complete task data:', JSON.stringify(job, null, 2));
    console.log('Key field extraction:');
    console.log('- sourceType:', job.sourceType);
    console.log('- tableSelectionMode:', job.tableSelectionMode);
    console.log('- regexPattern:', job.regexPattern);
    console.log('- Current editingJobId state:', editingJobId);
    console.log('- Current jobFormData state:', JSON.stringify(jobFormData, null, 2));

    // 确保从第一步开始显示
    setCurrentStep(0);

    // 设置编辑ID
    setEditingJobId(jobId);

    // 从URL中提取host和port
    const urlParts = job.database.url.split(':');
    const host = urlParts[0] || '';
    const port = urlParts.length > 1 ? urlParts[1] : '';

    // 获取API返回的字段选择信息
    const selectedFields: { [table: string]: string[] } = {};

    // 将API返回的字段转换为前端需要的格式
    if (job.database.fields) {
      Object.keys(job.database.fields).forEach((table) => {
        if (typeof job.database.fields[table] === 'string') {
          // 如果是字符串，拆分为数组
          selectedFields[table] = [job.database.fields[table] as string];
        } else if (Array.isArray(job.database.fields[table])) {
          // 如果已经是数组，直接使用
          selectedFields[table] = job.database.fields[table] as unknown as string[];
        }
      });
    }

    console.log('处理后的字段选择信息:', selectedFields);

    // 处理查询条件，如果存在
    let queryFieldsArray: QueryField[] = [];
    const queryData = job.query || '{}'; // 确保query有值

    try {
      // 解析查询条件为结构化数据
      const queryObj = typeof queryData === 'object' ? queryData : JSON.parse(queryData);
      console.log('解析的查询对象:', queryObj);

      // 转换查询对象为UI使用的格式
      Object.entries(queryObj).forEach(([tableName, tableConditions]) => {
        if (typeof tableConditions === 'object' && tableConditions !== null) {
          Object.entries(tableConditions as Record<string, any>).forEach(([field, value]) => {
            // 跳过特殊字段
            if (field === '__dateRanges') return;

            // 处理日期范围条件
            if (
              value &&
              typeof value === 'object' &&
              'type' in value &&
              'startOffset' in value &&
              'endOffset' in value
            ) {
              // 这是日期范围条件
              const dateRangeValue = value as {
                type: 'daily' | 'weekly' | 'monthly' | 'custom';
                startOffset: number;
                endOffset: number;
              };

              queryFieldsArray.push({
                field,
                operator: 'dateRange',
                value: JSON.stringify(dateRangeValue),
                table: tableName,
                isDateRange: true,
                dateRange: {
                  type: dateRangeValue.type,
                  startOffset: dateRangeValue.startOffset,
                  endOffset: dateRangeValue.endOffset,
                },
              });
            }
            // 处理简单值
            else if (typeof value !== 'object') {
              queryFieldsArray.push({
                field,
                operator: 'eq',
                value: String(value),
                table: tableName,
              });
            }
            // 处理操作符对象，如 {$gte: value}
            else {
              const op = Object.keys(value)[0];
              if (op.startsWith('$')) {
                const opValue = value[op];
                queryFieldsArray.push({
                  field,
                  operator: op.replace('$', ''),
                  value: String(opValue),
                  table: tableName,
                });
              }
            }
          });
        }
      });

      console.log('解析后的查询字段:', queryFieldsArray);
    } catch (e) {
      console.error('解析查询条件失败:', e);
    }

    setQueryFields(queryFieldsArray);

    // 填充表单数据
    const formData: JobFormData = {
      name: job.name,
      host: host,
      port: port,
      username: job.database.username,
      password: job.database.password || '', // 确保password有值
      database: job.database.database,
      tables: job.database.tables,
      selectedFields: selectedFields,
      gcsPath: job.destination.gcsPath,
      fileNamePattern: job.destination.fileNamePattern,
      cronExpression: job.schedule,
      fileType: job.fileType || 'json', // 确保fileType有值
      compressionType: job.compressionType || 'zip', // 默认为zip
      backupType: job.backupType || 'full', // 默认为全量备份
      query: typeof job.query === 'object' ? JSON.stringify(job.query) : job.query || '{}', // 确保query不是undefined，并且是字符串
      sourceType: job.sourceType || 'mongodb', // 使用API返回的sourceType字段
      // 新增：正则表达式模式相关字段
      tableSelectionMode: job.tableSelectionMode || 'fixed',
      regexPattern: job.regexPattern || '',
      sharedConfig: job.sharedConfig || {
        fields: ['all'],
        query: '{}',
      },
    };

    console.log('=== 即将设置jobFormData ===');
    console.log('新的jobFormData数据:', JSON.stringify(formData, null, 2));
    console.log('特别关注的字段:');
    console.log('- tableSelectionMode:', formData.tableSelectionMode);
    console.log('- regexPattern:', formData.regexPattern);

    // 使用flushSync确保状态同步更新
    flushSync(() => {
      console.log('=== 执行setJobFormData ===');
      setJobFormData(formData);
      setSelectedTables(job.database.tables);
    });

    console.log('=== jobFormData设置完成 ===');
    console.log('formData.tableSelectionMode:', formData.tableSelectionMode);

    // 恢复正则表达式相关状态
    console.log('=== 开始恢复正则表达式相关状态 ===');
    console.log('job.tableSelectionMode:', job.tableSelectionMode);
    console.log('job.regexPattern:', job.regexPattern);
    console.log('当前regexPattern状态:', regexPattern);
    console.log('当前matchedTables状态:', matchedTables);

    if (job.tableSelectionMode === 'regex') {
      console.log('=== 处理正则模式 ===');
      console.log('即将设置regexPattern为:', job.regexPattern);
      flushSync(() => {
        setRegexPattern(job.regexPattern || '');
      });
      console.log('regexPattern设置完成');

      // 重新匹配表
      if (job.regexPattern) {
        console.log('=== 开始重新匹配表 ===');
        console.log('使用的正则表达式:', job.regexPattern);
        matchTablesByRegex(job.regexPattern);
      } else {
        console.log('没有正则表达式，跳过匹配');
      }
    } else {
      console.log('=== 处理固定模式 ===');
      flushSync(() => {
        setRegexPattern('');
        setMatchedTables([]);
      });
      console.log('固定模式状态设置完成');
    }

    // 获取表和字段信息，传入最新的表单数据
    handleTablesUpdated(job.database.tables, formData);

    // 先打开模态框
    setJobModalVisible(true);

    // 在模态框打开后，设置表单的初始值，确保所有字段被正确设置
    // 这里延迟时间设置更长，确保模态框和表单完全渲染完成
    setTimeout(() => {
      if (formRef.current) {
        try {
          console.log('手动设置表单字段值为:', {
            sourceType: job.sourceType,
            name: job.name,
            tableSelectionMode: job.tableSelectionMode,
            regexPattern: job.regexPattern,
          });

          // 重要: 先设置表单字段，然后强制更新表单
          formRef.current.setFieldsValue({
            sourceType: job.sourceType || 'mongodb',
            name: job.name,
            tableSelectionMode: job.tableSelectionMode || 'fixed',
            regexPattern: job.regexPattern || '',
          });

          // 记录日志以便调试
          const currentValues = formRef.current.getFieldsValue();
          console.log('设置后的表单字段值:', currentValues);

          // 再次确保正则表达式状态正确设置
          console.log('=== 延迟后再次检查和设置状态 ===');
          console.log('job.tableSelectionMode:', job.tableSelectionMode);
          console.log('job.regexPattern:', job.regexPattern);
          console.log('当前jobFormData.tableSelectionMode:', jobFormData.tableSelectionMode);
          console.log('当前regexPattern状态:', regexPattern);

          if (job.tableSelectionMode === 'regex') {
            console.log('=== 延迟后处理正则模式 ===');
            console.log('即将再次设置regexPattern为:', job.regexPattern);

            // 确保 regexPattern 状态与 jobFormData 同步
            setRegexPattern(job.regexPattern || '');

            // 确保 tableSelectionMode 在 jobFormData 中正确设置
            setJobFormData((prev) => {
              console.log('=== 延迟后更新jobFormData ===');
              console.log('prev:', prev);
              const updated = {
                ...prev,
                tableSelectionMode: 'regex' as 'fixed' | 'regex',
                regexPattern: job.regexPattern || '',
              };
              console.log('updated:', updated);
              return updated;
            });

            // 如果有正则表达式，执行匹配
            if (job.regexPattern) {
              console.log('=== 延迟后执行表匹配 ===');
              matchTablesByRegex(job.regexPattern);
            }
          } else {
            console.log('=== 延迟后处理固定模式 ===');
            // 确保固定模式的状态正确
            setRegexPattern('');
            setMatchedTables([]);
            setJobFormData((prev) => ({
              ...prev,
              tableSelectionMode: 'fixed',
              regexPattern: '',
            }));
          }
        } catch (error) {
          console.error('设置表单字段值失败:', error);
        }
      } else {
        console.error('formRef.current不存在，无法设置表单值');
      }
    }, 500); // 增加延迟时间，确保表单完全渲染
  };

  // 关闭任务模态框
  const closeJobModal = () => {
    console.log('关闭任务模态框...');

    // 先隐藏模态框
    setJobModalVisible(false);

    // 检查是否正在编辑状态
    const isEditing = !!editingJobId;

    // 延迟一下再清除数据，避免UI闪烁
    setTimeout(() => {
      console.log('准备重置表单和状态...');

      // 重置步骤到第一步
      setCurrentStep(0);

      // 如果是正在创建新任务（不是编辑），则完全重置状态
      if (!isEditing) {
        console.log('不是编辑状态，完全重置表单数据');

        // 重置编辑状态
        setEditingJobId(null);
        setTargetTableKeys([]);
        setCurrentTable(null);
        setFieldDataSource([]);

        // 重置查询相关状态
        setQueryFields([]);
        setCurrentQueryField('');
        setCurrentQueryOperator('eq');
        setCurrentQueryValue('');
        setCurrentQueryTable('');

        // 重置表单 - 确保所有字段都被清除
        if (formRef.current) {
          formRef.current.resetFields();
        }

        // 使用form实例也重置一下
        form.resetFields();

        // 重置jobFormData到初始状态
        setJobFormData({
          name: '',
          host: '',
          port: '',
          username: '',
          password: '',
          database: '',
          tables: [],
          selectedFields: {},
          gcsPath: '',
          fileNamePattern: '',
          cronExpression: '0 2 * * *',
          fileType: 'json',
          backupType: 'full',
          query: '{}',
          compressionType: 'zip',
          sourceType: 'mongodb',
          tableSelectionMode: 'fixed',
          regexPattern: '',
          sharedConfig: {
            fields: ['all'],
            query: '{}',
          },
        });
      } else {
        console.log('是编辑状态，保留表单数据');
        // 在编辑状态下，我们不清除jobFormData，只重置表单以便下次编辑
        if (formRef.current) {
          formRef.current.resetFields();
        }
      }

      console.log('表单和状态重置完成');
    }, 300); // 延长清理时间，确保UI操作完成
  };

  // 表单提交
  const handleSubmit = async (values: any) => {
    console.log('StepsForm提交，values:', values);
    console.log('当前selectedTables状态:', selectedTables);
    console.log('当前jobFormData状态:', jobFormData);

    try {
      // 检查values的数据结构
      const isNestedStructure = values.basic && values.destination;
      console.log('是否为嵌套结构表单数据:', isNestedStructure);

      // 在编辑模式下，获取当前编辑的任务数据以提供默认值
      let jobData = null;
      if (editingJobId) {
        jobData = jobs.find((j) => j.id === editingJobId);
      }

      // 构建API请求数据
      const requestData = {
        name: isNestedStructure ? values.sourceType.name : values.name,
        sourceType: isNestedStructure
          ? values.sourceType.sourceType || (jobData ? jobData.sourceType : 'mongodb')
          : values.sourceType || (jobData ? jobData.sourceType : 'mongodb'),
        database: {
          url: isNestedStructure
            ? `${values.basic.host}:${values.basic.port}`
            : `${values.host}:${values.port}`,
          username: isNestedStructure ? values.basic.username || '' : values.username || '',
          password: isNestedStructure ? values.basic.password || '' : values.password || '',
          database: isNestedStructure ? values.basic.database : values.database,
          tables: jobFormData.tableSelectionMode === 'regex' ? matchedTables : selectedTables,
          fields: jobFormData.selectedFields || {},
        },
        destination: {
          gcsPath: isNestedStructure ? values.destination.gcsPath : values.gcsPath,
          fileNamePattern: isNestedStructure
            ? values.destination.fileNamePattern
            : values.fileNamePattern,
        },
        schedule: isNestedStructure ? values.basic.cronExpression : values.cronExpression,
        format: isNestedStructure ? values.basic.fileType : values.fileType,
        compressionType: isNestedStructure ? values.basic.compressionType : values.compressionType,
        // 自动根据是否有查询条件来决定backupType
        backupType: jobFormData.query && jobFormData.query !== '{}' ? 'incremental' : 'full',
        query:
          jobFormData.query && jobFormData.query !== '{}'
            ? typeof jobFormData.query === 'string'
              ? JSON.parse(jobFormData.query)
              : jobFormData.query
            : {},
        // 新增：正则表达式模式相关字段
        tableSelectionMode: jobFormData.tableSelectionMode || 'fixed',
        regexPattern: jobFormData.regexPattern || '',
        sharedConfig: jobFormData.sharedConfig || null,
      };

      // 检查必要的字段是否存在
      if (!requestData.name) {
        message.error('Backup Workflow cannot be empty');
        return false;
      }

      if (!requestData.database.database) {
        message.error('Database name cannot be empty');
        return false;
      }

      if (!requestData.schedule) {
        message.error('Backup schedule cannot be empty');
        return false;
      }

      console.log('发送到API的请求数据:', JSON.stringify(requestData, null, 2));

      if (editingJobId) {
        // 更新现有任务
        setLoading(true);
        try {
          const response = await authFetch(`/api/backup/${editingJobId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestData),
          });

          const result = await response.json();
          console.log('更新任务API响应:', result);

          if (result.success) {
            message.success(intl.formatMessage({ id: 'pages.backup.messages.taskUpdated' }));
            // 刷新任务列表以获取最新数据
            await fetchJobs();
            setJobModalVisible(false);
            return true;
          } else {
            console.error('更新任务失败:', result.message);
            message.error(
              result.message || intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }),
            );
            return false;
          }
        } catch (error) {
          console.error('更新任务失败:', error);
          message.error(intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }));
          return false;
        } finally {
          setLoading(false);
        }
      } else {
        // 创建新任务
        setLoading(true);
        try {
          const response = await authFetch('/api/backup', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestData),
          });

          const result = await response.json();
          console.log('创建任务API响应:', result);

          if (result.success) {
            message.success(intl.formatMessage({ id: 'pages.backup.messages.taskCreated' }));
            // 刷新任务列表以获取最新数据
            await fetchJobs();
            setJobModalVisible(false);
            return true;
          } else {
            console.error('创建任务失败:', result.message);
            message.error(
              result.message || intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }),
            );
            return false;
          }
        } catch (error) {
          console.error('创建任务失败:', error);
          message.error(intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }));
          return false;
        } finally {
          setLoading(false);
        }
      }
    } catch (error) {
      console.error('Form submission error:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }));
      return false;
    }
  };

  // 删除任务
  const handleDeleteJob = async (jobId: string) => {
    try {
      // 调用真实API
      const response = await authFetch(`/api/backup/${jobId}`, {
        method: 'DELETE',
      });

      const result = await response.json();

      if (result.success) {
        message.success(intl.formatMessage({ id: 'pages.backup.messages.taskDeleted' }));

        // 更新任务列表，从本地列表中删除已删除的任务
        setJobs(jobs.filter((job) => job.id !== jobId));
        setFilteredJobs(filteredJobs.filter((job) => job.id !== jobId));
      } else {
        console.error('删除任务失败:', result.message);
        message.error(
          result.message || intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }),
        );
      }
    } catch (error) {
      console.error('删除任务失败:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }));
    }
  };

  // 切换任务状态
  const toggleJobStatus = async (jobId: string, currentStatus: JobStatus) => {
    try {
      // 确定API端点
      const endpoint = currentStatus === 'enabled' ? 'pause' : 'resume';

      // 调用真实API
      const response = await authFetch(`/api/backup/${jobId}/${endpoint}`, {
        method: 'PUT',
      });

      const result = await response.json();

      if (result.success) {
        const newStatus: JobStatus = currentStatus === 'enabled' ? 'paused' : 'enabled';

        // 临时更新本地状态，提高用户体验
        setJobs(jobs.map((job) => (job.id === jobId ? { ...job, status: newStatus } : job)));

        // 临时更新筛选后的列表
        setFilteredJobs(
          filteredJobs.map((job) => (job.id === jobId ? { ...job, status: newStatus } : job)),
        );

        message.success(
          newStatus === 'enabled'
            ? intl.formatMessage({ id: 'pages.backup.messages.taskEnabled' })
            : intl.formatMessage({ id: 'pages.backup.messages.taskPaused' }),
        );

        // 刷新任务列表，获取完整的最新数据
        await fetchJobs();
      } else {
        console.error('切换任务状态失败:', result.message);
        message.error(
          result.message || intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }),
        );
      }
    } catch (error) {
      console.error('切换任务状态失败:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }));
    }
  };

  // 立即运行任务
  const runJobNow = async (jobId: string) => {
    // 保存原始状态，以便在失败时恢复
    const originalJob = jobs.find((j) => j.id === jobId);
    if (!originalJob) {
      message.error('Corresponding task not found');
      return;
    }

    // 检查任务是否已经在运行中（避免重复执行）
    if (runningTasks.has(jobId)) {
      console.log('任务已在运行中，跳过重复执行');
      return;
    }

    // 确保任务在运行集合中，并更新任务状态
    flushSync(() => {
      // 确保任务在运行中的任务集合中
      setRunningTasks((prev) => new Set([...prev, jobId]));

      // 立即更新任务状态为"运行中"，提供即时的用户反馈
      const updatedJob = {
        lastExecution: {
          status: 'running' as ExecutionStatus,
          time: new Date().toISOString(),
        },
      };

      setJobs((prev) =>
        prev.map((job) =>
          job.id === jobId
            ? {
                ...job,
                ...updatedJob,
              }
            : job,
        ),
      );

      setFilteredJobs((prev) =>
        prev.map((job) =>
          job.id === jobId
            ? {
                ...job,
                ...updatedJob,
              }
            : job,
        ),
      );
    });

    // 定义状态更新函数，用于后续的状态恢复
    const updateJobStatus = (status: ExecutionStatus, lastExecution?: any) => {
      const updatedJob = {
        lastExecution: lastExecution || {
          status,
          time: new Date().toISOString(),
        },
      };

      setJobs((prev) =>
        prev.map((job) =>
          job.id === jobId
            ? {
                ...job,
                ...updatedJob,
              }
            : job,
        ),
      );

      setFilteredJobs((prev) =>
        prev.map((job) =>
          job.id === jobId
            ? {
                ...job,
                ...updatedJob,
              }
            : job,
        ),
      );
    };

    try {
      // 调用异步执行API
      const response = await authFetch(`/api/backup/execute/${jobId}`, {
        method: 'POST',
      });

      const result = await response.json();

      if (result.success && result.taskId) {
        message.success(intl.formatMessage({ id: 'pages.backup.messages.taskRunning' }));

        // 开始轮询任务状态
        const pollTaskStatus = async (taskId: string) => {
          const maxPollingTime = 30 * 60 * 1000; // 30分钟最大轮询时间
          const pollingInterval = 3000; // 3秒轮询间隔
          const startTime = Date.now();

          // 清理轮询定时器的函数
          const clearPollingTimer = () => {
            setPollingTasks((prev) => {
              const newMap = new Map(prev);
              const timer = newMap.get(taskId);
              if (timer) {
                clearTimeout(timer);
                newMap.delete(taskId);
              }
              return newMap;
            });
          };

          const poll = async () => {
            try {
              const statusResponse = await authFetch(`/api/backup/status/${taskId}`, {
                method: 'GET',
              });

              const statusResult = await statusResponse.json();

              if (statusResult.status === 'completed') {
                // 任务成功完成
                updateJobStatus('success', {
                  status: 'success',
                  time: new Date().toISOString(),
                  message: statusResult.message || 'Backup completed successfully',
                });

                // 移除运行状态标记
                setRunningTasks((prev) => {
                  const newSet = new Set(prev);
                  newSet.delete(jobId);
                  return newSet;
                });

                // 清理轮询定时器
                clearPollingTimer();

                message.success(
                  intl.formatMessage({ id: 'pages.backup.messages.taskCompleted' }) ||
                    'Backup completed successfully',
                );

                // 刷新任务列表获取最新状态
                setTimeout(() => fetchJobs(), 1000);
              } else if (statusResult.status === 'failed') {
                // 任务失败
                updateJobStatus('failed', {
                  status: 'failed',
                  time: new Date().toISOString(),
                  message: statusResult.message || 'Backup failed',
                });

                // 移除运行状态标记
                setRunningTasks((prev) => {
                  const newSet = new Set(prev);
                  newSet.delete(jobId);
                  return newSet;
                });

                // 清理轮询定时器
                clearPollingTimer();

                message.error(
                  statusResult.message ||
                    intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }),
                );

                // 刷新任务列表获取最新状态
                setTimeout(() => fetchJobs(), 1000);
              } else if (statusResult.status === 'running') {
                // 任务仍在运行中，检查是否超时
                if (Date.now() - startTime < maxPollingTime) {
                  // 继续轮询
                  const timer = setTimeout(poll, pollingInterval);
                  setPollingTasks((prev) => new Map(prev).set(taskId, timer));
                } else {
                  // 轮询超时
                  console.warn('Backup Workflow status polling timeout');
                  updateJobStatus('failed', {
                    status: 'failed',
                    time: new Date().toISOString(),
                    message: 'Backup Workflow timeout',
                  });

                  // 移除运行状态标记
                  setRunningTasks((prev) => {
                    const newSet = new Set(prev);
                    newSet.delete(jobId);
                    return newSet;
                  });

                  // 清理轮询定时器
                  clearPollingTimer();

                  message.error(
                    intl.formatMessage({ id: 'pages.backup.messages.taskTimeout' }) ||
                      'Backup Workflow timeout',
                  );
                }
              } else {
                // 其他状态，继续轮询
                if (Date.now() - startTime < maxPollingTime) {
                  const timer = setTimeout(poll, pollingInterval);
                  setPollingTasks((prev) => new Map(prev).set(taskId, timer));
                } else {
                  // 轮询超时
                  console.warn('Backup Workflow status polling timeout');
                  updateJobStatus('failed', {
                    status: 'failed',
                    time: new Date().toISOString(),
                    message: 'Backup Workflow timeout',
                  });

                  // 移除运行状态标记
                  setRunningTasks((prev) => {
                    const newSet = new Set(prev);
                    newSet.delete(jobId);
                    return newSet;
                  });

                  // 清理轮询定时器
                  clearPollingTimer();

                  message.error(
                    intl.formatMessage({ id: 'pages.backup.messages.taskTimeout' }) ||
                      'Backup Workflow timeout',
                  );
                }
              }
            } catch (pollError) {
              console.error('轮询任务状态失败:', pollError);

              // 如果轮询失败，等待一段时间后重试
              if (Date.now() - startTime < maxPollingTime) {
                const timer = setTimeout(poll, pollingInterval * 2); // 增加轮询间隔
                setPollingTasks((prev) => new Map(prev).set(taskId, timer));
              } else {
                // 轮询超时，标记任务为失败
                updateJobStatus('failed', {
                  status: 'failed',
                  time: new Date().toISOString(),
                  message: 'Failed to get task status',
                });

                // 移除运行状态标记
                setRunningTasks((prev) => {
                  const newSet = new Set(prev);
                  newSet.delete(jobId);
                  return newSet;
                });

                // 清理轮询定时器
                clearPollingTimer();

                message.error(
                  intl.formatMessage({ id: 'pages.backup.messages.taskStatusFailed' }) ||
                    'Failed to get task status',
                );
              }
            }
          };

          // 开始轮询
          const initialTimer = setTimeout(poll, pollingInterval);
          setPollingTasks((prev) => new Map(prev).set(taskId, initialTimer));
        };

        // 开始轮询任务状态
        pollTaskStatus(result.taskId);
      } else {
        console.error('提交备份任务失败:', result.message);

        // API失败时，恢复到之前的状态
        updateJobStatus(originalJob.lastExecution?.status || 'not_run', originalJob.lastExecution);

        // 移除运行状态标记
        setRunningTasks((prev) => {
          const newSet = new Set(prev);
          newSet.delete(jobId);
          return newSet;
        });

        message.error(
          result.message || intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }),
        );
      }
    } catch (error) {
      console.error('运行任务失败:', error);

      // 网络错误时，恢复到之前的状态
      updateJobStatus(originalJob.lastExecution?.status || 'not_run', originalJob.lastExecution);

      // 移除运行状态标记
      setRunningTasks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(jobId);
        return newSet;
      });

      message.error(intl.formatMessage({ id: 'pages.backup.messages.taskFailed' }));
    }
  };

  // 查看备份历史
  const viewJobHistory = (jobId: string) => {
    // 获取当前任务的GCS路径
    const job = jobs.find((j) => j.id === jobId);
    if (!job || !job.destination.gcsPath) {
      message.error(intl.formatMessage({ id: 'pages.backup.messages.noGcsPath' }));
      return;
    }

    // 将gs://bucket-name/path 转换为 https://console.cloud.google.com/storage/browser/bucket-name/path
    const gcsPath = job.destination.gcsPath;
    let gcsUrl = '';

    try {
      // 解析GCS路径
      const matches = gcsPath.match(/^gs:\/\/([^/]+)\/?(.*)/);
      if (matches && matches.length > 1) {
        const bucket = matches[1];
        const path = matches[2] || '';

        // 构建GCS控制台URL
        gcsUrl = `https://console.cloud.google.com/storage/browser/${bucket}/${path}`;

        // 在新标签页中打开GCS URL
        window.open(gcsUrl, '_blank');
      } else {
        throw new Error('Invalid GCS path format');
      }
    } catch (error) {
      console.error('Failed to parse GCS path:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.invalidGcsPath' }));
    }

    // 保留此注释，以便将来可能需要恢复历史页面功能
    // navigate(`/backup/history/${jobId}`);
  };

  // 表格列定义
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
        return record.lastExecution?.message ? (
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
        // Any other word the configuration carries is shown as it is rather
        // than drawn as a failure.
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
      render: (time: string) => (
        <Timestamp value={time ? dayjs(time).format('YYYY-MM-DD HH:mm:ss') : ''} />
      ),
    },
    {
      title: intl.formatMessage({ id: 'pages.backup.jobList.nextRun' }),
      dataIndex: 'nextExecution',
      key: 'nextRun',
      width: 155,
      render: (time: string) => (
        <Timestamp
          value={time ? dayjs(time).format('YYYY-MM-DD HH:mm:ss') : ''}
          empty="Not scheduled"
        />
      ),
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
                  icon={<CloudUploadOutlined />}
                  disabled={record.status === 'paused'}
                  onClick={(e) => {
                    e.stopPropagation();
                    Modal.confirm({
                      title: intl.formatMessage({ id: 'pages.backup.confirm.runNowTitle' }),
                      content: intl.formatMessage({ id: 'pages.backup.confirm.runNowContent' }),
                      okText: intl.formatMessage({ id: 'pages.backup.confirm.ok' }),
                      cancelText: intl.formatMessage({ id: 'pages.backup.confirm.cancel' }),
                      onOk: () => {
                        flushSync(() => {
                          setRunningTasks((prev) => new Set([...prev, record.id]));
                        });
                        runJobNow(record.id);
                      },
                    });
                  }}
                />
              </Tooltip>
            )}
            <Tooltip title={intl.formatMessage({ id: 'pages.backup.tooltip.edit' })}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  showEditJobModal(record.id);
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
              <Button type="text" size="small" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  // 搜索框变化处理
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchText(value);

    // 在前端对已加载的数据进行过滤，不调用API
    if (value) {
      const filteredData = jobs.filter(
        (job) =>
          job.name.toLowerCase().includes(value.toLowerCase()) ||
          job.database.database.toLowerCase().includes(value.toLowerCase()) ||
          job.database.tables.some((table) => table.toLowerCase().includes(value.toLowerCase())) ||
          job.destination.gcsPath.toLowerCase().includes(value.toLowerCase()),
      );
      setFilteredJobs(filteredData);
    } else {
      setFilteredJobs(jobs);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (searchInputRef.current) {
        searchInputRef.current.blur();
      }
    }
  };

  // 刷新任务列表
  const handleRefresh = async () => {
    setLoading(true);
    try {
      // 调用真实API
      const response = await authFetch('/api/backup', {
        method: 'GET',
      });

      const result = await response.json();

      if (result.success) {
        // 将API返回数据格式映射到应用所需格式
        // 确保result.data是数组，如果为null或undefined则使用空数组
        const rawData = Array.isArray(result.data) ? result.data : [];

        const mappedData = rawData.map((item: any) => {
          // 处理fields字段，确保格式正确
          const fields: { [table: string]: string[] } = {};

          if (item.database && item.database.fields) {
            Object.keys(item.database.fields).forEach((table) => {
              if (typeof item.database.fields[table] === 'string') {
                const fieldValue = item.database.fields[table];
                // If it's "all" identifier, use directly
                if (fieldValue === 'all') {
                  fields[table] = ['all'];
                } else {
                  // If it's a string, convert to array
                  fields[table] = [fieldValue];
                }
              } else if (Array.isArray(item.database.fields[table])) {
                const fieldArray = item.database.fields[table];
                // If array contains "all" identifier, use directly
                if (fieldArray.includes('all')) {
                  fields[table] = ['all'];
                } else {
                  // If already an array, use directly
                  fields[table] = fieldArray;
                }
              }
            });
          }

          return {
            // A number in the response, a string in this interface: see the
            // other mapping of this list.
            id: String(item.id),
            name: item.name || '',
            database: {
              url: item.database?.url || '',
              username: item.database?.username || '',
              password: item.database?.password || '',
              database: item.database?.database || '',
              tables: item.database?.tables || [],
              fields: fields, // Use processed fields
            },
            destination: {
              gcsPath: item.destination?.gcsPath || '',
              fileNamePattern: item.destination?.fileNamePattern || '',
            },
            schedule: item.schedule || '',
            lastExecution: item.lastBackupTime
              ? {
                  status: 'success' as ExecutionStatus, // Assume backup time indicates success
                  time: item.lastBackupTime,
                  message: '',
                }
              : undefined,
            nextExecution: item.nextBackupTime || '',
            status: (item.status as JobStatus) || 'disabled',
            fileType: (item.format as 'json' | 'bson' | 'csv' | 'sql') || 'json',
            compressionType: (item.compressionType as 'zip' | 'gzip' | 'none') || 'zip', // Handle compression type
            backupType: (item.backupType as 'full' | 'incremental') || 'full', // Handle backup type
            query: item.query || '{}', // Handle query conditions
            sourceType: item.sourceType as 'mongodb' | 'mysql', // Use API returned source type directly
            tableSelectionMode: (item.tableSelectionMode as 'fixed' | 'regex') || 'fixed', // Add table selection mode
            regexPattern: item.regexPattern || '', // Add regular expression pattern
            createdAt: item.lastUpdateTime || '',
            updatedAt: item.lastUpdateTime || '',
          };
        });

        setJobs(mappedData);

        // 清理运行状态标记，因为我们获取到了最新的实际状态
        setRunningTasks(new Set());

        // 清理已完成任务的轮询定时器
        const completedTasks = Array.from(pollingTasks.keys()).filter((taskId) => {
          const jobId = taskId.split('_')[1]; // 假设taskId格式为 backup_jobId_timestamp
          const job = mappedData.find((j: BackupJob) => j.id === jobId);
          return job && job.lastExecution && job.lastExecution.status !== 'running';
        });

        if (completedTasks.length > 0) {
          setPollingTasks((prev) => {
            const newMap = new Map(prev);
            completedTasks.forEach((taskId) => {
              const timer = newMap.get(taskId);
              if (timer) {
                clearTimeout(timer);
                newMap.delete(taskId);
              }
            });
            return newMap;
          });
        }

        // 如果有搜索条件，应用搜索过滤
        if (searchText) {
          const filteredData = mappedData.filter(
            (job: BackupJob) =>
              job.name.toLowerCase().includes(searchText.toLowerCase()) ||
              job.database.database.toLowerCase().includes(searchText.toLowerCase()) ||
              job.database.tables.some((table: string) =>
                table.toLowerCase().includes(searchText.toLowerCase()),
              ) ||
              job.destination.gcsPath.toLowerCase().includes(searchText.toLowerCase()),
          );
          setFilteredJobs(filteredData);
        } else {
          setFilteredJobs(mappedData);
        }

        message.success(intl.formatMessage({ id: 'pages.backup.messages.refreshSuccess' }));
      } else {
        // 只有在API明确返回错误时才显示错误消息
        console.error('刷新任务列表失败:', result.message);
        message.error(
          result.message || intl.formatMessage({ id: 'pages.backup.messages.refreshFailed' }),
        );
      }
    } catch (error) {
      // 只有在网络错误或解析错误时才显示错误消息
      console.error('刷新任务列表失败:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.refreshFailed' }));
    } finally {
      setLoading(false);
    }
  };

  // Handle column visibility change
  const handleColumnVisibilityChange = (checkedValues: string[]) => {
    setVisibleColumns(checkedValues);
  };

  // Filter columns based on visibility settings
  const getVisibleColumns = () => {
    return columns.filter((col) => {
      const key = col.key as string;
      return visibleColumns.includes(key);
    });
  };

  // Column selection popover content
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
                  {typeof column.title === 'string' ? column.title : key}
                </Checkbox>
              </div>
            );
          })}
        </div>
      </Checkbox.Group>
    </div>
  );

  // 验证基本信息是否已填写完整，并测试连接
  const testDatabaseConnection = async (formData: JobFormData) => {
    try {
      // 验证必填字段
      if (!formData.host || !formData.port || !formData.database) {
        message.error(intl.formatMessage({ id: 'pages.backup.messages.pleaseCompleteDBInfo' }));
        return false;
      }

      // 构建API请求参数，参考AddSync.tsx
      const payload = {
        dbType: formData.sourceType || 'mongodb', // 提供默认值避免undefined
        host: formData.host,
        port: formData.port,
        user: formData.username || '',
        password: formData.password || '',
        database: formData.database || '',
        // 编辑既有任务时表单里的密码是掩码，后端靠这个 id 解析回真实密码
        backupId: editingJobId || '',
      };

      console.log('Testing database connection with payload:', payload);

      try {
        // 使用新的API服务调用
        const result = await testConnection(payload);

        if (result.success && result.data.tables) {
          // 获取数据库表信息并处理表数据
          const tables: string[] = result.data.tables;

          // 更新所有表的状态，用于正则表达式匹配
          setAllTables(tables);

          // 处理表数据更新
          await handleTablesUpdated(tables, formData);

          // 测试成功消息
          message.success(intl.formatMessage({ id: 'pages.backup.messages.connectionSuccess' }));
          return true;
        } else {
          // 显示错误消息
          message.error(
            result.data.message ||
              intl.formatMessage({ id: 'pages.backup.messages.connectionFailed' }),
          );
          return false;
        }
      } catch (error) {
        console.error('Database connection test failed:', error);
        message.error(intl.formatMessage({ id: 'pages.backup.messages.connectionFailed' }));
        return false;
      }
    } catch (error) {
      console.error('Error in testDatabaseConnection:', error);
      message.error(intl.formatMessage({ id: 'pages.backup.messages.pleaseCompleteDBInfo' }));
      return false;
    }
  };

  // 处理步骤变化 - 不再重复获取表和字段信息，因为handleBeforeStepChange已经完成了
  const handleStepChange = async (current: number) => {
    console.log('步骤变化到:', current);

    // 如果进入到数据选择步骤（索引为2）
    if (current === 2) {
      console.log('进入数据选择步骤 - 不需要重复获取表和字段信息，前一步已经处理');
      // 不需要任何操作，因为在handleBeforeStepChange中已经完成了连接测试和表格加载
    }
  };

  // 处理步骤切换前的验证
  const handleBeforeStepChange = async (current: number, target: number): Promise<boolean> => {
    console.log('步骤切换验证，当前步骤:', current, '目标步骤:', target);

    // 从源类型步骤（索引0）到基本信息步骤（索引1）时，不需要特殊验证
    if (current === 0 && target === 1) {
      return true;
    }

    // 从基本信息步骤（索引1）到数据选择步骤（索引2）时，验证并测试连接
    if (current === 1 && target === 2) {
      console.log('从基本信息到数据选择，进行连接验证');

      // 直接从表单获取数据并进行测试连接
      if (!formRef.current) {
        console.error('表单实例不存在，无法验证');
        message.error('Form instance does not exist, please try again');
        return false;
      }

      try {
        // 先验证基本信息表单是否有效
        try {
          await formRef.current.validateFields(['basic']);
        } catch (validationError) {
          console.error('表单验证错误:', validationError);
          // 表单验证会显示错误信息，这里不需要再显示
          return false;
        }

        // 获取表单值 - 这是获取当前活动表单的值
        const allValues = formRef.current.getFieldsValue(true);
        console.log('完整表单值:', allValues);

        // 使用与Test Connection按钮相同的方式 - 直接从当前表单值获取
        // 因为我们在基本信息步骤（索引1），所以可以直接获取当前活动表单值
        const basicValues = {
          host: allValues.host,
          port: allValues.port,
          username: allValues.username,
          password: allValues.password,
          database: allValues.database,
          cronExpression: allValues.cronExpression,
          fileType: allValues.fileType,
        };

        // 添加调试信息，查看jobFormData的完整内容
        console.log('当前jobFormData内容:', jobFormData);

        // 尝试多种方式获取sourceType
        let sourceTypeValue;

        // 1. 直接从表单字段值获取
        try {
          // getFieldValue获取指定路径的值
          const sourceTypeFormValue = formRef.current.getFieldValue(['sourceType', 'sourceType']);
          console.log('通过getFieldValue获取的sourceType:', sourceTypeFormValue);
          if (sourceTypeFormValue) {
            sourceTypeValue = sourceTypeFormValue;
          }
        } catch (e) {
          console.warn('通过getFieldValue获取sourceType出错:', e);
        }

        // 2. 尝试通过validateFields获取第一步表单的值
        if (!sourceTypeValue) {
          try {
            // 验证并获取第一步表单的值
            const firstStepForm = await formRef.current.validateFields(['sourceType']);
            console.log('通过validateFields获取的第一步表单:', firstStepForm);
            if (
              firstStepForm &&
              firstStepForm.sourceType &&
              typeof firstStepForm.sourceType === 'object'
            ) {
              sourceTypeValue = firstStepForm.sourceType.sourceType;
              console.log('从validateFields提取的sourceType:', sourceTypeValue);
            } else if (
              firstStepForm &&
              firstStepForm.sourceType &&
              typeof firstStepForm.sourceType === 'string'
            ) {
              sourceTypeValue = firstStepForm.sourceType;
              console.log('从validateFields直接获取的sourceType:', sourceTypeValue);
            }
          } catch (e) {
            console.warn('通过validateFields获取sourceType出错:', e);
          }
        }

        // 3. 如果上面都失败，从jobFormData获取
        if (!sourceTypeValue) {
          sourceTypeValue = jobFormData.sourceType;
          console.log('从jobFormData获取的sourceType:', sourceTypeValue);
        }

        // 4. 从端口信息判断数据库类型
        if (!sourceTypeValue) {
          // 根据端口推断数据库类型
          if (basicValues.port === '3306') {
            sourceTypeValue = 'mysql';
            console.log('根据端口3306推断为MySQL');
          } else if (basicValues.port === '27017') {
            sourceTypeValue = 'mongodb';
            console.log('根据端口27017推断为MongoDB');
          }
        }

        // 5. 兜底使用默认值
        if (!sourceTypeValue) {
          sourceTypeValue = 'mongodb'; // 默认值
          console.log('使用默认值mongodb');
        }

        console.log('步骤验证使用的sourceType:', sourceTypeValue);
        console.log('步骤验证使用的基本信息:', basicValues);
        console.log('当前编辑状态:', editingJobId);

        // 在编辑模式下，从当前编辑的任务获取额外信息
        let jobData = null;
        if (editingJobId) {
          jobData = jobs.find((j) => j.id === editingJobId);
          console.log('当前编辑的任务数据:', jobData);
        }

        // 直接使用当前表单获取的值
        const host = basicValues.host || '';
        const port = basicValues.port || '';
        const database = basicValues.database || '';

        console.log('最终使用的连接参数:', { host, port, database });

        // 验证必填字段
        if (!host || !port || !database) {
          console.error('基本信息不完整:', { host, port, database });
          message.error(intl.formatMessage({ id: 'pages.backup.messages.pleaseCompleteDBInfo' }));
          return false;
        }

        // 构建测试连接数据 - 与Test Connection按钮使用相同的方式
        const testData: JobFormData = {
          name: allValues.name || jobFormData.name,
          sourceType: sourceTypeValue, // 使用jobFormData中的sourceType
          host,
          port,
          username: basicValues.username || (jobData ? jobData.database.username : ''),
          password: basicValues.password || (jobData ? jobData.database.password : ''),
          database,
          cronExpression: basicValues.cronExpression || (jobData ? jobData.schedule : ''),
          fileType: basicValues.fileType || (jobData ? jobData.fileType : 'json'),
          tables: [],
          selectedFields: {},
          gcsPath: '',
          fileNamePattern: '',
          backupType: 'full',
          query: '{}',
          compressionType: 'zip',
          tableSelectionMode: 'fixed',
        };

        console.log('步骤验证使用的测试数据:', testData);

        // 显示加载提示
        message.loading(
          intl.formatMessage({ id: 'pages.backup.messages.testingConnection' }) ||
            '正在测试连接...',
          0,
        );

        try {
          // 执行测试连接 - 确保等待结果返回
          const result = await testDatabaseConnection(testData);

          // 关闭加载提示
          message.destroy();

          if (!result) {
            message.error(
              intl.formatMessage({ id: 'pages.backup.messages.connectionRequiredToProceed' }) ||
                '连接验证失败，请确保数据库连接信息正确并测试连接成功后再继续',
            );
            return false; // 连接失败，阻止进入下一步
          }

          // 连接成功，允许进入下一步
          message.success(
            intl.formatMessage({ id: 'pages.backup.messages.connectionSuccess' }) || '连接成功',
          );
          return true;
        } catch (connError) {
          // 关闭加载提示
          message.destroy();
          console.error('连接测试失败:', connError);
          message.error(
            intl.formatMessage({ id: 'pages.backup.messages.connectionFailed' }) || '连接失败',
          );
          return false; // 连接失败，阻止进入下一步
        }
      } catch (error) {
        console.error('处理步骤验证时出错:', error);
        message.error('Error occurred during validation, please try again');
        return false;
      }
    }

    // 其他步骤切换不需要特殊验证
    return true;
  };

  // 生成查询条件JSON字符串 - 这个函数需要在handleAddQueryField之前定义
  const updateQueryString = (fields: QueryField[]) => {
    if (fields.length === 0) {
      setJobFormData({
        ...jobFormData,
        query: '{}',
      });
      return;
    }

    try {
      // 使用表名组织查询条件
      const queryObj: Record<string, Record<string, any>> = {};

      fields.forEach((field) => {
        // 确保表对象存在
        if (!queryObj[field.table]) {
          queryObj[field.table] = {};
        }

        // 处理日期范围类型
        if (field.isDateRange && field.dateRange) {
          const dateRange = field.dateRange;

          // 直接在字段上设置日期范围配置
          queryObj[field.table][field.field] = {
            type: dateRange.type,
            startOffset: dateRange.startOffset,
            endOffset: dateRange.endOffset,
          };
        } else {
          // 处理普通值
          let value: any = field.value;

          // 处理数值类型
          if (!isNaN(Number(value)) && field.field !== '_id') {
            value = Number(value);
          }

          // 处理布尔类型
          if (value === 'true' || value === 'false') {
            value = value === 'true';
          }

          // 处理操作符
          if (field.operator === 'eq') {
            queryObj[field.table][field.field] = value;
          } else {
            if (!queryObj[field.table][field.field]) {
              queryObj[field.table][field.field] = {};
            }
            queryObj[field.table][field.field][`$${field.operator}`] = value;
          }
        }
      });

      const queryStr = JSON.stringify(queryObj);
      setJobFormData({
        ...jobFormData,
        query: queryStr,
      });
    } catch (error) {
      console.error('Error creating query string:', error);
      setJobFormData({
        ...jobFormData,
        query: '{}',
      });
    }
  };

  // 添加查询条件字段
  const handleAddQueryField = () => {
    if (!currentQueryField) {
      message.warning(intl.formatMessage({ id: 'pages.backup.query.fieldRequired' }));
      return;
    }

    // 在正则表达式模式下，对所有匹配的表应用查询字段；在固定模式下，只对当前选中的表应用
    let tablesToApply: string[] = [];

    if (jobFormData.tableSelectionMode === 'regex' && matchedTables.length > 0) {
      // 正则表达式模式：对所有匹配的表应用查询字段
      tablesToApply = matchedTables;
    } else if (jobFormData.tableSelectionMode === 'fixed' && currentQueryTable) {
      // 固定模式：只对当前选中的表应用查询字段
      tablesToApply = [currentQueryTable];
    } else {
      // 没有选中表或没有匹配的表
      const errorMsg =
        jobFormData.tableSelectionMode === 'regex'
          ? 'Please set up regular expression table matching first'
          : intl.formatMessage({ id: 'pages.backup.dataSelection.selectTableFirst' });
      message.warning(errorMsg);
      return;
    }

    // 为每个目标表创建查询字段
    const newFields: QueryField[] = [];

    tablesToApply.forEach((tableName) => {
      let newField: QueryField = {
        table: tableName,
        field: currentQueryField,
        operator: currentQueryOperator,
        value: currentQueryValue,
      };

      // 如果是日期范围查询，添加相关字段
      if (currentQueryOperator === 'dateRange') {
        try {
          const dateConfig = JSON.parse(currentQueryValue);
          newField = {
            ...newField,
            isDateRange: true,
            dateRange: {
              type: dateConfig.type as 'daily' | 'weekly' | 'monthly' | 'custom',
              startOffset: dateConfig.startOffset,
              endOffset: dateConfig.endOffset,
            },
          };
        } catch (e) {
          console.error('解析日期范围配置失败:', e);
          message.error(intl.formatMessage({ id: 'pages.backup.query.invalidDateRange' }));
          return;
        }
      }

      newFields.push(newField);
    });

    const newQueryFields = [...queryFields, ...newFields];
    setQueryFields(newQueryFields);

    // 显示成功消息
    if (tablesToApply.length > 1) {
      message.success(
        `Query fields added to ${tablesToApply.length} tables: ${tablesToApply.join(', ')}`,
      );
    } else {
      message.success(`Query fields added to table ${tablesToApply[0]}`);
    }

    // 重置输入
    setCurrentQueryField('');
    setCurrentQueryOperator('eq'); // 重置操作符为默认值
    setCurrentQueryValue('');

    // 更新查询JSON字符串
    updateQueryString(newQueryFields);
  };

  // 删除查询条件字段
  const handleRemoveQueryField = (index: number) => {
    const newFields = [...queryFields];
    newFields.splice(index, 1);
    setQueryFields(newFields);

    // 更新查询JSON字符串
    updateQueryString(newFields);
  };

  // 在return语句之前添加以下CSS样式
  const tableStyles = `
    /* 强制固定列保持样式一致 */
    .backup-table .ant-table-cell-fix-right {
      background-color: #fff !important;
      z-index: 10 !important;
    }
    .backup-table .ant-table-thead > tr > th.ant-table-cell-fix-right {
      background-color: #fafafa !important;
    }
    .backup-table .ant-table-tbody > tr:hover > td.ant-table-cell-fix-right {
      background-color: #f5f5f5 !important;
    }
    
    /* 确保按钮在同一高度对齐 */
    .action-button {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      height: 28px !important;
      width: 28px !important;
      padding: 0 !important;
      margin: 0 4px !important;
      vertical-align: middle !important;
    }
    
    /* 强制删除按钮与其他按钮保持相同的高度和位置 */
    .action-button.danger {
      color: #ff4d4f !important;
    }
    .action-button.danger:hover {
      color: #ff7875 !important;
      background: rgba(255, 77, 79, 0.1) !important;
    }
  `;

  return (
    <div className="job-list-container" style={{ padding: '20px 24px 32px' }}>
      <style>{tableStyles}</style>
      <PageHeader
        title={intl.formatMessage({ id: 'pages.backup.jobList.title' })}
        description="Scheduled exports of source data to object storage, with the result of the last run of each."
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={handleRefresh} loading={loading}>
              {intl.formatMessage({ id: 'pages.backup.jobList.refresh' })}
            </Button>
            <Popover
              content={<ColumnSelectionContent />}
              title={intl.formatMessage({ id: 'pages.backup.jobList.columns' })}
              trigger="click"
              placement="bottomRight"
              overlayClassName="column-selection-popover"
            >
              <Button icon={<SettingOutlined />}>
                {intl.formatMessage({ id: 'pages.backup.jobList.columns' })}
              </Button>
            </Popover>
            <Button type="primary" icon={<PlusOutlined />} onClick={showCreateJobModal}>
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
            onChange={handleSearchChange}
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

      {/* 创建/编辑任务表单 - 使用StepsForm替换原来的Modal+Tabs结构 */}
      <StepsForm
        formRef={formRef}
        onFinish={handleSubmit}
        current={currentStep}
        onCurrentChange={async (current) => {
          // 验证步骤切换
          const canProceed = await handleBeforeStepChange(currentStep, current);
          if (!canProceed) {
            return;
          }

          setCurrentStep(current);
          handleStepChange(current);
        }}
        // 添加表单初始化完成回调
        onFormFinish={(name: string, values: any) => {
          console.log(`Step ${name} 完成，值:`, values);
        }}
        // 添加表单字段变化回调
        onFormChange={(name: string, info: any) => {
          console.log(`Step ${name} 字段变化:`, info);
        }}
        formProps={{
          preserve: true,
          validateMessages: {
            required: '${label} 不能为空', // 直接使用静态消息模板，Ant Design表单会自动填充label
          },
        }}
        stepsProps={{
          size: 'small',
        }}
        stepsFormRender={(dom, submitter) => (
          <Modal
            title={
              editingJobId
                ? intl.formatMessage({ id: 'pages.backup.modal.editTitle' })
                : intl.formatMessage({ id: 'pages.backup.modal.createTitle' })
            }
            open={jobModalVisible}
            onCancel={closeJobModal}
            width={800}
            footer={submitter}
            maskClosable={false}
            destroyOnClose
          >
            {dom}
          </Modal>
        )}
      >
        {/* 步骤1：源类型 */}
        <StepsForm.StepForm
          name="sourceType"
          title={intl.formatMessage({ id: 'pages.backup.tabs.sourceType' }) || 'Source Type'}
          initialValues={{
            // 这里直接从jobs数组中获取当前编辑的任务数据，而不是依赖状态
            sourceType: editingJobId
              ? // 如果是编辑模式，尝试从jobs数组中获取sourceType
                jobs.find((j) => j.id === editingJobId)?.sourceType ||
                jobFormData.sourceType ||
                'mongodb'
              : 'mongodb',
            name: editingJobId
              ? // 同样，也从jobs数组中获取name
                jobs.find((j) => j.id === editingJobId)?.name || jobFormData.name || ''
              : '',
          }}
        >
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'pages.backup.form.name' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'pages.backup.form.name.required' }),
              },
            ]}
          >
            <Input placeholder={intl.formatMessage({ id: 'pages.backup.form.name.placeholder' })} />
          </Form.Item>

          <Form.Item
            name="sourceType"
            label={intl.formatMessage({ id: 'pages.backup.form.sourceType' }) || 'Source Type'}
            rules={[
              {
                required: true,
                message:
                  intl.formatMessage({ id: 'pages.backup.form.sourceType.required' }) ||
                  'Please select source type',
              },
            ]}
          >
            <Select
              placeholder={
                intl.formatMessage({ id: 'pages.backup.form.sourceType.placeholder' }) ||
                'Select database type'
              }
              onChange={(value) => {
                // Set default port based on database type
                const portMap: Record<string, string> = {
                  mongodb: '27017',
                  mysql: '3306',
                };

                // Set default fileType based on database type
                const fileTypeMap: Record<string, 'json' | 'bson' | 'csv' | 'sql'> = {
                  mongodb: 'json',
                  mysql: 'csv',
                };

                // Update port field if formRef exists
                if (formRef.current) {
                  const currentFormData = formRef.current.getFieldsValue();
                  // Check if port is already set by user
                  const currentPort = currentFormData.basic?.port;

                  // Only update if port is not set or is one of the default ports
                  if (!currentPort || Object.values(portMap).includes(currentPort)) {
                    // Set form value in next render cycle
                    setTimeout(() => {
                      formRef.current?.setFieldValue(['basic', 'port'], portMap[value] || '');
                      // Also set the default fileType based on database type
                      formRef.current?.setFieldValue(
                        ['basic', 'fileType'],
                        fileTypeMap[value] || 'json',
                      );
                    }, 0);
                  }
                }

                // Update jobFormData
                setJobFormData((prev) => ({
                  ...prev,
                  sourceType: value,
                  fileType: fileTypeMap[value] || 'json', // Update fileType based on sourceType
                }));
              }}
            >
              <Option value="mongodb">MongoDB</Option>
              <Option value="mysql">MySQL</Option>
            </Select>
          </Form.Item>
        </StepsForm.StepForm>

        {/* 步骤2：基本信息 */}
        <StepsForm.StepForm
          name="basic"
          title={intl.formatMessage({ id: 'pages.backup.tabs.basic' })}
          initialValues={
            editingJobId
              ? {
                  host: jobFormData.host,
                  port: jobFormData.port,
                  username: jobFormData.username,
                  password: jobFormData.password,
                  database: jobFormData.database,
                  cronExpression: jobFormData.cronExpression,
                  fileType: jobFormData.fileType,
                  compressionType: jobFormData.compressionType || 'zip',
                }
              : {
                  host: '',
                  port: '',
                  username: '',
                  password: '',
                  database: '',
                  cronExpression: '0 2 * * *',
                  fileType: jobFormData.sourceType === 'mysql' ? 'csv' : 'json',
                  compressionType: 'zip',
                }
          }
        >
          <Form.Item
            name="host"
            label={intl.formatMessage({ id: 'pages.backup.form.host' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'pages.backup.form.host.required' }),
              },
            ]}
          >
            <Input placeholder={intl.formatMessage({ id: 'pages.backup.form.host.placeholder' })} />
          </Form.Item>

          <Form.Item
            name="port"
            label={intl.formatMessage({ id: 'pages.backup.form.port' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'pages.backup.form.port.required' }),
              },
            ]}
          >
            <Input placeholder={intl.formatMessage({ id: 'pages.backup.form.port.placeholder' })} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="username"
                label={intl.formatMessage({ id: 'pages.backup.form.username' })}
              >
                <Input
                  placeholder={intl.formatMessage({ id: 'pages.backup.form.username.placeholder' })}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="password"
                label={intl.formatMessage({ id: 'pages.backup.form.password' })}
              >
                <Input.Password
                  placeholder={intl.formatMessage({ id: 'pages.backup.form.password.placeholder' })}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="database"
            label={intl.formatMessage({ id: 'pages.backup.form.database' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'pages.backup.form.database.required' }),
              },
            ]}
          >
            <Input
              placeholder={intl.formatMessage({ id: 'pages.backup.form.database.placeholder' })}
            />
          </Form.Item>

          <Form.Item
            name="cronExpression"
            label={intl.formatMessage({ id: 'pages.backup.form.cronExpression' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'pages.backup.form.cronExpression.required' }),
              },
            ]}
            tooltip={intl.formatMessage({ id: 'pages.backup.form.cronExpression.tooltip' })}
          >
            <Input
              placeholder={intl.formatMessage({
                id: 'pages.backup.form.cronExpression.placeholder',
              })}
            />
          </Form.Item>

          <Form.Item
            noStyle
            shouldUpdate={(prevValues, currentValues) => {
              return prevValues?.sourceType?.sourceType !== currentValues?.sourceType?.sourceType;
            }}
          >
            {({ getFieldValue, setFieldsValue }) => {
              const currentSourceType =
                getFieldValue(['sourceType', 'sourceType']) || jobFormData.sourceType || 'mongodb';
              const currentFileType = getFieldValue('fileType');

              // Check if current fileType is compatible with sourceType
              const mysqlFormats = ['csv', 'sql'];
              const mongodbFormats = ['json', 'bson'];

              // Auto-correct incompatible fileType
              if (currentSourceType === 'mysql' && !mysqlFormats.includes(currentFileType)) {
                setTimeout(() => {
                  setFieldsValue({ fileType: 'csv' });
                  setJobFormData((prev) => ({ ...prev, fileType: 'csv' }));
                }, 0);
              } else if (
                currentSourceType === 'mongodb' &&
                !mongodbFormats.includes(currentFileType)
              ) {
                setTimeout(() => {
                  setFieldsValue({ fileType: 'json' });
                  setJobFormData((prev) => ({ ...prev, fileType: 'json' }));
                }, 0);
              }

              return (
                <Form.Item
                  name="fileType"
                  label={intl.formatMessage({ id: 'pages.backup.form.fileType' })}
                  rules={[
                    {
                      required: true,
                      message: intl.formatMessage({ id: 'pages.backup.form.fileType.required' }),
                    },
                  ]}
                >
                  <Select
                    placeholder={intl.formatMessage({ id: 'pages.backup.form.fileType.required' })}
                    onChange={(value) => {
                      // Update jobFormData when fileType changes
                      setJobFormData((prev) => ({ ...prev, fileType: value as any }));
                    }}
                  >
                    {currentSourceType === 'mysql' ? (
                      <>
                        <Option value="csv">CSV</Option>
                        <Option value="sql">SQL</Option>
                      </>
                    ) : (
                      <>
                        <Option value="json">JSON</Option>
                        <Option value="bson">BSON</Option>
                      </>
                    )}
                  </Select>
                </Form.Item>
              );
            }}
          </Form.Item>

          <Form.Item
            name="compressionType"
            label="Compression Type"
            rules={[
              {
                required: true,
                message: 'Please select compression type',
              },
            ]}
          >
            <Select placeholder="Select compression type" defaultValue="zip">
              <Option value="zip">ZIP</Option>
              <Option value="gzip">GZIP</Option>
              <Option value="none">None (uncompressed)</Option>
            </Select>
          </Form.Item>

          <Space>
            <Button
              type="primary"
              onClick={async () => {
                if (!formRef.current) {
                  message.error('Form instance does not exist, please try again');
                  return;
                }

                try {
                  // 先获取所有表单字段
                  const allFormValues = formRef.current.getFieldsValue(true);
                  console.log('测试连接时获取的表单值:', allFormValues);

                  // 获取jobFormData中的sourceType - 这是我们在表单之外维护的状态
                  const sourceTypeValue = jobFormData.sourceType;
                  console.log('从jobFormData获取的sourceType:', sourceTypeValue);

                  console.log('最终确定的sourceType值:', sourceTypeValue);
                  // 下面这行有问题 - basic字段应该从allFormValues直接获取
                  // const basicValues = allFormValues.basic || {};

                  // 正确获取basic字段 - 在StepsForm中，当前步骤的表单值直接在根级别
                  const basicValues = {
                    host: allFormValues.host,
                    port: allFormValues.port,
                    username: allFormValues.username,
                    password: allFormValues.password,
                    database: allFormValues.database,
                    cronExpression: allFormValues.cronExpression,
                    fileType: allFormValues.fileType,
                  };

                  console.log('测试连接使用的sourceType:', sourceTypeValue);
                  console.log('当前编辑状态:', editingJobId);

                  // 在编辑模式下，从当前编辑的任务获取额外信息
                  let jobData = null;
                  if (editingJobId) {
                    jobData = jobs.find((j) => j.id === editingJobId);
                    console.log('当前编辑的任务数据:', jobData);
                  }

                  // 如果在编辑模式下，即使表单没有显示全部字段，我们也应该使用现有任务的数据
                  const host =
                    basicValues.host || (jobData ? jobData.database.url.split(':')[0] : '');
                  const port =
                    basicValues.port || (jobData ? jobData.database.url.split(':')[1] : '');
                  const database =
                    basicValues.database || (jobData ? jobData.database.database : '');

                  console.log('最终使用的连接参数:', { host, port, database });

                  // 验证必要字段
                  if (!host || !port || !database) {
                    console.error('基本信息不完整:', { host, port, database });
                    message.error(
                      intl.formatMessage({ id: 'pages.backup.messages.pleaseCompleteDBInfo' }),
                    );
                    return;
                  }

                  // 获取名称 - 可能在不同的位置
                  let name = '';
                  if (allFormValues.name) {
                    name = allFormValues.name;
                  } else if (allFormValues.sourceType?.name) {
                    name = allFormValues.sourceType.name;
                  } else if (jobData) {
                    name = jobData.name;
                  }

                  console.log('使用的name值:', name);
                  console.log('使用的sourceType值:', sourceTypeValue);

                  // 构建测试连接需要的数据
                  const testData: JobFormData = {
                    name: name,
                    sourceType: sourceTypeValue || (jobData ? jobData.sourceType : 'mongodb'),
                    host,
                    port,
                    username: basicValues.username || (jobData ? jobData.database.username : ''),
                    password: basicValues.password || (jobData ? jobData.database.password : ''),
                    database,
                    cronExpression: basicValues.cronExpression || (jobData ? jobData.schedule : ''),
                    fileType: basicValues.fileType || (jobData ? jobData.fileType : 'json'),
                    tables: [],
                    selectedFields: {},
                    gcsPath: '',
                    fileNamePattern: '',
                    backupType: 'full',
                    query: '{}',
                    compressionType: 'zip',
                    tableSelectionMode: 'fixed',
                  };

                  console.log('测试连接使用的完整数据:', testData);

                  // 执行测试连接
                  await testDatabaseConnection(testData);
                } catch (error) {
                  console.error('测试连接过程中出错:', error);
                  message.error('Connection test failed');
                }
              }}
            >
              {intl.formatMessage({ id: 'pages.backup.form.testConnection' })}
            </Button>
          </Space>
        </StepsForm.StepForm>

        {/* 步骤3：数据选择与目标位置 */}
        <StepsForm.StepForm
          name="dataSelectionAndDestination"
          title={
            (intl.formatMessage({ id: 'pages.backup.tabs.dataSelectionAndDestination' }) ||
              'Data Selection & Target Location') as string
          }
          initialValues={{
            backupType: jobFormData.backupType || 'full',
            gcsPath: editingJobId ? jobFormData.gcsPath : '',
            fileNamePattern: editingJobId ? jobFormData.fileNamePattern : '',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', position: 'relative' }}>
            {/* 表选择模式 */}
            <div style={{ marginBottom: 16 }}>
              <Card size="small" title="Table Selection Mode">
                <Radio.Group
                  value={(() => {
                    console.log('=== Radio.Group 渲染 ===');
                    console.log(
                      '当前jobFormData.tableSelectionMode:',
                      jobFormData.tableSelectionMode,
                    );
                    console.log('当前editingJobId:', editingJobId);
                    return jobFormData.tableSelectionMode;
                  })()}
                  onChange={(e) => {
                    console.log('=== Radio.Group onChange触发 ===');
                    console.log('选择的模式:', e.target.value);
                    console.log('当前editingJobId:', editingJobId);
                    const mode = e.target.value;
                    setJobFormData((prev) => ({
                      ...prev,
                      tableSelectionMode: mode,
                    }));

                    // 处理模式切换
                    if (mode === 'regex') {
                      // 切换到正则模式
                      if (!editingJobId) {
                        // 新建模式：重置正则表达式状态
                        setRegexPattern('');
                        setMatchedTables([]);
                      } else {
                        // 编辑模式：恢复已保存的正则表达式
                        const currentJob = jobs.find((j) => j.id === editingJobId);
                        if (currentJob && currentJob.regexPattern) {
                          setRegexPattern(currentJob.regexPattern);
                          matchTablesByRegex(currentJob.regexPattern);
                        } else {
                          setRegexPattern('');
                          setMatchedTables([]);
                        }
                      }
                    } else {
                      // 切换到固定模式：清除正则表达式状态
                      setRegexPattern('');
                      setMatchedTables([]);
                    }
                  }}
                >
                  <Radio value="fixed">Select by table name</Radio>
                  <Radio value="regex">Match by regular expression</Radio>
                </Radio.Group>
                <div style={{ marginTop: 8, fontSize: '12px', color: '#666' }}>
                  {jobFormData.tableSelectionMode === 'fixed'
                    ? 'Select tables individually, each table can be configured with independent fields and query conditions'
                    : 'Use regular expressions to match multiple tables, all matched tables share the same configuration'}
                </div>
              </Card>
            </div>

            {/* 正则表达式模式界面 */}
            {jobFormData.tableSelectionMode === 'regex' && (
              <div style={{ marginBottom: 16 }}>
                <Card size="small" title="Regular Expression Match">
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', marginBottom: 4, fontWeight: 'bold' }}>
                      Table Name Matching Pattern:
                    </label>
                    <Input
                      placeholder="e.g., PurchaseHistory_\d{6}$ matches monthly tables"
                      value={(() => {
                        console.log('=== 正则输入框 渲染 ===');
                        console.log('当前regexPattern状态:', regexPattern);
                        console.log('当前jobFormData.regexPattern:', jobFormData.regexPattern);
                        console.log(
                          '当前jobFormData.tableSelectionMode:',
                          jobFormData.tableSelectionMode,
                        );
                        return regexPattern;
                      })()}
                      onChange={(e) => {
                        console.log('=== 正则输入框 onChange触发 ===');
                        console.log('输入的值:', e.target.value);
                        const pattern = e.target.value;
                        setRegexPattern(pattern);
                        matchTablesByRegex(pattern);
                        setJobFormData((prev) => ({
                          ...prev,
                          regexPattern: pattern,
                        }));
                      }}
                      status={!patternValidation.valid ? 'error' : ''}
                    />
                    {!patternValidation.valid && (
                      <div style={{ color: '#ff4d4f', fontSize: '12px', marginTop: 4 }}>
                        {patternValidation.error}
                      </div>
                    )}
                    <div style={{ marginTop: 8, fontSize: '12px', color: '#666' }}>
                      <strong>Common Examples:</strong>
                      <div>
                        • <code>users\d+$</code> - matches users1, users2, users3, etc.
                      </div>
                      <div>
                        • <code>PurchaseHistory_\d{'{6}'}$</code> - matches PurchaseHistory_202408
                        and other monthly tables
                      </div>
                      <div>
                        • <code>.*History.*</code> - matches all tables containing History
                      </div>
                    </div>
                  </div>

                  {/* 匹配结果 */}
                  {regexPattern && (
                    <div>
                      <div style={{ fontWeight: 'bold', marginBottom: 8 }}>
                        Matched Tables ({matchedTables.length}):
                      </div>
                      {matchedTables.length > 0 ? (
                        <div
                          style={{
                            maxHeight: '120px',
                            overflow: 'auto',
                            border: '1px solid #d9d9d9',
                            borderRadius: '4px',
                            padding: '8px',
                            backgroundColor: '#fafafa',
                          }}
                        >
                          {matchedTables.map((table, index) => (
                            <Tag key={index} color="blue" style={{ margin: 2 }}>
                              {table}
                            </Tag>
                          ))}
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: '16px',
                            textAlign: 'center',
                            color: '#999',
                            border: '1px dashed #d9d9d9',
                            borderRadius: '4px',
                          }}
                        >
                          No matching tables found
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* 固定模式的Transfer组件 */}
            {jobFormData.tableSelectionMode === 'fixed' && (
              <div style={{ marginBottom: 16 }}>
                <Row gutter={[0, 16]}>
                  <Col span={24}>
                    <Transfer
                      dataSource={tableItems}
                      titles={[
                        intl.formatMessage({ id: 'pages.backup.dataSelection.transfer.available' }),
                        intl.formatMessage({ id: 'pages.backup.dataSelection.transfer.selected' }),
                      ]}
                      targetKeys={targetTableKeys}
                      onChange={handleTableChange}
                      filterOption={filterTableOption}
                      showSearch
                      oneWay
                      render={(item) => item.title}
                      listStyle={{
                        width: 300,
                        height: 300,
                      }}
                      operations={[
                        intl.formatMessage({ id: 'pages.backup.dataSelection.transfer.selectAdd' }),
                        intl.formatMessage({
                          id: 'pages.backup.dataSelection.transfer.selectRemove',
                        }),
                      ]}
                    />
                  </Col>
                </Row>
              </div>
            )}

            {((targetTableKeys.length > 0 && jobFormData.tableSelectionMode === 'fixed') ||
              (jobFormData.tableSelectionMode === 'regex' && matchedTables.length > 0)) && (
              <div
                style={{
                  marginTop: 16,
                  border: '1px solid #f0f0f0',
                  borderRadius: '4px',
                  padding: '16px',
                  height: '420px',
                  overflow: 'hidden',
                  position: 'relative',
                  width: '100%',
                  minWidth: '100%',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                }}
                className="backup-config-container"
              >
                {/* 集合选择器 */}
                <Row gutter={[0, 16]}>
                  <Col span={24}>
                    <Space align="center">
                      <Typography.Text strong>
                        {intl.formatMessage({ id: 'pages.backup.dataSelection.selectCollection' })}
                      </Typography.Text>
                      <Select
                        style={{ width: 300 }}
                        placeholder={intl.formatMessage({
                          id: 'pages.backup.dataSelection.selectTable.placeholder',
                        })}
                        value={currentTable}
                        onChange={(value) => {
                          setCurrentTable(value);
                          setCurrentQueryTable(value);
                          handleViewTableFields(value);
                        }}
                        disabled={targetTableKeys.length === 0}
                      >
                        {targetTableKeys.map((table) => (
                          <Select.Option key={table} value={table}>
                            {table}
                          </Select.Option>
                        ))}
                      </Select>
                    </Space>
                  </Col>
                </Row>

                {/* 功能选项卡 */}
                <Tabs
                  defaultActiveKey="collections"
                  style={{
                    marginTop: 16,
                    width: '100%',
                    height: '350px',
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: '350px',
                    maxHeight: '350px',
                  }}
                  destroyInactiveTabPane={false}
                  animated={false}
                  tabBarStyle={{
                    marginBottom: 0,
                    background: '#fafafa',
                    borderRadius: '6px 6px 0 0',
                    padding: '4px',
                    border: '1px solid #d9d9d9',
                    borderBottom: 'none',
                    flexShrink: 0,
                  }}
                  className="backup-tab-container"
                  type="card"
                  size="small"
                  tabBarGutter={2}
                  onChange={() => {
                    // 在下一个事件循环中确保选项卡内容区域高度稳定
                    setTimeout(() => {
                      const contentWrappers = document.querySelectorAll('.tab-content-wrapper');
                      contentWrappers.forEach((wrapper) => {
                        if (wrapper) {
                          (wrapper as HTMLElement).style.height = '300px';
                          (wrapper as HTMLElement).style.minHeight = '300px';
                          (wrapper as HTMLElement).style.maxHeight = '300px';
                        }
                      });
                    }, 0);
                  }}
                >
                  {/* 集合选择选项卡 */}
                  <Tabs.TabPane
                    tab={
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 6px',
                          fontWeight: 500,
                          fontSize: '12px',
                        }}
                      >
                        <DatabaseOutlined style={{ fontSize: '12px' }} />
                        <span>
                          {intl.formatMessage({ id: 'pages.backup.dataSelection.collections' })}
                        </span>
                      </div>
                    }
                    key="collections"
                    forceRender
                  >
                    <div
                      className="tab-content-wrapper"
                      style={{
                        height: '300px',
                        minHeight: '300px',
                        maxHeight: '300px',
                        overflowY: 'auto',
                        background: '#fff',
                        border: '1px solid #d9d9d9',
                        borderTop: 'none',
                        padding: '16px',
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div style={{ marginBottom: '12px' }}>
                        <Typography.Text type="secondary" style={{ fontSize: '14px' }}>
                          {intl.formatMessage({
                            id: 'pages.backup.dataSelection.collections.help',
                          })}
                        </Typography.Text>
                      </div>
                      <Table
                        dataSource={(jobFormData.tableSelectionMode === 'regex'
                          ? matchedTables
                          : targetTableKeys
                        ).map((tableName) => ({
                          key: tableName,
                          tableName,
                          fieldCount: tableFields[tableName]?.length || 0,
                          selectedFieldCount: (() => {
                            const selectedFields = jobFormData.selectedFields[tableName];
                            if (!selectedFields || selectedFields.length === 0) return 0;
                            // 如果选择了"all"标识符，返回所有字段的数量
                            if (selectedFields.includes('all')) {
                              return tableFields[tableName]?.length || 0;
                            }
                            return selectedFields.length;
                          })(),
                          queryCount: queryFields.filter((q) => q.table === tableName).length,
                        }))}
                        columns={[
                          {
                            title: intl.formatMessage({
                              id: 'pages.backup.dataSelection.collections.name',
                            }),
                            dataIndex: 'tableName',
                            key: 'tableName',
                          },
                          {
                            title: intl.formatMessage({
                              id: 'pages.backup.dataSelection.collections.fields',
                            }),
                            dataIndex: 'fieldCount',
                            key: 'fieldCount',
                            render: (count, record) => (
                              <Space>
                                <Badge
                                  count={record.selectedFieldCount}
                                  style={{ backgroundColor: '#52c41a' }}
                                />
                                <Typography.Text type="secondary">/ {count}</Typography.Text>
                              </Space>
                            ),
                          },
                          {
                            title: intl.formatMessage({
                              id: 'pages.backup.dataSelection.collections.queries',
                            }),
                            dataIndex: 'queryCount',
                            key: 'queryCount',
                            render: (count) => (
                              <Badge
                                count={count}
                                style={{ backgroundColor: count > 0 ? '#1890ff' : '#d9d9d9' }}
                              />
                            ),
                          },
                        ]}
                        pagination={false}
                        size="small"
                        rowClassName={(record) =>
                          record.tableName === currentTable ? 'ant-table-row-selected' : ''
                        }
                        onRow={(record) => ({
                          onClick: () => {
                            setCurrentTable(record.tableName);
                            setCurrentQueryTable(record.tableName);
                            // 在正则模式下，需要确保表字段被加载
                            if (jobFormData.tableSelectionMode === 'regex') {
                              // 模拟字段数据，实际应用中这里会调用API
                              const mockFields = [
                                { name: 'id', type: 'String' },
                                { name: 'name', type: 'String' },
                                { name: 'email', type: 'String' },
                                { name: 'created_at', type: 'Date' },
                                { name: 'updated_at', type: 'Date' },
                              ];
                              setTableFields((prev) => ({
                                ...prev,
                                [record.tableName]: mockFields,
                              }));
                            } else {
                              handleViewTableFields(record.tableName);
                            }
                          },
                          style: { cursor: 'pointer' },
                        })}
                      />
                    </div>
                  </Tabs.TabPane>

                  {/* 查询条件选项卡 */}
                  <Tabs.TabPane
                    tab={
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 6px',
                          fontWeight: 500,
                          fontSize: '12px',
                        }}
                      >
                        <FilterOutlined style={{ fontSize: '12px' }} />
                        <span>
                          {intl.formatMessage({ id: 'pages.backup.dataSelection.queryBuilder' })}
                        </span>
                      </div>
                    }
                    key="query"
                    disabled={!currentTable}
                    forceRender
                  >
                    <div
                      className="tab-content-wrapper"
                      style={{
                        height: '300px',
                        minHeight: '300px',
                        maxHeight: '300px',
                        overflowY: 'auto',
                        background: '#fff',
                        border: '1px solid #d9d9d9',
                        borderTop: 'none',
                        padding: '16px',
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        boxSizing: 'border-box',
                      }}
                    >
                      {(jobFormData.tableSelectionMode === 'fixed' && currentTable) ||
                      (jobFormData.tableSelectionMode === 'regex' && matchedTables.length > 0) ? (
                        <>
                          <div style={{ marginBottom: '12px' }}>
                            <Typography.Text type="secondary" style={{ fontSize: '14px' }}>
                              {jobFormData.tableSelectionMode === 'regex'
                                ? `Query fields will be applied to all matched tables (${matchedTables.length}): ${matchedTables.join(', ')}`
                                : intl.formatMessage({
                                    id: 'pages.backup.dataSelection.queryBuilder.help',
                                  })}
                            </Typography.Text>
                          </div>

                          {/* 添加新查询条件 */}
                          <div style={{ marginBottom: 16 }}>
                            <Typography.Title
                              level={5}
                              style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '12px' }}
                            >
                              {intl.formatMessage({
                                id: 'pages.backup.dataSelection.addQueryField',
                              })}
                            </Typography.Title>

                            <Row gutter={8} align="middle">
                              <Col span={8}>
                                <Input
                                  placeholder={intl.formatMessage({
                                    id: 'pages.backup.dataSelection.fieldName',
                                  })}
                                  value={currentQueryField}
                                  onChange={(e) => setCurrentQueryField(e.target.value)}
                                  autoComplete="off"
                                />
                              </Col>
                              <Col span={6}>
                                <Select
                                  value={currentQueryOperator}
                                  onChange={(value) => {
                                    setCurrentQueryOperator(value);
                                    if (value === 'dateRange') {
                                      setCurrentQueryValue(
                                        JSON.stringify({
                                          type: 'daily',
                                          startOffset: -1,
                                          endOffset: 0,
                                        }),
                                      );
                                    } else {
                                      setCurrentQueryValue('');
                                    }
                                  }}
                                  style={{ width: '100%' }}
                                >
                                  <Select.Option value="eq">=</Select.Option>
                                  <Select.Option value="gt">&gt;</Select.Option>
                                  <Select.Option value="gte">&gt;=</Select.Option>
                                  <Select.Option value="lt">&lt;</Select.Option>
                                  <Select.Option value="lte">&lt;=</Select.Option>
                                  <Select.Option value="ne">!=</Select.Option>
                                  <Select.Option value="in">in</Select.Option>
                                  <Select.Option value="nin">not in</Select.Option>
                                  <Select.Option value="dateRange">dateRange</Select.Option>
                                </Select>
                              </Col>
                              <Col span={8}>
                                {currentQueryOperator !== 'dateRange' ? (
                                  <Input
                                    placeholder={intl.formatMessage({
                                      id: 'pages.backup.dataSelection.fieldValue',
                                    })}
                                    value={currentQueryValue}
                                    onChange={(e) => setCurrentQueryValue(e.target.value)}
                                    autoComplete="off"
                                  />
                                ) : (
                                  <Select
                                    value={(() => {
                                      try {
                                        const dateConfig = JSON.parse(currentQueryValue || '{}');
                                        if (dateConfig.type === 'daily') {
                                          if (
                                            dateConfig.startOffset === -1 &&
                                            dateConfig.endOffset === 0
                                          ) {
                                            return 'yesterday';
                                          }
                                        }
                                        return 'yesterday';
                                      } catch {
                                        return 'yesterday';
                                      }
                                    })()}
                                    onChange={(value) => {
                                      let dateConfig;
                                      switch (value) {
                                        case 'yesterday':
                                          dateConfig = {
                                            type: 'daily',
                                            startOffset: -1,
                                            endOffset: 0,
                                          };
                                          break;
                                        case 'last7days':
                                          dateConfig = {
                                            type: 'daily',
                                            startOffset: -7,
                                            endOffset: 0,
                                          };
                                          break;
                                        case 'last30days':
                                          dateConfig = {
                                            type: 'daily',
                                            startOffset: -30,
                                            endOffset: 0,
                                          };
                                          break;
                                        default:
                                          dateConfig = {
                                            type: 'daily',
                                            startOffset: -1,
                                            endOffset: 0,
                                          };
                                      }
                                      setCurrentQueryValue(JSON.stringify(dateConfig));
                                    }}
                                    style={{ width: '100%' }}
                                  >
                                    <Select.Option value="yesterday">
                                      {intl.formatMessage({
                                        id: 'pages.backup.dateRange.yesterday',
                                      })}
                                    </Select.Option>
                                    <Select.Option value="last7days">
                                      {intl.formatMessage({
                                        id: 'pages.backup.dateRange.last7days',
                                      })}
                                    </Select.Option>
                                    <Select.Option value="last30days">
                                      {intl.formatMessage({
                                        id: 'pages.backup.dateRange.last30days',
                                      })}
                                    </Select.Option>
                                  </Select>
                                )}
                              </Col>
                              <Col span={2}>
                                <Button
                                  type="primary"
                                  icon={<PlusOutlined />}
                                  onClick={handleAddQueryField}
                                  disabled={
                                    !currentQueryField ||
                                    (jobFormData.tableSelectionMode === 'fixed' &&
                                      !currentQueryTable) ||
                                    (jobFormData.tableSelectionMode === 'regex' &&
                                      matchedTables.length === 0)
                                  }
                                />
                              </Col>
                            </Row>
                          </div>

                          {/* 查询条件列表 */}
                          <div style={{ marginTop: 20 }}>
                            <Typography.Title
                              level={5}
                              style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '12px' }}
                            >
                              {intl.formatMessage({ id: 'pages.backup.query.conditionList' })}
                            </Typography.Title>
                            {queryFields.filter((q) => q.table === currentTable).length === 0 ? (
                              <div style={{ textAlign: 'center', padding: '16px', color: '#999' }}>
                                {intl.formatMessage({ id: 'pages.backup.query.noConditions' })}
                              </div>
                            ) : (
                              <List
                                bordered
                                dataSource={queryFields.filter((q) => q.table === currentTable)}
                                renderItem={(item: QueryField, index) => (
                                  <List.Item
                                    key={index}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      padding: '12px 16px',
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        flex: 1,
                                        minWidth: 0, // 允许内容被压缩
                                        marginRight: '12px',
                                      }}
                                    >
                                      <Tag color="purple" style={{ flexShrink: 0 }}>
                                        {item.table}
                                      </Tag>
                                      <Tag style={{ flexShrink: 0 }}>{item.field}</Tag>
                                      <Tag color="blue" style={{ flexShrink: 0 }}>
                                        {item.operator}
                                      </Tag>
                                      <Tooltip
                                        title={item.value.length > 20 ? item.value : null}
                                        placement="topLeft"
                                      >
                                        <Tag
                                          color="green"
                                          style={{
                                            maxWidth: '150px',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                          }}
                                        >
                                          {item.value}
                                        </Tag>
                                      </Tooltip>
                                    </div>
                                    <Button
                                      type="text"
                                      danger
                                      icon={<DeleteOutlined />}
                                      onClick={() => {
                                        const globalIndex = queryFields.findIndex(
                                          (q) =>
                                            q.table === item.table &&
                                            q.field === item.field &&
                                            q.operator === item.operator &&
                                            q.value === item.value,
                                        );
                                        handleRemoveQueryField(globalIndex);
                                      }}
                                      style={{
                                        flexShrink: 0,
                                        marginLeft: 'auto',
                                      }}
                                    />
                                  </List.Item>
                                )}
                              />
                            )}
                          </div>
                        </>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '50px 20px' }}>
                          <Empty
                            description={intl.formatMessage({
                              id: 'pages.backup.dataSelection.selectTableFirst',
                            })}
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                          />
                        </div>
                      )}
                    </div>
                  </Tabs.TabPane>

                  {/* 字段选择选项卡 */}
                  <Tabs.TabPane
                    tab={
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 6px',
                          fontWeight: 500,
                          fontSize: '12px',
                        }}
                      >
                        <TableOutlined style={{ fontSize: '12px' }} />
                        <span>
                          {intl.formatMessage({ id: 'pages.backup.dataSelection.fields' })}
                        </span>
                      </div>
                    }
                    key="fields"
                    disabled={!currentTable}
                    forceRender
                  >
                    <div
                      className="tab-content-wrapper"
                      style={{
                        height: '300px',
                        minHeight: '300px',
                        maxHeight: '300px',
                        overflowY: 'auto',
                        background: '#fff',
                        border: '1px solid #d9d9d9',
                        borderTop: 'none',
                        padding: '16px',
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        boxSizing: 'border-box',
                      }}
                    >
                      {currentTable ? (
                        <>
                          <div style={{ marginBottom: '12px' }}>
                            <Typography.Text type="secondary" style={{ fontSize: '14px' }}>
                              {intl.formatMessage({ id: 'pages.backup.dataSelection.fields.help' })}
                            </Typography.Text>
                          </div>

                          <div className="table-actions" style={{ marginBottom: '12px' }}>
                            <Button
                              type="link"
                              size="small"
                              onClick={() => {
                                if (currentTable && tableFields[currentTable]) {
                                  // 直接设置为"all"标识符
                                  setJobFormData({
                                    ...jobFormData,
                                    selectedFields: {
                                      ...jobFormData.selectedFields,
                                      [currentTable]: ['all'],
                                    },
                                  });
                                  // 更新UI显示为选中所有字段
                                  setFieldDataSource((prevFields) =>
                                    prevFields.map((field) => ({
                                      ...field,
                                      selected: true,
                                    })),
                                  );
                                }
                              }}
                            >
                              {intl.formatMessage({
                                id: 'pages.backup.dataSelection.actions.selectAll',
                              })}
                            </Button>
                            <Button
                              type="link"
                              size="small"
                              onClick={() => handleFieldSelectionChange([])}
                            >
                              {intl.formatMessage({
                                id: 'pages.backup.dataSelection.actions.clear',
                              })}
                            </Button>
                          </div>

                          <Table
                            rowSelection={{
                              type: 'checkbox',
                              selectedRowKeys: (() => {
                                const selectedFields =
                                  jobFormData.selectedFields[currentTable] || [];
                                // 如果选择了所有字段，返回所有字段的key
                                if (selectedFields.includes('all')) {
                                  return tableFields[currentTable]?.map((f) => f.name) || [];
                                }
                                return selectedFields;
                              })(),
                              onChange: handleFieldSelectionChange,
                            }}
                            columns={[
                              {
                                title: intl.formatMessage({
                                  id: 'pages.backup.dataSelection.fields.name',
                                }),
                                dataIndex: 'name',
                                key: 'name',
                              },
                              {
                                title: intl.formatMessage({
                                  id: 'pages.backup.dataSelection.fields.type',
                                }),
                                dataIndex: 'type',
                                key: 'type',
                              },
                            ]}
                            dataSource={fieldDataSource}
                            rowKey="key"
                            size="small"
                            pagination={false}
                            className="backup-field-table"
                          />
                        </>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '50px 20px' }}>
                          <Empty
                            description={
                              jobFormData.tableSelectionMode === 'regex'
                                ? 'Please set up regular expression table matching first'
                                : intl.formatMessage({
                                    id: 'pages.backup.dataSelection.selectTableFirst',
                                  })
                            }
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                          />
                        </div>
                      )}
                    </div>
                  </Tabs.TabPane>

                  {/* 目标位置选项卡 */}
                  <Tabs.TabPane
                    tab={
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 6px',
                          fontWeight: 500,
                          fontSize: '12px',
                        }}
                      >
                        <CloudServerOutlined style={{ fontSize: '12px' }} />
                        <span>{intl.formatMessage({ id: 'pages.backup.tabs.destination' })}</span>
                      </div>
                    }
                    key="destination"
                    forceRender
                  >
                    <div
                      className="tab-content-wrapper"
                      style={{
                        height: '300px',
                        minHeight: '300px',
                        maxHeight: '300px',
                        overflowY: 'auto',
                        background: '#fff',
                        border: '1px solid #d9d9d9',
                        borderTop: 'none',
                        padding: '16px',
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div style={{ marginBottom: '12px' }}>
                        <Typography.Text type="secondary" style={{ fontSize: '14px' }}>
                          {intl.formatMessage({ id: 'pages.backup.destination.help' }) ||
                            'Configure Google Cloud Storage settings for backup files'}
                        </Typography.Text>
                      </div>
                      <Form.Item
                        name="gcsPath"
                        label={intl.formatMessage({ id: 'pages.backup.form.gcsPath' })}
                        rules={[
                          {
                            required: true,
                            message: intl.formatMessage({
                              id: 'pages.backup.form.gcsPath.required',
                            }),
                          },
                        ]}
                        tooltip={intl.formatMessage({ id: 'pages.backup.form.gcsPath.tooltip' })}
                      >
                        <Input
                          placeholder={intl.formatMessage({
                            id: 'pages.backup.form.gcsPath.placeholder',
                          })}
                        />
                      </Form.Item>

                      <Form.Item
                        name="fileNamePattern"
                        label={intl.formatMessage({ id: 'pages.backup.form.fileNamePattern' })}
                        rules={[
                          {
                            required: true,
                            message: intl.formatMessage({
                              id: 'pages.backup.form.fileNamePattern.required',
                            }),
                          },
                          {
                            validator: (_, value) => {
                              if (!value) return Promise.resolve();
                              try {
                                new RegExp(value);
                                return Promise.resolve();
                              } catch (error) {
                                return Promise.reject(
                                  new Error(
                                    intl.formatMessage({
                                      id: 'pages.backup.form.fileNamePattern.invalid',
                                    }),
                                  ),
                                );
                              }
                            },
                          },
                        ]}
                        tooltip={intl.formatMessage({
                          id: 'pages.backup.form.fileNamePattern.tooltip',
                        })}
                      >
                        <Input
                          placeholder={intl.formatMessage({
                            id: 'pages.backup.form.fileNamePattern.placeholder',
                          })}
                          onMouseEnter={(e) => {
                            // 当鼠标悬停时显示正则表达式匹配示例
                            const pattern = (e.target as HTMLInputElement).value;
                            if (pattern) {
                              try {
                                const regex = new RegExp(pattern);
                                const examples = [
                                  'backup_2024-01-15_user_data.json',
                                  'backup_2024-01-15_product_catalog.json',
                                  'backup_2024-01-15_order_history.json',
                                  'sync_2024-01-15_logs.csv',
                                  'export_2024-01-15_analytics.bson',
                                ];
                                const matches = examples.filter((example) => regex.test(example));
                                if (matches.length > 0) {
                                  console.log('匹配的文件名示例:', matches);
                                }
                              } catch (error) {
                                console.log('正则表达式无效');
                              }
                            }
                          }}
                        />
                      </Form.Item>
                    </div>
                  </Tabs.TabPane>
                </Tabs>
              </div>
            )}
          </div>
        </StepsForm.StepForm>
      </StepsForm>
    </div>
  );
};

// 修改最后的导出部分
const BackupPage: React.FC = () => {
  return (
    <div className="backup-container">
      <JobList />
    </div>
  );
};

export default BackupPage;
