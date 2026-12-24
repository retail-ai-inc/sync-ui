import React from 'react';
import { Segmented, Space, Tooltip, Typography } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { brand, mono, shadow } from '@/theme';

/**
 * The pieces every page is built from.
 *
 * Each page used to invent its own header, its own status colours and its own
 * way of showing a host, so no two looked alike. These are the shared answers:
 * a page header, a panel with its filters, a status pill, an engine chip and a
 * source -> target pair.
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
      alignItems: 'center',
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
        <div style={{ marginTop: 4, fontSize: 13, color: brand.muted, maxWidth: 760 }}>
          {description}
        </div>
      ) : null}
    </div>
    {actions ? <Space size={8}>{actions}</Space> : null}
  </div>
);

/** A page's main surface: a toolbar, and the table it acts on. */
export const Panel: React.FC<{ toolbar?: React.ReactNode; children: React.ReactNode }> = ({
  toolbar,
  children,
}) => (
  <section className="panel">
    {toolbar ? <div className="panel-toolbar">{toolbar}</div> : null}
    {children}
  </section>
);

/** Filters with their counts, so a page needs no separate row of figures. */
export const CountFilter = <T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (value: T) => void;
  items: { value: T; label: string; count: number; danger?: boolean }[];
}) => (
  <Segmented<T>
    value={value}
    onChange={onChange}
    options={items.map((item) => ({
      value: item.value,
      label: (
        <span>
          {item.label}{' '}
          <span
            style={{
              color: item.danger && item.count ? brand.danger : brand.faint,
              fontWeight: 600,
            }}
          >
            {item.count}
          </span>
        </span>
      ),
    }))}
  />
);

/** The name of a record. It opens the editor for people who may use it. */
export const RecordName: React.FC<{
  name: string;
  detail: React.ReactNode;
  onOpen?: () => void;
}> = ({ name, detail, onOpen }) => (
  <div className="record-name">
    {onOpen ? (
      <button type="button" title={name} onClick={onOpen}>
        {name}
      </button>
    ) : (
      <strong title={name}>{name}</strong>
    )}
    <div>{detail}</div>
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
  'mysql-mongodb': { label: 'MySQL → MongoDB', fg: '#6d28d9', bg: '#f5f3ff' },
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
      <span
        style={{ display: 'inline-flex', flexDirection: 'column', minWidth: 0, maxWidth: '100%' }}
      >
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
