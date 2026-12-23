import React, { useState } from 'react';
import { Button, Col, Input, List, Row, Select, Space, Tag, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import type { Condition } from '@/services/ant-design-pro/syncTypes';

interface Props {
  table: string;
  conditions: Condition[];
  add: (condition: Condition) => void;
  remove: (condition: Condition) => void;
}

export default function TableConditions({ table, conditions, add, remove }: Props) {
  const intl = useIntl();
  const t = (key: string) => intl.formatMessage({ id: 'pages.sync.' + key });
  const [field, setField] = useState('');
  const [operator, setOperator] = useState('=');
  const [value, setValue] = useState('');
  const date = operator === 'dateRange';

  return (
    <>
      <Typography.Title level={5}>{t('addQueryField')}</Typography.Title>
      <Row gutter={[8, 8]} align="middle">
        <Col xs={12} sm={8}>
          <Input
            placeholder={t('fieldName')}
            value={field}
            onChange={(e) => setField(e.target.value)}
            autoComplete="off"
          />
        </Col>
        <Col xs={12} sm={6}>
          <Select
            aria-label="Operator"
            value={operator}
            style={{ width: '100%' }}
            options={[
              ...['=', '!=', '>', '>=', '<', '<='].map((op) => ({ value: op, label: op })),
              { value: 'dateRange', label: t('dateRange') },
            ]}
            onChange={(op) => {
              setOperator(op);
              setValue(op === 'dateRange' ? 'daily' : '');
            }}
          />
        </Col>
        <Col xs={19} sm={8}>
          {date ? (
            <Select
              aria-label="Date range"
              value={value}
              onChange={setValue}
              style={{ width: '100%' }}
              options={['Yesterday', 'daily', 'weekly', 'monthly'].map((period) => ({
                value: period,
                label: t(period.toLowerCase()),
              }))}
            />
          ) : (
            <Input
              placeholder={t('value')}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="off"
            />
          )}
        </Col>
        <Col xs={5} sm={2}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              add({ table, field, operator, value });
              setField('');
              setValue(date ? 'daily' : '');
            }}
            disabled={!field.trim()}
            aria-label="Add condition"
            title={!field.trim() ? t('fieldRequired') : undefined}
          />
        </Col>
      </Row>
      <Typography.Title level={5} style={{ marginTop: 20 }}>
        {t('conditionList')}
      </Typography.Title>
      <List
        bordered
        size="small"
        dataSource={conditions}
        locale={{ emptyText: t('noConditions') }}
        renderItem={(condition) => (
          <List.Item
            actions={[
              <Button
                key="remove"
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label="Remove condition"
                onClick={() => remove(condition)}
              />,
            ]}
          >
            <Space wrap size={0}>
              <Tag>{condition.field}</Tag>
              <Tag color="blue">{condition.operator}</Tag>
              <Tag color="green">{condition.value}</Tag>
            </Space>
          </List.Item>
        )}
      />
    </>
  );
}
