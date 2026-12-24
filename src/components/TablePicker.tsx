import { SearchOutlined } from '@ant-design/icons';
import { Empty, Input, Segmented, Table, Tooltip } from 'antd';
import React, { useMemo, useState } from 'react';
import { brand } from '@/theme';

interface Props {
  tables: string[];
  selected: string[];
  /** Omit it for a list the user does not choose, such as pattern matches. */
  onSelect?: (names: string[]) => void;
  active?: string;
  onActivate: (name: string) => void;
  /** A few words on what has been configured for a table. */
  describe?: (name: string) => string;
  emptyText?: string;
}

// Keep the saved order and append new names. A reordered list would show up as
// a change to every table in the stored mapping.
export function mergeSelection(previous: string[], next: string[]) {
  const wanted = new Set(next);
  const kept = previous.filter((name) => wanted.has(name));
  const known = new Set(kept);
  return [...kept, ...next.filter((name) => !known.has(name))];
}

export default function TablePicker({
  tables,
  selected,
  onSelect,
  active,
  onActivate,
  describe,
  emptyText = 'No tables found',
}: Props) {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'all' | 'selected'>('all');
  const available = useMemo(() => new Set(tables), [tables]);
  const names = useMemo(
    () => [...selected.filter((name) => !available.has(name)), ...tables],
    [available, selected, tables],
  );
  const rows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const source = onSelect && view === 'selected' ? selected : names;
    return source.filter((name) => name.toLowerCase().includes(keyword)).map((name) => ({ name }));
  }, [names, onSelect, search, selected, view]);
  const virtual = rows.length > 100;

  // What the panel leaves below the search box, and below the header when tables can be chosen.
  const height = onSelect ? 274 : 348;

  return (
    <div className="table-picker">
      <div className="table-picker-tools">
        <Input
          allowClear
          size="small"
          aria-label="Search tables"
          placeholder="Search tables"
          prefix={<SearchOutlined style={{ color: brand.faint }} />}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {onSelect && (
          <Segmented
            block
            size="small"
            value={view}
            onChange={(value) => setView(value as typeof view)}
            options={[
              { label: `All (${names.length})`, value: 'all' },
              { label: `Selected (${selected.length})`, value: 'selected' },
            ]}
          />
        )}
      </div>
      <Table
        size="small"
        rowKey="name"
        dataSource={rows}
        pagination={false}
        showHeader={!!onSelect && rows.length > 0}
        virtual={virtual}
        scroll={virtual ? { x: 260, y: height } : { y: height }}
        columns={[
          {
            title: 'Select all',
            dataIndex: 'name',
            render: (name: string) => {
              const note = available.has(name) ? describe?.(name) : 'Not found';
              return (
                <div className="table-picker-row">
                  <Tooltip title={name} mouseEnterDelay={0.6}>
                    <button type="button">{name}</button>
                  </Tooltip>
                  {note ? (
                    <span style={{ color: available.has(name) ? brand.primary : brand.warning }}>
                      {note}
                    </span>
                  ) : null}
                </div>
              );
            },
          },
        ]}
        rowSelection={
          onSelect && {
            columnWidth: 40,
            selectedRowKeys: selected,
            preserveSelectedRowKeys: true,
            onChange: (keys) => onSelect(mergeSelection(selected, keys.map(String))),
          }
        }
        rowClassName={({ name }) => (name === active ? 'is-active' : '')}
        onRow={({ name }) => ({
          onClick: (event) => {
            // The checkbox selects on its own. Anywhere else opens the table as well.
            if ((event.target as HTMLElement).closest('.ant-table-selection-column')) return;
            if (onSelect && !selected.includes(name)) onSelect([...selected, name]);
            onActivate(name);
          },
        })}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={search ? 'No table matches this search' : emptyText}
            />
          ),
        }}
      />
    </div>
  );
}
