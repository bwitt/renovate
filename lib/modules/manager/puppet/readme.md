Renovate can update Puppetfiles, the `dependencies` of a Puppet module's `metadata.json`, and the test fixtures in `.fixtures.yml`.

### How it works

Renovate:

1. Searches each repository for any `Puppetfile`, `metadata.json` and `.fixtures.yml` files
1. Extracts dependencies from the relevant sections of the `Puppetfile`, from the `dependencies` array of the `metadata.json`, or from the `forge_modules` and `repositories` of the `.fixtures.yml`
1. Resolves the dependency on the default forge: `https://forgeapi.puppetlabs.com`, or on a user-defined forge
1. Creates a PR that updates the `Puppetfile`, `metadata.json` or `.fixtures.yml`

Finally, if the source repository has a "changelog" file _or_ uses GitHub releases, then Renovate puts the changelogs for each version in its PR.

### Supported Puppetfile formats

The `puppet` manager extracts the dependencies from one Puppetfile.
You can define a forge in your `puppetfile` in these ways:

- No forge
- One forge
- Multiple forges
- GitHub-based forge
- Git-based forge

For example:

```ruby title="No forge"
mod 'puppetlabs/apt', '8.3.0'
mod 'puppetlabs/apache', '7.0.0'
```

```ruby title="One forge"
forge "https://forgeapi.puppetlabs.com"

mod 'puppetlabs/apt', '8.3.0'
mod 'puppetlabs/apache', '7.0.0'
mod 'puppetlabs/concat', '7.1.1'
```

```ruby title="Multiple forges"
forge "https://forgeapi.puppetlabs.com"

mod 'puppetlabs/apt', '8.3.0'
mod 'puppetlabs/apache', '7.0.0'
mod 'puppetlabs/concat', '7.1.1'

# Private forge
forge "https://forgeapi.example.com"

mod 'example/infra', '3.3.0'
```

```ruby title="GitHub-based forge, tag based"
mod 'example/standalone_jar',
    :git => 'git@gitlab.example.de:puppet/example-standalone_jar',
    :tag => '0.9.0'
```

```ruby title="Git-based forge, tag based"
mod 'stdlib',
    :git => 'git@gitlab.com:example/project_stdlib.git',
    :tag => '5.0.0'
```

```ruby title="Git-based forge, branch based"
mod 'example/samba',
    :git    => 'https://github.com/example/puppet-samba',
    :branch => 'stable_version'
```

```ruby title="Git-based forge, ref based"
mod 'example/samba',
    :git => 'https://github.com/example/puppet-samba',
    :ref => 'stable_version'
```

Module options can use either the `:git => '...'` or the `git: '...'` hash syntax.

Renovate also updates a `commit` or `ref` that is a full commit SHA, if a comment after it names the version the SHA points at.
Renovate updates both the SHA and the version in the comment:

```ruby title="Git-based forge, commit based"
mod 'example/samba',
    git: 'https://github.com/example/puppet-samba',
    commit: '0123456789abcdef0123456789abcdef01234567' # v1.2.0
```

### Supported `metadata.json` formats

Renovate reads the `dependencies` array of a Puppet module's `metadata.json`:

<!-- schema-validation-disable-next-block -->

```json title="metadata.json"
{
  "name": "example-mymodule",
  "version": "1.2.3",
  "dependencies": [
    {
      "name": "puppetlabs/stdlib",
      "version_requirement": ">= 9.0.0 < 10.0.0"
    },
    {
      "name": "puppetlabs-concat",
      "version_requirement": "9.x"
    }
  ]
}
```

- `name` may use either the `author/module` or the `author-module` form
- `version_requirement` is compared using the `npm` versioning, which supports the version range syntax used by Puppet
- dependencies without a `version_requirement` are skipped

The module's own top-level `version` field is not updated.

By default (`rangeStrategy=auto`) Renovate _widens_ `metadata.json` ranges, so `>= 9.0.0 < 10.0.0` becomes `>= 9.0.0 < 11.0.0` when a new major version is released.
Set `rangeStrategy` to `bump`, `replace` or `pin` if you want different behavior.

### Supported `.fixtures.yml` formats

Renovate reads the `forge_modules` and `repositories` of a `.fixtures.yml` or `.fixtures.yaml` file, as used by `puppetlabs_spec_helper`:

```yaml title=".fixtures.yml"
fixtures:
  forge_modules:
    stdlib:
      repo: puppetlabs/stdlib
      ref: 9.7.0
  repositories:
    concat:
      repo: https://github.com/puppetlabs/puppetlabs-concat
      ref: v9.1.0
    apt:
      repo: https://github.com/puppetlabs/puppetlabs-apt
      ref: 705279982cd1680b2253c5a6469a75170b60ce8a # v11.4.0
```

- `ref` (or `tag`) is the version to update
- like in a `Puppetfile`, a `ref` that is a full commit SHA is only updated if a comment after it names the version
- fixtures without a `ref`, pinned to a `branch`, using a non-Git `scm`, or with a `repo` that uses `#{...}` interpolation are skipped

Renovate names a fixture by its key in `.fixtures.yml`, which usually differs from the module name in the `Puppetfile`.
To update a module in both files in the same PR, name the branch after the repository instead:

```json
{
  "packageRules": [
    {
      "matchManagers": ["puppet"],
      "matchDatasources": ["github-tags", "git-tags"],
      "branchTopic": "{{{packageName}}}-{{{newMajor}}}.x"
    }
  ]
}
```
