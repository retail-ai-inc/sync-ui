import type { RequestOptions } from '@@/plugin-request/request';
import type { RequestConfig } from '@umijs/max';
import { message } from 'antd';
import { authorizationHeader, expireSession, isLocalRequest } from './utils/auth';

interface ApiError {
  error?: string;
  errorMessage?: string;
  message?: string;
}

export const errorConfig: RequestConfig<ApiError> = {
  errorConfig: {
    // Umi calls this for responses with success set to false.
    errorThrower: (data) => {
      throw Object.assign(new Error(data.errorMessage || data.message || data.error), {
        name: 'BizError',
        data,
      });
    },
    errorHandler: (error, opts) => {
      if ('response' in error && error.response?.status === 401) {
        const { url, baseURL, headers } = error.response.config;
        if (url && isLocalRequest(url, baseURL)) {
          expireSession(headers?.Authorization as string | undefined);
        }
        return;
      }
      if (opts.skipErrorHandler) return;
      if ('response' in error && error.response) {
        message.error(`Response status: ${error.response.status}`);
      } else if ('request' in error && error.request) {
        message.error('No response from the server. Please retry.');
      } else if (error.name !== 'BizError') {
        message.error('Request error, please retry.');
      }
    },
  },
  requestInterceptors: [
    (config: RequestOptions) => {
      const { url, baseURL } = config;
      if (!url || !isLocalRequest(url, baseURL)) return config;
      const authorization = authorizationHeader();
      if (authorization && !config.headers?.Authorization && !config.headers?.authorization) {
        config.headers = { ...config.headers, Authorization: authorization };
      }
      return config;
    },
  ],
};
