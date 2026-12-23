import React from 'react';
import { Col, Input, Row, Switch, Typography } from 'antd';
import { useIntl } from '@umijs/max';
import type { AdvancedSettings } from '@/services/ant-design-pro/syncTypes';

interface Props {
  values: AdvancedSettings;
  onChange: (value: AdvancedSettings) => void;
}

const toggles = ['syncIndexes', 'ignoreDeleteOps', 'uploadToGcs'] as const;

export default function TableSettings({ values, onChange }: Props) {
  const intl = useIntl();
  const t = (key: string) => intl.formatMessage({ id: 'pages.sync.' + key });
  return (
    <>
      <Typography.Title level={5}>{t('advancedSettings')}</Typography.Title>
      <div
        style={{ border: '1px solid #f0f0f0', borderRadius: 4, padding: 16, background: '#fafafa' }}
      >
        {toggles.map((key) => (
          <Row key={key} align="middle" style={{ marginBottom: 16 }}>
            <Col span={18}>
              <Typography.Text strong>{t(key)}</Typography.Text>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t(key + 'Desc')}
                </Typography.Text>
              </div>
            </Col>
            <Col span={6} style={{ textAlign: 'right' }}>
              <Switch
                aria-label={t(key)}
                checked={values[key]}
                onChange={(checked) => onChange({ ...values, [key]: checked })}
              />
            </Col>
          </Row>
        ))}
        {values.uploadToGcs && (
          <label>
            <Typography.Text strong>{t('gcsAddress')}</Typography.Text>
            <Input
              style={{ marginTop: 8 }}
              placeholder={t('gcsAddressPlaceholder')}
              value={values.gcsAddress}
              onChange={(event) => onChange({ ...values, gcsAddress: event.target.value })}
              autoComplete="off"
            />
          </label>
        )}
      </div>
    </>
  );
}
