import { codeBlock } from 'common-tags';
import { GitTagsDatasource } from '../../datasource/git-tags/index.ts';
import { GithubTagsDatasource } from '../../datasource/github-tags/index.ts';
import { PuppetForgeDatasource } from '../../datasource/puppet-forge/index.ts';
import { extractPackageFile } from './index.ts';

describe('modules/manager/puppet/fixtures', () => {
  it('extracts forge modules', () => {
    const res = extractPackageFile(
      codeBlock`
        fixtures:
          forge_modules:
            stdlib: puppetlabs/stdlib
            concat:
              repo: puppetlabs-concat
              ref: 9.1.0
            apt:
              repo: puppetlabs/apt
              tag: "11.4.0"
      `,
      '.fixtures.yml',
    );

    expect(res).toEqual({
      deps: [
        {
          depName: 'stdlib',
          depType: 'forge_modules',
          datasource: PuppetForgeDatasource.id,
          packageName: 'puppetlabs/stdlib',
          skipReason: 'unspecified-version',
        },
        {
          depName: 'concat',
          depType: 'forge_modules',
          datasource: PuppetForgeDatasource.id,
          packageName: 'puppetlabs-concat',
          currentValue: '9.1.0',
        },
        {
          depName: 'apt',
          depType: 'forge_modules',
          datasource: PuppetForgeDatasource.id,
          packageName: 'puppetlabs/apt',
          currentValue: '11.4.0',
        },
      ],
    });
  });

  it('extracts repositories pinned to a tag or a commented SHA', () => {
    const res = extractPackageFile(
      codeBlock`
        fixtures:
          repositories:
            apt:
              repo: https://github.com/puppetlabs/puppetlabs-apt
              ref: 705279982cd1680b2253c5a6469a75170b60ce8a # v11.4.0
            cron_core:
              repo: "https://github.com/puppetlabs/puppetlabs-cron_core"
              ref: "19eb78319c9ea3389b3601fef69faafcc250ab43"  # v1.3.0, vendored
            concat:
              repo: https://gitlab.com/example/puppetlabs-concat.git
              tag: 9.1.0
          symlinks:
            example: "#{source_dir}"
      `,
      '.fixtures.yaml',
    );

    expect(res).toEqual({
      deps: [
        {
          depName: 'apt',
          depType: 'repositories',
          datasource: GithubTagsDatasource.id,
          packageName: 'puppetlabs/puppetlabs-apt',
          sourceUrl: 'https://github.com/puppetlabs/puppetlabs-apt',
          gitRef: true,
          currentValue: 'v11.4.0',
          currentDigest: '705279982cd1680b2253c5a6469a75170b60ce8a',
          replaceString: '705279982cd1680b2253c5a6469a75170b60ce8a # v11.4.0',
          autoReplaceStringTemplate:
            '{{#if newDigest}}{{newDigest}}{{else}}{{currentDigest}}{{/if}} # {{#if newValue}}{{newValue}}{{else}}{{currentValue}}{{/if}}',
        },
        {
          depName: 'cron_core',
          depType: 'repositories',
          datasource: GithubTagsDatasource.id,
          packageName: 'puppetlabs/puppetlabs-cron_core',
          sourceUrl: 'https://github.com/puppetlabs/puppetlabs-cron_core',
          gitRef: true,
          currentValue: 'v1.3.0',
          currentDigest: '19eb78319c9ea3389b3601fef69faafcc250ab43',
          replaceString: '"19eb78319c9ea3389b3601fef69faafcc250ab43"  # v1.3.0',
          autoReplaceStringTemplate:
            '"{{#if newDigest}}{{newDigest}}{{else}}{{currentDigest}}{{/if}}"  # {{#if newValue}}{{newValue}}{{else}}{{currentValue}}{{/if}}',
        },
        {
          depName: 'concat',
          depType: 'repositories',
          datasource: GitTagsDatasource.id,
          packageName: 'https://gitlab.com/example/puppetlabs-concat.git',
          sourceUrl: 'https://gitlab.com/example/puppetlabs-concat.git',
          gitRef: true,
          currentValue: '9.1.0',
        },
      ],
    });
  });

  it('skips repositories it cannot update', () => {
    const res = extractPackageFile(
      codeBlock`
        fixtures:
          repositories:
            stdlib: https://github.com/puppetlabs/puppetlabs-stdlib
            branch:
              repo: https://github.com/puppetlabs/puppetlabs-inifile
              branch: main
            uncommented:
              repo: https://github.com/puppetlabs/puppetlabs-kmod
              ref: 1eea33a141fcad3fdfc423247e6101463fb7bbb6
            hg:
              repo: https://hg.example.com/module
              ref: 1.0.0
              scm: hg
            self:
              repo: "#{source_dir}/../other"
              ref: 1.0.0
      `,
      '.fixtures.yml',
    );

    expect(res).toEqual({
      deps: [
        {
          depName: 'stdlib',
          depType: 'repositories',
          sourceUrl: 'https://github.com/puppetlabs/puppetlabs-stdlib',
          skipReason: 'unspecified-version',
        },
        {
          depName: 'branch',
          depType: 'repositories',
          sourceUrl: 'https://github.com/puppetlabs/puppetlabs-inifile',
          skipReason: 'unspecified-version',
        },
        {
          depName: 'uncommented',
          depType: 'repositories',
          sourceUrl: 'https://github.com/puppetlabs/puppetlabs-kmod',
          skipReason: 'invalid-version',
        },
        {
          depName: 'hg',
          depType: 'repositories',
          sourceUrl: 'https://hg.example.com/module',
          skipReason: 'unsupported',
        },
        {
          depName: 'self',
          depType: 'repositories',
          skipReason: 'contains-variable',
        },
      ],
    });
  });

  it('returns null without fixtures', () => {
    expect(extractPackageFile('fixtures:\n', '.fixtures.yml')).toBeNull();
    expect(
      extractPackageFile(
        'fixtures:\n  symlinks:\n    a: b\n',
        'spec/.fixtures.yml',
      ),
    ).toBeNull();
    expect(extractPackageFile('fixtures: [', '.fixtures.yml')).toBeNull();
  });
});
