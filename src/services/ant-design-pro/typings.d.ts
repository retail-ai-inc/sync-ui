declare namespace API {
  type CurrentUser = {
    name?: string;
    avatar?: string;
    userId?: string;
    email?: string;
    signature?: string;
    title?: string;
    group?: string;
    tags?: { key?: string; label?: string }[];
    notifyCount?: number;
    unreadCount?: number;
    country?: string;
    access?: string;
    status?: string;
    geographic?: {
      province?: { label?: string; key?: string };
      city?: { label?: string; key?: string };
    };
    address?: string;
    phone?: string;
  };

  type LoginResult = {
    status?: string;
    type?: string;
    currentAuthority?: string;
    accessToken?: string;
    errorMessage?: string;
  };

  type PageParams = {
    current?: number;
    pageSize?: number;
  };

  type OAuthConfigResponse = {
    data: {
      clientId?: string;
      clientSecret?: string;
      authUri?: string;
      redirectUri?: string;
      scopes?: string[];
      enabled?: boolean;
    };
    success: boolean;
    error?: string;
    errorMessage?: string;
  };

  // The legacy fixtures in mockbk still use this type and PageParams.
  type RuleListItem = {
    key?: number;
    disabled?: boolean;
    href?: string;
    avatar?: string;
    name?: string;
    owner?: string;
    desc?: string;
    callNo?: number;
    status?: number;
    updatedAt?: string;
    createdAt?: string;
    progress?: number;
  };

  type LoginParams = {
    username?: string;
    password?: string;
    autoLogin?: boolean;
    type?: string;
  };

  type UpdatePasswordResult = {
    success?: boolean;
    message?: string;
    errorMessage?: string;
    errorCode?: string;
  };

  export interface SyncListItem {
    securityEnabled?: boolean;
    securityOptions?: {
      [tableName: string]: {
        [fieldName: string]: {
          encrypt?: boolean;
          mask?: boolean;
        };
      };
    };
  }
}
