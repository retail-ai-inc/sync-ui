// Umi uses these proxies only during development. Keep credentials local unless
// a developer explicitly supplies the API origin for the selected environment.
function apiProxy(target = 'http://localhost:8080') {
  return { '/api/': { target, changeOrigin: true } };
}

export default {
  dev: apiProxy(process.env.SYNC_UI_DEV_API),
  test: apiProxy(process.env.SYNC_UI_TEST_API),
  pre: apiProxy(process.env.SYNC_UI_PRE_API),
};
