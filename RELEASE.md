### Release checklist

1) Ensure version is bumped (semver):

```bash
npm version patch # or minor/major
```

2) Build and test locally:

```bash
npm run build
npm test
```

3) Dry-run pack to verify publish contents:

```bash
npm pack
tar -tf supabase-query-*.tgz | sed -n '1,50p'
```

4) Publish (public package):

```bash
npm publish --access public
```

5) Tag and push:

```bash
git push --follow-tags
```
