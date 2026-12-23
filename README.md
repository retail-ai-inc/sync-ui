# Sync

## Environment Prepare

Install `node_modules`:

```bash
npm install
```

or

```bash
yarn
```

## Provided Scripts

Scripts provided in `package.json`. It's safe to modify or add additional script:

### Start project

```bash
npm start
```

### Build project

```bash
npm run build
```

### Release

Push a version tag:

```bash
git tag v1.2.0
git push origin v1.2.0
```

GitHub Actions builds the project and publishes `dist.zip` and `dist.zip.sha256` as a release of that tag. Install with `yarn`, and commit `yarn.lock` when a dependency changes: the release is built from it.

### Check code style

```bash
npm run lint
```

You can also use script to auto fix some lint error:

```bash
npm run lint:fix
```

### Test code

```bash
npm test
```

## More

You can view full document on our [official website](https://pro.ant.design). And welcome any feedback in our [github](https://github.com/ant-design/ant-design-pro).
