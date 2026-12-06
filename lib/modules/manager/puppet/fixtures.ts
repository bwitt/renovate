import { logger } from '../../../logger/index.ts';
import { newlineRegex, regEx } from '../../../util/regex.ts';
import { PuppetForgeDatasource } from '../../datasource/puppet-forge/index.ts';
import type { PackageDependency, PackageFileContent } from '../types.ts';
import { parseGitDependency } from './git-dependency.ts';
import { PuppetFixtures } from './schema.ts';

const shaRegex = regEx(/^[0-9a-f]{40}$/);

/**
 * The source text of a `ref:` or `tag:` SHA and its trailing comment,
 * which may name the version the SHA points at
 */
function findShaSource(content: string, sha: string): string | undefined {
  for (const line of content.split(newlineRegex)) {
    const match = regEx(
      `^\\s*(?:ref|tag)\\s*:\\s*(?<source>['"]?${sha}['"]?\\s*#.*)$`,
    ).exec(line);
    if (match?.groups) {
      return match.groups.source;
    }
  }
  return undefined;
}

function parseRepository(
  name: string,
  repo: string,
  ref: string | undefined,
  scm: string | undefined,
  content: string,
): PackageDependency {
  if (scm && scm !== 'git') {
    return { depName: name, sourceUrl: repo, skipReason: 'unsupported' };
  }
  if (repo.includes('#{')) {
    return { depName: name, skipReason: 'contains-variable' };
  }
  if (!ref) {
    return {
      depName: name,
      sourceUrl: repo,
      skipReason: 'unspecified-version',
    };
  }

  if (!shaRegex.test(ref)) {
    return parseGitDependency({
      name,
      tags: new Map([
        ['git', repo],
        ['tag', ref],
      ]),
    });
  }

  const source = findShaSource(content, ref);
  return parseGitDependency({
    name,
    tags: new Map([
      ['git', repo],
      ['commit', ref],
    ]),
    shaSources: source ? new Map([['commit', source]]) : undefined,
  });
}

export function extractFixturesYml(
  content: string,
  packageFile: string,
): PackageFileContent | null {
  const res = PuppetFixtures.safeParse(content);
  if (!res.success) {
    logger.debug(
      { packageFile, err: res.error },
      'Failed to parse Puppet .fixtures.yml',
    );
    return null;
  }

  const { forge_modules, repositories } = res.data.fixtures;
  const deps: PackageDependency[] = [];

  for (const [name, { repo, ref }] of Object.entries(forge_modules)) {
    const dep: PackageDependency = {
      depName: name,
      depType: 'forge_modules',
      datasource: PuppetForgeDatasource.id,
      packageName: repo,
    };
    if (ref) {
      dep.currentValue = ref;
    } else {
      dep.skipReason = 'unspecified-version';
    }
    deps.push(dep);
  }

  for (const [name, { repo, ref, scm }] of Object.entries(repositories)) {
    deps.push({
      ...parseRepository(name, repo, ref, scm, content),
      depType: 'repositories',
    });
  }

  return deps.length ? { deps } : null;
}
