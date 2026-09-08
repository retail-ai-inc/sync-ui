import React from 'react';
import { Space, Tooltip, Typography } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { brand, mono, shadow } from '@/theme';

/**
 * The pieces every page is built from.
 *
 * Each page used to invent its own header, its own status colours and its own
 * way of showing a host, so no two looked alike. These are the shared answers:
 * a page header, a figure tile, a status pill, an engine chip and a source ->
 * target pair.
 */

const { Text } = Typography;

export const PageHeader: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}> = ({ title, description, actions, meta }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 16,
      flexWrap: 'wrap',
      marginBottom: 16,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <h1
          style={{
            margin: 0,
            fontSize: 21,
            fontWeight: 650,
            letterSpacing: '-0.02em',
            color: brand.ink,
          }}
        >
          {title}
        </h1>
        {meta}
      </div>
      {description ? (
        <div style={{ marginTop: 5, fontSize: 13, color: brand.muted, maxWidth: 760 }}>
          {description}
        </div>
      ) : null}
    </div>
    {actions ? <Space size={8}>{actions}</Space> : null}
  </div>
);

export const StatTile: React.FC<{
  label: React.ReactNode;
  value: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'primary';
  hint?: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ label, value, tone = 'neutral', hint, icon }) => {
  const colour = {
    neutral: brand.ink,
    primary: brand.primary,
    success: brand.success,
    warning: brand.warning,
    danger: brand.danger,
  }[tone];

  return (
    <div
      style={{
        flex: '1 1 160px',
        minWidth: 150,
        padding: '14px 16px',
        background: brand.surface,
        border: `1px solid ${brand.line}`,
        borderRadius: 12,
        boxShadow: shadow.card,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          color: brand.faint,
        }}
      >
        {icon}
        {label}
      </div>
      <div
        style={{
          marginTop: 6,
          fontSize: 24,
          fontWeight: 650,
          lineHeight: 1.15,
          letterSpacing: '-0.02em',
          color: colour,
        }}
      >
        {value}
      </div>
      {hint ? <div style={{ marginTop: 2, fontSize: 12, color: brand.muted }}>{hint}</div> : null}
    </div>
  );
};

/** The page's headline figures as one banded card, not a row of loose boxes. */
export const StatRow: React.FC<{
  items: {
    label: React.ReactNode;
    value: React.ReactNode;
    tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'primary';
    hint?: React.ReactNode;
  }[];
}> = ({ items }) => (
  <div
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      background: brand.surface,
      border: `1px solid ${brand.line}`,
      borderRadius: 12,
      boxShadow: shadow.card,
      marginBottom: 16,
      overflow: 'hidden',
    }}
  >
    {items.map((item, index) => (
      <div
        key={index}
        style={{
          flex: '1 1 150px',
          minWidth: 130,
          padding: '13px 18px',
          borderLeft: index === 0 ? undefined : `1px solid ${brand.lineSoft}`,
        }}
      >
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 600,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            color: brand.faint,
          }}
        >
          {item.label}
        </div>
        <div
          style={{
            marginTop: 3,
            fontSize: 22,
            fontWeight: 650,
            lineHeight: 1.2,
            letterSpacing: '-0.02em',
            color: {
              neutral: brand.ink,
              primary: brand.primary,
              success: brand.success,
              warning: brand.warning,
              danger: brand.danger,
            }[item.tone || 'neutral'],
          }}
        >
          {item.value}
        </div>
        {item.hint ? (
          <div style={{ marginTop: 1, fontSize: 12, color: brand.muted }}>{item.hint}</div>
        ) : null}
      </div>
    ))}
  </div>
);

type Tone = 'success' | 'danger' | 'warning' | 'neutral' | 'info';

const tones: Record<Tone, { fg: string; bg: string; dot: string }> = {
  success: { fg: '#047857', bg: '#ecfdf5', dot: '#10b981' },
  danger: { fg: '#b91c1c', bg: '#fef2f2', dot: '#ef4444' },
  warning: { fg: '#b45309', bg: '#fffbeb', dot: '#f59e0b' },
  info: { fg: '#1d4ed8', bg: '#eff6ff', dot: '#3b82f6' },
  neutral: { fg: '#475569', bg: '#f1f5f9', dot: '#94a3b8' },
};

/** How a word maps to a colour, in one place, for every page. */
export function toneOf(status?: string): Tone {
  const s = (status || '').toLowerCase();
  if (['running', 'completed', 'active', 'success', 'succeeded', 'enabled', 'ok'].includes(s)) {
    return 'success';
  }
  if (['error', 'failed', 'failure'].includes(s)) return 'danger';
  if (['pending', 'paused', 'warning', 'partial', 'starting', 'stopping'].includes(s)) {
    return 'warning';
  }
  if (['syncing', 'in_progress', 'inprogress', 'running_now'].includes(s)) return 'info';
  return 'neutral';
}

export const StatusBadge: React.FC<{
  status?: string;
  label?: React.ReactNode;
  pulse?: boolean;
}> = ({ status, label, pulse }) => {
  const tone = tones[toneOf(status)];
  const text = label ?? status ?? '—';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        height: 24,
        padding: '0 9px 0 8px',
        fontSize: 12.5,
        fontWeight: 550,
        color: tone.fg,
        background: tone.bg,
        borderRadius: 999,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          background: tone.dot,
          boxShadow: pulse ? `0 0 0 3px ${tone.dot}22` : undefined,
        }}
      />
      {text}
    </span>
  );
};

const engines: Record<string, { label: string; fg: string; bg: string }> = {
  mongodb: { label: 'MongoDB', fg: '#0f766e', bg: '#effcf9' },
  mysql: { label: 'MySQL', fg: '#a16207', bg: '#fefce8' },
  mariadb: { label: 'MariaDB', fg: '#9a3412', bg: '#fff7ed' },
  postgresql: { label: 'PostgreSQL', fg: '#1d4ed8', bg: '#eff6ff' },
  postgres: { label: 'PostgreSQL', fg: '#1d4ed8', bg: '#eff6ff' },
  redis: { label: 'Redis', fg: '#b91c1c', bg: '#fef2f2' },
};

export const EngineTag: React.FC<{ engine?: string }> = ({ engine }) => {
  const key = (engine || '').toLowerCase();
  const spec = engines[key] || { label: engine || '—', fg: brand.body, bg: brand.lineSoft };

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        height: 24,
        padding: '0 9px',
        fontSize: 12.5,
        fontWeight: 550,
        color: spec.fg,
        background: spec.bg,
        borderRadius: 6,
        whiteSpace: 'nowrap',
      }}
    >
      {spec.label}
    </span>
  );
};

/** A small neutral label: a file format, a backup type, a compression. */
export const Chip: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      height: 20,
      padding: '0 7px',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.03em',
      textTransform: 'uppercase',
      color: brand.muted,
      background: brand.lineSoft,
      borderRadius: 5,
      whiteSpace: 'nowrap',
    }}
  >
    {children}
  </span>
);

/** A host, in the type hosts belong in, truncated with the whole of it on hover. */
export const Endpoint: React.FC<{ value?: string; sub?: string }> = ({ value, sub }) => {
  if (!value) return <Text type="secondary">—</Text>;
  return (
    <Tooltip title={sub ? `${value} · ${sub}` : value}>
      <span style={{ display: 'inline-flex', flexDirection: 'column', minWidth: 0 }}>
        <span
          style={{
            fontFamily: mono,
            fontSize: 12.5,
            color: brand.ink,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {value}
        </span>
        {sub ? <span style={{ fontSize: 11.5, color: brand.faint }}>{sub}</span> : null}
      </span>
    </Tooltip>
  );
};

/** source -> target, which is what a replication task is. */
export const Route: React.FC<{
  from?: string;
  to?: string;
  fromSub?: string;
  toSub?: string;
}> = ({ from, to, fromSub, toSub }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
    <Endpoint value={from} sub={fromSub} />
    <ArrowRightOutlined style={{ fontSize: 11, color: brand.faint, flex: '0 0 auto' }} />
    <Endpoint value={to} sub={toSub} />
  </div>
);

/** A titled block of settings, with the explanation beside the controls. */
export const SectionCard: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  extra?: React.ReactNode;
}> = ({ title, description, children, extra }) => (
  <section
    style={{
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 280px) minmax(0, 1fr)',
      gap: 32,
      padding: '22px 24px',
      background: brand.surface,
      border: `1px solid ${brand.line}`,
      borderRadius: 12,
      boxShadow: shadow.card,
      marginBottom: 16,
    }}
    className="sync-section-card"
  >
    <header>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650, color: brand.ink }}>{title}</h2>
      {description ? (
        <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.65, color: brand.muted }}>
          {description}
        </p>
      ) : null}
      {extra ? <div style={{ marginTop: 12 }}>{extra}</div> : null}
    </header>
    <div style={{ minWidth: 0 }}>{children}</div>
  </section>
);

/** A muted line of secondary text, e.g. a timestamp under a name. */
export const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontSize: 12, color: brand.faint }}>{children}</span>
);

/** A timestamp, in a fixed width so a column of them lines up. */
export const Timestamp: React.FC<{ value?: string; empty?: string }> = ({
  value,
  empty = 'Never',
}) => {
  if (!value) return <Muted>{empty}</Muted>;
  const [date, time] = value.split(' ');
  return (
    <span style={{ fontFamily: mono, fontSize: 12.5, color: brand.body, whiteSpace: 'nowrap' }}>
      {date}
      {time ? <span style={{ color: brand.faint }}> {time}</span> : null}
    </span>
  );
};
