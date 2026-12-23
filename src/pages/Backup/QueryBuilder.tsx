import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Button,
  Col,
  Input,
  List,
  Row,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import React, { useState } from 'react';
import type { BackupQuery, BackupRequest } from '@/services/ant-design-pro/backup';
import { addFilter, removeFilter, type QueryField } from './queries';

interface Props {
  sourceType: BackupRequest['sourceType'];
  query: BackupQuery;
  rows: QueryField[];
  applyTo: string[];
  onChange: (query: BackupQuery) => void;
}

const operators = [
  ['eq', '='],
  ['gt', '>'],
  ['gte', '>='],
  ['lt', '<'],
  ['lte', '<='],
  ['ne', '!='],
  ['in', 'in'],
  ['nin', 'not in'],
  ['dateRange', 'dateRange'],
].map(([value, label]) => ({ value, label }));

// Sync's MySQL exporter accepts scalar equality and daily date windows.
const mysqlOperators = operators.filter(({ value }) => value === 'eq' || value === 'dateRange');

export default function QueryBuilder({ sourceType, query, rows, applyTo, onChange }: Props) {
  const mysql = sourceType === 'mysql';
  const intl = useIntl();
  const t = (id: string) => intl.formatMessage({ id: 'pages.backup.' + id });
  const [field, setField] = useState('');
  const [operator, setOperator] = useState('eq');
  const [value, setValue] = useState('');

  function add() {
    if (!field.trim()) return;
    if (mysql && !/^[A-Za-z_][A-Za-z0-9_$]*$/.test(field)) {
      message.error(
        'Enter a single MySQL column name using letters, digits, underscores or dollar signs. Start with a letter or underscore.',
      );
      return;
    }
    try {
      onChange(addFilter(query, applyTo, field, operator, value));
    } catch (error) {
      message.error(
        error instanceof SyntaxError
          ? 'Enter a JSON array or a comma-separated list.'
          : error instanceof Error
            ? error.message
            : 'Could not add condition.',
      );
      return;
    }
    setField('');
    setOperator('eq');
    setValue('');
  }

  return (
    <div className="tab-content-wrapper">
      <Typography.Text type="secondary">
        {applyTo.length > 1
          ? `New conditions apply to all ${applyTo.length} matching tables.`
          : t('dataSelection.queryBuilder.help')}
      </Typography.Text>
      {mysql && (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          MySQL exports support equality and date ranges. Existing conditions are preserved until
          removed.
        </Typography.Paragraph>
      )}
      <Typography.Title level={5}>{t('dataSelection.addQueryField')}</Typography.Title>
      <Row gutter={[8, 8]} align="middle">
        <Col xs={12} sm={8}>
          <Input
            placeholder={t('dataSelection.fieldName')}
            value={field}
            onChange={(e) => setField(e.target.value)}
          />
        </Col>
        <Col xs={12} sm={6}>
          <Select
            value={operator}
            aria-label="Operator"
            style={{ width: '100%' }}
            options={mysql ? mysqlOperators : operators}
            onChange={(op) => {
              setOperator(op);
              setValue(op === 'dateRange' ? '1' : '');
            }}
          />
        </Col>
        <Col xs={19} sm={8}>
          {operator === 'dateRange' ? (
            <Select
              value={value}
              aria-label="Date range"
              onChange={setValue}
              style={{ width: '100%' }}
              options={[
                { value: '1', label: t('dateRange.yesterday') },
                { value: '7', label: t('dateRange.last7days') },
                { value: '30', label: t('dateRange.last30days') },
              ]}
            />
          ) : (
            <Input
              placeholder={
                operator === 'in' || operator === 'nin'
                  ? 'Values separated by commas'
                  : t('dataSelection.fieldValue')
              }
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
        </Col>
        <Col xs={5} sm={2}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            aria-label="Add condition"
            onClick={add}
            disabled={!field.trim() || !applyTo.length}
          />
        </Col>
      </Row>
      <Typography.Title level={5}>{t('query.conditionList')}</Typography.Title>
      <List
        bordered
        dataSource={rows}
        locale={{ emptyText: t('query.noConditions') }}
        renderItem={(item) => (
          <List.Item
            actions={[
              <Button
                key="remove"
                type="text"
                danger
                aria-label="Remove condition"
                icon={<DeleteOutlined />}
                onClick={() => onChange(removeFilter(query, item))}
              />,
            ]}
          >
            <Space wrap size={0}>
              <Tag color="purple">{item.table}</Tag>
              <Tag>{item.field}</Tag>
              <Tag color="blue">{item.operator}</Tag>
              <Tooltip title={item.value}>
                <Tag
                  color="green"
                  style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {item.value}
                </Tag>
              </Tooltip>
            </Space>
          </List.Item>
        )}
      />
    </div>
  );
}
