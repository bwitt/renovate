import upath from 'upath';
import { logger } from '../../../logger/index.ts';
import { regEx } from '../../../util/regex.ts';
import { parseUrl } from '../../../util/url.ts';
import { GitTagsDatasource } from '../../datasource/git-tags/index.ts';
import { GithubTagsDatasource } from '../../datasource/github-tags/index.ts';
import { PuppetForgeDatasource } from '../../datasource/puppet-forge/index.ts';
import type { PackageDependency, PackageFileContent } from '../types.ts';
import { isGithubUrl, parseGitOwnerRepo } from './common.ts';
import { extractMetadataJson } from './metadata.ts';
import { parsePuppetfile } from './puppetfile-parser.ts';
import type { PuppetfileModule } from './types.ts';

function parseForgeDependency(
  module: PuppetfileModule,
  forgeUrl: string | null,
): PackageDependency {
  const dep: PackageDependency = {
    depName: module.name,
    datasource: PuppetForgeDatasource.id,
    packageName: module.name,
    currentValue: module.version,
  };

  if (forgeUrl) {
    dep.registryUrls = [forgeUrl];
  }

  return dep;
}

// `'<sha>' # v1.2.3`: a commit SHA with the version it points at in a comment
const shaPinRegex = regEx(
  /^(?<quote>['"])(?<digest>[0-9a-f]{40})['"](?<separator>\s*,?\s*#\s*)(?<version>v?\d[^\s,]*)/,
);

interface ShaPin {
  digest: string;
  version: string;
  replaceString: string;
  autoReplaceStringTemplate: string;
}

function parseShaPin(module: PuppetfileModule): ShaPin | null {
  for (const key of ['commit', 'ref']) {
    const source = module.shaSources?.get(key);
    const match = source ? shaPinRegex.exec(source) : null;
    if (match?.groups) {
      const { quote, digest, separator, version } = match.groups;
      return {
        digest,
        version,
        replaceString: match[0],
        autoReplaceStringTemplate: `${quote}{{#if newDigest}}{{newDigest}}{{else}}{{currentDigest}}{{/if}}${quote}${separator}{{#if newValue}}{{newValue}}{{else}}{{currentValue}}{{/if}}`,
      };
    }
  }
  return null;
}

function parseGitDependency(module: PuppetfileModule): PackageDependency {
  const moduleName = module.name;

  const git = module.tags?.get('git');
  const tag = module.tags?.get('tag');
  const shaPin = tag ? null : parseShaPin(module);
  const currentValue = tag ?? shaPin?.version;

  if (!git || !currentValue) {
    return {
      depName: moduleName,
      sourceUrl: git,
      skipReason: 'invalid-version',
    };
  }

  const parsedUrl = parseUrl(git);
  const githubUrl = isGithubUrl(git, parsedUrl);

  if (githubUrl && parsedUrl && parsedUrl.protocol !== 'https:') {
    logger.debug(
      `Access to github is only allowed for https, your url was: ${git}`,
    );
    return {
      depName: moduleName,
      sourceUrl: git,
      skipReason: 'invalid-url',
    };
  }
  const gitOwnerRepo = parseGitOwnerRepo(git, githubUrl);

  if (!gitOwnerRepo) {
    // failed to parse git url
    return {
      depName: moduleName,
      sourceUrl: git,
      skipReason: 'invalid-url',
    };
  }

  const packageDependency: PackageDependency = {
    depName: moduleName,
    packageName: git,
    sourceUrl: git,
    gitRef: true,
    currentValue,
    datasource: GitTagsDatasource.id,
  };

  if (shaPin) {
    packageDependency.currentDigest = shaPin.digest;
    packageDependency.replaceString = shaPin.replaceString;
    packageDependency.autoReplaceStringTemplate =
      shaPin.autoReplaceStringTemplate;
  }

  if (githubUrl) {
    packageDependency.packageName = gitOwnerRepo;
    packageDependency.datasource = GithubTagsDatasource.id;
  }

  return packageDependency;
}

function isGitModule(module: PuppetfileModule): boolean {
  return module.tags?.has('git') ?? false;
}

export function extractPackageFile(
  content: string,
  packageFile?: string,
): PackageFileContent | null {
  logger.trace('puppet.extractPackageFile()');

  if (packageFile && upath.basename(packageFile) === 'metadata.json') {
    return extractMetadataJson(content, packageFile);
  }

  const puppetFile = parsePuppetfile(content);
  const deps: PackageDependency[] = [];

  for (const forgeUrl of puppetFile.getForges()) {
    for (const module of puppetFile.getModulesOfForge(forgeUrl)) {
      let packageDependency: PackageDependency;

      if (isGitModule(module)) {
        packageDependency = parseGitDependency(module);
      } else {
        packageDependency = parseForgeDependency(module, forgeUrl);
      }

      if (module.skipReason) {
        // the PuppetfileModule skip reason is dominant over the packageDependency skip reason
        packageDependency.skipReason = module.skipReason;
      }

      deps.push(packageDependency);
    }
  }

  return deps.length ? { deps } : null;
}
