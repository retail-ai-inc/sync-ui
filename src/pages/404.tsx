import { history, useIntl } from '@umijs/max';
import { Button } from 'antd';
import React from 'react';
import { brand, mono } from '@/theme';

const NoFoundPage: React.FC = () => {
  const intl = useIntl();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '70vh',
        padding: 24,
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontFamily: mono,
          fontSize: 13,
          fontWeight: 600,
          letterSpacing: '0.14em',
          color: brand.faint,
        }}
      >
        404
      </div>
      <h1
        style={{
          margin: '10px 0 0',
          fontSize: 26,
          fontWeight: 650,
          letterSpacing: '-0.02em',
          color: brand.ink,
        }}
      >
        This page does not exist
      </h1>
      <p style={{ margin: '8px 0 22px', maxWidth: 420, fontSize: 13.5, color: brand.muted }}>
        {intl.formatMessage({ id: 'pages.404.subTitle' })}
      </p>
      <Button type="primary" onClick={() => history.push('/')}>
        {intl.formatMessage({ id: 'pages.404.buttonText' })}
      </Button>
    </div>
  );
};

export default NoFoundPage;
