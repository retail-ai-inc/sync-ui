export interface SyncConn {
  host?: string;
  port?: string;
  user?: string;
  password?: string;
  database?: string;
}

export interface Condition {
  table: string;
  field: string;
  operator: string;
  value: string;
}

export interface AdvancedSettings {
  syncIndexes: boolean;
  ignoreDeleteOps: boolean;
  uploadToGcs: boolean;
  gcsAddress: string;
}

export interface TableItem {
  sourceTable: string;
  targetTable: string;
  fieldSecurity?: { field: string; securityType: string }[];
  countQuery?: {
    enabled: boolean;
    conditions?: (Omit<Condition, 'table'> & { table?: string })[];
    companyId?: string;
    dateField?: string;
    dateRange?: string;
  };
  advancedSettings?: Partial<AdvancedSettings>;
}

export interface MappingBlock {
  tables?: TableItem[] | null;
  sourceDatabase?: string;
  sourceSchema?: string;
  targetDatabase?: string;
  targetSchema?: string;
  securityEnabled?: boolean;
}

export interface SyncRecord extends API.SyncListItem {
  id?: number;
  taskName?: string;
  sourceType?: string;
  sourceConn?: SyncConn;
  targetConn?: SyncConn;
  mappings?: MappingBlock[];
  enable?: boolean;
  status?: string;
  lastRunTime?: string;
  lastUpdateTime?: string;
  pg_replication_slot?: string;
  pg_plugin?: string;
  pg_publication_names?: string;
}

export interface SyncItem extends SyncRecord {
  id: number;
  sourceType: string;
  status: string;
}

export interface SchemaField {
  name: string;
  type: string;
}
